import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const RIGLOG = new URL("../tools/riglog.py", import.meta.url).pathname;
const TASK = "TASK-80";
const TASK_FILE = "task-80 - Fixture.md";
const PLAN = `Goal: Bound one task.
Scope: Lock the approved files and checks.
Requirements: AC1-AC2.
Files: tools/riglog.py; tests/rig-scope.test.mjs.
Units and waits: A waits for none.
Checks: node --test tests/rig-scope.test.mjs.`;
const GRAPH = "A | files=tools/riglog.py,tests/rig-scope.test.mjs | waits=none | check=node --test tests/rig-scope.test.mjs | isolation=shared | turns=20";

function taskText() {
	return `---\nid: ${TASK}\ntitle: Scope fixture\nstatus: In Progress\n---\n\n## Description\n\nFixture.\n\n## Acceptance Criteria\n<!-- AC:BEGIN -->\n- [ ] #1 Lock the plan.\n- [ ] #2 Stop at two fails.\n<!-- AC:END -->\n\n## Implementation Plan\n<!-- SECTION:PLAN:BEGIN -->\n${PLAN}\n\nDone when: node --test tests/rig-scope.test.mjs\n\n### Graph\n\`\`\`rig-graph\n${GRAPH}\n\`\`\`\nFan-out: one unit, because shared state owns the transition.\n<!-- SECTION:PLAN:END -->\n`;
}

function setup(t) {
	const root = mkdtempSync(join(tmpdir(), "rig-scope-"));
	t.after(() => rmSync(root, { recursive: true, force: true }));
	const ledgerDir = join(root, "ledger");
	const home = join(root, "home");
	mkdirSync(join(root, "backlog", "tasks"), { recursive: true });
	mkdirSync(home, { recursive: true });
	const taskPath = join(root, "backlog", "tasks", TASK_FILE);
	writeFileSync(taskPath, taskText());
	return { root, ledgerDir, home, taskPath };
}

function run(env, args, cwd = env.root) {
	return spawnSync("python3", ["-I", RIGLOG, ...args], {
		cwd,
		env: { PATH: "/usr/local/bin:/usr/bin:/bin", HOME: env.home, RIG_LOG_DIR: env.ledgerDir },
		encoding: "utf8",
	});
}

function mark(env, phase, ...extra) {
	return run(env, ["mark", phase, "--task", TASK, ...extra]);
}

function ok(result) {
	assert.equal(result.status, 0, result.stderr);
	return result.stdout.trim() ? JSON.parse(result.stdout) : null;
}

function rejected(result, pattern) {
	assert.equal(result.status, 2, result.stdout);
	assert.match(result.stderr, pattern);
	assert.equal(result.stdout, "");
}

function records(env) {
	try {
		return readFileSync(join(env.ledgerDir, "events.jsonl"), "utf8").trim().split("\n").map(JSON.parse);
	} catch (error) {
		if (error.code === "ENOENT") return [];
		throw error;
	}
}

function lock(env) {
	ok(mark(env, "plan"));
	return ok(mark(env, "plan-review", "--status", "ok", "--lock-scope"));
}

function next(env) {
	const result = run(env, ["next", "--task", TASK, "--json"]);
	assert.equal(result.status, 0, result.stderr);
	return JSON.parse(result.stdout);
}

function editTask(env, from, to) {
	const text = readFileSync(env.taskPath, "utf8");
	assert.ok(text.includes(from), `fixture missing ${from}`);
	writeFileSync(env.taskPath, text.replace(from, to));
}

test("scope lock ignores finalization state but rejects plan, AC, and cwd drift", (t) => {
	const env = setup(t);
	const locked = lock(env);
	assert.equal(locked.schema, 2);
	assert.match(locked.scope, /^[0-9a-f]{64}$/);
	editTask(env, "- [ ] #1", "- [x] #1");
	editTask(env, "- [ ] #2", "- [x] #2");
	editTask(env, "status: In Progress", "status: Done");
	writeFileSync(env.taskPath, `${readFileSync(env.taskPath, "utf8")}\n## Implementation Notes\n\nVerified.\n\n## Final Summary\n\nDone.\n`);
	const built = ok(mark(env, "build"));
	assert.equal(built.scope, locked.scope);
	const before = records(env).length;
	editTask(env, "Scope: Lock the approved files and checks.", "Scope: Expand the approved files.");
	rejected(mark(env, "review"), /scope (hash )?mismatch|scope lock/i);
	assert.equal(records(env).length, before);
	rejected(run(env, ["next", "--task", TASK, "--json"]), /scope (hash )?mismatch|scope lock/i);
	editTask(env, "Scope: Expand the approved files.", "Scope: Lock the approved files and checks.");
	editTask(env, "#2 Stop at two fails.", "#2 Stop at three fails.");
	rejected(mark(env, "review"), /scope (hash )?mismatch|scope lock/i);
	assert.equal(records(env).length, before);
	editTask(env, "#2 Stop at three fails.", "#2 Stop at two fails.");
	mkdirSync(join(env.root, "elsewhere"));
	rejected(run(env, ["mark", "review", "--task", TASK], join(env.root, "elsewhere")), /no backlog\/tasks|task/i);
	assert.equal(records(env).length, before);
	assert.equal(run(env, ["check"]).status, 0);
});

test("one global budget includes pre-lock history and build fails", (t) => {
	const env = setup(t);
	ok(mark(env, "plan"));
	ok(mark(env, "plan-review", "--status", "fail"));
	ok(mark(env, "plan"));
	const locked = ok(mark(env, "plan-review", "--status", "ok", "--lock-scope"));
	assert.equal(locked.schema, 2);
	ok(mark(env, "build", "--status", "fail"));
	const payload = next(env);
	assert.equal(payload.state, "stopped");
	assert.match(payload.reason, /global correction budget.*2\/2/i);
	const before = records(env).length;
	rejected(mark(env, "build", "--status", "fail"), /global correction budget|cap/i);
	rejected(mark(env, "build"), /global correction budget|cap/i);
	assert.equal(records(env).length, before);
	ok(mark(env, "stop", "--note", "cap reached"));
	const stoppedResume = mark(env, "build", "--resume", "--note", "Owner resume: retry");
	rejected(stoppedResume, /budget|cap|new task/i);
	assert.doesNotMatch(stoppedResume.stderr, /allowed next: stop/);
});

test("build and review fails share the same return path and budget", (t) => {
	const env = setup(t);
	lock(env);
	ok(mark(env, "build", "--status", "fail"));
	const returned = next(env);
	assert.equal(returned.phase, "build");
	assert.equal(returned.failed, true);
	ok(mark(env, "build", "--status", "ok"));
	ok(mark(env, "review", "--status", "fail"));
	assert.match(next(env).reason, /global correction budget.*2\/2/i);
	const before = records(env).length;
	rejected(mark(env, "build"), /global correction budget|cap/i);
	assert.equal(records(env).length, before);
});

test("locking an already exhausted legacy history fails without append", (t) => {
	const env = setup(t);
	ok(mark(env, "plan"));
	for (let index = 0; index < 2; index += 1) {
		ok(mark(env, "plan-review", "--status", "fail"));
		ok(mark(env, "plan"));
	}
	const before = records(env).length;
	rejected(mark(env, "plan-review", "--status", "ok", "--lock-scope"), /global correction budget|cap|new task/i);
	assert.equal(records(env).length, before);
	assert.ok(records(env).every((record) => record.schema === 1));
});

test("failed verify returns only to build and non-fail findings spend nothing", (t) => {
	const env = setup(t);
	lock(env);
	ok(mark(env, "build"));
	const skippedBefore = records(env).length;
	rejected(mark(env, "verify", "--skip", "review", "--note", "legacy skip"), /skip/i);
	assert.equal(records(env).length, skippedBefore);
	const taskDir = join(env.root, "backlog", "tasks");
	const filesBefore = readdirSync(taskDir);
	ok(mark(env, "review", "--status", "ok", "--note", "optional, duplicate, minor, out-of-scope: nonblocking notes"));
	assert.equal(next(env).phase, "verify");
	ok(mark(env, "verify", "--status", "fail"));
	const payload = next(env);
	assert.equal(payload.phase, "build");
	assert.equal(payload.failed, true);
	assert.doesNotMatch(JSON.stringify(payload), /step 1 plan defect|"plan"/);
	const before = records(env).length;
	rejected(mark(env, "plan"), /not allowed|owning|build/i);
	assert.equal(records(env).length, before);
	ok(mark(env, "build", "--status", "ok"));
	ok(mark(env, "review", "--status", "ok"));
	ok(mark(env, "verify", "--status", "ok"));
	editTask(env, "- [ ] #1", "- [x] #1");
	editTask(env, "- [ ] #2", "- [x] #2");
	editTask(env, "status: In Progress", "status: Done");
	writeFileSync(env.taskPath, `${readFileSync(env.taskPath, "utf8")}\n## Final Summary\n\nVerified.\n`);
	ok(mark(env, "commit"));
	assert.deepEqual(readdirSync(taskDir), filesBefore);
	assert.equal(next(env).state, "done");
	rejected(mark(env, "plan", "--resume", "--note", "Owner resume: reopen"), /commit|done|terminal/i);
});

test("generic stop needs explicit resume while terminal stop never resumes", (t) => {
	const env = setup(t);
	lock(env);
	ok(mark(env, "build"));
	ok(mark(env, "stop", "--note", "owner pause"));
	const stopped = next(env);
	assert.equal(stopped.state, "stopped");
	assert.equal(stopped.mark, null);
	const before = records(env).length;
	rejected(mark(env, "review"), /resume|terminal|stop/i);
	rejected(mark(env, "verify", "--resume", "--note", "Owner resume: wrong phase"), /pending phase/i);
	assert.equal(records(env).length, before);
	const resumed = ok(mark(env, "review", "--resume", "--note", "Owner resume: continue locked work"));
	assert.equal(resumed.resume, true);
	assert.equal(resumed.scope, records(env)[1].scope);
	ok(mark(env, "verify"));
	editTask(env, "Goal: Bound one task.", "Goal: Change the locked task.");
	ok(mark(env, "stop", "--terminal", "--note", "scope defect requires a new task"));
	const terminal = next(env);
	assert.equal(terminal.state, "stopped");
	assert.match(terminal.reason, /terminal|new task/i);
	rejected(mark(env, "commit", "--resume", "--note", "Owner resume: reopen"), /terminal|new task/i);
});

test("lock reruns plan readiness and requires the scope card", (t) => {
	for (const [from, to, pattern] of [
		["Done when: node --test tests/rig-scope.test.mjs", "Done when:", /Done when/i],
		["Files: tools/riglog.py; tests/rig-scope.test.mjs.", "", /Files|readiness|scope card/i],
	]) {
		const env = setup(t);
		editTask(env, from, to);
		ok(mark(env, "plan"));
		const before = records(env).length;
		rejected(mark(env, "plan-review", "--status", "ok", "--lock-scope"), pattern);
		assert.equal(records(env).length, before);
	}
});

test("schema-1-only tasks keep verify returns and stop read-through", (t) => {
	const env = setup(t);
	ok(mark(env, "plan"));
	ok(mark(env, "plan-review"));
	ok(mark(env, "build"));
	ok(mark(env, "review"));
	ok(mark(env, "verify", "--status", "fail"));
	ok(mark(env, "plan"));
	assert.equal(next(env).phase, "plan-review");
	const other = setup(t);
	ok(mark(other, "plan"));
	ok(mark(other, "stop", "--note", "legacy pause"));
	ok(mark(other, "plan-review"));
	assert.ok(records(other).every((record) => record.schema === 1));
	assert.equal(run(other, ["check"]).status, 0);
});

test("canonical documents separate the bounded graph from legacy behavior", () => {
	const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
	const workflow = read(".rig/playbooks/workflow.md");
	const current = workflow.split("## The scope-locked run graph")[1]?.split("\n## ")[0] ?? "";
	for (const phrase of ["--lock-scope", "global correction", "--resume", "--terminal", "legacy", "Backlog task"]) {
		assert.ok(current.includes(phrase), `scope-locked workflow missing ${phrase}`);
	}
	assert.ok(current.includes("verify`) returns only to `build") || current.includes("verify` returns only to `build"));
	assert.ok(read("README.md").includes("Schema-2 scope-locked graph"));
	assert.ok(read("docs/design.md").includes("schema-2 scope lock"));
});
