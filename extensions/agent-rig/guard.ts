import { execFileSync } from "node:child_process";
import { basename } from "node:path";
import { redactText } from "./redact.ts";

export const SYNTAX_TIMEOUT_MS = 2000;
export const SYNTAX_MAX_BYTES = 256 * 1024;
export const ROOT_SEARCH_RE = /^\s*(?:find|locate|rg)\s+\/(?!\s|;|&&|\|\||\||$)/;
const MAX_POLICY_DEPTH = 8;

const SHELL_INTERPRETERS = new Set(["sh", "bash", "dash", "zsh", "ksh"]);
const INTERPRETERS = new Set([...SHELL_INTERPRETERS, "python", "python3", "node", "perl", "ruby", "php"]);
const WRAPPERS = new Set(["sudo", "env", "command", "nice", "time", "nohup", "exec", "builtin"]);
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

const GIT_GLOBAL_VALUE_FLAGS = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace", "--super-prefix", "--config-env"]);
const GIT_REPO_FLAGS = new Set(["-C", "--git-dir", "--work-tree"]);
const WRAPPER_VALUE_FLAGS = new Set(["-u", "--unset", "-S", "--split-string", "-C", "--chdir", "-D", "-g", "-n", "--group", "--nice", "--priority", "-t", "-T", "-p", "-h", "-r", "--command-timeout", "--prompt", "--host", "--role"]);
const ENV_ASSIGN = /^[A-Za-z_][A-Za-z0-9_]*=/;
const DYNAMIC_RE = /\$\(|\$\{|`|<\(/;
const GIT_WORD_RE = /\bgit\b|\bcommit\b/;
const SHELL_FUNC_RE = /^\s*(?:function\s+[A-Za-z_][A-Za-z0-9_]*|[A-Za-z_][A-Za-z0-9_]*\s*\(\s*\))\s*\{/m;

export function commitSubjects(command: string): { subjects: string[]; blocked?: string } {
  // note: heredoc bodies are scanned as data, so embedded flags cannot forge commit subjects.
  if (SHELL_FUNC_RE.test(command) && GIT_WORD_RE.test(command)) {
    return { subjects: [], blocked: "Shell function definition involving git is not resolved." };
  }
  const heredocs = extractHeredocs(command);
  const dynamic = DYNAMIC_RE.test(command) || heredocs.some((h) => GIT_WORD_RE.test(h.body));
  const segments = parseShell(stripHeredocs(command, heredocs), 0);
  const subjects: string[] = [];
  for (let s = 0; s < segments.length; s++) {
    const seg = segments[s];
    const words = seg.words;
    if (words.some((w) => /^-S\S/.test(w.text) || w.text === "-S" || w.text.startsWith("--split-string"))) {
      return { subjects: [], blocked: "env split-string wraps a command string and is not resolved." };
    }
    let i = 0;
    while (i < words.length && (GROUPING.has(words[i].text) || WRAPPERS.has(words[i].text) || ENV_ASSIGN.test(words[i].text))) {
      i++;
      while (i < words.length && words[i].text.startsWith("-")) {
        const flag = words[i].text;
        if (WRAPPER_VALUE_FLAGS.has(flag)) {
          if (flag === "-S") return { subjects: [], blocked: "env -S wraps a command string and is not resolved." };
          i += 2;
        } else i++;
      }
    }
    const name = basename(words[i]?.text ?? "");
    const rest = words.slice(i + 1).map((w) => w.text);
    if (name === "git") {
      let k = 0;
      while (k < rest.length && rest[k].startsWith("-")) {
        const flag = rest[k];
        if (GIT_GLOBAL_VALUE_FLAGS.has(flag) || /^--(?:git-dir|work-tree)=/.test(flag)) {
          if (GIT_REPO_FLAGS.has(flag) || /^--(?:git-dir|work-tree)=/.test(flag)) {
            return { subjects: [], blocked: `git ${flag} targets a repository outside the current checkout.` };
          }
          k += flag.includes("=") ? 1 : 2;
        } else k++;
      }
      if (rest.some((w) => /^--config-env=.*alias\./i.test(w))) {
        return { subjects: [], blocked: "git alias override is not resolved." };
      }
      for (let j = 0; j < rest.length - 1; j++) {
        if ((rest[j] === "-c" || rest[j] === "--config-env") && /^alias\./i.test(rest[j + 1])) {
          return { subjects: [], blocked: "git alias override is not resolved." };
        }
      }
      if (words.some((w) => /^GIT_CONFIG_/i.test(w.text) && /alias\./i.test(w.text))) {
        return { subjects: [], blocked: "git alias environment override is not resolved." };
      }
      if (rest[k] !== "commit") continue;
      const args = rest.slice(k + 1);
      if (dynamic || args.some((w) => DYNAMIC_RE.test(w))) {
        return { subjects: [], blocked: "Dynamic shell syntax around git commit is not resolved." };
      }
      if (args.some((w) => w.startsWith("-F") || w === "--file" || w.startsWith("--file="))) {
        return { subjects: [], blocked: "git commit message from a file or stdin is not resolved." };
      }
      let found = 0;
      for (let j = 0; j < args.length; j++) {
        const arg = args[j];
        if (arg.startsWith("--message=")) {
          const value = arg.slice("--message=".length);
          if (!value) return { subjects: [], blocked: "Empty git commit subject is not resolved." };
          subjects.push(value);
          found++;
        } else if (arg === "-m" || arg === "--message") {
          const value = args[j + 1];
          if (!value) return { subjects: [], blocked: "Missing git commit subject is not resolved." };
          subjects.push(value);
          found++;
          j++;
        } else if (/^-m[^-]/.test(arg)) {
          subjects.push(arg.slice(2));
          found++;
        }
      }
      if (found === 0) return { subjects: [], blocked: "git commit without a literal -m subject is not resolved." };
      continue;
    }
    const nearby = [name, ...rest, ...(segments[s - 1]?.words.map((w) => w.text) ?? [])].join(" ");
    const inline = words.some((w, k) => inlineScript(seg, k));
    if (GIT_WORD_RE.test(nearby) && (inline || dynamic || SHELL_INTERPRETERS.has(name) || WRAPPERS.has(name) || WRAPPERS.has(words[0]?.text ?? "") || name === "xargs" || name === "alias")) {
      return { subjects: [], blocked: `${name || "shell"} wrapping git is not resolved.` };
    }
  }
  if (heredocs.some((h) => GIT_WORD_RE.test(h.body))) {
    return { subjects: [], blocked: "Heredoc containing git is not resolved." };
  }
  return { subjects };
}


export function writesBacklogConfig(command: string): boolean {
  // note: broad segment and heredoc-body match closes glob, split-string, wrapper-flag, and find -delete bypasses.
  const heredocs = extractHeredocs(command);
  if (heredocs.some((h) => /backlog\b/i.test(h.body) && /config/i.test(h.body))) return true;
  const segments = parseShell(stripHeredocs(command, heredocs));
  return segments.some((seg) => {
    const joined = seg.words.map((w) => w.text).join(" ");
    if (/backlog\b/i.test(joined) && /config/i.test(joined)) return true;
    if (seg.redirects.some((r) => r.writesFile && /backlog\b/i.test(r.target?.text ?? "") && /config/i.test(r.target?.text ?? ""))) return true;
    return seg.words.some((w, k) => {
      const script = inlineScript(seg, k);
      return script !== undefined && /backlog\b/i.test(script) && /config/i.test(script);
    });
  });
}

export const COMPLEX_MAX_LINES = 10;
export const COMPLEX_MAX_BYTES = 4096;
export const COMPLEX_MAX_SEGMENTS = 8;
export const COMPLEX_MAX_OPERATORS = 8;
export const COMPLEX_MAX_HEREDOC_LINES = 6;
const LOOP_OR_FUNCTION = new Set(["for", "while", "until", "case", "select", "function"]);
const CONTROL_WORDS = new Set(["if", "then", "elif", "else", "fi", ...LOOP_OR_FUNCTION, "do", "done", "esac"]);

function meaningfulLines(text: string): number {
  return text.split(/\r?\n/).filter((line) => line.trim() && !line.trim().startsWith("#")).length;
}

function chainOperators(text: string): number {
  let count = 0;
  let quote = "";
  let escaped = false;
  let lineStart = true;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\n") { lineStart = true; escaped = false; quote = ""; continue; }
    if (escaped) { escaped = false; lineStart = false; continue; }
    if (quote) { if (ch === quote) quote = ""; continue; }
    if (ch === "#" && lineStart) { while (i < text.length && text[i] !== "\n") i++; continue; }
    lineStart = false;
    if (ch === "\\") { escaped = true; continue; }
    if (ch === "'" || ch === '"') { quote = ch; continue; }
    if (ch === ";") { count++; continue; }
    if (ch === "&") {
      if (text[i - 1] === ">" || text[i - 1] === "<" || text[i + 1] === ">") continue;
      count++;
      if (text[i + 1] === "&" || text[i + 1] === "|") i++;
      continue;
    }
    if (ch === "|") {
      count++;
      if (text[i + 1] === "|" || text[i + 1] === "&") i++;
    }
  }
  return count;
}

function leadingWord(seg: Segment): string | undefined {
  let i = 0;
  while (i < seg.words.length && (GROUPING.has(seg.words[i].text) || WRAPPERS.has(seg.words[i].text))) {
    i++;
    while (i < seg.words.length && seg.words[i].text.startsWith("-")) i++;
  }
  return seg.words[i]?.text;
}

function commandIndex(seg: Segment): number {
  let i = 0;
  while (i < seg.words.length && (GROUPING.has(seg.words[i].text) || WRAPPERS.has(seg.words[i].text))) {
    i++;
    while (i < seg.words.length && seg.words[i].text.startsWith("-")) {
      const flag = seg.words[i].text;
      i += WRAPPER_VALUE_FLAGS.has(flag) ? 2 : 1;
    }
  }
  return i;
}

function scriptFlag(name: string, word: string): string | undefined {
  if (SHELL_INTERPRETERS.has(name) && FLAG_C.test(word)) return "c";
  if ((name === "python" || name === "python3") && (word === "-c" || /^-c\S/.test(word))) return "c";
  if ((name === "node" || name === "perl" || name === "ruby") && (word === "-e" || /^-e\S/.test(word))) return "e";
  if (name === "php" && (word === "-r" || /^-r\S/.test(word))) return "r";
  return undefined;
}

function interpreterScript(seg: Segment, i: number): string | undefined {
  const word = seg.words[i]?.text ?? "";
  if (word === "eval" || word === "." || word === "source") {
    return seg.words.slice(i + 1).map((w) => w.text).join(" ") || undefined;
  }
  const name = basename(word);
  if (!INTERPRETERS.has(name)) return undefined;
  const c = seg.words.findIndex((w, k) => k > i && scriptFlag(name, w.text));
  if (c < 0) return undefined;
  const flag = scriptFlag(name, seg.words[c].text)!;
  const token = seg.words[c].text;
  const attached = token === `-${flag}` ? "" : token.slice(token.indexOf(flag) + 1);
  const rest = seg.words.slice(c + 1).map((w) => w.text).join(" ");
  return [attached, rest].filter(Boolean).join(" ").trim() || undefined;
}

const POSIX_FUNC_RE = /^\s*[A-Za-z_][A-Za-z0-9_]*\s*\(\s*\)\s*\{/m;
const PROC_SUB_INTERPRETER_RE = /(?:^|\s)(?:bash|sh|dash|zsh|ksh|python3?|node|perl|ruby|php|source|\.)\s+(?:<\s*)?<\(/;
const ENV_SPLIT_RE = /\benv\b.{0,80}(?:-[A-Za-z]*S\b|--split-string)/;

function complexityReason(command: string, depth = 0): string | undefined {
  if (depth > MAX_POLICY_DEPTH) return "nested script depth exceeds 8";
  if (Buffer.byteLength(command, "utf8") > COMPLEX_MAX_BYTES) return `script larger than ${COMPLEX_MAX_BYTES / 1024} KiB`;
  const lines = meaningfulLines(command);
  if (lines > COMPLEX_MAX_LINES) return `${lines}-line script`;
  const heredocs = extractHeredocs(command);
  const stripped = stripHeredocs(command, heredocs);
  if (POSIX_FUNC_RE.test(stripped)) return "shell function definition";
  if (PROC_SUB_INTERPRETER_RE.test(stripped)) return "process-substitution interpreter script";
  if (ENV_SPLIT_RE.test(stripped)) return "env split-string command";
  for (const match of stripped.matchAll(/<<<\s*(?:'([^']*)'|"([^"]*)"|\$'((?:[^'\\]|\\.)*)'|(\S+))/g)) {
    const body = (match[1] ?? match[2] ?? match[3] ?? match[4] ?? "").replace(/\\n/g, "\n");
    const nested = complexityReason(body, depth + 1);
    if (nested) return `here-string script (${nested})`;
  }
  const segments = parseShell(stripped, 0);
  if (segments.length > COMPLEX_MAX_SEGMENTS) return `more than ${COMPLEX_MAX_SEGMENTS} chained commands`;
  const operators = chainOperators(stripped);
  if (operators > (depth > 0 ? 4 : COMPLEX_MAX_OPERATORS)) return `chain of ${operators} shell operators`;
  let controlCount = 0;
  let hasIf = false;
  let hasLoop = false;
  for (const seg of segments) {
    const first = leadingWord(seg);
    if (!first || !CONTROL_WORDS.has(first)) continue;
    controlCount++;
    if (first === "if") hasIf = true;
    if (LOOP_OR_FUNCTION.has(first)) hasLoop = true;
  }
  if (hasLoop) return "loop or function control flow";
  if (controlCount >= 4) return "multi-branch conditional script";
  if (hasIf && meaningfulLines(stripped) >= 2) return "multi-line conditional script";
  for (const seg of segments) {
    const script = interpreterScript(seg, commandIndex(seg));
    if (!script) continue;
    const nested = complexityReason(script, depth + 1);
    if (nested) return `embedded interpreter script (${nested})`;
  }
  const segmentsByLine = new Map<number, Segment[]>();
  for (const seg of segments) {
    const at = segmentsByLine.get(seg.line);
    if (at) at.push(seg); else segmentsByLine.set(seg.line, [seg]);
  }
  for (const h of heredocs) {
    const nested = complexityReason(h.body, depth + 1);
    if (nested) return `heredoc script (${nested})`;
    const onLine = segmentsByLine.get(h.line) ?? [];
    const lastIdx = onLine.length ? segments.indexOf(onLine[onLine.length - 1]) : -1;
    const owner = lastIdx >= 0 ? segments[lastIdx] : undefined;
    const prev = owner?.operatorBefore === "|" && lastIdx > 0 ? segments[lastIdx - 1] : undefined;
    const next = lastIdx >= 0 ? segments[lastIdx + 1] : undefined;
    const interpreterSeg = (seg: Segment | undefined) => {
      if (!seg) return false;
      const name = commandName(seg);
      const lead = leadingWord(seg);
      return SHELL_INTERPRETERS.has(name ?? "")
        || INTERPRETERS.has(name ?? "")
        || lead === "source" || lead === "." || lead === "eval"
        || seg.words.some((w) => /\/dev\/stdin|^\d*<<$/.test(w.text));
    };
    const fed = interpreterSeg(owner) || interpreterSeg(prev)
      || (next?.operatorBefore === "|" && INTERPRETERS.has(commandName(next) ?? ""));
    if (fed) {
      const bodyLines = meaningfulLines(h.body);
      if (bodyLines > COMPLEX_MAX_HEREDOC_LINES) return `heredoc with ${bodyLines} script lines`;
    }
  }
  return undefined;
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
  const reason = policyReason(command);
  if (reason) {
    const isRoot = reason.includes("filesystem-root");
    return { ok: false, safety: true, rule: isRoot ? "block-root-traversal" : "bash-destructive", reason };
  }
  const complex = complexityReason(command);
  if (complex) {
    return {
      ok: false,
      safety: true,
      rule: "bash-complex",
      reason: `Blocked (complex bash script: ${complex}). Do not execute complex dangerous scripts inline. Write a script file with the write tool, review it before running, then execute that file as one short command.`,
    };
  }
  if (/^\s*cd\s+\S+\s*;/.test(command)) {
    return { ok: false, safety: false, rule: "bash-cd-semicolon", reason: "Use 'cd <dir> && <cmd>' or an absolute path; a leading 'cd dir;' does not persist between calls." };
  }
  return { ok: true };
}
