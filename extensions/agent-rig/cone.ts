import { execFileSync } from "node:child_process";
import { closeSync, existsSync, openSync, readSync, realpathSync, statSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { redactText } from "./redact.ts";

const MAX_LINES = 55;
const MAX_FILES = 400;
const MAX_BYTES = 256 * 1024;
const READ_CAP_BYTES = 64 * 1024;
const DIFF_LINE_CEILING = 20000;
const IMPORT_RE = /(?:from\s+["']([^"']+)["']|require\(\s*["']([^"']+)["']\s*\)|import\s+["']([^"']+)["'])/g;
const SIG_RE = /^\s*(?:export\s+)?(?:async\s+)?(?:function|class|interface|type|enum|const)\b/;

function bounded(text: string, budget: number): string {
  const buf = Buffer.from(text, "utf8");
  if (buf.length <= budget) return text;
  return buf.subarray(0, budget).toString("utf8") + "\n... [brief truncated by byte budget] ...";
}

function headLines(text: string, maxLines: number): string {
  const lines = text.split("\n");
  if (lines.length <= maxLines) return text;
  return lines.slice(0, maxLines).join("\n") + `\n... [${lines.length - maxLines} lines omitted] ...`;
}

function inside(child: string, root: string): boolean {
  try {
    const rel = relative(realpathSync(root), realpathSync(child));
    return rel === "" || (!rel.startsWith(".." + sep) && rel !== ".." && !isAbsolute(rel));
  } catch { return false; }
}

function readCapped(path: string): string {
  try {
    const st = statSync(path);
    if (!st.isFile() || st.size > 64 * 1024 * 1024) return "";
    const fd = openSync(path, "r");
    try {
      const buf = Buffer.alloc(Math.min(st.size, READ_CAP_BYTES));
      const read = readSync(fd, buf, 0, buf.length, 0);
      return buf.subarray(0, read).toString("utf8");
    } finally { closeSync(fd); }
  } catch { return ""; }
}

function resolveImport(fromDir: string, spec: string, root: string): string | undefined {
  if (!spec.startsWith(".")) return undefined;
  const base = resolve(fromDir, spec);
  for (const candidate of [base, base + ".ts", base + ".tsx", base + ".js", base + ".mjs", join(base, "index.ts")]) {
    if (existsSync(candidate) && inside(candidate, root)) return candidate;
  }
  return undefined;
}

function signatures(root: string, path: string, maxLines: number): string[] {
  const out: string[] = [];
  for (const line of readCapped(path).split("\n")) {
    if (SIG_RE.test(line)) out.push(`${relative(root, path)}: ${line.trim().slice(0, 160)}`);
    if (out.length >= maxLines) break;
  }
  return out;
}

function git(args: string[], cwd: string): string {
  return execFileSync("git", ["-c", "core.fsmonitor=false", "-c", "diff.external=", ...args], {
    cwd, encoding: "utf8", timeout: 3000, maxBuffer: 1024 * 1024,
  });
}

function fullDiff(root: string): { diff: string; changed: string[] } {
  const tracked = git(["diff", "--no-ext-diff", "--unified=0", "HEAD"], root);
  const untracked = git(["ls-files", "--others", "--exclude-standard"], root);
  const added = untracked.split("\n").map((s) => s.trim()).filter(Boolean)
    .slice(0, MAX_FILES)
    .map((rel) => {
      const full = resolve(root, rel);
      if (!inside(full, root)) return "";
      const head = headLines(redactText(readCapped(full)), DIFF_LINE_CEILING);
      return `diff --git a/${rel} b/${rel}\n--- /dev/null\n+++ b/${rel}\n` +
        head.split("\n").map((l) => "+" + l).join("\n");
    }).filter(Boolean).join("\n");
  const diff = [tracked, added].filter(Boolean).join("\n");
  const names = git(["diff", "--name-only", "HEAD"], root)
    .split("\n").concat(untracked.split("\n"))
    .map((s) => s.trim()).filter(Boolean);
  return { diff: headLines(redactText(diff), DIFF_LINE_CEILING), changed: [...new Set(names)] };
}

function conePaths(root: string, changed: string[]): string[] {
  const changedAbs = new Set<string>(changed.map((rel) => resolve(root, rel)));
  const seen = new Set<string>(changedAbs);
  const out: string[] = [];
  const addImported = (file: string) => {
    for (const match of readCapped(file).matchAll(IMPORT_RE)) {
      const spec = match[1] ?? match[2] ?? match[3];
      const target = resolveImport(dirname(file), spec, root);
      if (target && !seen.has(target)) { seen.add(target); out.push(target); }
    }
  };
  for (const rel of changed.slice(0, MAX_FILES)) {
    const full = resolve(root, rel);
    if (inside(full, root)) addImported(full);
  }
  let candidates: string[] = [];
  try { candidates = git(["ls-files"], root).split("\n").map((s) => s.trim()).filter(Boolean); } catch { candidates = []; }
  for (const rel of candidates.slice(0, MAX_FILES)) {
    const full = resolve(root, rel);
    if (!inside(full, root) || seen.has(full)) continue;
    for (const match of readCapped(full).matchAll(IMPORT_RE)) {
      const spec = match[1] ?? match[2] ?? match[3];
      const target = resolveImport(dirname(full), spec, root);
      if (target && changedAbs.has(target)) { seen.add(full); out.push(full); break; }
    }
  }
  return out;
}

/** Deterministic, zero-model-call interface cone from the current working tree diff. */
export function buildReviewBrief(cwd: string = process.cwd()): string {
  let root = "";
  try {
    root = git(["rev-parse", "--show-toplevel"], cwd).trim();
    if (!root) return "Interface cone unavailable: git root is unknown.";
    const { diff, changed } = fullDiff(root);
    if (changed.length === 0) {
      return "Interface cone: no working-tree diff. Nothing to review on the current revision.";
    }
    const cone: string[] = [];
    let used = 0;
    for (const path of conePaths(root, changed)) {
      if (cone.length >= MAX_LINES || used >= MAX_FILES) break;
      for (const line of signatures(root, path, MAX_LINES - cone.length)) {
        cone.push(line); used++;
        if (cone.length >= MAX_LINES) break;
      }
    }
    return bounded(redactText([
      "# Interface cone review brief",
      "## Changed diff (working tree against HEAD)",
      diff.trim() || "(no text diff)",
      "## Untouched interface, caller, and wrapper signatures (1 hop)",
      cone.length ? cone.join("\n") : "(none found)",
      "## Review instructions",
      "Choose 0 to 3 blocking findings. Abstain with 0 if nothing is broken.",
      "Each finding needs a failing check or reproduction; prose concerns are advisory.",
    ].join("\n\n")), MAX_BYTES);
  } catch (error) {
    return `Interface cone unavailable: ${error instanceof Error ? error.message.split("\n")[0] : "git diff failed"}`;
  }
}
