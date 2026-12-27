import { execFileSync } from "node:child_process";
import { basename } from "node:path";
import { redactText } from "./redact.ts";

const SYNTAX_TIMEOUT_MS = 2000;
const SYNTAX_MAX_BYTES = 256 * 1024;
const SHELL_INTERPRETERS = new Set(["sh", "bash", "dash", "zsh", "ksh"]);
const SOURCE_EXT = /\.(?:ts|tsx|js|mjs|cjs|py|go|rs|json|md)$/;

export const ROOT_SEARCH_RE = /^\s*(?:find|locate|rg)\s+\/(?!\s|;|&&|\|\||\||$)/;

type GuardResult = { ok: true } | { ok: false; rule: string; reason: string; safety: boolean };

interface Word { text: string; quoted: boolean }
interface Redirect { writesFile: boolean; target: Word | undefined }
interface Segment { words: Word[]; redirects: Redirect[]; operatorBefore: string | undefined; heredocBody: string | undefined; position: number }

/**
 * note: one hand-written shell parser covers quotes, heredocs, redirects, pipes,
 * and separators. It does not resolve aliases, eval, or dynamic command names;
 * swap in tree-sitter-bash if paired measurement shows residual false refusals.
 */
function parseShell(command: string): Segment[] {
  const lines = command.split("\n");
  const heredoc = command.match(/<<-?\s*['"]?([A-Za-z_][A-Za-z0-9_]*)['"]?/);
  let head = command;
  let body = "";
  let bodyOwner = -1;
  if (heredoc) {
    const start = lines.findIndex((l) => /<<-?\s*['"]?/.test(l) && l.includes(heredoc[1]));
    if (start >= 0) {
      const end = lines.findIndex((l, i) => i > start && l.trim() === heredoc[1]);
      head = lines.slice(0, start + 1).concat(end >= 0 ? lines.slice(end + 1) : []).join("\n");
      body = end > start ? lines.slice(start + 1, end).join("\n") : "";
      bodyOwner = start;
    }
  }

  const segments: Segment[] = [];
  let words: Word[] = [];
  let redirects: Redirect[] = [];
  let word = "";
  let quoted = false;
  let quote = "";
  let escaped = false;
  let operator: string | undefined;
  let heredocLine = -1;
  let line = 0;

  const flushWord = () => {
    if (!word) return;
    words.push({ text: word, quoted });
    word = "";
    quoted = false;
  };
  const endSegment = () => {
    flushWord();
    if (words.length || redirects.length || heredocLine >= 0) {
      segments.push({
        words,
        redirects,
        operatorBefore: operator,
        heredocBody: heredocLine >= 0 ? body : undefined,
        position: heredocLine >= 0 ? heredocLine : line,
      });
    }
    words = [];
    redirects = [];
    operator = undefined;
    heredocLine = -1;
  };
  const setOperator = (op: string) => {
    flushWord();
    endSegment();
    operator = op;
  };

  for (let i = 0; i < head.length; i++) {
    const ch = head[i];
    if (ch === "\n") line++;
    if (escaped) { word += ch; escaped = false; continue; }
    if (ch === "\\" && quote !== "'") { escaped = true; continue; }
    if (quote) {
      if (ch === quote) quote = ""; else word += ch;
      continue;
    }
    if (ch === "'" || ch === '"') { quote = ch; quoted = true; continue; }
    if (ch === ">" || ch === "<") {
      flushWord();
      const pair = ch === head[i + 1] ? head.slice(i, i + 2) : ch;
      const fd = i > 0 && /\d/.test(head[i - 1]) ? head[i - 1] : "";
      const dup = head[i + pair.length] === "&" || head[i + pair.length] === "-";
      const writesFile = ch === ">" && !fd && !dup;
      if (pair === "<<" || pair === "<<-") heredocLine = line;
      let target: Word | undefined;
      if (writesFile) {
        let j = i + pair.length;
        while (j < head.length && /[ \t]/.test(head[j])) j++;
        let tword = "";
        let tquote = "";
        let tq = false;
        while (j < head.length && !/[\s;|&()<>]/.test(head[j])) {
          const c = head[j];
          if (!tquote && (c === "'" || c === '"')) { tquote = c; tq = true; }
          else if (tquote) { if (c === tquote) tquote = ""; else tword += c; }
          else if (c === "\\") { tword += head[j + 1] ?? ""; j++; }
          else tword += c;
          j++;
        }
        if (tword) target = { text: tword, quoted: tq };
      }
      redirects.push({ writesFile, target });
      i += pair.length - 1;
      continue;
    }
    if (/[\s()]/.test(ch)) { flushWord(); continue; }
    if (/[;|&]/.test(ch)) {
      const two = head.slice(i, i + 2);
      const op = two === "&&" || two === "||" ? two : ch;
      i += op.length - 1;
      setOperator(op);
      continue;
    }
    word += ch;
  }
  endSegment();
  if (body && bodyOwner >= 0) {
    const owner = segments.find((s) => s.position === bodyOwner);
    if (owner) owner.heredocBody = body;
  }
  return segments;
}

function destructiveReason(segments: Segment[]): string | undefined {
  for (let s = 0; s < segments.length; s++) {
    const seg = segments[s];
    const names = seg.words.map((w) => basename(w.text));
    if ((names.includes("curl") || names.includes("wget"))
        && segments[s + 1]?.operatorBefore === "|"
        && segments[s + 1].words.length
        && SHELL_INTERPRETERS.has(basename(segments[s + 1].words[0].text))) {
      return "pipe remote content into a shell";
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
    const owner = seg.words[0] ? basename(seg.words[0].text) : "";
    if (seg.heredocBody && (SHELL_INTERPRETERS.has(owner) || /^(?:python|python3|node|perl|ruby|php)$/.test(owner))) {
      const found = destructiveReason(parseShell(seg.heredocBody));
      if (found) return found;
    }
  }
  return undefined;
}

function policyReason(segments: Segment[]): string | undefined {
  for (const seg of segments) {
    const first = seg.words[0]?.text;
    let inline = first === "eval" ? seg.words[1]?.text : undefined;
    if (!inline && seg.words.some((w) => w.text === "-exec")) {
      const idx = seg.words.findIndex((w, i) => w.text === "-c" && i > 0 && /^(?:sh|bash)$/.test(basename(seg.words[i - 1].text)));
      if (idx >= 0) inline = seg.words[idx + 1]?.text;
    }
    if (inline) {
      const nested = policyReason(parseShell(inline));
      if (nested) return nested;
    }
  }
  const destructive = destructiveReason(segments);
  if (destructive) return `Blocked (${destructive}). Owner gate: ask the owner to run this command, or use a reversible alternative.`;
  if (segments.some((seg) => seg.words.some((w) => /^(?:find|locate|ls|rg|grep)$/.test(basename(w.text))) && seg.words.some((w) => w.text === "/"))) {
    return "Owner gate: broad filesystem-root traversal is blocked. Scope the path to the working checkout or a named directory.";
  }
  return undefined;
}

export function shellSourceWrite(command: string): boolean {
  return parseShell(command).some((seg) => {
    if (seg.redirects.some((r) => r.writesFile && r.target && SOURCE_EXT.test(r.target.text))) return true;
    const words = seg.words.map((w) => w.text);
    if (words[0] === "sed" && words.slice(1).some((f) => f === "-i" || f.startsWith("-i"))) {
      return words.some((w) => SOURCE_EXT.test(w));
    }
    if (words[0] === "tee") return words.slice(1).some((w) => SOURCE_EXT.test(w));
    return false;
  });
}

function firstReason(text: string): string {
  return redactText(text.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 2).join(" | ")).slice(0, 320);
}

function syntaxFailure(command: string): string | undefined {
  try {
    execFileSync("bash", ["-n"], { input: command, timeout: SYNTAX_TIMEOUT_MS, maxBuffer: SYNTAX_MAX_BYTES, stdio: ["pipe", "ignore", "pipe"] });
    return undefined;
  } catch (error) {
    const err = error as { stderr?: Buffer | string; message?: string; killed?: boolean };
    const detail = err.stderr ? firstReason(String(err.stderr)) : err.killed ? "syntax check timed out" : firstReason(err.message ?? "bash -n failed");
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
  const reason = policyReason(parseShell(command));
  if (reason) {
    const isRoot = reason.includes("filesystem-root");
    return { ok: false, safety: true, rule: isRoot ? "block-root-traversal" : "bash-destructive", reason };
  }
  return { ok: true };
}
