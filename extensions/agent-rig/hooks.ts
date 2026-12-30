import { randomUUID } from "node:crypto";
import { ROOT_SEARCH_RE, SYNTAX_MAX_BYTES, firstReason, shellSourceWrite, shellcheckError, validateBash } from "./guard.ts";
import { deriveNextTaskCode, evaluateBacklogCommit } from "./backlog.ts";
import { redactLine, redactText } from "./redact.ts";
import { appendFileSync, closeSync, lstatSync, mkdirSync, openSync, readSync, readdirSync, opendirSync, realpathSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { homedir } from "node:os";
import { ControlLoop, EDIT_TOOLS, CHECK_RE, type UsageMeta } from "./control.ts";
import type { ExtensionAPI, ToolResultEvent, ToolResultEventResult } from "@earendil-works/pi-coding-agent";

const SYNTAX_TIMEOUT_MS = 2000;

type Capability =
  | "tell" | "change_input" | "change_output" | "refuse_call"
  | "refuse_finish" | "isolated_review" | "cancel_observation";

const CAPABILITIES: Record<Capability, boolean> = {
  tell: true,
  change_input: true,
  change_output: true,
  refuse_call: true,
  refuse_finish: true,
  isolated_review: false,
  cancel_observation: false,
};

const RULES: Record<string, Capability[]> = {
  "verify-after-edit": ["refuse_finish"],
  "blocked-check-finish": ["refuse_finish"],
  "diff-hygiene": ["refuse_finish"],
  "green-checkpoint": ["tell"],
  "edit-mismatch": ["tell"],
  "missing-path": ["tell"],
  "recover-truncated-write": ["tell"],
  "offload-large-output": ["change_output"],
  "shell-output-compact": ["change_output"],
  "limit-command-time": ["change_input"],
  "fresh-self-review": ["isolated_review"],
  "bash-guard": ["refuse_call"],
  "backlog-guard": ["refuse_call"],
  "bash-style": ["refuse_call"],
  "block-root-traversal": ["refuse_call"],
  "use-edit-tools": ["tell"],
  "plan-continuous": ["tell"],
  "plan-turn-nudge": ["tell", "refuse_finish"],
  "plan-finish-hold": ["refuse_finish"],
  "plan-before-edit": ["tell"],
  "control-guard": ["refuse_call"],
  "control-stall": ["tell"],
  "control-event-log": ["tell"],
};

const MAX_FINISH_REFUSALS = 3;
const MAX_TOOL_REFUSALS = 5;
const MAX_OFFLOAD_BYTES = 1024 * 1024;
const OFFLOAD_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_HEAD_TAIL_CHARS = 3000;
const READ_CAP_BYTES = 256 * 1024;
const EXCERPT_BYTES = 8 * 1024;
const GIT_TIMEOUT_MS = 3000;
const GIT_MAX_BUFFER = 1024 * 1024;
const ROOT_SEARCH_SECONDS = 120;
const CHECK_SECONDS = 600;
const COMMAND_SECONDS = 1800;
const LARGE_BYTES = 16 * 1024;
const LARGE_LINES = 300;
const COMPACT_BYTES = 8 * 1024;
const COMPACT_LINES = 120;
const PLAN_STALE_CALLS = 4;
const MAX_PLAN_TURN_NUDGES = 2;
const PLAN_MAX_OUT_OF_SCOPE = 8;
const PLAN_MAX_STEPS = 24;
const PLAN_MAX_PATHS = 12;
const PLAN_MAX_EVIDENCE = 12;
const PLAN_MAX_SUBJECT_CHARS = 160;
const PLAN_MAX_DESC_CHARS = 300;
const PLAN_MAX_PATH_CHARS = 160;
const PLAN_MAX_NOTE_ITEMS = 3;
const MAX_PLAN_NOTES = 12;
const PLAN_PATH_RE = /(?:`([^`\n]+)`|(?:^|[\s,(:])([A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*\.(?:ts|tsx|mjs|cjs|js|py|go|rs|md|json|ya?ml|toml|css|html|sh|ex|exs|sql)))\b/g;
const PLAN_PATH_OK = /^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*\.(?:ts|tsx|mjs|cjs|js|py|go|rs|md|json|ya?ml|toml|css|html|sh|ex|exs|sql)$/;
const requestedMode = (process.env.RIG_MODE ?? "active").toLowerCase();
if (!["active", "silent", "off", "observe"].includes(requestedMode)) {
  throw new Error(`rig: unknown mode "${requestedMode}"; expected active, silent, off, or observe`);
}
const mode = requestedMode;
const observe = mode === "observe";
const silent = mode === "silent" || observe;
const observeId = randomUUID();
const stateDir = resolve(
  process.env.RIG_STATE_DIR
    ?? join(process.env.XDG_STATE_HOME ?? join(homedir(), ".local", "state"), "rig"),
);
try {
  if (lstatSync(stateDir).isSymbolicLink()) {
    throw new Error("rig: state directory must not be a symlink");
  }
} catch (error) {
  if (error instanceof Error && error.message.includes("must not be a symlink")) throw error;
}

const requested = (process.env.RIG_RULES ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const unsupportedRules = Object.keys(RULES).filter((id) =>
  RULES[id].some((cap) => !CAPABILITIES[cap]),
);
if (mode !== "off" && unsupportedRules.length) {
  console.error(`rig: rules omitted (missing capability): ${unsupportedRules.join(", ")}`);
}
for (const id of requested) {
  const needs = RULES[id];
  if (!needs) throw new Error(`rig: unknown rule "${id}"`);
  for (const cap of needs) {
    if (!CAPABILITIES[cap]) {
      throw new Error(`rig: rule "${id}" needs capability "${cap}", which this host does not provide`);
    }
  }
}
const enabledRules = new Set(requested.length ? requested : Object.keys(RULES).filter((id) => !unsupportedRules.includes(id)));

const SETUP_ERROR_RE = /not available|unchecked dependencies|command not found|enoent|eacces|permission denied|could not find|module not found|no such file|cannot find|missing dependency|failed to fetch|timed out|connection refused/i;
const ERROR_LINE_RE = /error|fail|exception|denied|cannot|not found|timeout/i;
const MISMATCH_RE = /mismatch|not found|does not match|anchor|target text/i;
const MISSING_RE = /enoent|no such file|does not exist|not found/i;
const CONFLICT_RE = /<<<<<<<|>>>>>>>/;
const FOCUSED_RE = /\b(it\.only|describe\.only|test\.only|fdescribe|fit)\s*\(/;

interface State {
  seq: number;
  lastEditSeq: number;
  lastCheckSeq: number;
  blockedCheck: { command: string; error: string } | undefined;
  passingChecks: Set<string>;
  failingChecks: Map<string, number>;
  warnedRegressions: Set<string>;
  finishRefusals: number;
  refusalsByState: Set<string>;
  toolRefusals: number;
  refusalsByToolState: Set<string>;
  guardBudgetWarned: boolean;
  startInjected: boolean;
  trackerActive: boolean;
  planReminded: boolean;
  planSteps: PlanStep[];
  lastPlanSeq: number;
  outOfScope: string[];
  planNotesByState: Set<string>;
  planNotes: number;
  planDriftStreak: number;
  turnNudges: number;
  turnNudgeState: Set<string>;
}

function freshState(): State {
  return {
    seq: 0, lastEditSeq: 0, lastCheckSeq: 0, blockedCheck: undefined,
    passingChecks: new Set(), failingChecks: new Map(), warnedRegressions: new Set(),
    finishRefusals: 0, refusalsByState: new Set(), toolRefusals: 0, refusalsByToolState: new Set(), guardBudgetWarned: false, startInjected: false, trackerActive: false, planReminded: false,
    planSteps: [], lastPlanSeq: 0, outOfScope: [], planNotesByState: new Set(), planNotes: 0, planDriftStreak: 0, turnNudges: 0, turnNudgeState: new Set(),
  };
}

interface PlanStep {
  id: number;
  subject: string;
  status: "pending" | "in_progress" | "completed";
  paths: string[];
  evidence: string[];
}

interface PlanVerdict { rule: string; note: string }

function extractPaths(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(PLAN_PATH_RE)) {
    const token = (m[1] ?? m[2]).trim().replace(/^\.\//, "");
    if (token.length <= PLAN_MAX_PATH_CHARS && PLAN_PATH_OK.test(token)) out.add(token);
    if (out.size >= PLAN_MAX_PATHS) break;
  }
  return [...out];
}

function relativePath(input: unknown): string | undefined {
  const full = safePath(input);
  if (!full) return undefined;
  const rel = relative(realOrResolved(process.cwd()), full).replace(/\\/g, "/");
  if (!rel || rel.startsWith("..")) return undefined;
  return redactLine(rel).slice(0, PLAN_MAX_PATH_CHARS);
}

function boundedBashWrite(command: unknown): boolean {
  return typeof command === "string" && Buffer.byteLength(command, "utf8") <= SYNTAX_MAX_BYTES && shellSourceWrite(command);
}

function pathMatches(touched: string, planned: string): boolean {
  const a = touched.replace(/^\.\//, "");
  const b = planned.replace(/^\.\//, "");
  return a === b || a.endsWith("/" + b);
}

function parsePlanTasks(event: ToolResultEvent): PlanStep[] | undefined {
  const details = (event.details ?? (event.structuredContent as { details?: unknown } | undefined)?.details) as
    | { tasks?: unknown } | undefined;
  const tasks = details?.tasks;
  if (!Array.isArray(tasks)) return undefined;
  const steps: PlanStep[] = [];
  for (const item of tasks.slice(0, PLAN_MAX_STEPS)) {
    if (!item || typeof item !== "object") continue;
    const t = item as Record<string, unknown>;
    if (typeof t.id !== "number" || typeof t.subject !== "string") continue;
    if (t.status !== "pending" && t.status !== "in_progress" && t.status !== "completed") continue;
    const subject = redactLine(t.subject).slice(0, PLAN_MAX_SUBJECT_CHARS);
    const description = typeof t.description === "string" ? redactLine(t.description).slice(0, PLAN_MAX_DESC_CHARS) : "";
    steps.push({ id: t.id, subject, status: t.status, paths: extractPaths(`${subject} ${description}`), evidence: [] });
  }
  return steps;
}

function unmarkedSteps(state: State): PlanStep[] {
  return state.planSteps.filter((s) => s.status !== "completed" && s.evidence.length > 0);
}

function planDrift(state: State): string | undefined {
  if (!state.planSteps.length) return undefined;
  if (state.outOfScope.length) return "out-of-scope";
  if (unmarkedSteps(state).length) return "unmarked-progress";
  if (state.seq - state.lastPlanSeq >= PLAN_STALE_CALLS && state.lastEditSeq > state.lastPlanSeq) return "stale-plan";
  return undefined;
}

function planFinishProblems(state: State): string[] {
  if (!state.planSteps.length) return [];
  const unmarked = unmarkedSteps(state);
  if (!unmarked.length) return [];
  return [`unmarked progress on ${unmarked.slice(0, PLAN_MAX_NOTE_ITEMS).map((s) => `step ${s.id} "${s.subject}"`).join(", ")}`];
}

function evaluatePlan(state: State, event: ToolResultEvent): PlanVerdict[] {
  const verdicts: PlanVerdict[] = [];
  if (!enabledRules.has("plan-continuous") && !enabledRules.has("plan-turn-nudge") && !enabledRules.has("plan-finish-hold")) return verdicts;
  const tool = event.toolName;
  if (tool === "todo" && !event.isError) {
    const parsed = parsePlanTasks(event);
    if (parsed) {
      const prevEvidence = new Map(state.planSteps.map((s) => [s.id, s.evidence]));
      for (const s of parsed) s.evidence = prevEvidence.get(s.id) ?? [];
      state.planSteps = parsed;
      const action = event.input?.action;
      if (action === "create" || action === "update" || action === "delete" || action === "clear") {
        state.lastPlanSeq = state.seq;
        state.outOfScope = [];
        state.planDriftStreak = 0;
        state.planNotesByState.clear();
        state.turnNudgeState.clear();
      }
    }
    return verdicts;
  }
  if (!state.planSteps.length || event.isError) return verdicts;

  const touched = EDIT_TOOLS.has(tool) ? relativePath(event.input?.path) : undefined;
  const bashWrite = enabledRules.has("plan-continuous") && tool === "bash" && boundedBashWrite(event.input?.command);
  let matchedStep: PlanStep | undefined;
  let newlySatisfied: PlanStep | undefined;
  if (touched) {
    matchedStep = state.planSteps.find((s) => s.paths.some((p) => pathMatches(touched, p)));
    if (matchedStep) {
      if (!matchedStep.evidence.includes(touched) && matchedStep.evidence.length < PLAN_MAX_EVIDENCE) {
        matchedStep.evidence.push(touched);
        if (matchedStep.status !== "completed" && matchedStep.paths.length > 0
            && matchedStep.paths.every((p) => matchedStep!.evidence.some((e) => pathMatches(e, p)))) newlySatisfied = matchedStep;
      }
    } else if (state.planSteps.some((s) => s.paths.length > 0)
        && state.outOfScope.length < PLAN_MAX_OUT_OF_SCOPE && !state.outOfScope.includes(touched)) {
      state.outOfScope.push(touched);
    }
  } else if (bashWrite) {
    const active = state.planSteps.find((s) => s.status === "in_progress");
    if (active && !active.evidence.includes("<bash source write>") && active.evidence.length < PLAN_MAX_EVIDENCE) {
      active.evidence.push("<bash source write>");
    }
  }

  if (!enabledRules.has("plan-continuous")) return verdicts;
  const noteOnce = (key: string, rule: string, note: string) => {
    if (state.planNotes >= MAX_PLAN_NOTES || state.planNotesByState.has(key)) return;
    state.planNotes++;
    state.planNotesByState.add(key);
    verdicts.push({ rule, note });
  };
  if (newlySatisfied) noteOnce(`step@${newlySatisfied.id}@${newlySatisfied.evidence.join(",")}`, "plan-step",
    `plan-step: step ${newlySatisfied.id} "${newlySatisfied.subject}" has evidence in ${newlySatisfied.evidence.slice(0, PLAN_MAX_NOTE_ITEMS).join(", ")}. Mark it with todo(update id=${newlySatisfied.id} status=completed) if done.`);
  if (matchedStep) {
    const pending = state.planSteps.slice(0, state.planSteps.indexOf(matchedStep)).find((s) => s.status !== "completed");
    if (pending) noteOnce(`skip@${pending.id}->${matchedStep.id}`, "plan-skip-ahead",
      `plan-skip-ahead: work on step ${matchedStep.id} started while step ${pending.id} "${pending.subject}" is still ${pending.status}. Revise the plan if the order changed, or finish step ${pending.id} first.`);
  }
  if (state.outOfScope.length && state.planSteps.some((s) => s.paths.length > 0))
    noteOnce(`scope@${state.outOfScope.join("|")}`, "plan-out-of-scope",
      `plan-out-of-scope: wrote ${state.outOfScope.slice(0, PLAN_MAX_NOTE_ITEMS).join(", ")}, which no plan step names. Revise the plan in the todo list to cover the new context, or revert those files; do not veer off the plan.`);
  if (state.planSteps.every((s) => s.status === "completed") && (touched || bashWrite))
    noteOnce(`unrevised@${state.lastPlanSeq}`, "plan-unrevised",
      "plan-unrevised: every planned step is completed but edits continue. Revise the plan in the todo list to cover the new work before executing it.");
  if (state.seq - state.lastPlanSeq >= PLAN_STALE_CALLS && state.lastEditSeq > state.lastPlanSeq && (unmarkedSteps(state).length > 0 || state.outOfScope.length > 0))
    noteOnce(`stale@${state.lastPlanSeq}`, "plan-stale-marks",
      `plan-stale-marks: ${state.seq - state.lastPlanSeq} tool calls since the last todo update. Mark completed steps, revise the plan for new context, then execute; do not veer off the plan.`);
  return verdicts;
}
const states = new WeakMap<ExtensionAPI, State>();
const controls = new WeakMap<ExtensionAPI, ControlLoop>();

function getControl(pi: ExtensionAPI): ControlLoop {
  let control = controls.get(pi);
  if (!control) {
    control = new ControlLoop({ stateDir });
    controls.set(pi, control);
  }
  return control;
}

export function controlStatus(pi: ExtensionAPI): ReturnType<ControlLoop["status"]> {
  if (observe || mode === "off") {
    return { state: "plan", eventCount: 0, logPath: join(stateDir, "events.jsonl"), leaseHolder: "none", replans: 0, waiting: false };
  }
  return getControl(pi).status();
}

function realOrResolved(path: string): string {
  try { return realpathSync(path); } catch { return resolve(path); }
}

function isInside(child: string, parent: string): boolean {
  const rel = relative(realOrResolved(parent), realOrResolved(child));
  return rel === "" || (!rel.startsWith(".." + sep) && rel !== ".." && !isAbsolute(rel));
}

function safePath(input: unknown): string | undefined {
  if (typeof input !== "string" || !input) return undefined;
  const full = realOrResolved(resolve(process.cwd(), input));
  if (!isInside(full, process.cwd())) return undefined;
  return full;
}

function textOf(event: ToolResultEvent): string {
  return event.content.filter((c): c is { type: "text"; text: string } => c.type === "text").map((c) => c.text).join("\n");
}

function measure(event: ToolResultEvent): { bytes: number; lines: number } {
  let bytes = 0, lines = 1;
  for (const block of event.content) {
    if (block.type !== "text") continue;
    bytes += Buffer.byteLength(block.text, "utf8");
    for (let i = 0; i < block.text.length; i++) {
      if (block.text.charCodeAt(i) === 10) lines++;
    }
  }
  return { bytes, lines };
}

function replaceText(event: ToolResultEvent | ToolResultEventResult, text: string): ToolResultEventResult {
  return { content: [{ type: "text", text }], structuredContent: event.structuredContent };
}

function appendNote(event: ToolResultEvent | ToolResultEventResult, note: string): ToolResultEventResult {
  return {
    content: [...(event.content ?? []), { type: "text", text: `\n\n[rig] ${note}` }],
    structuredContent: event.structuredContent,
  };
}

function errorLines(text: string): string[] {
  return text.split("\n").filter((line) => ERROR_LINE_RE.test(line)).slice(0, 6).map(redactLine);
}

function firstLine(text: string): string {
  return redactLine(text.split("\n").find((line) => line.trim())?.trim().slice(0, 160) ?? "");
}

function nearEntries(path: unknown): string[] {
  const full = safePath(path);
  if (!full) return [];
  const parent = dirname(full);
  if (!isInside(parent, process.cwd())) return [];
  const out: string[] = [];
  try {
    const dir = opendirSync(parent);
    try {
      for (let i = 0; i < 20; i++) {
        const entry = dir.readSync();
        if (!entry) break;
        out.push(entry.name);
      }
    } finally { dir.closeSync(); }
  } catch { return []; }
  return out;
}

function excerpt(path: unknown, maxLines = 12): string {
  const full = safePath(path);
  if (!full) return "";
  try {
    const st = statSync(full);
    if (!st.isFile() || st.size > READ_CAP_BYTES) return "";
    const fd = openSync(full, "r");
    try {
      const buf = Buffer.alloc(Math.min(st.size, EXCERPT_BYTES));
      const read = readSync(fd, buf, 0, buf.length, 0);
      return buf.subarray(0, read).toString("utf8").split("\n").slice(0, maxLines)
        .map(redactLine).join("\n");
    } finally { closeSync(fd); }
  } catch { return ""; }
}

function truncatedReason(path: unknown): string | undefined {
  const full = safePath(path);
  if (!full || !/\.(json|js|mjs|cjs|ts|tsx|mts)$/.test(full)) return undefined;
  try {
    const st = statSync(full);
    if (!st.isFile() || st.size > READ_CAP_BYTES) return undefined;
    const fd = openSync(full, "r");
    let body: string;
    try {
      const buf = Buffer.alloc(st.size);
      const read = readSync(fd, buf, 0, buf.length, 0);
      body = buf.subarray(0, read).toString("utf8");
    } finally { closeSync(fd); }
    if (full.endsWith(".json")) {
      try { JSON.parse(body); return undefined; } catch { return "JSON does not parse"; }
    }
    let braces = 0, brackets = 0, quote = "", escaped = false, lineComment = false;
    for (let i = 0; i < body.length; i++) {
      const ch = body[i], next = body[i + 1];
      if (lineComment) { if (ch === "\n") lineComment = false; continue; }
      if (quote) {
        if (escaped) { escaped = false; continue; }
        if (ch === "\\") { escaped = true; continue; }
        if (ch === quote) quote = "";
        continue;
      }
      if (ch === "/" && next === "/") { lineComment = true; i++; continue; }
      if (ch === "/" && next === "*") {
        const end = body.indexOf("*/", i + 2);
        i = end < 0 ? body.length : end + 1;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === "`") { quote = ch; continue; }
      if (ch === "{") braces++; else if (ch === "}") braces--;
      else if (ch === "[") brackets++; else if (ch === "]") brackets--;
    }
    return braces !== 0 || brackets !== 0 ? "unbalanced braces or brackets" : undefined;
  } catch { return undefined; }
}

function headTail(text: string, budgetChars: number): string {
  const half = Math.floor(budgetChars / 2);
  if (text.length <= budgetChars) return text;
  const head = text.slice(0, half);
  const tail = text.slice(-half);
  if (head.length + tail.length >= text.length) return text.slice(0, budgetChars) + "\n... [truncated] ...";
  return `${head}\n... [${text.length - head.length - tail.length} chars omitted] ...\n${tail}`;
}

function pruneOffloads(): void {
  try {
    const now = Date.now();
    const offloadName = /^[A-Za-z0-9_-]{1,32}-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.txt$/;
    const observeName = /^observe-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jsonl$/;
    for (const name of readdirSync(stateDir)) {
      if (!offloadName.test(name) && !observeName.test(name)) continue;
      const file = join(stateDir, name);
      const st = lstatSync(file);
      if (st.isFile() && now - st.mtimeMs > OFFLOAD_TTL_MS) unlinkSync(file);
    }
  } catch { return; }
}

function offload(text: string, toolName: string): string | undefined {
  const tag = toolName.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 32) || "tool";
  const body = redactText(Buffer.from(text, "utf8").subarray(0, MAX_OFFLOAD_BYTES).toString("utf8"));
  try {
    mkdirSync(stateDir, { recursive: true });
    pruneOffloads();
    const file = join(stateDir, `${tag}-${randomUUID()}.txt`);
    writeFileSync(file, body, { mode: 0o600, encoding: "utf8" });
    return `[offloaded ${text.length} chars to ${file}; expires after 24h]\n${headTail(body, MAX_HEAD_TAIL_CHARS)}`;
  } catch {
    return undefined;
  }
}

function compact(text: string): string {
  const lines = text.split("\n");
  const errs = errorLines(text);
  const kept: string[] = [];
  let used = 0;
  for (const line of lines.slice(0, 25)) {
    if (used + line.length > MAX_HEAD_TAIL_CHARS) break;
    kept.push(redactLine(line)); used += line.length + 1;
  }
  const omitted = Math.max(0, lines.length - kept.length);
  kept.push(`... [${omitted} lines omitted] ...`);
  for (const line of lines.slice(-25).slice(0, 25)) {
    if (used + line.length > MAX_HEAD_TAIL_CHARS * 2) break;
    kept.push(redactLine(line)); used += line.length + 1;
  }
  for (const line of errs) {
    if (used > MAX_HEAD_TAIL_CHARS * 3) break;
    if (kept.includes(line)) continue;
    if (used + line.length > MAX_HEAD_TAIL_CHARS * 3) break;
    kept.push(redactLine(line)); used += line.length + 1;
  }
  return kept.join("\n");
}

/** Single firing table shared by active reflexes and observe-mode logging. */
function firingRules(state: State, event: ToolResultEvent, text: string, bytes: number, lines: number): string[] {
  const tool = event.toolName;
  const fired: string[] = [];
  if (event.isError && MISMATCH_RE.test(text) && ["edit", "replace", "replace_match", "insert"].includes(tool)
      && enabledRules.has("edit-mismatch")) fired.push("edit-mismatch");
  if (event.isError && MISSING_RE.test(text) && tool === "read" && enabledRules.has("missing-path")) fired.push("missing-path");
  if (tool === "write" && !event.isError && truncatedReason(event.input?.path)
      && enabledRules.has("recover-truncated-write")) fired.push("recover-truncated-write");
  if ((bytes > LARGE_BYTES || lines > LARGE_LINES) && enabledRules.has("offload-large-output")) fired.push("offload-large-output");
  if (tool === "bash" && (bytes > COMPACT_BYTES || lines > COMPACT_LINES) && enabledRules.has("shell-output-compact")) fired.push("shell-output-compact");
  if (state.lastEditSeq > state.lastCheckSeq && enabledRules.has("verify-after-edit")) fired.push("verify-after-edit");
  const editCmd = tool === "bash" && typeof event.input?.command === "string" ? event.input.command : undefined;
  if (!state.trackerActive && !state.planReminded
      && (EDIT_TOOLS.has(tool) || (editCmd && boundedBashWrite(editCmd)))
      && enabledRules.has("plan-before-edit")) {
    state.planReminded = true;
    fired.push("plan-before-edit");
  }
  return fired;
}

/** Silent measurement loop: log rule opportunities without changing the session. */
function recordOpportunity(state: State, tool: string, isError: boolean, rule: string): void {
  const file = join(stateDir, `observe-${observeId}.jsonl`);
  try {
    mkdirSync(stateDir, { recursive: true });
    const line = JSON.stringify({ seq: state.seq, tool, rule, isError }) + "\n";
    appendFileSync(file, line, { mode: 0o600 });
  } catch (error) {
    console.error(`rig: observe log write failed for ${file}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function hygieneProblems(pi: ExtensionAPI): Promise<string[]> {
  const gitArgs = ["-c", "core.fsmonitor=false", "-c", "diff.external="];
  const [status, diff] = await Promise.all([
    pi.exec("git", [...gitArgs, "status", "--porcelain", "--untracked-files=normal"], { timeout: GIT_TIMEOUT_MS, maxBuffer: GIT_MAX_BUFFER }),
    pi.exec("git", [...gitArgs, "diff", "--no-ext-diff", "--unified=0"], { timeout: GIT_TIMEOUT_MS, maxBuffer: GIT_MAX_BUFFER }),
  ]);
  const problems: string[] = [];
  if (status.code !== 0 && !(status.code === 128 && /not a git repository/i.test(status.stderr))) {
    problems.push(`git status failed (code ${status.code})`);
  }
  else {
    for (const line of status.stdout.split("\n")) {
      const path = line.slice(3).trim();
      if (/\.(orig|rej|bak)$/.test(path)) problems.push(redactLine(path).slice(0, PLAN_MAX_PATH_CHARS));
    }
  }
  if (diff.code !== 0 && !(diff.code === 128 && /not a git repository/i.test(diff.stderr))) {
    problems.push(`git diff failed (code ${diff.code})`);
  }
  else {
    for (const line of diff.stdout.split("\n")) {
      if (!line.startsWith("+") || line.startsWith("+++")) continue;
      if (CONFLICT_RE.test(line)) problems.push("merge conflict marker");
      if (FOCUSED_RE.test(line)) problems.push("focused test marker");
    }
  }
  return [...new Set(problems)].slice(0, 8);
}

export default function (pi: ExtensionAPI) {
  if (mode === "off") return;
  states.set(pi, freshState());
  const getState = () => states.get(pi)!;

  pi.on("session_start", () => { states.set(pi, freshState()); controls.delete(pi); });

  function shouldRefuse(state: State, cmd: string): string | undefined {
    if (!enabledRules.has("bash-guard") && !enabledRules.has("bash-style") && !enabledRules.has("block-root-traversal")) return undefined;
    const verdict = validateBash(cmd);
    if (verdict.ok) return undefined;
    const applies = verdict.rule === "block-root-traversal" ? enabledRules.has("block-root-traversal")
      : verdict.safety ? enabledRules.has("bash-guard") : enabledRules.has("bash-style");
    if (!applies) return undefined;
    const key = `${verdict.rule}@${cmd.trim().slice(0, 200)}`;
    if (!verdict.safety) {
      if (state.toolRefusals >= MAX_TOOL_REFUSALS || state.refusalsByToolState.has(key)) {
        if (state.toolRefusals >= MAX_TOOL_REFUSALS) state.guardBudgetWarned = true;
        return undefined;
      }
      state.toolRefusals++;
      state.refusalsByToolState.add(key);
    }
    return `[rig] ${verdict.rule}: ${verdict.reason}`;
  }

  if (!silent) {
    pi.on("tool_call", (event) => {
      const state = getState();
      const bashInput = event.toolName === "bash" ? event.input as { command?: unknown; timeout?: unknown } : undefined;
      const cmd = typeof bashInput?.command === "string" ? bashInput.command : undefined;
      if (cmd) {
        const reason = shouldRefuse(state, cmd);
        if (reason) return { block: true, reason };
        if (enabledRules.has("backlog-guard")) {
          const verdict = evaluateBacklogCommit(cmd, process.cwd());
          if (!verdict.ok) return { block: true, reason: redactText(`[rig] backlog-guard: ${verdict.reason}`) };
        }
      }
      if (enabledRules.has("control-guard")) {
        const verdict = getControl(pi).checkCall(event.toolName, event.input);
        if (verdict.block) return { block: true, reason: verdict.block };
      }
      if (cmd && bashInput) {
        if (!event.parentToolCallId && typeof bashInput.timeout !== "number" && enabledRules.has("limit-command-time")) {
          bashInput.timeout = ROOT_SEARCH_RE.test(cmd) ? ROOT_SEARCH_SECONDS
            : CHECK_RE.test(cmd) ? CHECK_SECONDS : COMMAND_SECONDS;
        }
        if (process.env.RIG_SHELLCHECK === "1" && enabledRules.has("bash-guard")) {
          const semantic = shellcheckError(cmd);
          if (semantic) return { block: true, reason: `[rig] shellcheck: ${semantic}` };
        }
      }
      return undefined;
    });
  }

  pi.on("tool_result", async (event) => {
    const state = getState();
    state.seq++;
    const { bytes, lines } = measure(event);
    const tool = event.toolName;
    const cmd = typeof event.input?.command === "string" ? event.input.command : undefined;
    const controlVerdict = observe
      ? {}
      : getControl(pi).recordResult(tool, event.input, textOf(event), event.isError, enabledRules.has("control-event-log") && !silent, { usage: silent ? undefined : event.usage as UsageMeta | undefined });

    if (!event.isError && /todo/i.test(tool)) state.trackerActive = true;
    if (EDIT_TOOLS.has(tool) && !event.isError) {
      state.lastEditSeq = state.seq;
    }

    if (tool === "bash" && cmd) {
      const isCheck = CHECK_RE.test(cmd);
      if (isCheck && !event.isError) {
        if (!state.blockedCheck || state.blockedCheck.command === cmd) {
          state.blockedCheck = undefined;
          state.lastCheckSeq = state.seq;
        }
        state.failingChecks.delete(cmd);
        state.passingChecks.add(cmd);
      } else if (isCheck && event.isError) {
        const text = textOf(event);
        if (SETUP_ERROR_RE.test(text)) {
          state.blockedCheck = { command: cmd, error: firstLine(text) || "environment or setup error" };
        }
        if (state.passingChecks.has(cmd)) {
          const count = (state.failingChecks.get(cmd) ?? 0) + 1;
          state.failingChecks.set(cmd, count);
          if (count >= 2 && !state.warnedRegressions.has(cmd) && !silent && enabledRules.has("green-checkpoint")) {
            state.warnedRegressions.add(cmd);
            return appendNote(event, `green-checkpoint: "${redactLine(cmd).slice(0, 200)}" passed earlier and has now failed twice. Fix the cause and rerun that check.`);
          }
        }
      }
    }

    const needsText = event.isError || bytes > COMPACT_BYTES || lines > COMPACT_LINES;
    const text = needsText ? textOf(event) : "";
    const fired = firingRules(state, event, text, bytes, lines);
    const planVerdicts = evaluatePlan(state, event);
    if (observe) {
      for (const rule of fired) recordOpportunity(state, tool, event.isError, rule);
      for (const v of planVerdicts) recordOpportunity(state, tool, event.isError, v.rule);
      if (cmd) {
        const verdict = validateBash(cmd);
        if (!verdict.ok) recordOpportunity(state, tool, event.isError, verdict.rule);
        if (typeof event.input?.timeout !== "number") recordOpportunity(state, tool, event.isError, "limit-command-time");
        if (enabledRules.has("use-edit-tools") && boundedBashWrite(cmd)) recordOpportunity(state, tool, event.isError, "use-edit-tools");
        if (enabledRules.has("backlog-guard") && !evaluateBacklogCommit(cmd, process.cwd()).ok) {
          recordOpportunity(state, tool, event.isError, "backlog-guard");
        }
      }
      return undefined;
    }
    if (silent) return undefined;
    const notes: string[] = [];
    if (fired.includes("plan-before-edit")) {
      notes.push("plan-before-edit: research first, then write a short plan naming the files, changes, check, defaults, and stop conditions; review the plan against the task; track each step in the todo list as you execute.");
    }
    if (fired.includes("edit-mismatch")) {
      const head = excerpt(event.input?.path);
      notes.push(head
        ? `edit-mismatch: re-read "${String(event.input.path)}" and match the current exact text:\n${head}`
        : "edit-mismatch: re-read the target file and match its current exact text before editing.");
    }
    if (fired.includes("missing-path")) {
      const near = nearEntries(event.input?.path);
      notes.push(near.length
        ? `missing-path: nearby entries: ${near.join(", ")}`
        : "missing-path: list the parent directory before reading.");
    }
    if (fired.includes("recover-truncated-write")) {
      const why = truncatedReason(event.input?.path);
      if (why) notes.push(`recover-truncated-write: ${basename(String(event.input.path))} looks incomplete (${why}). Read it back and finish the write.`);
    }
    if (state.guardBudgetWarned) {
      state.guardBudgetWarned = false;
      notes.push(`bash-style: style-refusal budget reached (${MAX_TOOL_REFUSALS}/session); style corrections paused. Safety denials and the owner gate still block.`);
    }
    if (cmd && !event.isError && enabledRules.has("use-edit-tools") && boundedBashWrite(cmd)) {
      notes.push("use-edit-tools: shell rewrote a source file. Use native edit/write tools so edit detection and checks stay accurate.");
    }
    for (const v of planVerdicts) notes.push(v.note);
    let result: ToolResultEventResult | undefined;
    if (controlVerdict.note && !silent && enabledRules.has("control-stall")) notes.push(controlVerdict.note);
    if (fired.includes("offload-large-output")) {
      const offloaded = offload(text, tool);
      if (offloaded) result = replaceText(event, offloaded);
    }
    if (fired.includes("shell-output-compact")) {
      result = replaceText(event, compact(text));
    }
    for (const note of notes) result = appendNote(result ?? event, note);
    return result;
  });

  if (enabledRules.has("plan-turn-nudge")) {
    pi.on("turn_end", async (event) => {
      const state = getState();
      const drift = planDrift(state);
      if (!drift) {
        state.planDriftStreak = 0;
        return undefined;
      }
      if (observe) {
        recordOpportunity(state, "turn_end", false, "plan-turn-nudge");
        return undefined;
      }
      if (silent) return undefined;
      state.planDriftStreak++;
      if (state.planDriftStreak < 2) return undefined;
      const key = `turn@${drift}@${state.lastPlanSeq}`;
      if (state.turnNudges >= MAX_PLAN_TURN_NUDGES || state.turnNudgeState.has(key)) return undefined;
      state.turnNudges++;
      state.turnNudgeState.add(key);
      return {
        entries: [...event.entries, {
          type: "custom_message" as const,
          customType: "rig-plan-nudge",
          content: "Rig plan nudge: your work has drifted from the tracked plan. Check the todo list now: revise the plan for new context, or mark completed steps, then execute the revised plan. Do not veer off the plan.",
          display: true,
        }],
        continue: true,
      };
    });
  }
  if (silent) return;
  if (enabledRules.has("control-event-log")) {
    pi.on("tool_execution_end", (event) => {
      if (typeof event.durationMs === "number" && typeof event.toolCallId === "string") {
        getControl(pi).recordToolDuration(event.toolName, event.toolCallId, event.durationMs, true);
      }
    });
    pi.on("turn_end", (event) => {
      const msg = event.message;
      if (!msg || msg.role !== "assistant") return;
      const asks: string[] = [];
      for (const item of msg.content ?? []) {
        if (item.type === "toolCall" && typeof item.name === "string") asks.push(item.name);
        else if (item.type === "text" && typeof item.text === "string") asks.push(item.text);
      }
      getControl(pi).recordTurnEnd({
        turnIndex: event.turnIndex,
        provider: msg.provider,
        model: msg.model,
        usage: msg.usage as UsageMeta | undefined,
        asks,
      }, true);
    });
  }


  pi.on("before_agent_start", (event) => {
    const state = getState();
    if (event.messageType === "user" && !observe) getControl(pi).ownerAnswer(enabledRules.has("control-event-log"));
    if (enabledRules.has("control-event-log")) {
      const customText = event.messageType === "custom" && typeof event.message?.content === "string"
        ? event.message.content
        : undefined;
      getControl(pi).recordModelInput({
        prompt: event.messageType === "user" ? event.prompt : customText,
        systemPrompt: event.systemPrompt,
      }, true);
    }
    if (event.messageType !== "user" || state.startInjected) return undefined;
    state.startInjected = true;
    return {
      message: {
        customType: "rig",
        content: "Rig active (Pi). For code changes: load routed playbooks from framework/playbooks/README.md. Sequence: research first, then write a short plan naming the files, changes, check, defaults, and stop conditions; review the plan before executing (self-check; use an independent plan reviewer when it touches a trust boundary, changes a public contract, or you ask); then execute and verify on the current revision. Track each step in the todo list as you go. When new context appears mid-run, check whether the plan still fits; revise the plan in the todo list before executing further work, and do not veer off the plan. Include the interface cone in review. Bounded finish holds apply. No workload caps. For Q&A or research, answer directly without looking for a project.",
        display: true,
      },
    };
  });

  pi.on("agent_before_settle", async (event) => {
    const state = getState();
    const hasFinishRule = ["verify-after-edit", "blocked-check-finish", "diff-hygiene", "plan-finish-hold"]
      .some((id) => enabledRules.has(id));
    if (!hasFinishRule) return undefined;

    const problems = enabledRules.has("diff-hygiene") ? await hygieneProblems(pi) : [];
    const planProblems = enabledRules.has("plan-finish-hold") ? planFinishProblems(state) : [];
    const unchecked = (enabledRules.has("verify-after-edit") || enabledRules.has("blocked-check-finish"))
      && state.lastEditSeq > state.lastCheckSeq;
    if (!unchecked && problems.length === 0 && planProblems.length === 0) return undefined;

    const key = problems.length ? `hygiene@${problems.join("|")}` : planProblems.length ? `plan@${unchecked ? `u${state.lastEditSeq}` : `c${state.lastCheckSeq}`}@${planProblems.join("|")}` : `unchecked@${state.lastEditSeq}`;
    if (state.finishRefusals >= MAX_FINISH_REFUSALS) return undefined;
    if (state.refusalsByState.has(key)) return undefined;

    const part = problems.length ? ` Working-tree issues: ${problems.join("; ")}.` : "";
    const blocked = state.blockedCheck
      ? ` Blocked command: ${redactLine(state.blockedCheck.command).slice(0, 200)} (${state.blockedCheck.error}). Fix the setup or name why it cannot run.`
      : "";
    const planPart = planProblems.length ? ` Plan: ${planProblems.join("; ")}. Reconcile the todo list with the work (revise the plan for new context, or mark completed steps) before finishing.` : "";
    const cause = unchecked ? "source changed after the last completed check" : problems.length ? "working-tree issues remain" : "plan progress is unmarked";
    const remedy = planProblems.length && !unchecked && problems.length === 0
      ? " Reconcile the todo list with the work before finishing."
      : " Run the most relevant check on the current revision, or state the exact blocker.";
    const note = `Hold finish: ${cause}.${remedy}${blocked}${part}${planPart}`;

    state.finishRefusals++;
    state.refusalsByState.add(key);
    return {
      entries: [...event.entries, {
        type: "custom_message" as const,
        customType: "rig-hold",
        content: note,
        display: true,
      }],
      continue: true,
    };
  });

  pi.registerCommand("rig-workflow", {
    description: "Show rig capabilities, mode, active rules, and finish-gate counters",
    handler: async (_args, ctx) => {
      const caps = Object.entries(CAPABILITIES).map(([k, v]) => `${k}=${v}`).join(" ");
      ctx.ui.notify(
        `mode=${mode} silent=${silent} rules=${enabledRules.size} omitted=${unsupportedRules.join(",") || "none"} finishRefusals=${getState().finishRefusals}/${MAX_FINISH_REFUSALS} toolRefusals=${getState().toolRefusals}/${MAX_TOOL_REFUSALS}\n${caps}`,
        "info",
      );
    },
  });
  pi.registerCommand("rig-task-code", {
    description: "Derive the next Backlog task code from task files and recent git subjects",
    handler: async (_args, ctx) => {
      try {
        const code = await deriveNextTaskCode(process.cwd(), async (args) => {
          const result = await pi.exec("git", args, { timeout: GIT_TIMEOUT_MS, maxBuffer: GIT_MAX_BUFFER });
          if (result.code !== 0) throw new Error(`git ${args[0]} failed: ${firstReason(result.stderr || result.stdout)}`);
          return result.stdout;
        });
        ctx.ui.notify(code, "info");
      } catch (error) {
        ctx.ui.notify(redactText(firstReason(String(error))), "error");
      }
    },
  });
}
