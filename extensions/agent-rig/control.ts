import { createHash, randomUUID } from "node:crypto";
import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync, rmdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { shellSourceWrite } from "./guard.ts";
import { redactText } from "./redact.ts";

export type ControlState = "resume" | "plan" | "build" | "review" | "verify" | "handoff" | "wait";

/** Sole code form of the state table in framework/workflow.md -> "Control the loop". */
export const TRANSITIONS: Readonly<Record<ControlState, readonly ControlState[]>> = {
  resume: ["plan", "wait"],
  plan: ["build", "wait"],
  build: ["verify", "plan", "wait"],
  review: ["build", "verify", "wait"],
  verify: ["review", "plan", "handoff", "wait"],
  handoff: [],
  wait: ["resume"],
};

export const EDIT_TOOLS = new Set(["write", "edit", "replace", "replace_match", "insert", "copy", "move"]);
export const READ_TOOLS = new Set(["read", "grep", "find", "ls", "todo", "web_search"]);
export const CHECK_RE = /\b(test|tests|pytest|jest|vitest|mocha|go test|cargo test|mix test|rake|gradle|mvn|tsc|mypy|ruff|eslint|lint|typecheck|check|build|compile)\b/i;

export const STALL_SIGNAL = 3;
export const MAX_REPLANS = 2;

const IRREVERSIBLE_RE = /\b(?:git\s+push|gh\s+pr\s+(?:create|merge|edit|close)|npm\s+publish|pnpm\s+publish|yarn\s+publish|docker\s+push|git\s+(?:tag\s+-[fd]|branch\s+-[Dd])|curl\s+.*(?:-X\s*(?:POST|PUT|PATCH|DELETE)|-d\b|--data\b)|\bscp\b|rsync\s+.*--delete)\b/i;
const BENIGN_QUOTED_RE = /^\s*(?:echo|printf|grep|cat|sed|head|tail|rg)\b/i;
const PURE_READ_BASH_RE = /^(?:npm\s+(?:test|ci|run\s+(?:test|check|lint|typecheck|build))|pnpm\s+(?:test|ci)|yarn\s+(?:test|check)|pytest(?:\s|$)|(?:npx\s+)?(?:jest|vitest|mocha|tsc|mypy|ruff|eslint)(?:\s|$)|go\s+test|cargo\s+test|mix\s+test|rake(?:\s|$)|gradle(?:\s|$)|mvn(?:\s|$)|node\s+--experimental-strip-types\s+\S*check\.mjs|node\s+tools\/sync-host\.mjs\s+--check|git\s+(?:status|diff|log|show|blame|branch)(?:\s|$)|(?:ls|cat|grep|rg|find|head|tail)(?:\s|$))/i;
const SHELL_WRITE_RE = /(?:\b(?:sed\s+-i|tee|touch|chmod|chown|cp|mv|mkdir)\b|>>?\s*[^\s|;&]+)/;
const VERIFY_MUTATION_RE = /(?:^|[|;&])\s*(?:cp|mv|mkdir|touch|chmod|chown|tee|sed|perl|python|python3|bash|sh|source|dd)\b|>>?\s*[^\s|;&]+/;
const FAIL_COUNT_RE = /(\d+)\s+(?:failed|failing|failures?|errors?)|(?:failed|failing|errors?)\s*[:=]?\s*(\d+)/i;
const MAX_DETAIL_CHARS = 1200;
const MAX_ASK_ITEMS = 12;
const MAX_ASK_TEXT = 200;

export interface UsageMeta {
  input?: number;
  output?: number;
  cacheRead?: number;
  cacheWrite?: number;
  totalTokens?: number;
  cost?: { total?: number; totalFromProvider?: boolean };
}

export interface EventMeta {
  durationMs?: number;
  usage?: UsageMeta;
}

export interface RunInput {
  prompt?: string;
  systemPrompt?: string;
  turnIndex?: number;
  ts?: number;
}

export interface TurnOutput {
  turnIndex?: number;
  durationMs?: number;
  provider?: string;
  model?: string;
  usage?: UsageMeta;
  asks?: string[];
}
function numeric(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

/** Keep only known numeric usage fields, so host extensions cannot inject arbitrary strings. */
function normalizeUsage(usage?: UsageMeta): UsageMeta | undefined {
  if (!usage || typeof usage !== "object") return undefined;
  const cost = usage.cost && typeof usage.cost === "object" ? {
    ...(numeric(usage.cost.total) !== undefined ? { total: numeric(usage.cost.total) } : {}),
    ...(typeof usage.cost.totalFromProvider === "boolean" ? { totalFromProvider: usage.cost.totalFromProvider } : {}),
  } : undefined;
  const out: UsageMeta = {};
  for (const key of ["input", "output", "cacheRead", "cacheWrite", "totalTokens"] as const) {
    const n = numeric(usage[key]);
    if (n !== undefined) out[key] = n;
  }
  if (cost && Object.keys(cost).length) out.cost = cost;
  return Object.keys(out).length ? out : undefined;
}

export type ToolTier = "read" | "reversible" | "irreversible";

function commandForTier(command: string): string {
  return BENIGN_QUOTED_RE.test(command) ? unquoted(command) : command;
}

export function toolTier(tool: string, input?: unknown): ToolTier {
  const command = typeof (input as { command?: unknown } | undefined)?.command === "string"
    ? (input as { command: string }).command
    : undefined;
  if (tool === "bash") {
    if (command && IRREVERSIBLE_RE.test(commandForTier(command))) return "irreversible";
    if (command && (shellSourceWrite(command) || SHELL_WRITE_RE.test(command))) return "reversible";
    if (command && !command.includes("\n") && !/[|;&<>`]|\$\(/.test(command.replace(/\d?>&\d/g, "")) && PURE_READ_BASH_RE.test(command)) return "read";
    return "reversible";
  }
  if (EDIT_TOOLS.has(tool)) return "reversible";
  return "read";
}

export function canTransition(from: ControlState, to: ControlState): boolean {
  return from === to || TRANSITIONS[from].includes(to);
}

export interface ControlOptions {
  stateDir: string;
  workerId?: string;
  now?: () => number;
  leaseMs?: number;
}

export interface ControlVerdict {
  block?: string;
  note?: string;
}

interface LeaseRecord {
  workerId: string;
  pid: number;
  expiresAt: number;
  jobKey: string;
}

interface Snapshot {
  state: ControlState;
  lastCheckSignature?: string;
  sameCheckStreak: number;
  editsSinceCheck: number;
  replans: number;
  lastStallKey?: string;
  waitRaised: boolean;
}

export class ControlLoop {
  readonly stateDir: string;
  readonly workerId: string;
  readonly logPath: string;
  readonly leasePath: string;
  state: ControlState = "plan";
  seq = 0;
  eventCount = 0;
  replans = 0;
  private readonly now: () => number;
  private readonly leaseMs: number;
  private readonly jobKey: string;
  private lastCheckSignature?: string;
  private sameCheckStreak = 0;
  private editsSinceCheck = 0;
  private lastStallKey?: string;
  private waitRaised = false;
  private turnStartedAt?: number;

  constructor(options: ControlOptions) {
    this.stateDir = options.stateDir;
    this.workerId = options.workerId ?? randomUUID();
    this.now = options.now ?? Date.now;
    this.leaseMs = options.leaseMs ?? 5 * 60 * 1000;
    this.jobKey = process.cwd();
    mkdirSync(this.stateDir, { recursive: true });
    this.logPath = join(this.stateDir, "events.jsonl");
    this.leasePath = join(this.stateDir, "lease.json");
    this.restoreFromLog();
    this.acquireLease();
  }

  /** Scans backward for the last complete JSON line so a torn tail never resets seq or resume state. */
  private lastValidLine(): { seq?: number; snapshot?: Partial<Snapshot> } | undefined {
    if (!existsSync(this.logPath)) return undefined;
    const lines = readFileSync(this.logPath, "utf8").split("\n");
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i].trim();
      if (!line) continue;
      try {
        return JSON.parse(line) as { seq?: number; snapshot?: Partial<Snapshot> };
      } catch {
        // Ignore a truncated tail line; never rewrite or drop earlier lines.
      }
    }
    return undefined;
  }

  /** Re-sync monotonic sequence and event count from the append-only log. Never restores live state. */
  private syncSeqFromLog(): void {
    if (!existsSync(this.logPath)) return;
    this.eventCount = readFileSync(this.logPath, "utf8").split("\n").filter((l) => l.trim()).length;
    const last = this.lastValidLine();
    if (typeof last?.seq === "number") this.seq = Math.max(this.seq, last.seq);
  }

  private restoreFromLog(): void {
    this.syncSeqFromLog();
    if (process.env.RIG_RESUME !== "1") return;
    const s = this.lastValidLine()?.snapshot;
    if (!s) return;
    if (s.state) this.state = s.state;
    if (s.lastCheckSignature !== undefined) this.lastCheckSignature = s.lastCheckSignature;
    if (typeof s.sameCheckStreak === "number") this.sameCheckStreak = s.sameCheckStreak;
    if (typeof s.editsSinceCheck === "number") this.editsSinceCheck = s.editsSinceCheck;
    if (typeof s.replans === "number") this.replans = s.replans;
    if (s.lastStallKey !== undefined) this.lastStallKey = s.lastStallKey;
    if (typeof s.waitRaised === "boolean") this.waitRaised = s.waitRaised;
  }

  private snapshot(): Snapshot {
    return {
      state: this.state,
      lastCheckSignature: this.lastCheckSignature,
      sameCheckStreak: this.sameCheckStreak,
      editsSinceCheck: this.editsSinceCheck,
      replans: this.replans,
      lastStallKey: this.lastStallKey,
      waitRaised: this.waitRaised,
    };
  }

  private appendEvent(event: string, tool: string, isError: boolean, bytes: number, detail: string, extra: Record<string, unknown> = {}): void {
    this.withLeaseLock(() => {
      this.syncSeqFromLog();
      this.seq++;
      this.eventCount++;
      if (existsSync(this.logPath)) chmodSync(this.logPath, 0o600);
      const existing = existsSync(this.logPath) ? readFileSync(this.logPath, "utf8") : "";
      const prefix = existing && !existing.endsWith("\n") ? "\n" : "";
      const line = JSON.stringify({
        seq: this.seq,
        event,
        workerId: this.workerId,
        state: this.state,
        tool,
        isError,
        bytes,
        detail: redactText(detail).slice(0, MAX_DETAIL_CHARS),
        ...extra,
        snapshot: this.snapshot(),
      });
      appendFileSync(this.logPath, prefix + line + "\n", { mode: 0o600 });
    }, () => { throw new Error("[rig] control-event-log: lease lock busy; event not written"); });
  }

  private readLease(): LeaseRecord | undefined {
    try {
      if (!existsSync(this.leasePath)) return undefined;
      const parsed = JSON.parse(readFileSync(this.leasePath, "utf8")) as Partial<LeaseRecord>;
      if (typeof parsed.workerId !== "string" || typeof parsed.expiresAt !== "number" || typeof parsed.pid !== "number") return undefined;
      return { workerId: parsed.workerId, pid: parsed.pid, expiresAt: parsed.expiresAt, jobKey: String(parsed.jobKey ?? "") };
    } catch {
      return undefined;
    }
  }

  private isForeignLiveLease(lease: LeaseRecord | undefined): boolean {
    return Boolean(lease && lease.pid !== process.pid && lease.expiresAt > this.now() && lease.jobKey === this.jobKey);
  }

  /** Atomic directory lock so two live workers cannot both acquire or renew one lease. */
  private withLeaseLock<T>(fn: () => T, onLocked: () => T): T {
    const lock = join(this.stateDir, "lease.lock");
    try {
      mkdirSync(lock);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") return onLocked();
      throw error;
    }
    try {
      return fn();
    } finally {
      rmdirSync(lock);
    }
  }

  private writeLeaseUnlocked(): void {
    writeFileSync(this.leasePath, JSON.stringify({
      workerId: this.workerId,
      pid: process.pid,
      expiresAt: this.now() + this.leaseMs,
      jobKey: this.jobKey,
    }), "utf8");
  }

  leaseConflict(): boolean {
    return this.withLeaseLock(() => this.isForeignLiveLease(this.readLease()), () => true);
  }

  acquireLease(): boolean {
    return this.withLeaseLock(() => {
      if (this.isForeignLiveLease(this.readLease())) return false;
      this.writeLeaseUnlocked();
      return true;
    }, () => false);
  }

  renewLease(): void {
    this.withLeaseLock(() => {
      if (!this.isForeignLiveLease(this.readLease())) this.writeLeaseUnlocked();
    }, () => undefined);
  }

  private transition(to: ControlState): boolean {
    if (this.state === to) return true;
    if (!canTransition(this.state, to)) return false;
    this.state = to;
    return true;
  }

  /** Called on tool_call before side effects; enforces state-scoped tool permissions. */
  checkCall(tool: string, input?: unknown): ControlVerdict {
    this.renewLease();
    const tier = toolTier(tool, input);
    const command = typeof (input as { command?: unknown } | undefined)?.command === "string"
      ? (input as { command: string }).command
      : undefined;
    if (this.leaseConflict() && (tier === "irreversible" || (tool === "bash" && tier !== "read"))) {
      return { block: "[rig] control-guard: another worker holds the job lease; wait or take over after it expires." };
    }
    if (this.state === "wait" && (tier !== "read" || tool === "bash")) {
      return { block: "[rig] control-guard: waiting for a person; only read-only tools and the task tracker are allowed." };
    }
    if (this.state === "verify" && tool === "bash" && command && (shellSourceWrite(command) || VERIFY_MUTATION_RE.test(command))) {
      return { block: "[rig] control-guard: no editor while checking; return to plan or finish verification before changing files." };
    }
    let intended: ControlState | undefined;
    if (tool === "todo") intended = "plan";
    else if (EDIT_TOOLS.has(tool) || (command && shellSourceWrite(command))) intended = "build";
    else if (command && CHECK_RE.test(command) && tier === "read" && canTransition(this.state, "verify")) intended = "verify";
    else if (tier === "irreversible" && (this.state === "build" || this.state === "review")) intended = "handoff";

    if (intended && !canTransition(this.state, intended)) {
      const reason = intended === "handoff"
        ? `[rig] control-guard: no arrow from ${this.state} to handoff; pass a check first.`
        : `[rig] control-guard: no arrow from ${this.state} to ${intended}; return to plan or finish the current state.`;
      return { block: reason };
    }
    if (intended && intended !== "handoff") this.state = intended;
    return {};
  }

  /** Called on tool_result; appends one immutable event line and detects check-signature stalls. */
  recordResult(tool: string, input?: unknown, text = "", isError = false, log = true, meta: EventMeta = {}): ControlVerdict {
    const command = typeof (input as { command?: unknown } | undefined)?.command === "string"
      ? (input as { command: string }).command
      : undefined;
    const detail = command
      ?? (typeof (input as { path?: unknown } | undefined)?.path === "string" ? (input as { path: string }).path : "");
    if (log) this.appendEvent("tool_result", tool, isError, Buffer.byteLength(text, "utf8"), detail, { durationMs: numeric(meta.durationMs), usage: normalizeUsage(meta.usage) });
    else {
      this.seq++;
      this.eventCount++;
    }
    this.renewLease();

    let verdict: ControlVerdict = {};
    if (tool === "todo" && !isError) this.transition("plan");
    else if ((EDIT_TOOLS.has(tool) && !isError) || (command && !isError && shellSourceWrite(command))) {
      this.editsSinceCheck++;
      this.transition("build");
    } else if (command && CHECK_RE.test(command)) {
      const signature = isError ? failingCount(text) : undefined;
      if (signature !== undefined && this.editsSinceCheck > 0 && this.lastCheckSignature === signature) {
        this.sameCheckStreak++;
      } else {
        this.sameCheckStreak = signature !== undefined ? 1 : 0;
      }
      if (signature !== undefined) {
        this.editsSinceCheck = 0;
        this.lastCheckSignature = signature;
      }
      if (isError) {
        this.transition("build");
        if (this.sameCheckStreak >= STALL_SIGNAL) {
          const key = `stall@${signature}@${this.replans}`;
          if (this.lastStallKey !== key) {
            this.lastStallKey = key;
            this.replans++;
            this.sameCheckStreak = 0;
            if (this.replans >= MAX_REPLANS) {
              this.transition("wait");
              this.waitRaised = true;
              verdict.note = "[rig] control-wait: two honest attempts stalled at the same failing count. Stop and ask the owner what you tried, what you saw, and what you need; do not report success.";
            } else {
              this.transition("plan");
              verdict.note = "[rig] control-replan: the same failing count repeated across checks with intervening work. Return to Plan with what you tried and what you saw, and rewrite only what is left.";
            }
          }
        }
      } else {
        this.transition("verify");
      }
    }
    return verdict;
  }

  /** Records what the model saw as fail-closed metadata: lengths and a hash, never prompt text. */
  recordModelInput(input: RunInput, log = true): void {
    this.turnStartedAt = input.ts ?? Date.now();
    if (!log) return;
    const prompt = typeof input.prompt === "string" ? input.prompt : "";
    const systemPrompt = typeof input.systemPrompt === "string" ? input.systemPrompt : "";
    const promptHash = prompt ? createHash("sha256").update(prompt).digest("hex").slice(0, 16) : undefined;
    this.appendEvent("model_input", "user", false, Buffer.byteLength(prompt) + Buffer.byteLength(systemPrompt), "", {
      turnIndex: input.turnIndex,
      promptChars: prompt.length,
      systemPromptChars: systemPrompt.length,
      promptHash,
    });
  }

  /** Records what the model asked for, its duration, and provider usage/cost when available. */
  recordTurnEnd(output: TurnOutput, log = true): void {
    if (!log) return;
    const durationMs = output.durationMs ?? (this.turnStartedAt ? Date.now() - this.turnStartedAt : undefined);
    const asks = (output.asks ?? []).slice(0, MAX_ASK_ITEMS).map((s) => redactText(s).slice(0, MAX_ASK_TEXT));
    this.appendEvent("model_output", "assistant", false, 0, "", {
      turnIndex: output.turnIndex,
      durationMs,
      provider: output.provider,
      model: output.model,
      usage: normalizeUsage(output.usage),
      asks,
    });
  }

  /** Pi emits tool_execution_end after tool_result, so tool timing is its own immutable line. */
  recordToolDuration(tool: string, toolCallId: string, durationMs: number, log = true): void {
    if (!log) return;
    this.appendEvent("tool_duration", tool, false, 0, "", { toolCallId, durationMs });
  }

  /** Called on every user turn; resumes from Wait and renews the lease. */
  ownerAnswer(log = true): void {
    if (this.state === "wait") {
      this.transition("resume");
      this.state = "plan";
      this.lastStallKey = undefined;
      this.waitRaised = false;
      this.replans = 0;
      if (log) this.appendEvent("owner_approval", "user", false, 0, "");
    }
    this.acquireLease();
  }

  status(): { state: ControlState; eventCount: number; logPath: string; leaseHolder: string; replans: number; waiting: boolean } {
    const lease = this.readLease();
    return {
      state: this.state,
      eventCount: this.eventCount,
      logPath: this.logPath,
      leaseHolder: lease?.workerId ?? "none",
      replans: this.replans,
      waiting: this.waitRaised,
    };
  }
}

function failingCount(text: string): string | undefined {
  const match = text.match(FAIL_COUNT_RE);
  if (!match) return undefined;
  return match[1] ?? match[2];
}

function unquoted(command: string): string {
  return command.replace(/"(?:\\.|[^"\\])*"|'(?:[^']*)'/g, " ");
}
