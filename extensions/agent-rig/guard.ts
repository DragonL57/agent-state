import { execFileSync } from "node:child_process";
import { basename } from "node:path";
import { redactText } from "./redact.ts";

const SYNTAX_TIMEOUT_MS = 2000;
const SYNTAX_MAX_BYTES = 256 * 1024;

export const ROOT_SEARCH_RE = /^\s*(?:find|locate|rg)\s+\/(?!\s|;|&&|\|\||\||$)/;

type GuardResult = { ok: true } | { ok: false; rule: string; reason: string; safety: boolean };

/** Split shell text into command segments, preserving quoted token contents. */
function segments(command: string): string[][] {
  const out: string[][] = [];
  let current: string[] = [];
  let word = "";
  let quote = "";
  let escaped = false;
  const flush = () => { if (word) { current.push(word); word = ""; } };
  const endSegment = () => { flush(); if (current.length) out.push(current); current = []; };
  for (let i = 0; i < command.length; i++) {
    const ch = command[i];
    if (escaped) { word += ch; escaped = false; continue; }
    if (ch === "\\" && quote !== "'") { escaped = true; continue; }
    if (quote) {
      if (ch === quote) quote = ""; else word += ch;
      continue;
    }
    if (ch === "'" || ch === '"') { quote = ch; continue; }
    if (/[\s;|&()]/.test(ch)) {
      flush();
      if (/[;|&\n]/.test(ch)) endSegment();
      continue;
    }
    word += ch;
  }
  flush();
  endSegment();
  return out;
}

const INTERPRETER = /^(?:sh|bash|python|python3|node|perl|ruby|php)$/;
const INTERPRETER_WORDS = new Set(["sh", "bash", "python", "python3", "node", "perl", "ruby", "php"]);

function destructiveReason(all: string[][]): string | undefined {
  for (let s = 0; s < all.length; s++) {
    const seg = all[s];
    const names = seg.map((w) => basename(w));
    if ((names.includes("curl") || names.includes("wget"))
        && all.slice(s + 1, s + 3).some((next) => next.some((w) => INTERPRETER_WORDS.has(basename(w))))) {
      return "pipe remote content into an interpreter";
    }
    for (let i = 0; i < names.length; i++) {
      const w = names[i];
      if (w === "rm") {
        const flags: string[] = [];
        for (let j = i + 1; j < seg.length && seg[j].startsWith("-"); j++) flags.push(seg[j]);
        if (flags.some((f) => (f.startsWith("--") ? f === "--recursive" : f.slice(1).includes("r") || f.slice(1).includes("R")))) {
          return "destructive recursive delete";
        }
      }
      if (w === "find" && seg.slice(i + 1).some((t) => t === "-delete" || t === "rm")) return "destructive find delete";
      if (w === "git") {
        let k = i + 1;
        while (k < seg.length && seg[k].startsWith("-")) {
          if ((seg[k] === "-C" || seg[k] === "-c" || seg[k] === "--git-dir" || seg[k] === "--work-tree") && seg[k + 1]) k += 2;
          else k++;
        }
        const sub = seg[k];
        const rest = seg.slice(k + 1);
        if (sub === "reset" && rest.includes("--hard")) return "destructive git reset --hard";
        if (sub === "clean" && rest.some((t) => /^-[A-Za-z]*f/.test(t) || t === "--force")) return "destructive git clean";
        if (sub === "push" && rest.some((t) => t === "--force" || /^-[A-Za-z]*f/.test(t))) return "force push";
        if ((sub === "checkout" && rest[0] === "--") || sub === "restore") return "destructive git discard";
      }
      if (w === "dd" && seg.some((t) => t.startsWith("if="))) return "raw disk write (dd)";
      if (INTERPRETER.test(w) && seg[i + 1] === "-c") return "inline interpreter script";
      if (w === "chmod" || w === "chown") {
        if (seg.slice(i + 1).some((t) => t.startsWith("-") && (t.includes("R") || t === "--recursive"))) return `recursive ${w}`;
      }
    }
  }
  return undefined;
}

// note: token-based policy cannot resolve aliases, eval, or subshell expansions; bash -n checks syntax only.
function policyReason(command: string): string | undefined {
  const heredoc = command.match(/<<-?\s*['"]?([A-Za-z_][A-Za-z0-9_]*)['"]?/);
  let head = command;
  let body = "";
  if (heredoc) {
    const lines = command.split("\n");
    const start = lines.findIndex((l) => /<<-?\s*['"]?/.test(l) && l.includes(heredoc[1]));
    if (start >= 0) {
      const end = lines.findIndex((l, i) => i > start && l.trim() === heredoc[1]);
      head = lines.slice(0, start + 1).concat(end >= 0 ? lines.slice(end + 1) : []).join("\n");
      body = end > start ? lines.slice(start + 1, end).join("\n") : "";
    }
  }
  const all = segments(head);
  if (body && all.some((seg) => seg.some((w) => INTERPRETER.test(basename(w))))) {
    all.push(...segments(body));
  }
  const destructive = destructiveReason(all);
  if (destructive) return `Blocked (${destructive}). Owner gate: ask the owner to run this command, or use a reversible alternative.`;
  if (all.some((seg) => seg.some((w) => /^(?:find|locate|ls|rg|grep)$/.test(basename(w))) && seg.includes("/"))) {
    return "Owner gate: broad filesystem-root traversal is blocked. Scope the path to the working checkout or a named directory.";
  }
  return undefined;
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
  const reason = policyReason(command);
  if (reason) {
    const isRoot = reason.includes("filesystem-root");
    return { ok: false, safety: true, rule: isRoot ? "block-root-traversal" : "bash-destructive", reason };
  }
  return { ok: true };
}
