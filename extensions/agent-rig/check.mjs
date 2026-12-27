import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync, utimesSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const rigSrc = dirname(new URL(import.meta.url).pathname);
const project = mkdtempSync(join(tmpdir(), "agent-rig-project-"));
const agentDir = mkdtempSync(join(tmpdir(), "agent-rig-home-"));
process.chdir(project);
process.env.PI_AGENT_DIR = agentDir;
process.env.LEAN_HARNESS_STATE_DIR = join(tmpdir(), "lean-harness-state-" + process.pid);
process.env.LEAN_HARNESS_MODE = "active";
delete process.env.LEAN_HARNESS_RULES;

// Stub the Pi core package so the TypeScript rig can run under node --experimental-strip-types.
const pkgRoot = join(agentDir, "stub-rig", "node_modules", "@earendil-works", "pi-coding-agent");
mkdirSync(pkgRoot, { recursive: true });
writeFileSync(join(pkgRoot, "package.json"), JSON.stringify({ name: "@earendil-works/pi-coding-agent", type: "module", main: "index.js", exports: "./index.js" }));
writeFileSync(join(pkgRoot, "index.js"), `
export const DEFAULT_COMPACTION_SETTINGS = { enabled: true, reserveTokens: 16384, keepRecentTokens: 20000 };
export function getAgentDir() { return process.env.PI_AGENT_DIR; }
export function compact() { throw new Error("stub compact"); }
export function buildSessionProjection() { return { messages: [] }; }
export function estimateTokens() { return 0; }
export function sessionEntryToContextMessages() { return []; }
`);
const rigCopy = join(agentDir, "stub-rig", "rig");
cpSync(rigSrc, rigCopy, { recursive: true, filter: (p) => !p.endsWith("check.mjs") });

let execResult = { code: 0, stdout: "", stderr: "" };
function makeApi() {
  const handlers = {}, commands = {}, notices = [];
  return {
    handlers, commands, notices,
    on: (name, fn) => { (handlers[name] ??= []).push(fn); },
    registerCommand: (name, spec) => { commands[name] = spec; },
    registerFlag: () => {},
    appendEntry: () => {},
    getSettings: () => ({}),
    get systemPrompt() { return ""; },
    ui: { notify: (msg) => notices.push(msg), setStatus: () => {} },
    exec: async () => execResult,
  };
}
let loadCount = 0;
async function load() {
  const dir = join(agentDir, "stub-rig", "rig-" + (++loadCount));
  cpSync(rigCopy, dir, { recursive: true });
  const { default: factory } = await import(join(dir, "index.ts"));
  const api = makeApi();
  factory(api);
  return api;
}
function res(tool, input, text, isError = false, extra = {}) {
  return { type: "tool_result", toolName: tool, input, isError, content: [{ type: "text", text }], ...extra };
}
function hold(api) {
  return api.handlers["agent_before_settle"][0]({ type: "agent_before_settle", entries: [], continue: false });
}

let api = await load();
assert.ok(api.handlers["tool_call"] && api.handlers["tool_result"] && api.handlers["agent_before_settle"] && api.handlers["before_agent_start"]);
assert.deepEqual(Object.keys(api.commands).sort(), ["compact-at", "lean-harness-status", "rig-review-brief", "rig-status"]);
assert.ok(existsSync(join(agentDir, "extensions", "pi-better-compaction", "config.json")), "tracked compaction config seeded");
assert.equal(readFileSync(join(agentDir, "extensions", "pi-better-compaction", "config.json"), "utf8"),
  readFileSync(join(rigSrc, "config", "pi-better-compaction.json"), "utf8"));

// 1. timeout units are seconds (Pi bash tool contract)
let ev = { toolName: "bash", input: { command: "npm test" } };
api.handlers["tool_call"][0](ev);
assert.equal(ev.input.timeout, 600);
ev = { toolName: "bash", input: { command: "find / -name foo" } };
api.handlers["tool_call"][0](ev);
assert.equal(ev.input.timeout, 120);
ev = { toolName: "bash", input: { command: "echo hi" } };
api.handlers["tool_call"][0](ev);
assert.equal(ev.input.timeout, 1800);
ev = { toolName: "bash", input: { command: "echo hi", timeout: 5 } };
api.handlers["tool_call"][0](ev);
assert.equal(ev.input.timeout, 5);
ev = { toolName: "bash", parentToolCallId: "p/1", input: { command: "echo hi" } };
api.handlers["tool_call"][0](ev);
assert.equal(ev.input.timeout, undefined);

// 2. structuredContent preserved on every content rewrite
const sc = { ok: false };
let note = await api.handlers["tool_result"][0](res("bash", { command: "x".repeat(20000) }, "x".repeat(20000), true, { structuredContent: sc }));
assert.equal(note.structuredContent, sc);
const large = "y".repeat(20000);
note = await api.handlers["tool_result"][0](res("read", {}, large));
assert.ok(note);
assert.equal(note.structuredContent, undefined);
assert.ok(note.content[0].text.includes("offloaded 20000 chars"));
assert.ok(note.content[0].text.length < large.length, "offload must reduce, not amplify");

// 3. compact keeps middle error lines and is strictly smaller
const mid = Array.from({ length: 200 }, (_, i) => `row ${i}`);
mid[100] = "FATAL: Error in the middle";
note = await api.handlers["tool_result"][0](res("bash", { command: "run" }, mid.join("\n"), true));
assert.ok(note.content[0].text.includes("FATAL: Error in the middle"), "middle error line must survive");
assert.ok(note.content[0].text.length < mid.join("\n").length, "compact must reduce, not amplify");
const longLine = "z".repeat(9000);
note = await api.handlers["tool_result"][0](res("bash", { command: "run" }, longLine, true));
assert.ok(note.content[0].text.length < longLine.length, "single-line compact must not duplicate");
assert.ok(!note.content[0].text.includes("[-"), "no negative omitted count");

// 4. path confinement, bounded reads, secret redaction
mkdirSync(join(project, "sub"), { recursive: true });
writeFileSync(join(project, "sub", "sibling.md"), "hello\napi_key = SUPERSECRET\n");
const outside = join(tmpdir(), "outside-secret.txt");
writeFileSync(outside, "TOPSECRET\n");
note = await api.handlers["tool_result"][0](res("read", { path: outside }, "Error: ENOENT: no such file", true));
assert.ok(!note.content.at(-1).text.includes("outside-secret"), "must not list outside dir");
note = await api.handlers["tool_result"][0](res("replace", { path: outside }, "Anchor mismatch", true));
assert.ok(!note.content.at(-1).text.includes("TOPSECRET"), "must not read outside file");
note = await api.handlers["tool_result"][0](res("replace", { path: join(project, "sub", "sibling.md") }, "Anchor mismatch", true));
assert.match(note.content.at(-1).text, /hello/);
assert.match(note.content.at(-1).text, /\[redacted\]/);
assert.ok(!note.content.at(-1).text.includes("SUPERSECRET"));
note = await api.handlers["tool_result"][0](res("read", { path: join(project, "sub", "absent.md") }, "Error: ENOENT", true));
assert.match(note.content.at(-1).text, /sibling\.md/);

// 5. truncated write detection with size cap
writeFileSync(join(project, "sub", "bad.json"), "{ broken");
note = await api.handlers["tool_result"][0](res("write", { path: join(project, "sub", "bad.json") }, "Wrote"));
assert.match(note.content.at(-1).text, /JSON does not parse/);
const huge = join(project, "sub", "huge.ts");
writeFileSync(huge, "x".repeat(300 * 1024) + "{");
assert.equal(await api.handlers["tool_result"][0](res("write", { path: huge }, "Wrote")), undefined);

// 6. substituted weaker check does not clear a blocked check
await api.handlers["tool_result"][0](res("write", { path: join(project, "sub", "sibling.md") }, "wrote"));
await api.handlers["tool_result"][0](res("bash", { command: "npm test" }, "Error: Unchecked dependencies for environment test: the dependency is not available", true));
let held = await hold(api);
assert.equal(held.continue, true);
assert.match(held.entries[0].content, /Blocked command: npm test/);
await api.handlers["tool_result"][0](res("bash", { command: "tsc --noEmit" }, "ok"));
assert.equal(await hold(api), undefined, "same blocked state must not re-hold");
api = await load();
await api.handlers["tool_result"][0](res("write", { path: join(project, "sub", "sibling.md") }, "wrote"));
await api.handlers["tool_result"][0](res("bash", { command: "npm test" }, "Error: Unchecked dependencies: not available", true));
await api.handlers["tool_result"][0](res("bash", { command: "tsc --noEmit" }, "ok"));
await api.handlers["tool_result"][0](res("write", { path: join(project, "sub", "sibling.md") }, "wrote again"));
held = await hold(api);
assert.match(held.entries[0].content, /Blocked command: npm test/, "weaker check must not erase blocked check");

// 7. three distinct holds, fourth blocked, session_start resets
api = await load();
for (let i = 0; i < 3; i++) {
  await api.handlers["tool_result"][0](res("write", { path: join(project, "sub", `f${i}.md`) }, "wrote"));
  const h = await hold(api);
  assert.equal(h.continue, true, `hold ${i + 1}`);
}
await api.handlers["tool_result"][0](res("write", { path: join(project, "sub", "f3.md") }, "wrote"));
assert.equal(await hold(api), undefined, "4th distinct state must be blocked by 3/session bound");
api.handlers["session_start"][0]({}, api);
await api.handlers["tool_result"][0](res("write", { path: join(project, "sub", "f4.md") }, "wrote"));
assert.equal((await hold(api)).continue, true, "session_start resets counters");

// 8. hygiene problems hold independently of edit/check state
execResult = { code: 0, stdout: "?? file.orig\n", stderr: "" };
api = await load();
held = await hold(api);
assert.equal(held.continue, true);
assert.match(held.entries[0].content, /file\.orig/);
execResult = { code: 128, stdout: "", stderr: "fatal: not a git repository" };
api = await load();
assert.equal(await hold(api), undefined, "non-git workspace is not a hygiene problem");
execResult = { code: 1, stdout: "", stderr: "git failed" };
api = await load();
assert.match((await hold(api)).entries[0].content, /git status failed/);
execResult = { code: 0, stdout: "", stderr: "" };

// 8b. git argv puts --no-ext-diff after the diff subcommand (git exits 129 otherwise)
{
  execFileSync("git", ["init", "-q"]);
  const out = execFileSync("git", ["-c", "core.fsmonitor=false", "-c", "diff.external=", "diff", "--no-ext-diff", "--unified=0"], { encoding: "utf8" });
  assert.equal(typeof out, "string");
}

// 9. before_agent_start injected once per session
api = await load();
const start = api.handlers["before_agent_start"][0];
assert.ok((await start({ messageType: "user" })).message.content.includes("Lean harness active"));
assert.equal(await start({ messageType: "user" }), undefined, "must not inject on every user turn");

// 10. fail-closed activation
process.env.LEAN_HARNESS_RULES = "fresh-self-review";
await assert.rejects(load(), /needs capability "isolated_review"/);
process.env.LEAN_HARNESS_RULES = "no-such-rule";
await assert.rejects(load(), /unknown rule "no-such-rule"/);
delete process.env.LEAN_HARNESS_RULES;
process.env.LEAN_HARNESS_MODE = "silnet";
await assert.rejects(load(), /unknown mode "silnet"/);
delete process.env.LEAN_HARNESS_MODE;
process.env.LEAN_HARNESS_STATE_DIR = project;
await assert.rejects(load(), /state directory must be outside/);
delete process.env.LEAN_HARNESS_STATE_DIR;

// 11. silent and off modes
process.env.LEAN_HARNESS_MODE = "silent";
api = await load();
assert.equal(api.handlers["tool_call"], undefined);
assert.equal(api.handlers["agent_before_settle"], undefined);
process.env.LEAN_HARNESS_MODE = "off";
api = await load();
assert.deepEqual(Object.keys(api.handlers).filter((k) => k === "session_start").length, 1, "compact-at still active in off mode");

// 12. consolidated commands work together
process.env.LEAN_HARNESS_MODE = "active";
api = await load();
const ctx = {
  ui: { notify: (msg) => api.notices.push(msg) },
  getContextUsage: () => ({ contextWindow: 1_000_000, tokens: 1000, percent: 0.1 }),
  getSettings: () => ({}),
  model: { provider: "commandcode", id: "deepseek-v4.1-flash" },
  isIdle: () => true,
  hasPendingMessages: () => false,
  sessionManager: { getBranch: () => [] },
};
await api.commands["rig-status"].handler("", ctx);
assert.ok(api.notices.some((m) => m.includes("agent-rig:")));
await api.commands["lean-harness-status"].handler("", ctx);
assert.ok(api.notices.some((m) => m.includes("lean-harness")));
await api.commands["compact-at"].handler("status", ctx);
assert.ok(api.notices.some((m) => m.includes("30%")));

// 13. symlink escape and bare secret values are rejected or redacted
{
  process.env.LEAN_HARNESS_STATE_DIR = join(tmpdir(), "lean-harness-state-" + process.pid + "-sec");
  const sym = join(project, "sub", "link.txt");
  writeFileSync(outside, "AWS_ACCESS_KEY_ID=AKIAFAKEEXAMPLE\nsk-livekey1234567890abcdef\n");
  try { symlinkSync(outside, sym); } catch {}
  note = await api.handlers["tool_result"][0](res("replace", { path: sym }, "Anchor mismatch", true));
  assert.ok(!note.content.at(-1).text.includes("AKIAFAKEEXAMPLE"), "symlink target must not be read");
  assert.ok(!note.content.at(-1).text.includes("outside-secret"), "symlink parent must not be listed");
  note = await api.handlers["tool_result"][0](res("replace", { path: join(project, "sub", "sibling.md") }, "Anchor mismatch", true));
  assert.ok(!note.content.at(-1).text.includes("SUPERSECRET"));
}

// 14. pruneOffloads only removes this extension's aged offload files
{
  const stDir = process.env.LEAN_HARNESS_STATE_DIR;
  mkdirSync(stDir, { recursive: true });
  const unrelated = join(stDir, "other-app-file.json");
  writeFileSync(unrelated, "{}");
  const old = new Date(Date.now() - 48 * 60 * 60 * 1000);
  utimesSync(unrelated, old, old);
  await api.handlers["tool_result"][0](res("read", {}, "q".repeat(20000)));
  assert.ok(existsSync(unrelated), "unrelated state-dir file must survive prune");
}

// 15. interface cone review brief: whole diff + 1-hop untouched callers, abstention, bounded
{
  const git = (args) => execFileSync("git", args, { encoding: "utf8" });
  git(["init", "-q"]);
  git(["config", "user.email", "rig@example.test"]);
  git(["config", "user.name", "Rig Test"]);
  mkdirSync(join(project, "src", "sub"), { recursive: true });
  writeFileSync(join(project, "src", "api.ts"), "export function call(x: string): void {}\n");
  writeFileSync(join(project, "src", "sub", "impl.ts"), "import { call } from '../api.ts';\nexport function run() { call('hi'); }\n");
  writeFileSync(join(project, "src", "caller.ts"), "import { run } from './sub/impl.ts';\nexport function wrapper() { run(); }\n");
  git(["add", "."]);
  git(["commit", "-qm", "base"]);
  const longLines = Array.from({ length: 80 }, (_, i) => `line ${i} normal content`);
  longLines[5] = "password = 'SUPERSECRET_VALUE_123'";
  writeFileSync(join(project, "src", "sub", "impl.ts"),
    "import { call } from '../api.ts';\nexport function run() { call('changed'); }\n" + longLines.join("\n"));
  writeFileSync(join(project, "new-untracked.ts"), "export const sk = 'sk-liveKEY1234567890abcdef';\n");
  api = await load();
  const noticesBefore = api.notices.length;
  await api.commands["rig-review-brief"].handler("", ctx);
  assert.ok(api.notices.length > noticesBefore, "cone command must notify");
  const brief = api.notices.at(-1);
  assert.ok(brief.includes("Choose 0 to 3") || brief.includes("abstain"), "abstention wording");
  assert.ok(brief.includes("src/api.ts:") || brief.includes("export function call"), "nested relative import must resolve");
  assert.ok(brief.includes("wrapper()"), "reverse caller/wrapper signature must appear");
  assert.ok(brief.includes("line 70"), "whole diff over 55 lines must not be cut at 55");
  assert.ok(brief.includes("new-untracked.ts"), "untracked file must appear");
  assert.ok(!brief.includes("SUPERSECRET_VALUE_123") && !brief.includes("sk-liveKEY1234567890abcdef"), "secrets must be redacted");
  assert.ok(brief.length < 100000, "brief must be bounded");
}

// 16. observe mode: zero injections, zero holds, JSONL opportunity records
{
  process.env.LEAN_HARNESS_MODE = "observe";
  process.env.LEAN_HARNESS_STATE_DIR = join(tmpdir(), "lean-harness-observe-fresh-" + process.pid);
  api = await load();
  assert.equal(api.handlers["tool_call"], undefined, "observe injects no input rewrites");
  assert.equal(api.handlers["agent_before_settle"], undefined, "observe holds no finish");
  await api.handlers["tool_result"][0](res("replace", { path: join(project, "sub", "sibling.md") }, "Anchor mismatch", true));
  const dir = process.env.LEAN_HARNESS_STATE_DIR;
  const files = readdirSync(dir).filter((f) => f.startsWith("observe-") && f.endsWith(".jsonl"));
  assert.ok(files.length >= 1, "observe mode must write JSONL opportunities");
  const lines = readFileSync(join(dir, files[0]), "utf8").trim().split("\n");
  assert.ok(lines.some((l) => JSON.parse(l).rule === "edit-mismatch"));
  delete process.env.LEAN_HARNESS_MODE;
}

console.log("agent-rig: 16 groups passed");
