import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { commitSubjects, firstReason, writesBacklogConfig } from "./guard.ts";
import { redactText } from "./redact.ts";

export type RunGit = (args: string[]) => Promise<string>;

export interface BacklogConfig {
  prefix: string;
  root: string;
}

export type BacklogVerdict = { ok: true } | { ok: false; reason: string };

const GIT_LOG_ARGS = ["log", "--format=%s", "-n", "200"];
const PREFIX_OK = /^[A-Za-z][A-Za-z0-9_-]*$/;
const STATUS_OK = /^(?:To Do|In Progress|Done)$/;
const MAX_CONFIG_BYTES = 8 * 1024;
const MAX_TASK_BYTES = 256 * 1024;

function escapeRe(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function codeRe(prefix: string): RegExp {
  return new RegExp(`^${escapeRe(prefix)}-(\\d+)\\b`);
}

function readFileCap(path: string, maxBytes: number): string {
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > maxBytes) {
    throw new Error(`${path} must be a regular file under ${maxBytes} bytes, not a symlink`);
  }
  return readFileSync(path, "utf8");
}

function frontmatter(text: string): Record<string, string> {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  const fields: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z_]+):\s*(.*)$/);
    if (kv) fields[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, "");
  }
  return fields;
}

function taskFiles(root: string): string[] {
  const dir = join(root, "backlog", "tasks");
  const dirStat = lstatSync(dir);
  if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) {
    throw new Error(`${dir} must be a real directory, not a symlink`);
  }
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch (error) {
    throw new Error(`cannot read backlog/tasks: ${firstReason(String(error))}`);
  }
  return entries.filter((f) => /^task-\d+.*\.md$/.test(f)).sort();
}

/** Walk up from cwd so a Pi session started in a subdirectory still finds the repo's backlog. */
export function findBacklogRoot(start: string): string | undefined {
  let current = start;
  for (let depth = 0; depth < 32; depth++) {
    const backlogDir = join(current, "backlog");
    try {
      const dirStat = lstatSync(backlogDir);
      if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) {
        throw new Error(`${backlogDir} must be a real directory, not a symlink`);
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes("must be a real directory")) throw error;
    }
    const file = join(backlogDir, "config.yml");
    let stat;
    try {
      stat = lstatSync(file);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw new Error(`cannot stat ${file}: ${firstReason(String(error))}`);
      }
    }
    if (stat) {
      if (stat.isSymbolicLink() || !stat.isFile()) {
        throw new Error(`${file} must be a regular file, not a symlink`);
      }
      return current;
    }
    let isRepoRoot = false;
    try { isRepoRoot = existsSync(join(current, ".git")); } catch { /* keep walking */ }
    if (isRepoRoot) return undefined;
    const parent = join(current, "..");
    if (parent === current) return undefined;
    current = parent;
  }
  return undefined;
}

export function backlogConfig(root: string): BacklogConfig | undefined {
  const resolved = findBacklogRoot(root);
  if (!resolved) return undefined;
  const file = join(resolved, "backlog", "config.yml");
  const match = readFileCap(file, MAX_CONFIG_BYTES).match(/^\s*task_prefix:\s*["']?([A-Za-z][A-Za-z0-9_-]*)["']?\s*$/m);
  if (!match || !PREFIX_OK.test(match[1])) {
    throw new Error(`backlog/config.yml has no valid task_prefix; set task_prefix: "TASK"`);
  }
  return { prefix: match[1], root: resolved };
}

export async function deriveNextTaskCode(root: string, runGit: RunGit): Promise<string> {
  const config = backlogConfig(root);
  if (!config) throw new Error("no backlog/config.yml in this repository");
  const re = codeRe(config.prefix);
  let max = 0;
  for (const file of taskFiles(config.root)) {
    const fields = frontmatter(readFileCap(join(config.root, "backlog", "tasks", file), MAX_TASK_BYTES));
    const fileNum = Number(file.match(/^task-(\d+)/)?.[1] ?? 0);
    const id = (fields.id ?? "").match(re);
    if (!id || Number(id[1]) !== fileNum) {
      throw new Error(`backlog/tasks/${file} id "${fields.id ?? ""}" does not match filename number ${fileNum}`);
    }
    max = Math.max(max, fileNum);
  }
  const stdout = await runGit(GIT_LOG_ARGS);
  for (const line of stdout.split(/\r?\n/)) {
    const id = line.match(re);
    if (id) max = Math.max(max, Number(id[1]));
  }
  return `${config.prefix}-${max + 1}`;
}

export function validateTaskFile(root: string, code: string): BacklogVerdict & { path?: string } {
  let config: BacklogConfig | undefined;
  try {
    config = backlogConfig(root);
  } catch (error) {
    return { ok: false, reason: redactText(`${firstReason(String(error))}. Fix backlog/config.yml or ask the owner.`) };
  }
  if (!config) return { ok: true };
  const id = code.match(codeRe(config.prefix));
  if (!id) {
    return { ok: false, reason: `Commit subject must start with ${config.prefix}-<n> from a Backlog task.` };
  }
  const num = Number(id[1]);
  let files: string[];
  try {
    files = taskFiles(config.root);
  } catch (error) {
    return { ok: false, reason: redactText(`${firstReason(String(error))}. Ask the owner to repair backlog/tasks.`) };
  }
  const file = files.find((f) => new RegExp(`^task-${num}(?:\\b|\\s|-)`).test(f));
  if (!file) {
    return { ok: false, reason: `No Backlog task file for ${code}. Create backlog/tasks/task-${num} - ...md first.` };
  }
  let text: string;
  try {
    text = readFileCap(join(config.root, "backlog", "tasks", file), MAX_TASK_BYTES);
  } catch (error) {
    return { ok: false, reason: redactText(`${firstReason(String(error))}. Ask the owner to repair ${file}.`) };
  }
  const fields = frontmatter(text);
  if (fields.id !== code) {
    return { ok: false, reason: redactText(`backlog/tasks/${file} has id "${fields.id ?? ""}"; expected ${code}.`) };
  }
  if (!STATUS_OK.test(fields.status ?? "")) {
    return { ok: false, reason: `backlog/tasks/${file} has no valid status (To Do, In Progress, Done).` };
  }
  const criteria = text.split(/^##\s+Acceptance Criteria\s*$/m)[1]?.split(/^##\s+/m)[0] ?? "";
  if (!/^- \[[ x]\] #\d+/m.test(criteria)) {
    return { ok: false, reason: `backlog/tasks/${file} has no numbered acceptance criteria.` };
  }
  if (fields.status === "Done") {
    if (/^- \[ \] #\d+/m.test(criteria)) {
      return { ok: false, reason: `backlog/tasks/${file} is Done with unticked acceptance criteria.` };
    }
    const summary = (text.split(/^##\s+Final Summary\s*$/m)[1]?.split(/^##\s+/m)[0] ?? "").trim();
    if (!summary || /^Pending\.?$/i.test(summary)) {
      return { ok: false, reason: `backlog/tasks/${file} is Done without a final summary.` };
    }
  }
  return { ok: true, path: file };
}

export function evaluateBacklogCommit(command: string, root: string): BacklogVerdict {
  let config: BacklogConfig | undefined;
  try {
    config = backlogConfig(root);
  } catch (error) {
    return { ok: false, reason: redactText(`${firstReason(String(error))}. Fix backlog/config.yml or ask the owner.`) };
  }
  if (!config) return { ok: true };
  if (writesBacklogConfig(command)) {
    return {
      ok: false,
      reason: "Owner gate: modifying backlog/config.yml is blocked. Ask the owner first.",
    };
  }
  const parsed = commitSubjects(command);
  if (parsed.blocked) {
    return {
      ok: false,
      reason: redactText(`${parsed.blocked} Owner gate: use a literal -m subject starting with ${config.prefix}-<n> after creating or opening the Backlog task.`),
    };
  }
  for (const message of parsed.subjects) {
    const subject = message.split(/\r?\n/)[0].trim();
    const id = subject.match(codeRe(config.prefix));
    if (!id) {
      return {
        ok: false,
        reason: redactText(`Commit subject has no ${config.prefix}-<n> task code. Create or open the Backlog task and start the subject with its code.`),
      };
    }
    const verdict = validateTaskFile(config.root, `${config.prefix}-${id[1]}`);
    if (!verdict.ok) return verdict;
  }
  return { ok: true };
}
