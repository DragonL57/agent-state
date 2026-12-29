import { execFileSync } from "node:child_process";
import { basename } from "node:path";
import { redactText } from "./redact.ts";

export const SYNTAX_TIMEOUT_MS = 2000;
export const SYNTAX_MAX_BYTES = 256 * 1024;
export const ROOT_SEARCH_RE = /^\s*(?:find|locate|rg)\s+\/(?!\s|;|&&|\|\||\||$)/;
const MAX_POLICY_DEPTH = 8;

const SHELL_INTERPRETERS = new Set(["sh", "bash", "dash", "zsh", "ksh"]);
const INTERPRETERS = new Set([...SHELL_INTERPRETERS, "python", "python3", "node", "perl", "ruby", "php"]);
const WRAPPERS = new Set(["sudo", "env", "command", "nice", "time", "nohup"]);
const SOURCE_EXT = /\.(?:ts|tsx|js|mjs|cjs|py|go|rs|json|md)$/;

type GuardResult = { ok: true } | { ok: false; rule: string; reason: string; safety: boolean };

interface Word { text: string }
interface Redirect { writesFile: boolean; target: Word | undefined }
interface Segment { words: Word[]; redirects: Redirect[]; operatorBefore: string | undefined; line: number }

export function firstReason(text: string): string {
  return redactText(text.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 2).join(" | ")).slice(0, 320);
}

export function shellcheckError(command: string): string | undefined {
  try {
    execFileSync("shellcheck", ["--severity=error", "--shell=bash", "-"], {
      input: command, timeout: SYNTAX_TIMEOUT_MS, maxBuffer: SYNTAX_MAX_BYTES, stdio: ["pipe", "ignore", "pipe"],
    });
    return undefined;
  } catch (error) {
    const err = error as { code?: string; signal?: string; stderr?: Buffer | string };
    if (err.code === "ENOENT") return "shellcheck is not installed. Install shellcheck or unset RIG_SHELLCHECK.";
    if (err.code === "ETIMEDOUT" || err.signal === "SIGTERM") return "shellcheck timed out. Shorten the command or raise the check timeout.";
    return firstReason(String(err.stderr ?? "")) || "shellcheck rejected the command. Fix the reported error and retry.";
  }
}

// note: token-based policy resolves literal quotes, wrappers, pipes, and heredocs.
// It does not resolve aliases, dynamic eval strings, or variable-built command names;
// swap in tree-sitter-bash if paired measurement shows residual false refusals.
function parseShell(command: string, baseLine = 0): Segment[] {
  const segments: Segment[] = [];
  let words: Word[] = [];
  let redirects: Redirect[] = [];
  let word = "";
  let quote = "";
  let escaped = false;
  let operator: string | undefined;
  let line = baseLine;

  const flushWord = () => { if (word) { words.push({ text: word }); word = ""; } };
  const endSegment = () => {
    flushWord();
    if (words.length || redirects.length) {
      segments.push({ words, redirects, operatorBefore: operator, line });
    }
    words = [];
    redirects = [];
    operator = undefined;
  };

  for (let i = 0; i < command.length; i++) {
    const ch = command[i];
    if (escaped) { word += ch; escaped = false; continue; }
    if (ch === "\\" && quote !== "'") { escaped = true; continue; }
    if (quote) {
      if (ch === quote) quote = ""; else word += ch;
      continue;
    }
    if (ch === "\n") { endSegment(); line++; continue; }
    if (ch === "'" || ch === '"') { quote = ch; continue; }
    if (ch === ">" || ch === "<") {
      flushWord();
      const pair = command.slice(i, i + 2);
      const op = pair === ">>" || pair === "<<" || pair === "<<-" || pair === ">|" || pair === ">&" ? pair : ch;
      const dup = op === ">&" && /^[0-9-]/.test(command.slice(i + 2).trimStart());
      const writesFile = ch === ">" && !dup;
      let target: Word | undefined;
      if (writesFile) {
        let j = i + op.length;
        while (j < command.length && /[ \t]/.test(command[j])) j++;
        let tword = "";
        let tquote = "";
        while (j < command.length && !/[\s;|&()<>]/.test(command[j])) {
          const c = command[j];
          if (!tquote && (c === "'" || c === '"')) { tquote = c; }
          else if (tquote) { if (c === tquote) tquote = ""; else tword += c; }
          else if (c === "\\") { tword += command[j + 1] ?? ""; j++; }
          else tword += c;
          j++;
        }
        if (tword) target = { text: tword };
      }
      redirects.push({ writesFile, target });
      i += op.length - 1;
      continue;
    }
    if (/[\s()]/.test(ch)) { flushWord(); continue; }
    if (/[;|&]/.test(ch)) {
      const two = command.slice(i, i + 2);
      const op = two === "&&" || two === "||" ? two : ch;
      i += op.length - 1;
      endSegment();
      operator = op;
      continue;
    }
    word += ch;
  }
  endSegment();
  return segments;
}

function extractHeredocs(command: string, baseLine = 0): Array<{ line: number; end: number; body: string }> {
  const lines = command.split("\n");
  const delimiterLines = new Map<string, number[]>();
  for (let k = 0; k < lines.length; k++) {
    const trimmed = lines[k].trim();
    if (!trimmed) continue;
    const at = delimiterLines.get(trimmed);
    if (at) at.push(k); else delimiterLines.set(trimmed, [k]);
  }
  const out: Array<{ line: number; end: number; body: string }> = [];
  let quote = "";
  let escaped = false;
  let line = baseLine;
  for (let i = 0; i < command.length - 1; i++) {
    const ch = command[i];
    if (ch === "\n") line++;
    if (escaped) { escaped = false; continue; }
    if (ch === "\\" && quote !== "'") { escaped = true; continue; }
    if (quote) { if (ch === quote) quote = ""; continue; }
    if (ch === "'" || ch === '"') { quote = ch; continue; }
    if (ch !== "<" || command[i + 1] !== "<") continue;
    let j = i + (command[i + 2] === "-" ? 3 : 2);
    while (j < command.length && /[ \t]/.test(command[j])) j++;
    let delim = "";
    let dquote = "";
    while (j < command.length && !/[\s;|&()]/.test(command[j])) {
      const c = command[j];
      if (!dquote && (c === "'" || c === '"')) { dquote = c; }
      else if (dquote) { if (c === dquote) dquote = ""; else delim += c; }
      else delim += c;
      j++;
    }
    if (!delim) continue;
    const ownerLine = line;
    const candidates = delimiterLines.get(delim);
    let end: number | undefined;
    if (candidates) {
      let lo = 0, hi = candidates.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (candidates[mid] > ownerLine) hi = mid; else lo = mid + 1;
      }
      end = candidates[lo];
    }
    if (end !== undefined && end > ownerLine + 1) out.push({ line: ownerLine, end, body: lines.slice(ownerLine + 1, end).join("\n") });
  }
  return out;
}

const FLAG_C = /^-[A-Za-z]*c[A-Za-z]*/;
const GROUPING = new Set(["{", "(", "(", ")", ";"]);

function commandName(seg: Segment): string | undefined {
  let i = 0;
  while (i < seg.words.length && (GROUPING.has(seg.words[i].text) || WRAPPERS.has(seg.words[i].text))) {
    i++;
    while (i < seg.words.length && seg.words[i].text.startsWith("-")) i++;
  }
  const w = seg.words[i];
  return w ? basename(w.text) : undefined;
}

function scriptFrom(words: Word[], c: number): string | undefined {
  const token = words[c]?.text ?? "";
  const attached = token === "-c" || token.endsWith("c") ? "" : token.slice(token.indexOf("c") + 1);
  const rest = words.slice(c + 1).map((w) => w.text).join(" ");
  const script = [attached, rest].filter(Boolean).join(" ").trim();
  return script || undefined;
}

function inlineScript(seg: Segment, i: number): string | undefined {
  const words = seg.words;
  if (words[i]?.text === "eval" || words[i]?.text === "." || words[i]?.text === "source") {
    return words.slice(i + 1).map((w) => w.text).join(" ") || undefined;
  }
  if (INTERPRETERS.has(basename(words[i]?.text ?? ""))) {
    const c = words.findIndex((w, k) => k > i && FLAG_C.test(w.text));
    return c >= 0 ? scriptFrom(words, c) : undefined;
  }
  if (words.some((w) => w.text === "-exec" || w.text === "-execdir")) {
    const c = words.findIndex((w, k) => FLAG_C.test(w.text) && k > 0 && SHELL_INTERPRETERS.has(basename(words[k - 1].text)));
    return c >= 0 ? scriptFrom(words, c) : undefined;
  }
  return undefined;
}

function readsStdinAsCode(seg: Segment): boolean {
  const name = commandName(seg);
  if (!INTERPRETERS.has(name ?? "")) return false;
  if (seg.words.some((w) => FLAG_C.test(w.text))) return true;
  return !seg.words.some((w) => !w.text.startsWith("-") && !GROUPING.has(w.text) && w.text !== name);
}

function destructiveReason(segments: Segment[]): string | undefined {
  for (let s = 0; s < segments.length; s++) {
    const seg = segments[s];
    const names = seg.words.map((w) => basename(w.text));
    if (names.includes("curl") || names.includes("wget")) {
      for (let k = s + 1; k < segments.length && segments[k].operatorBefore === "|"; k++) {
        const next = segments[k];
        const nextCmd = commandName(next);
        if (nextCmd && (SHELL_INTERPRETERS.has(nextCmd) || readsStdinAsCode(next))) {
          return "pipe remote content into an interpreter";
        }
      }
    }
    for (let i = 0; i < names.length; i++) {
      const w = names[i];
      if (w === "rm") {
        const flags: string[] = [];
        for (let j = i + 1; j < seg.words.length && seg.words[j].text.startsWith("-"); j++) flags.push(seg.words[j].text);
        if (flags.some((f) => (f.startsWith("--") ? f === "--recursive" : f.slice(1).includes("r") || f.slice(1).includes("R")))) {
          return "destructive recursive delete";
        }
      }
      if (w === "find" && seg.words.slice(i + 1).some((t) => t.text === "-delete" || t.text === "rm")) return "destructive find delete";
      if (w === "git") {
        let k = i + 1;
        while (k < seg.words.length && seg.words[k].text.startsWith("-")) {
          const flag = seg.words[k].text;
          if ((flag === "-C" || flag === "-c" || flag === "--git-dir" || flag === "--work-tree") && seg.words[k + 1]) k += 2;
          else k++;
        }
        const sub = seg.words[k]?.text;
        const rest = seg.words.slice(k + 1).map((t) => t.text);
        if (sub === "reset" && rest.includes("--hard")) return "destructive git reset --hard";
        if (sub === "clean" && rest.some((t) => /^-[A-Za-z]*f/.test(t) || t === "--force")) return "destructive git clean";
        if (sub === "push" && rest.some((t) => t === "--force" || /^-[A-Za-z]*f/.test(t))) return "force push";
        if ((sub === "checkout" && rest[0] === "--") || sub === "restore") return "destructive git discard";
      }
      if (w === "dd" && seg.words.some((t) => t.text.startsWith("if="))) return "raw disk write (dd)";
      if (w === "chmod" || w === "chown") {
        if (seg.words.slice(i + 1).some((t) => t.text.startsWith("-") && (t.text.includes("R") || t.text === "--recursive"))) return `recursive ${w}`;
      }
    }
  }
  return undefined;
}

function stripHeredocs(command: string, heredocs: Array<{ line: number; end: number; body: string }>): string {
  const lines = command.split("\n");
  const drop = new Set<number>();
  for (const h of heredocs) for (let k = h.line + 1; k < h.end; k++) drop.add(k);
  return lines.filter((_, k) => !drop.has(k)).join("\n");
}

function policyReason(command: string, baseLine = 0, depth = 0): string | undefined {
  if (depth > MAX_POLICY_DEPTH) return "Blocked (nested shell or heredoc depth exceeds 8). Split the command into smaller steps.";
  const heredocs = extractHeredocs(command, baseLine);
  const segments = parseShell(stripHeredocs(command, heredocs), baseLine);
  for (let i = 0; i < segments.length; i++) {
    for (let w = 0; w < segments[i].words.length; w++) {
      const script = inlineScript(segments[i], w);
      if (!script) continue;
      const nested = policyReason(script, 0, depth + 1);
      if (nested) return nested;
    }
  }
  const destructive = destructiveReason(segments);
  if (destructive) return `Blocked (${destructive}). Owner gate: ask the owner to run this command, or use a reversible alternative.`;
  if (segments.some((seg) => seg.words.some((w) => /^(?:find|locate|ls|rg|grep)$/.test(basename(w.text))) && seg.words.some((w) => w.text === "/"))) {
    return "Owner gate: broad filesystem-root traversal is blocked. Scope the path to the working checkout or a named directory.";
  }
  const segmentsByLine = new Map<number, typeof segments>();
  let interpreterPipe = false;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const at = segmentsByLine.get(seg.line);
    if (at) at.push(seg); else segmentsByLine.set(seg.line, [seg]);
    if (SHELL_INTERPRETERS.has(commandName(seg) ?? "")
        && (seg.operatorBefore === "|" || segments[i - 1]?.operatorBefore === "|")) interpreterPipe = true;
  }
  for (const h of heredocs) {
    const onLine = segmentsByLine.get(h.line);
    if (!onLine) continue;
    const piped = interpreterPipe || onLine.some((seg) => SHELL_INTERPRETERS.has(commandName(seg) ?? ""));
    if (piped) {
      const nested = policyReason(h.body, h.line + 1, depth + 1);
      if (nested) return nested;
    }
  }
  return undefined;
}

export function shellSourceWrite(command: string): boolean {
  return parseShell(stripHeredocs(command, extractHeredocs(command))).some((seg) => {
    if (seg.redirects.some((r) => r.writesFile && r.target && SOURCE_EXT.test(r.target.text))) return true;
    const words = seg.words.map((w) => w.text);
    const name = commandName(seg);
    if (name === "sed" && words.some((f) => f === "-i" || f.startsWith("-i"))) {
      return words.some((w) => SOURCE_EXT.test(w));
    }
    if (name === "tee") return words.slice(1).some((w) => SOURCE_EXT.test(w));
    if (name === "python" || name === "python3") {
      const c = words.findIndex((w) => w === "-c");
      if (c >= 0 && /open\s*\([^)]*["'][wax+]/.test(words[c + 1] ?? "")) {
        return (words[c + 1] ?? "").includes("src/") || SOURCE_EXT.test(words[c + 1] ?? "");
      }
    }
    return false;
  });
}

function syntaxFailure(command: string): string | undefined {
  try {
    execFileSync("bash", ["-n"], { input: command, timeout: SYNTAX_TIMEOUT_MS, maxBuffer: SYNTAX_MAX_BYTES, stdio: ["pipe", "ignore", "pipe"] });
    return undefined;
  } catch (error) {
    const err = error as { code?: string; signal?: string; stderr?: Buffer | string; message?: string };
    const detail = err.stderr ? firstReason(String(err.stderr))
      : err.code === "ETIMEDOUT" || err.signal === "SIGTERM" ? "syntax check timed out"
      : firstReason(err.message ?? "bash -n failed");
    return detail || "bash -n failed";
  }
}

export function validateBash(command: string): GuardResult {
  const meaningful = command.split("\n").filter((line) => line.trim() && !line.trim().startsWith("#"));
  if (meaningful.length === 0) {
    return { ok: false, safety: false, rule: "bash-empty", reason: "Empty or comment-only bash command. Say what you want to run, or skip the tool call." };
  }
  if (Buffer.byteLength(command, "utf8") > SYNTAX_MAX_BYTES) {
    return { ok: false, safety: true, rule: "bash-too-large", reason: "Bash command exceeds 256 KiB. Split it into smaller steps or write a script with the write tool." };
  }
  const syntax = syntaxFailure(command);
  if (syntax) {
    return { ok: false, safety: false, rule: "bash-syntax", reason: `bash -n rejected the command before execution: ${syntax}. Fix the quotes, pipes, or braces and retry.` };
  }
  if (/^\s*cd\s+\S+\s*;/.test(command)) {
    return { ok: false, safety: false, rule: "bash-cd-semicolon", reason: "Use 'cd <dir> && <cmd>' or an absolute path; a leading 'cd dir;' does not persist between calls." };
  }
  const reason = policyReason(command);
  if (reason) {
    const isRoot = reason.includes("filesystem-root");
    return { ok: false, safety: true, rule: isRoot ? "block-root-traversal" : "bash-destructive", reason };
  }
  return { ok: true };
}
