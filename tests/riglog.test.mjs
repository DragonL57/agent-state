import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";

const RIGLOG = new URL("../tools/riglog.py", import.meta.url).pathname;
const TASK_FILE = "task-60 - Fixture.md";
const DEFAULT_BLOCK = [
	"A | files=src/a.py,tests/a.test.mjs | waits=none | check=node --test tests/a.test.mjs | isolation=shared | turns=50",
	"B | files=src/b.py | waits=A | check=node --test tests/b.test.mjs | isolation=worktree | turns=30",
].join("\n");
const DEFAULT_FANOUT = "Fan-out: A, B in one message.";

function taskText({
	heading = true,
	block = DEFAULT_BLOCK,
	fanout = DEFAULT_FANOUT,
	closeFence = true,
	doneWhen = "Done when: node --test tests/a.test.mjs",
	markers = false,
	planSection = true,
	planExtra = [],
	unitExtra = [],
} = {}) {
	const lines = [
		"---",
		"id: TASK-60",
		"title: Graph fixture",
		"status: In Progress",
		"---",
		"",
		"## Description",
		"Fixture task.",
		"",
	];
	if (planSection) {
		lines.push("## Implementation Plan", "");
		if (markers) {
			lines.push("<!-- SECTION:PLAN:BEGIN -->", "");
		}
		if (doneWhen !== null) {
			lines.push(doneWhen, "");
		}
		for (const extra of planExtra) {
			lines.push(extra);
		}
		if (heading) {
			lines.push("### Graph");
		}
		if (block !== null) {
			lines.push("```rig-graph", block);
			if (closeFence) {
				lines.push("```");
			}
		}
		if (fanout !== null) {
			lines.push(fanout);
		}
		if (markers) {
			lines.push("", "<!-- SECTION:PLAN:END -->");
		}
	}
	lines.push("", "## Unit A");
	for (const extra of unitExtra) {
		lines.push(extra);
	}
	lines.push("1. Do it.");
	return `${lines.join("\n")}\n`;
}

function writeTask(root, options = {}) {
	const path = join(root, "backlog", "tasks", TASK_FILE);
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, taskText(options));
}

function iso(ms) {
	return new Date(ms).toISOString();
}

function sessionLines({ id, startMs, cwd = "/tmp/repo", parentSession = null }) {
	const header = {
		type: "session",
		version: 3,
		id,
		timestamp: iso(startMs),
		cwd,
	};
	if (parentSession) {
		header.parentSession = parentSession;
	}
	const user = {
		type: "message",
		id: `${id}-user`,
		timestamp: iso(startMs + 4000),
		message: {
			role: "user",
			content: [{ type: "text", text: "go" }],
			timestamp: startMs + 4000,
		},
	};
	const assistant = {
		type: "message",
		id: `${id}-assistant`,
		timestamp: iso(startMs + 10000),
		message: {
			role: "assistant",
			content: [
				{ type: "text", text: "working" },
				{
					type: "toolCall",
					id: `${id}-call`,
					name: "Agent",
					arguments: { subagent_type: "implementer", prompt: "x" },
				},
			],
			usage: {
				input: 100,
				output: 20,
				cacheRead: 5,
				cacheWrite: 3,
				reasoning: 2,
				cost: { total: 0.25 },
			},
			timestamp: startMs + 10000,
		},
	};
	const toolResult = {
		type: "message",
		id: `${id}-tool`,
		timestamp: iso(startMs + 20000),
		message: {
			role: "toolResult",
			toolCallId: `${id}-call`,
			toolName: "Agent",
			content: [],
			durationMs: 1500,
			timestamp: startMs + 20000,
		},
	};
	const compaction = {
		type: "compaction",
		id: `${id}-compaction`,
		timestamp: iso(startMs + 60000),
		summary: "compact",
		tokensBefore: 130,
	};
	return [header, user, assistant, toolResult, compaction];
}

function simpleSessionLines({
	id,
	startMs,
	wallMs = 60000,
	usage = null,
	cost = null,
	cwd = "/tmp/repo",
	parentSession = null,
	content = null,
}) {
	const header = {
		type: "session",
		version: 3,
		id,
		timestamp: iso(startMs),
		cwd,
	};
	if (parentSession) {
		header.parentSession = parentSession;
	}
	const usagePayload =
		usage === null
			? undefined
			: cost === null
				? usage
				: { ...usage, cost: { total: cost } };
	const assistant = {
		type: "message",
		id: `${id}-assistant`,
		timestamp: iso(startMs + wallMs),
		message: {
			role: "assistant",
			content: content ?? [{ type: "text", text: "ok" }],
			...(usagePayload === undefined ? {} : { usage: usagePayload }),
			timestamp: startMs + wallMs,
		},
	};
	return [header, assistant];
}

function writeSession(directory, relativePath, lines) {
	const path = join(directory, relativePath);
	mkdirSync(dirname(path), { recursive: true });
	const content = lines
		.map((line) => (typeof line === "string" ? line : JSON.stringify(line)))
		.join("\n");
	writeFileSync(path, `${content}\n`);
	return path;
}

function writeLedgerRaw(env, lines) {
	mkdirSync(env.ledgerDir, { recursive: true });
	const content = lines
		.map((line) => (typeof line === "string" ? line : JSON.stringify(line)))
		.join("\n");
	writeFileSync(join(env.ledgerDir, "events.jsonl"), `${content}\n`);
}

function sampleLedger() {
	return [
		{
			schema: 1,
			event: "mark",
			ts: "2026-12-22T10:00:00Z",
			phase: "plan",
			task: "TASK-60",
		},
		{
			schema: 1,
			event: "mark",
			ts: "2026-12-22T10:01:00Z",
			phase: "commit",
			task: "TASK-60",
		},
	];
}


function markRecord(phase, ts, extra = {}) {
	return { schema: 1, event: "mark", ts, phase, task: "TASK-60", ...extra };
}

const PHASES = [
	"plan",
	"plan-review",
	"build",
	"review",
	"verify",
	"commit",
];

function chainRecords(task, phases = PHASES, extra = {}) {
	return phases.map((phase, index) =>
		markRecord(phase, `2026-12-22T10:00:${String(index + 1).padStart(2, "0")}Z`, {
			task,
			...(extra[phase] ?? {}),
		}),
	);
}

function setup() {
	const root = mkdtempSync(join(tmpdir(), "riglog-"));
	const ledgerDir = join(root, "state", "ledger");
	const sessionsDir = join(root, "sessions");
	const homeDir = join(root, "home");
	mkdirSync(homeDir, { recursive: true });
	writeTask(root);
	const startMs = Date.now() - 5 * 60 * 1000;
	writeSession(sessionsDir, "project/top.jsonl", sessionLines({ id: "sess-top", startMs }));
	writeSession(
		sessionsDir,
		"project/child.jsonl",
		sessionLines({
			id: "sess-child",
			startMs: startMs + 1000,
			parentSession: join(sessionsDir, "project", "top.jsonl"),
		}),
	);
	return { root, ledgerDir, sessionsDir, homeDir, startMs };
}

function run(env, args, envExtra = {}) {
	const environment = {
		...process.env,
		RIG_LOG_DIR: env.ledgerDir,
		HOME: env.homeDir,
	};
	for (const [key, value] of Object.entries(envExtra)) {
		if (value === undefined) {
			delete environment[key];
		} else {
			environment[key] = value;
		}
	}
	return spawnSync("python3", ["-I", RIGLOG, ...args], {
		cwd: env.root,
		env: environment,
		encoding: "utf8",
	});
}

test("mark appends a ledger line and check passes", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const events = join(env.ledgerDir, "events.jsonl");
	assert.equal(existsSync(events), false);

	const marked = run(env, [
		"mark",
		"plan",
		"--task",
		"TASK-60",
		"--note",
		"ready",
	]);
	assert.equal(marked.status, 0, marked.stderr);
	const record = JSON.parse(marked.stdout);
	assert.equal(record.schema, 1);
	assert.equal(record.event, "mark");
	assert.equal(record.phase, "plan");
	assert.equal(record.task, "TASK-60");
	assert.equal("unit" in record, false);
	assert.equal("status" in record, false);
	assert.equal(record.note, "ready");
	assert.match(record.ts, /^\d{4}-\d{2}-\d{2}T.*Z$/);
	assert.equal(Number.isNaN(Date.parse(record.ts)), false);

	const written = readFileSync(events, "utf8").trim();
	assert.equal(written, marked.stdout.trim());
	assert.deepEqual(JSON.parse(written), record);

	const checked = run(env, ["check"]);
	assert.equal(checked.status, 0, checked.stderr);
	assert.match(checked.stdout, /ledger: 1 event\(s\), 0 problem\(s\)/);
});

test("mark reads legacy unit records and rejects the removed --unit flag", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const events = join(env.ledgerDir, "events.jsonl");
	writeLedgerRaw(env, [markRecord("plan", "2026-12-22T10:00:00Z", { unit: "B" })]);
	const before = readFileSync(events, "utf8");
	const checked = run(env, ["check"]);
	assert.equal(checked.status, 0, checked.stderr);
	assert.match(checked.stdout, /ledger: 1 event\(s\), 0 problem\(s\)/);

	for (const unitValue of ["B", "", "   "]) {
		const bad = run(env, [
			"mark",
			"plan-review",
			"--task",
			"TASK-60",
			"--unit",
			unitValue,
		]);
		assert.equal(bad.status, 2, bad.stderr);
		assert.match(bad.stderr, /--unit/);
		assert.doesNotMatch(bad.stderr, /Traceback/);
		assert.equal(bad.stdout, "");
	}
	assert.equal(readFileSync(events, "utf8"), before);

	const ok = run(env, ["mark", "plan-review", "--task", "TASK-60"]);
	assert.equal(ok.status, 0, ok.stderr);
	const record = JSON.parse(ok.stdout);
	assert.equal("unit" in record, false);
	const appended = readFileSync(events, "utf8").trim().split("\n");
	assert.equal(appended.length, 2);
	assert.equal(JSON.parse(appended[0]).unit, "B");
	assert.equal(JSON.parse(appended[1]).phase, "plan-review");
});

test("mark refuses an unknown phase, unknown status, and oversized note", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const events = join(env.ledgerDir, "events.jsonl");

	const phase = run(env, ["mark", "bogus", "--task", "TASK-60"]);
	assert.equal(phase.status, 2);
	assert.match(phase.stderr, /unknown phase 'bogus'/);
	assert.match(phase.stderr, /plan/);
	assert.doesNotMatch(phase.stderr, /Traceback/);

	const status = run(env, ["mark", "plan", "--task", "TASK-60", "--status", "maybe"]);
	assert.equal(status.status, 2);
	assert.match(status.stderr, /unknown status 'maybe'/);
	assert.match(status.stderr, /ok/);
	assert.doesNotMatch(status.stderr, /Traceback/);

	const oversized = run(env, [
		"mark",
		"plan",
		"--task",
		"TASK-60",
		"--note",
		"x".repeat(4097),
	]);
	assert.equal(oversized.status, 2);
	assert.match(oversized.stderr, /4097/);
	assert.match(oversized.stderr, /4096/);
	assert.doesNotMatch(oversized.stderr, /Traceback/);
	assert.equal(existsSync(events), false);

	const atLimit = run(env, [
		"mark",
		"plan",
		"--task",
		"TASK-60",
		"--note",
		"y".repeat(4096),
	]);
	assert.equal(atLimit.status, 0, atLimit.stderr);
	assert.equal(JSON.parse(atLimit.stdout).note.length, 4096);
});

test("ledger resolves through XDG_STATE_HOME and the home directory", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const xdg = join(env.root, "xdg");

	const viaXdg = run(env, ["mark", "plan", "--task", "TASK-60"], {
		RIG_LOG_DIR: undefined,
		XDG_STATE_HOME: xdg,
	});
	assert.equal(viaXdg.status, 0, viaXdg.stderr);
	const xdgLedger = join(xdg, "rig", "ledger", "events.jsonl");
	assert.equal(existsSync(xdgLedger), true);
	const xdgCheck = run(env, ["check"], {
		RIG_LOG_DIR: undefined,
		XDG_STATE_HOME: xdg,
	});
	assert.equal(xdgCheck.status, 0, xdgCheck.stderr);
	assert.match(xdgCheck.stdout, /1 event\(s\)/);

	const viaHome = run(env, ["mark", "plan", "--task", "TASK-60"], {
		RIG_LOG_DIR: undefined,
		XDG_STATE_HOME: undefined,
	});
	assert.equal(viaHome.status, 0, viaHome.stderr);
	const homeLedger = join(
		env.homeDir,
		".local",
		"state",
		"rig",
		"ledger",
		"events.jsonl",
	);
	assert.equal(existsSync(homeLedger), true);
});

test("check-plan accepts the fixture graph", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const result = run(env, ["check-plan", "TASK-60"]);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
});

test("check-plan validates Vibe budget declarations", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const one = (file = "src/a.py", turns = 40, id = "A", waits = "none") =>
		`${id} | files=${file} | waits=${waits} | check=node --test tests/a.test.mjs | isolation=shared | turns=${turns}`;
	const two = `${one("src/a.py", 20)}\n${one("src/b.py", 20, "B", "A")}`;
	const focused = "mode=focused, children=4, reviews=2, corrections=1, turns=40, minutes=30";
	const standard = "mode=standard, children=3, reviews=2, corrections=1, turns=80, minutes=60";
	const card = (budget, host = "vibe") => [
		"```text",
		"Goal: Fixture.",
		...(host === null ? [] : [`Host: ${host}`]),
		...(budget === null ? [] : [`Budget: ${budget}`]),
		"```",
		"",
	];
	const write = (budget, { host = "vibe", block = one(), extra = [] } = {}) => {
		writeTask(env.root, {
			block,
			fanout: block.includes("\n") ? DEFAULT_FANOUT : "Fan-out: one unit, because fixture.",
			planExtra: [...card(budget, host), ...extra],
		});
		mkdirSync(join(env.root, "vibe"), { recursive: true });
		writeFileSync(
			join(env.root, "vibe", "HARNESS.md"),
			"# Fixture\n\n## Owner-read gate and sensitive paths\n\n- `vibe/HARNESS.md`: fixture.\n- `custom/sensitive`: fixture.\n\n## Next\n",
		);
	};
	const check = () => run(env, ["check-plan", "TASK-60"]);

	write(focused);
	assert.equal(check().status, 0, "valid focused budget");
	write(standard, { block: DEFAULT_BLOCK });
	assert.equal(check().status, 0, "valid standard budget");
	writeTask(env.root, {});
	assert.equal(check().status, 0, "legacy plan without Host/Budget");

	const cases = [
		["children ceiling", focused.replace("children=4", "children=5"), {}, /children/],
		["reviews exact", focused.replace("reviews=2", "reviews=1"), {}, /reviews/],
		["corrections ceiling", focused.replace("corrections=1", "corrections=2"), {}, /corrections/],
		["turns ceiling", focused.replace("turns=40", "turns=41"), {}, /turns/],
		["minutes ceiling", focused.replace("minutes=30", "minutes=31"), {}, /minutes/],
		["one unit", focused, { block: two }, /exactly one graph unit/],
		["graph turn sum", standard.replace("turns=80", "turns=79"), { block: DEFAULT_BLOCK }, /graph.*turns|turns.*graph/i],
		["children lower bound", focused.replace("children=4", "children=2"), {}, /children/],
		["zero", focused.replace("children=4", "children=0"), {}, /children.*positive/i],
		["negative", focused.replace("minutes=30", "minutes=-1"), {}, /minutes.*positive/i],
		["malformed", focused.replace("children=4", "children=many"), {}, /children.*positive|malformed/i],
		["duplicate key", `${focused}, children=4`, {}, /duplicate|fixed order|six/i],
		["unknown key", focused.replace("children=4", "agents=4"), {}, /unknown|fixed order/i],
		["missing key", focused.replace(", minutes=30", ""), {}, /six|missing|fixed order/i],
		["key order", focused.replace("children=4, reviews=2", "reviews=2, children=4"), {}, /fixed order/i],
		["host", focused, { host: "pi" }, /Host.*vibe/],
		["missing Budget", null, {}, /together|Budget/],
		["missing Host", focused, { host: null }, /together|Host/],
		["sensitive file", focused, { block: one("custom/sensitive") }, /sensitive/],
	];
	for (const [name, budget, options, pattern] of cases) {
		write(budget, options);
		const result = check();
		assert.equal(result.status, 1, `${name}: ${result.stderr}`);
		assert.match(result.stderr, pattern, name);
		assert.doesNotMatch(result.stderr, /Traceback/, name);
	}

	write(focused, { extra: ["Host: vibe"] });
	assert.match(check().stderr, /opening|outside|card/i, "outside-card declaration");
	write(focused, { extra: ["Use `Host: pi` and `Budget: mode=focused` as prose."] });
	assert.equal(check().status, 0, "inline grammar is ignored");
	writeTask(env.root, {
		block: one(),
		fanout: "Fan-out: one unit, because fixture.",
		planExtra: ["```text", "Goal: Fixture.", "Host: vibe", "Host: vibe", `Budget: ${focused}`, "```", ""],
	});
	assert.match(check().stderr, /once|duplicate/i, "duplicate Host in card");
	write(standard, { block: one("vibe/HARNESS.md", 80) });
	assert.equal(check().status, 0, "standard mode allows sensitive files");
});

test("check-plan requires an Implementation Plan, a Done when value, and no placeholders", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const cases = [
		{
			name: "missing plan",
			options: { planSection: false },
			expect: [/missing ## Implementation Plan/, /TASK-60/],
		},
		{
			name: "missing Done when",
			options: { doneWhen: null },
			expect: [/missing a Done when: line/, /TASK-60/],
		},
		{
			name: "empty Done when",
			options: { doneWhen: "Done when:   " },
			expect: [/Done when: is empty/, /TASK-60/],
		},
		{
			name: "angle placeholder",
			options: { doneWhen: "Done when: <command>" },
			expect: [/Done when:.*placeholder/, /TASK-60/],
		},
	];
	for (const token of ["TBD", "TODO", "FIXME", "???"]) {
		const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		cases.push({
			name: `placeholder ${token}`,
			options: { planExtra: [`Owner is ${token}.`] },
			expect: [new RegExp(`placeholder token "${escaped}"`), /TASK-60/],
		});
	}
	for (const entry of cases) {
		writeTask(env.root, entry.options);
		const result = run(env, ["check-plan", "TASK-60"]);
		assert.equal(result.status, 1, `${entry.name}: ${result.stderr}`);
		for (const pattern of entry.expect) {
			assert.match(result.stderr, pattern, `${entry.name}: ${result.stderr}`);
		}
		assert.doesNotMatch(result.stderr, /Traceback/, entry.name);
	}
});

test("check-plan accepts backticked Done when, marked sections, and quoted placeholders", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));

	writeTask(env.root, {
		doneWhen: "Done when: `node --test tests/a.test.mjs`",
		markers: true,
		planExtra: ["## Context", "Nested heading under the markers.", ""],
	});
	let result = run(env, ["check-plan", "TASK-60"]);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");

	writeTask(env.root, {
		planExtra: [
			"Plan may quote `TBD`, `TODO`, `FIXME`, and `???` in code.",
			"",
			"```text",
			"TBD TODO FIXME ???",
			"```",
			"",
		],
	});
	result = run(env, ["check-plan", "TASK-60"]);
	assert.equal(result.status, 0, result.stderr);
	writeTask(env.root, {
		planExtra: ["Prose with TODOs, myTODO, and what??? is allowed.", ""],
	});
	result = run(env, ["check-plan", "TASK-60"]);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	writeTask(env.root, {
		markers: true,
		planExtra: ["## Context", "Nested heading under the markers.", "", "Owner is TBD."],
	});
	result = run(env, ["check-plan", "TASK-60"]);
	assert.equal(result.status, 1);
	assert.match(result.stderr, /placeholder token "TBD"/);
});

test("check-plan bounds the unmarked plan section and ignores fenced Done when examples", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));

	writeTask(env.root, {
		unitExtra: ["Placeholder TBD sits after the plan section."],
	});
	let result = run(env, ["check-plan", "TASK-60"]);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");

	writeTask(env.root, {
		doneWhen: null,
		planExtra: [
			"```text",
			"Done when: <example>",
			"```",
			"",
			"Done when:   ",
		],
	});
	result = run(env, ["check-plan", "TASK-60"]);
	assert.equal(result.status, 1);
	assert.match(result.stderr, /Done when: is empty/);
	assert.doesNotMatch(result.stderr, /Traceback/);

	writeTask(env.root, {
		doneWhen: null,
		planExtra: [
			"```text",
			"Done when: <example>",
			"```",
			"",
			"Done when: node --test tests/a.test.mjs",
		],
	});
	result = run(env, ["check-plan", "TASK-60"]);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
});

test("check-plan exits 2 when backlog/tasks or the task is missing", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));

	const missingTask = run(env, ["check-plan", "TASK-99"]);
	assert.equal(missingTask.status, 2);
	assert.match(missingTask.stderr, /TASK-99/);
	assert.match(missingTask.stderr, /backlog\/tasks/);
	assert.doesNotMatch(missingTask.stderr, /Traceback/);

	rmSync(join(env.root, "backlog"), { recursive: true, force: true });
	const missingDir = run(env, ["check-plan", "TASK-60"]);
	assert.equal(missingDir.status, 2);
	assert.match(missingDir.stderr, /backlog\/tasks/);
	assert.doesNotMatch(missingDir.stderr, /Traceback/);
});

test("check-plan rejects every invalid graph rule class", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));

	const unit = (id, files, waits, check, isolation, turns) =>
		`${id} | files=${files} | waits=${waits} | check=${check} | isolation=${isolation} | turns=${turns}`;
	const cases = [
		{
			name: "missing Graph",
			options: { heading: false, block: null },
			expect: [/missing ### Graph/, /TASK-60/],
		},
		{
			name: "duplicate ID",
			options: {
				block: [
					unit("A", "src/a.py", "none", "node a", "shared", 5),
					unit("A", "src/b.py", "none", "node b", "shared", 5),
				].join("\n"),
			},
			expect: [/duplicate unit id/, /unit A/],
		},
		{
			name: "invalid ID",
			options: {
				block: unit("a", "src/a.py", "none", "node a", "shared", 5),
				fanout: "Fan-out: a in one message.",
			},
			expect: [/id must match/, /unit a/],
		},
		{
			name: "empty files",
			options: { block: unit("A", "", "none", "node a", "shared", 5) },
			expect: [/files is empty/, /unit A/],
		},
		{
			name: "missing key",
			options: {
				block: "A | files=src/a.py | waits=none | check=node a | isolation=shared",
			},
			expect: [/missing turns= field/, /unit A/],
		},
		{
			name: "reordered keys",
			options: {
				block:
					"A | waits=none | files=src/a.py | check=node a | isolation=shared | turns=5",
			},
			expect: [/keys must appear in fixed order/, /unit A/],
		},
		{
			name: "unknown wait",
			options: { block: unit("A", "src/a.py", "Z", "node a", "shared", 5) },
			expect: [/unknown unit Z/, /unit A/],
		},
		{
			name: "cycle",
			options: {
				block: [
					unit("A", "src/a.py", "B", "node a", "shared", 5),
					unit("B", "src/b.py", "A", "node b", "shared", 5),
				].join("\n"),
			},
			expect: [/waits form a cycle/, /unit A/],
		},
		{
			name: "shared file",
			options: {
				block: [
					unit("A", "src/a.py", "none", "node a", "shared", 5),
					unit("B", "src/a.py", "A", "node b", "shared", 5),
				].join("\n"),
			},
			expect: [/already owned by unit A/, /unit B/, /src\/a\.py/],
		},
		{
			name: "bad isolation",
			options: { block: unit("A", "src/a.py", "none", "node a", "container", 5) },
			expect: [/isolation 'container'/, /shared, worktree, or workspace/, /unit A/],
		},
		{
			name: "zero turns",
			options: { block: unit("A", "src/a.py", "none", "node a", "shared", 0) },
			expect: [/positive integer/, /unit A/],
		},
		{
			name: "empty check",
			options: { block: unit("A", "src/a.py", "none", "", "shared", 5) },
			expect: [/check is empty/, /unit A/],
		},
		{
			name: "check with pipe",
			options: {
				block: unit("A", "src/a.py", "none", "echo x | grep x", "shared", 5),
			},
			expect: [/check must not contain ' \| '/, /unit A/],
		},
		{
			name: "missing Fan-out",
			options: { fanout: null },
			expect: [/missing Fan-out: line/, /TASK-60/],
		},
		{
			name: "Fan-out order contradicting waits",
			options: { fanout: "Fan-out: B, A in one message." },
			expect: [/appears before waited-on unit A/, /unit B/],
		},
		{
			name: "missing unit in Fan-out",
			options: { fanout: "Fan-out: A in one message." },
			expect: [/missing from the Fan-out: line/, /unit B/],
		},
		{
			name: "heading with no fenced block",
			options: { heading: true, block: null },
			expect: [/no fenced rig-graph block/, /TASK-60/],
		},
		{
			name: "unterminated fence",
			options: { block: DEFAULT_BLOCK, fanout: null, closeFence: false },
			expect: [/unterminated rig-graph block/, /TASK-60/],
		},
		{
			name: "empty rig-graph block",
			options: { block: "" },
			expect: [/no units/, /TASK-60/],
		},
		{
			name: "empty waits",
			options: { block: unit("A", "src/a.py", "", "node a", "shared", 5) },
			expect: [/waits is empty/, /unit A/],
		},
		{
			name: "empty unit id segment in waits",
			options: { block: unit("A", "src/a.py", "A,,B", "node a", "shared", 5) },
			expect: [/waits has an empty unit id/, /unit A/],
		},
		{
			name: "missing isolation",
			options: {
				block: "A | files=src/a.py | waits=none | check=node a | turns=5",
			},
			expect: [/isolation=/, /unit A/],
		},
		{
			name: "empty path segment in files",
			options: {
				block: unit("A", "src/a.py,,src/b.py", "none", "node a", "shared", 5),
			},
			expect: [/files has an empty path/, /unit A/],
		},
		{
			name: "self wait",
			options: {
				block: unit("A", "src/a.py", "A", "node a", "shared", 5),
				fanout: "Fan-out: A in one message.",
			},
			expect: [/waits on itself/, /unit A/],
		},
		{
			name: "extra field after turns",
			options: {
				block: `${unit("A", "src/a.py", "none", "node a", "shared", 5)} | extra=1`,
			},
			expect: [/unexpected extra field/, /unit A/],
		},
		{
			name: "expected check at field 4",
			options: {
				block: "A | files=src/a.py | waits=none | isolation=shared | turns=5",
			},
			expect: [/expected check= at field 4/, /unit A/],
		},
		{
			name: "huge digit turns",
			options: {
				block: unit("A", "src/a.py", "none", "node a", "shared", "9".repeat(5000)),
			},
			expect: [/positive integer/, /unit A/],
		},
		{
			name: "first Fan-out line trap",
			options: {
				fanout: "Fan-out: A, B in one message.\nFan-out: B, A trap.",
			},
			expect: [/appears before waited-on unit A/, /unit B/],
		},
		{
			name: "single unit Fan-out lists wrong ID",
			options: {
				block: unit("A", "src/a.py", "none", "node a", "shared", 5),
				fanout: "Fan-out: B in one message.",
			},
			expect: [/missing from the Fan-out: line/, /unit A/],
		},
	];

	for (const entry of cases) {
		writeTask(env.root, entry.options);
		const result = run(env, ["check-plan", "TASK-60"]);
		assert.equal(result.status, 1, `${entry.name}: ${result.stderr}`);
		for (const pattern of entry.expect) {
			assert.match(result.stderr, pattern, `${entry.name}: ${result.stderr}`);
		}
		assert.doesNotMatch(result.stderr, /Traceback/, entry.name);
	}
});

test("report --json prints session metrics, excludes children, and groups marks", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	writeLedgerRaw(env, sampleLedger());

	const result = run(env, ["report", "--json", "--sessions", env.sessionsDir]);
	assert.equal(result.status, 0, result.stderr);
	const data = JSON.parse(result.stdout);
	assert.deepEqual(Object.keys(data).sort(), ["child_sessions", "marks", "sessions"]);
	assert.equal(data.child_sessions, 1);
	assert.equal(data.sessions.length, 1);

	const session = data.sessions[0];
	assert.equal(session.id, "sess-top");
	assert.equal(session.cwd, "/tmp/repo");
	assert.equal(session.start, iso(env.startMs));
	assert.equal(session.end, iso(env.startMs + 60000));
	assert.equal(session.wall_seconds, 60);
	assert.equal(session.assistant_turns, 1);
	assert.equal(session.tool_calls, 1);
	assert.equal(session.tool_seconds, 1.5);
	assert.deepEqual(session.tokens, {
		input: 100,
		output: 20,
		cacheRead: 5,
		cacheWrite: 3,
		reasoning: 2,
	});
	assert.equal(session.cost, 0.25);
	assert.equal(session.compactions, 1);
	assert.deepEqual(session.agent_calls, { implementer: 1 });
	assert.equal(session.bad_lines, 0);

	assert.deepEqual(data.marks, {
		"TASK-60": { phases: ["plan", "commit"], elapsed_seconds: 60 },
	});

	const human = run(env, ["report", "--sessions", env.sessionsDir]);
	assert.equal(human.status, 0, human.stderr);
	assert.match(human.stdout, /sess-top/);
	assert.match(human.stdout, /1 top-level, 1 child, 0 skipped line/);
	assert.match(human.stdout, /TASK-60\s+phases: plan -> commit/);
});

test("report skips and counts unparseable JSONL lines", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	writeLedgerRaw(env, sampleLedger());
	const top = join(env.sessionsDir, "project", "top.jsonl");
	writeFileSync(top, `${readFileSync(top, "utf8")}not json\n123\n\n`);

	const result = run(env, ["report", "--json", "--sessions", env.sessionsDir]);
	assert.equal(result.status, 0, result.stderr);
	const data = JSON.parse(result.stdout);
	assert.equal(data.sessions.length, 1);
	assert.equal(data.sessions[0].bad_lines, 2);
	assert.equal(data.sessions[0].wall_seconds, 60);
	assert.equal(data.sessions[0].assistant_turns, 1);

	const human = run(env, ["report", "--sessions", env.sessionsDir]);
	assert.equal(human.status, 0, human.stderr);
	assert.match(human.stdout, /2 skipped line\(s\)/);
});

test("report counts invalid UTF-8 lines and still detects child headers", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	writeLedgerRaw(env, sampleLedger());
	const dir = join(env.root, "binary-sessions");
	mkdirSync(dir, { recursive: true });
	const topPath = join(dir, "top-binary.jsonl");
	const topLines = simpleSessionLines({
		id: "sess-binary",
		startMs: env.startMs,
		usage: { input: 7, output: 3 },
	});
	writeFileSync(
		topPath,
		Buffer.concat([
			Buffer.from(`${JSON.stringify(topLines[0])}\n`, "utf8"),
			Buffer.from([0xff, 0xfe, 0x0a]),
			Buffer.from(`${JSON.stringify(topLines[1])}\n`, "utf8"),
		]),
	);
	const childPath = join(dir, "child-binary.jsonl");
	const childHeader = simpleSessionLines({
		id: "sess-binary-child",
		startMs: env.startMs + 1000,
		parentSession: topPath,
	})[0];
	writeFileSync(
		childPath,
		Buffer.concat([
			Buffer.from(`${JSON.stringify(childHeader)}\n`, "utf8"),
			Buffer.from([0xff, 0xfe, 0x0a]),
		]),
	);

	const result = run(env, ["report", "--json", "--sessions", dir]);
	assert.equal(result.status, 0, result.stderr);
	const data = JSON.parse(result.stdout);
	assert.equal(data.sessions.length, 1);
	const session = data.sessions[0];
	assert.equal(session.id, "sess-binary");
	assert.equal(session.bad_lines, 1);
	assert.equal(session.assistant_turns, 1);
	assert.deepEqual(session.tokens, {
		input: 7,
		output: 3,
		cacheRead: 0,
		cacheWrite: 0,
		reasoning: 0,
	});
	assert.equal(data.child_sessions, 1);

	const human = run(env, ["report", "--sessions", dir]);
	assert.equal(human.status, 0, human.stderr);
	assert.match(human.stdout, /1 top-level, 1 child, 1 skipped line/);
});

test("report uses a numeric message timestamp when an event top timestamp is unparseable", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	writeLedgerRaw(env, sampleLedger());
	const dir = join(env.root, "event-bad-ts");
	const startMs = Math.floor(env.startMs / 1000) * 1000 + 500;
	const endMs = startMs + 30000;
	writeSession(dir, "top.jsonl", [
		{
			type: "session",
			version: 3,
			id: "sess-bad-event-ts",
			timestamp: iso(startMs),
			cwd: "/tmp/repo",
		},
		{
			type: "message",
			id: "bad-event-ts-assistant",
			timestamp: "garbage-date",
			message: {
				role: "assistant",
				content: [{ type: "text", text: "ok" }],
				usage: { input: 5, output: 2 },
				timestamp: endMs,
			},
		},
	]);
	const result = run(env, ["report", "--json", "--sessions", dir]);
	assert.equal(result.status, 0, result.stderr);
	const session = JSON.parse(result.stdout).sessions[0];
	assert.equal(session.id, "sess-bad-event-ts");
	assert.notEqual(session.end, "garbage-date");
	assert.match(session.end, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/);
	assert.equal(Date.parse(session.end), endMs);
	assert.equal(session.wall_seconds, 30);
	assert.equal(session.bad_lines, 0);
});

test("report starts a session at the first valid event when the header timestamp is unparseable", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	writeLedgerRaw(env, sampleLedger());
	const dir = join(env.root, "header-bad-ts");
	const firstMs = Math.floor(env.startMs / 1000) * 1000 + 250;
	const lastMs = firstMs + 15000;
	writeSession(dir, "top.jsonl", [
		{
			type: "session",
			version: 3,
			id: "sess-bad-header-ts",
			timestamp: "garbage-date",
			cwd: "/tmp/repo",
		},
		{
			type: "message",
			id: "bad-header-ts-user",
			timestamp: iso(firstMs),
			message: { role: "user", content: [{ type: "text", text: "go" }] },
		},
		{
			type: "message",
			id: "bad-header-ts-assistant",
			timestamp: iso(lastMs),
			message: {
				role: "assistant",
				content: [{ type: "text", text: "ok" }],
				usage: { input: 4, output: 1 },
			},
		},
	]);
	const result = run(env, ["report", "--json", "--sessions", dir]);
	assert.equal(result.status, 0, result.stderr);
	const session = JSON.parse(result.stdout).sessions[0];
	assert.equal(session.id, "sess-bad-header-ts");
	assert.equal(session.start, iso(firstMs));
	assert.notEqual(session.start, "garbage-date");
	assert.equal(session.end, iso(lastMs));
	assert.equal(session.wall_seconds, 15);
	assert.equal(session.bad_lines, 0);
});

test("report --limit keeps the last top-level sessions by start", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	writeLedgerRaw(env, sampleLedger());
	writeSession(
		env.sessionsDir,
		"project/old.jsonl",
		sessionLines({ id: "sess-old", startMs: env.startMs - 3600000 }),
	);

	const result = run(env, [
		"report",
		"--json",
		"--sessions",
		env.sessionsDir,
		"--limit",
		"1",
	]);
	assert.equal(result.status, 0, result.stderr);
	const data = JSON.parse(result.stdout);
	assert.equal(data.sessions.length, 1);
	assert.equal(data.sessions[0].id, "sess-top");
	assert.equal(data.child_sessions, 1);

	const invalid = run(env, [
		"report",
		"--json",
		"--sessions",
		env.sessionsDir,
		"--limit",
		"0",
	]);
	assert.equal(invalid.status, 2);
	assert.match(invalid.stderr, /--limit/);
	assert.doesNotMatch(invalid.stderr, /Traceback/);
});

test("report and brief exit 2 for a missing explicit sessions directory", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const missing = join(env.root, "no-sessions");

	const report = run(env, ["report", "--sessions", missing]);
	assert.equal(report.status, 2);
	assert.match(report.stderr, /no-sessions/);
	assert.match(report.stderr, /does not exist/);
	assert.doesNotMatch(report.stderr, /Traceback/);

	const brief = run(env, ["brief", "--sessions", missing]);
	assert.equal(brief.status, 2);
	assert.match(brief.stderr, /no-sessions/);
	assert.match(brief.stderr, /does not exist/);
	assert.doesNotMatch(brief.stderr, /Traceback/);
});

test("report and brief return zeros on an empty directory or missing default", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const empty = join(env.root, "empty-sessions");
	mkdirSync(empty, { recursive: true });

	const emptyReport = run(env, ["report", "--json", "--sessions", empty]);
	assert.equal(emptyReport.status, 0, emptyReport.stderr);
	assert.deepEqual(JSON.parse(emptyReport.stdout), {
		sessions: [],
		child_sessions: 0,
		marks: {},
	});

	const emptyBriefJson = run(env, ["brief", "--json", "--sessions", empty]);
	assert.equal(emptyBriefJson.status, 0, emptyBriefJson.stderr);
	assert.deepEqual(JSON.parse(emptyBriefJson.stdout), {
		marks: 0,
		sessions: 0,
		child_sessions: 0,
		tasks: 0,
		median_wall_minutes: 0,
		tokens: 0,
		cost: 0,
		ledger: env.ledgerDir,
	});

	const emptyBrief = run(env, ["brief", "--sessions", empty]);
	assert.equal(emptyBrief.status, 0, emptyBrief.stderr);
	assert.match(emptyBrief.stdout, /0 mark\(s\)/);
	assert.match(emptyBrief.stdout, /0 session\(s\)/);
	assert.match(emptyBrief.stdout, /0 child session\(s\) in 14d/);
	assert.match(emptyBrief.stdout, /0 task\(s\)/);
	assert.match(emptyBrief.stdout, /median 0 min/);
	assert.match(emptyBrief.stdout, /0 tokens/);
	assert.match(emptyBrief.stdout, /cost 0/);
	assert.ok(emptyBrief.stdout.includes(env.ledgerDir), emptyBrief.stdout);

	const slug = env.root.replace(/^\//, "").replaceAll("/", "-");
	const defaultDir = join(env.homeDir, ".pi", "agent", "sessions", `--${slug}--`);
	const missingBrief = run(env, ["brief"]);
	assert.equal(missingBrief.status, 0, missingBrief.stderr);
	assert.match(missingBrief.stdout, /0 session\(s\)/);
	assert.match(missingBrief.stdout, /median 0 min/);
	assert.ok(missingBrief.stdout.includes(defaultDir), missingBrief.stdout);
	assert.match(missingBrief.stdout, /\(missing\)/);

	const missingReport = run(env, ["report"]);
	assert.equal(missingReport.status, 0, missingReport.stderr);
	assert.ok(missingReport.stdout.includes(defaultDir), missingReport.stdout);
	assert.match(missingReport.stdout, /\(missing;/);
});

test("brief reports real metrics and the ledger path", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	writeLedgerRaw(env, sampleLedger());

	const result = run(env, ["brief", "--json", "--sessions", env.sessionsDir]);
	assert.equal(result.status, 0, result.stderr);
	const data = JSON.parse(result.stdout);
	assert.deepEqual(data, {
		marks: 2,
		sessions: 1,
		child_sessions: 1,
		tasks: 1,
		median_wall_minutes: 1,
		tokens: 128,
		cost: 0.25,
		ledger: env.ledgerDir,
	});

	const human = run(env, ["brief", "--sessions", env.sessionsDir]);
	assert.equal(human.status, 0, human.stderr);
	assert.equal(human.stdout.trim().split("\n").length, 1);
	assert.match(human.stdout, /2 mark\(s\)/);
	assert.match(human.stdout, /1 session\(s\) in 14d/);
	assert.match(human.stdout, /1 child session\(s\) in 14d/);
	assert.match(human.stdout, /1 task\(s\)/);
	assert.match(human.stdout, /median 1(?:\.0)? min/);
	assert.match(human.stdout, /128 tokens/);
	assert.match(human.stdout, /cost 0\.25/);
	assert.ok(human.stdout.includes(env.ledgerDir), human.stdout);
});

test("graph prints Mermaid and JSON with mark and unit nodes", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	writeLedgerRaw(env, sampleLedger());

	const mermaid = run(env, ["graph", "--task", "TASK-60"]);
	assert.equal(mermaid.status, 0, mermaid.stderr);
	assert.match(mermaid.stdout, /```mermaid/);
	assert.match(mermaid.stdout, /flowchart LR/);
	assert.match(mermaid.stdout, /TASK-60 plan/);
	assert.match(mermaid.stdout, /TASK-60 commit/);
	assert.match(mermaid.stdout, /A\["A"\]/);
	assert.match(mermaid.stdout, /B\["B"\]/);
	assert.match(mermaid.stdout, /A --> B/);

	const json = run(env, ["graph", "--task", "TASK-60", "--json"]);
	assert.equal(json.status, 0, json.stderr);
	const data = JSON.parse(json.stdout);
	assert.deepEqual(
		data.units.map((unit) => unit.id),
		["A", "B"],
	);
	assert.deepEqual(data.edges, [{ from: "A", to: "B" }]);
	assert.deepEqual(
		data.marks.map((mark) => mark.phase),
		["plan", "commit"],
	);

	const missingTask = run(env, ["graph", "--task", "TASK-99"]);
	assert.equal(missingTask.status, 2);
	assert.match(missingTask.stderr, /TASK-99/);
	assert.doesNotMatch(missingTask.stderr, /Traceback/);
});

test("missing ledger reads as empty across report, brief, graph, and check", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));

	const report = run(env, ["report", "--json", "--sessions", env.sessionsDir]);
	assert.equal(report.status, 0, report.stderr);
	const reportData = JSON.parse(report.stdout);
	assert.deepEqual(reportData.marks, {});
	assert.equal(reportData.sessions.length, 1);

	const brief = run(env, ["brief", "--json", "--sessions", env.sessionsDir]);
	assert.equal(brief.status, 0, brief.stderr);
	const briefData = JSON.parse(brief.stdout);
	assert.equal(briefData.marks, 0);
	assert.equal(briefData.tasks, 0);

	const graph = run(env, ["graph", "--task", "TASK-60", "--json"]);
	assert.equal(graph.status, 0, graph.stderr);
	const graphData = JSON.parse(graph.stdout);
	assert.deepEqual(graphData.marks, []);
	assert.equal(graphData.units.length, 2);

	const graphMermaid = run(env, ["graph", "--task", "TASK-60"]);
	assert.equal(graphMermaid.status, 0, graphMermaid.stderr);
	assert.match(graphMermaid.stdout, /flowchart LR/);
	assert.doesNotMatch(graphMermaid.stdout, /mark0/);

	const check = run(env, ["check"]);
	assert.equal(check.status, 0, check.stderr);
	assert.equal(check.stdout.trim(), "ledger: 0 event(s), 0 problem(s)");
});

test("check validates every ledger line and reports line numbers", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));

	const missing = run(env, ["check"]);
	assert.equal(missing.status, 0, missing.stderr);
	assert.equal(missing.stdout.trim(), "ledger: 0 event(s), 0 problem(s)");

	writeLedgerRaw(env, sampleLedger());
	const clean = run(env, ["check"]);
	assert.equal(clean.status, 0, clean.stderr);
	assert.equal(clean.stdout.trim(), "ledger: 2 event(s), 0 problem(s)");

	writeLedgerRaw(env, [sampleLedger()[0], "not json"]);
	const corrupt = run(env, ["check"]);
	assert.equal(corrupt.status, 1);
	assert.match(corrupt.stderr, /line 2/);
	assert.match(corrupt.stderr, /invalid JSON/);
	assert.doesNotMatch(corrupt.stderr, /Traceback/);

	writeLedgerRaw(env, [
		{ schema: 3, event: "mark", ts: "2026-12-22T10:00:00Z", phase: "plan", task: "TASK-1" },
		{ schema: 1, event: "other", ts: "2026-12-22T10:00:00Z", phase: "plan", task: "TASK-1" },
		{ schema: 1, event: "mark", ts: "2026-12-22T10:00:00Z", phase: "bogus", task: "TASK-1" },
		{ schema: 1, event: "mark", ts: "yesterday", phase: "plan", task: "TASK-1" },
		{ schema: 1, event: "mark", phase: "plan", task: "TASK-1" },
		{ schema: 1, event: "mark", ts: "2026-12-22T10:00:00Z", task: "TASK-1" },
	]);
	const invalid = run(env, ["check"]);
	assert.equal(invalid.status, 1);
	for (const [line, pattern] of [
		[1, /schema must be 1 or 2/],
		[2, /event must be "mark"/],
		[3, /phase 'bogus'/],
		[4, /not an ISO timestamp/],
		[5, /missing required field ts/],
		[6, /missing required field phase/],
	]) {
		assert.match(invalid.stderr, new RegExp(`line ${line}:`), invalid.stderr);
		assert.match(invalid.stderr, pattern, invalid.stderr);
	}
	assert.doesNotMatch(invalid.stderr, /Traceback/);
});

test("two sequential marks append in order and check reports two events", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const events = join(env.ledgerDir, "events.jsonl");

	const first = run(env, ["mark", "plan", "--task", "TASK-60"]);
	assert.equal(first.status, 0, first.stderr);
	const second = run(env, ["mark", "plan-review", "--task", "TASK-60"]);
	assert.equal(second.status, 0, second.stderr);

	const lines = readFileSync(events, "utf8").trim().split("\n");
	assert.equal(lines.length, 2);
	const records = lines.map((line) => JSON.parse(line));
	assert.deepEqual(
		records.map((record) => record.phase),
		["plan", "plan-review"],
	);
	assert.equal(records[0].task, "TASK-60");
	assert.equal(records[1].task, "TASK-60");

	const checked = run(env, ["check"]);
	assert.equal(checked.status, 0, checked.stderr);
	assert.match(checked.stdout, /ledger: 2 event\(s\), 0 problem\(s\)/);
});

test("mark accepts every phase in graph order and rejects invalid input without a traceback", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));

	for (const badTask of ["60", "TASK-XX"]) {
		const bad = run(env, ["mark", "plan", "--task", badTask]);
		assert.equal(bad.status, 2);
		assert.match(bad.stderr, /--task/);
		assert.match(bad.stderr, /TASK-\d+/);
		assert.doesNotMatch(bad.stderr, /Traceback/);
	}
	const missingTask = run(env, ["mark", "plan"]);
	assert.equal(missingTask.status, 2);
	assert.match(missingTask.stderr, /--task/);
	assert.doesNotMatch(missingTask.stderr, /Traceback/);

	const unknown = run(env, ["bogus"]);
	assert.equal(unknown.status, 2);
	assert.match(unknown.stderr, /bogus/);
	assert.doesNotMatch(unknown.stderr, /Traceback/);

	for (const legacy of ["proceed", "invariants", "dispatch", "handoff"]) {
		const refused = run(env, ["mark", legacy, "--task", "TASK-60"]);
		assert.equal(refused.status, 2, `${legacy} was accepted by mark`);
		assert.match(refused.stderr, /unknown phase/);
		assert.match(refused.stderr, /build/);
		assert.doesNotMatch(refused.stderr, /Traceback/);
	}

	const trimmed = run(env, ["mark", "plan", "--task", " TASK-60 "]);
	assert.equal(trimmed.status, 0, trimmed.stderr);
	const trimmedRecord = JSON.parse(trimmed.stdout);
	assert.equal(trimmedRecord.task, "TASK-60");
	assert.deepEqual(Object.keys(trimmedRecord).sort(), [
		"event",
		"phase",
		"schema",
		"task",
		"ts",
	]);

	const walk = [
		["stop", null],
		["plan-review", null],
		["build", null],
		["review", "fail"],
		["build", null],
		["review", null],
		["verify", null],
		["commit", null],
	];
	for (const [phase, status] of walk) {
		const args = ["mark", phase, "--task", "TASK-60"];
		if (status) args.push("--status", status);
		const marked = run(env, args);
		assert.equal(marked.status, 0, `${phase}: ${marked.stderr}`);
		const record = JSON.parse(marked.stdout);
		assert.equal(record.phase, phase);
		assert.equal(record.task, "TASK-60");
		if (status) {
			assert.equal(record.status, status);
			assert.deepEqual(Object.keys(record).sort(), [
				"event",
				"phase",
				"schema",
				"status",
				"task",
				"ts",
			]);
		} else {
			assert.equal("status" in record, false);
			assert.deepEqual(Object.keys(record).sort(), [
				"event",
				"phase",
				"schema",
				"task",
				"ts",
			]);
		}
	}
	const checked = run(env, ["check"]);
	assert.equal(checked.status, 0, checked.stderr);
	assert.match(checked.stdout, /ledger: 9 event\(s\), 0 problem\(s\)/);
});

test("next derives every workflow node and terminal state from task marks", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const keys = [
		"branches",
		"failed",
		"mark",
		"note",
		"phase",
		"problems",
		"reason",
		"state",
		"step",
		"task",
		"title",
	];
	const base = {
		task: "TASK-60",
		state: "next",
		step: 1,
		phase: "plan",
		title: "Write the plan",
		mark: "plan",
		failed: false,
		branches: [],
		reason: "",
		note: "",
		problems: [],
	};
	const readNext = (marks) => {
		if (marks === null) {
			rmSync(join(env.ledgerDir, "events.jsonl"), { force: true });
		} else {
			writeLedgerRaw(env, marks);
		}
		const result = run(env, ["next", "--task", "TASK-60", "--json"]);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(result.stderr, "");
		const data = JSON.parse(result.stdout);
		assert.deepEqual(Object.keys(data).sort(), keys);
		return data;
	};
	const ts = (n) => `2026-12-22T10:00:0${n}Z`;
	const plan = markRecord("plan", ts(0));
	const planReview = markRecord("plan-review", ts(1));
	const build = markRecord("build", ts(2));
	const review = markRecord("review", ts(3));
	const verify = markRecord("verify", ts(4));
	const commit = markRecord("commit", ts(5));
	const verifyFailed = {
		...base,
		step: 5,
		phase: "verify",
		title: "Verify and stop",
		mark: null,
		failed: true,
		branches: ["step 1 plan defect", "step 3 build defect"],
	};
	const cases = [
		{ marks: null, expected: base },
		{
			marks: [plan],
			expected: { ...base, step: 2, phase: "plan-review", title: "Review the plan", mark: "plan-review" },
		},
		{
			marks: [plan, planReview],
			expected: { ...base, step: 3, phase: "build", title: "Build units with tests first", mark: "build" },
		},
		{ marks: [plan, { ...planReview, status: "fail" }], expected: base },
		{
			marks: [plan, { ...planReview, status: "fail", ts: ts(1) }, { ...plan, ts: ts(2) }, { ...planReview, status: "fail", ts: ts(3) }],
			expected: {
				...base,
				state: "stopped",
				step: 2,
				phase: "plan-review",
				title: "Review the plan",
				mark: null,
				reason: "plan-review must-fix cap reached",
			},
		},
		{
			marks: [plan, planReview, build],
			expected: { ...base, step: 4, phase: "review", title: "Review", mark: "review" },
		},
		{
			marks: [plan, planReview, build, review],
			expected: { ...base, step: 5, phase: "verify", title: "Verify and stop", mark: "verify" },
		},
		{
			marks: [plan, planReview, build, { ...review, status: "fail" }],
			expected: { ...base, step: 3, phase: "build", title: "Build units with tests first", mark: "build" },
		},
		{
			marks: [
				plan,
				planReview,
				build,
				{ ...review, status: "fail", ts: ts(3) },
				{ ...build, ts: ts(4) },
				{ ...review, status: "fail", ts: ts(5) },
			],
			expected: {
				...base,
				state: "stopped",
				step: 4,
				phase: "review",
				title: "Review",
				mark: null,
				reason: "review must-fix cap reached",
			},
		},
		{
			marks: [plan, planReview, build, review, { ...verify, status: "fail" }],
			expected: verifyFailed,
		},
		{
			marks: [plan, planReview, build, review, verify],
			expected: { ...base, step: 6, phase: "commit", title: "Hand off and commit once", mark: "commit" },
		},
		{
			marks: [plan, planReview, build, review, verify, commit],
			expected: {
				...base,
				state: "done",
				step: 6,
				phase: "commit",
				title: "Hand off and commit once",
				mark: null,
			},
		},
		{
			marks: [{ ...plan, status: "fail" }],
			expected: { ...base, step: 2, phase: "plan-review", title: "Review the plan", mark: "plan-review" },
		},
		{
			marks: [markRecord("stop", ts(9), { note: "needs user" })],
			expected: {
				...base,
				state: "stopped",
				reason: "stop condition reached",
				note: "needs user",
			},
		},
		{
			marks: [plan, markRecord("stop", ts(9), { note: "needs user" })],
			expected: {
				...base,
				state: "stopped",
				step: 2,
				phase: "plan-review",
				title: "Review the plan",
				mark: "plan-review",
				reason: "stop condition reached",
				note: "needs user",
			},
		},
		{
			marks: [
				plan,
				markRecord("stop", ts(9), { note: "first" }),
				markRecord("stop", "2026-12-22T10:00:10Z", { note: "last" }),
			],
			expected: {
				...base,
				state: "stopped",
				step: 2,
				phase: "plan-review",
				title: "Review the plan",
				mark: "plan-review",
				reason: "stop condition reached",
				note: "last",
			},
		},
		{
			marks: [
				plan,
				planReview,
				build,
				review,
				{ ...verify, status: "fail" },
				markRecord("stop", ts(9), { note: "needs user" }),
			],
			expected: {
				...verifyFailed,
				state: "stopped",
				reason: "stop condition reached",
				note: "needs user",
			},
		},
		{
			marks: [
				plan,
				{ ...planReview, status: "fail", ts: ts(1) },
				{ ...plan, ts: ts(2) },
				{ ...planReview, status: "fail", ts: ts(3) },
				markRecord("stop", ts(9), { note: "needs user" }),
			],
			expected: {
				...base,
				state: "stopped",
				step: 2,
				phase: "plan-review",
				title: "Review the plan",
				mark: null,
				reason: "plan-review must-fix cap reached",
				note: "needs user",
			},
		},
	];
	for (const entry of cases) {
		assert.deepEqual(readNext(entry.marks), entry.expected);
	}
	const outOfOrder = readNext([
		{ ...commit, ts: ts(2) },
		{ ...plan, ts: ts(1) },
	]);
	assert.equal(outOfOrder.state, "done");
});

test("next prints the mark command, gates the plan before review, and skips the gate after review", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const assertVerifyCommands = (output) => {
		assert.deepEqual(
			[
				...output.matchAll(
					/python3 -I \S+ (mark [a-z-]+ --task TASK-60)(?=[,;])/g,
				),
			].map((match) => match[1]),
			["mark plan --task TASK-60", "mark build --task TASK-60"],
		);
		assert.doesNotMatch(
			output,
			/mark (?:proceed|invariants|dispatch|handoff|plan-review|review|verify|commit) --task TASK-60/,
		);
	};

	let result = run(env, ["next", "--task", "TASK-60"]);
	assert.equal(result.status, 0, result.stderr);
	assert.match(
		result.stdout.trim(),
		/^TASK-60: next step 1 Write the plan; record: python3 -I \S+ mark plan --task TASK-60$/,
	);
	assert.equal(result.stderr, "");

	writeLedgerRaw(env, [markRecord("verify", "2026-12-22T10:00:00Z", { status: "fail" })]);
	result = run(env, ["next", "--task", "TASK-60", "--json"]);
	assert.equal(result.status, 0, result.stderr);
	const failedPayload = JSON.parse(result.stdout);
	assert.equal(failedPayload.state, "next");
	assert.equal(failedPayload.step, 5);
	assert.equal(failedPayload.phase, "verify");
	assert.equal(failedPayload.mark, null);
	assert.equal(failedPayload.failed, true);
	assert.deepEqual(failedPayload.branches, [
		"step 1 plan defect",
		"step 3 build defect",
	]);
	result = run(env, ["next", "--task", "TASK-60"]);
	assert.equal(result.status, 0, result.stderr);
	assert.match(
		result.stdout,
		/verify failed: fix the owning node \(step 1 plan defect, or step 3 build defect\)/,
	);
	assert.match(result.stdout, /mark plan --task TASK-60/);
	assert.match(result.stdout, /mark build --task TASK-60/);
	assert.doesNotMatch(result.stdout, /mark invariants --task TASK-60/);
	assert.match(result.stdout, /review runs again before verify/);
	assertVerifyCommands(result.stdout);

	writeLedgerRaw(env, [
		...chainRecords("TASK-60", PHASES.slice(0, 5), { verify: { status: "fail" } }),
		markRecord("stop", "2026-12-22T10:01:00Z", { note: "needs user" }),
	]);
	result = run(env, ["next", "--task", "TASK-60"]);
	assert.equal(result.status, 0, result.stderr);
	assert.match(result.stdout, /mark plan --task TASK-60/);
	assert.match(result.stdout, /mark build --task TASK-60/);
	assert.doesNotMatch(result.stdout, /mark invariants --task TASK-60/);
	assert.match(result.stdout, /review runs again before verify/);
	assertVerifyCommands(result.stdout);
	assert.doesNotMatch(result.stdout, /resume:/);

	rmSync(join(env.ledgerDir, "events.jsonl"), { force: true });
	writeTask(env.root, { doneWhen: null });
	result = run(env, ["next", "--task", "TASK-60"]);
	assert.equal(result.status, 1);
	assert.match(
		result.stdout,
		/TASK-60: plan gate fails; fix the plan and rerun check-plan TASK-60/,
	);
	assert.match(result.stderr, /missing a Done when: line/);
	assert.doesNotMatch(result.stderr, /Traceback/);

	result = run(env, ["next", "--task", "TASK-60", "--json"]);
	assert.equal(result.status, 1);
	assert.equal(result.stderr, "");
	const gate = JSON.parse(result.stdout);
	assert.equal(gate.state, "gate");
	assert.equal(gate.step, 1);
	assert.equal(gate.phase, "plan");
	assert.equal(gate.title, "Write the plan");
	assert.equal(gate.mark, "plan");
	assert.equal(Array.isArray(gate.problems), true);
	assert.ok(gate.problems.some((problem) => problem.includes("Done when")));

	writeLedgerRaw(env, [
		markRecord("plan", "2026-12-22T10:00:00Z"),
		markRecord("plan-review", "2026-12-22T10:01:00Z"),
	]);
	writeTask(env.root, { doneWhen: null });
	result = run(env, ["next", "--task", "TASK-60", "--json"]);
	assert.equal(result.status, 0, result.stderr);
	const skipped = JSON.parse(result.stdout);
	assert.equal(skipped.state, "next");
	assert.equal(skipped.step, 3);
	assert.equal(skipped.phase, "build");

	let missing = run(env, ["next", "--task", "TASK-99"]);
	assert.equal(missing.status, 2);
	assert.match(missing.stderr, /TASK-99/);
	assert.match(missing.stderr, /backlog\/tasks/);
	assert.doesNotMatch(missing.stderr, /Traceback/);

	writeLedgerRaw(env, [markRecord("plan", "2026-12-22T10:00:00Z"), "not json"]);
	missing = run(env, ["next", "--task", "TASK-60"]);
	assert.equal(missing.status, 2);
	assert.match(missing.stderr, /line 2/);
	assert.match(missing.stderr, /invalid JSON/);
	assert.match(missing.stderr, /check/);
	assert.doesNotMatch(missing.stderr, /Traceback/);
	assert.equal(missing.stdout, "");
});

test("next leaves the ledger absent or byte-identical", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const events = join(env.ledgerDir, "events.jsonl");

	const fresh = run(env, ["next", "--task", "TASK-60", "--json"]);
	assert.equal(fresh.status, 0, fresh.stderr);
	assert.equal(existsSync(events), false);

	writeLedgerRaw(env, [markRecord("plan", "2026-12-22T10:00:00Z")]);
	const before = readFileSync(events, "utf8");
	assert.ok(before.length > 0);
	const existing = run(env, ["next", "--task", "TASK-60", "--json"]);
	assert.equal(existing.status, 0, existing.stderr);
	assert.equal(readFileSync(events, "utf8"), before);
});

test("next gates step 2 when only the plan mark exists", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	writeLedgerRaw(env, [markRecord("plan", "2026-12-22T10:00:00Z")]);
	writeTask(env.root, { doneWhen: null });

	const human = run(env, ["next", "--task", "TASK-60"]);
	assert.equal(human.status, 1);
	assert.equal(
		human.stdout.trim(),
		"TASK-60: plan gate fails; fix the plan and rerun check-plan TASK-60",
	);
	assert.match(human.stderr, /missing a Done when: line/);
	assert.doesNotMatch(human.stderr, /Traceback/);

	const json = run(env, ["next", "--task", "TASK-60", "--json"]);
	assert.equal(json.status, 1);
	assert.equal(json.stderr, "");
	const gate = JSON.parse(json.stdout);
	assert.equal(gate.state, "gate");
	assert.equal(gate.step, 1);
	assert.equal(gate.phase, "plan");
	assert.equal(gate.title, "Write the plan");
	assert.equal(gate.mark, "plan");
	assert.ok(gate.problems.some((problem) => problem.includes("Done when")));
});

test("next prints done and stopped human lines without duplicating the note", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));

	writeLedgerRaw(env, [markRecord("commit", "2026-12-22T10:00:00Z")]);
	let result = run(env, ["next", "--task", "TASK-60"]);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	assert.equal(result.stdout.trim(), "TASK-60: done at step 6 (commit marked).");

	writeLedgerRaw(env, [markRecord("stop", "2026-12-22T10:00:00Z", { note: "needs user" })]);
	result = run(env, ["next", "--task", "TASK-60"]);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	assert.match(
		result.stdout.trim(),
		/^TASK-60: stopped; stop condition reached; resume: python3 -I \S+ mark plan --task TASK-60; note: needs user$/,
	);
	assert.equal(result.stdout.split("needs user").length - 1, 1);

	writeLedgerRaw(env, [markRecord("stop", "2026-12-22T10:00:00Z")]);
	const json = run(env, ["next", "--task", "TASK-60", "--json"]);
	assert.equal(json.status, 0, json.stderr);
	const data = JSON.parse(json.stdout);
	assert.equal(data.state, "stopped");
	assert.equal(data.reason, "stop condition reached");
	assert.equal(data.note, "");
	assert.equal(data.phase, "plan");
	assert.equal(data.mark, "plan");
	result = run(env, ["next", "--task", "TASK-60"]);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	assert.match(
		result.stdout.trim(),
		/^TASK-60: stopped; stop condition reached; resume: python3 -I \S+ mark plan --task TASK-60$/,
	);
});

test("check-plan accepts workspace isolation, multi-ID waits, prose fan-out, and single-unit fan-out", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const graphBlock = [
		"A | files=src/a.py | waits=none | check=node a | isolation=shared | turns=10",
		"B | files=src/b.py | waits=none | check=node b | isolation=worktree | turns=10",
		"C | files=src/c.py | waits=A,B | check=node c | isolation=workspace | turns=10",
	].join("\n");
	writeTask(env.root, {
		block: graphBlock,
		fanout: "Fan-out: prose line naming A before B.\nFan-out: A, B, C in one message.",
	});
	const first = run(env, ["check-plan", "TASK-60"]);
	assert.equal(first.status, 0, first.stderr);
	assert.equal(first.stderr, "");
	const graph = run(env, ["graph", "--task", "TASK-60", "--json"]);
	assert.equal(graph.status, 0, graph.stderr);
	const data = JSON.parse(graph.stdout);
	assert.deepEqual(data.units[2], {
		id: "C",
		files: ["src/c.py"],
		waits: ["A", "B"],
		check: "node c",
		isolation: "workspace",
		turns: 10,
	});
	assert.equal(typeof data.units[0].turns, "number");

	writeTask(env.root, {
		block: "A | files=src/a.py | waits=none | check=node a | isolation=shared | turns=5",
		fanout: "Fan-out: one unit, because src/a.py is the one file.",
	});
	const single = run(env, ["check-plan", "TASK-60"]);
	assert.equal(single.status, 0, single.stderr);
	const singleGraph = run(env, ["graph", "--task", "TASK-60", "--json"]);
	assert.equal(singleGraph.status, 0, singleGraph.stderr);
	assert.deepEqual(
		JSON.parse(singleGraph.stdout).units.map((unit) => unit.id),
		["A"],
	);
});

test("check-plan exits 2 naming malformed or unmatched task files", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const tasks = join(env.root, "backlog", "tasks");
	const badPath = join(tasks, "aa-bad.md");
	writeFileSync(badPath, Buffer.from([0xff, 0xfe, 0x00, 0x41]));
	const bad = run(env, ["check-plan", "TASK-60"]);
	assert.equal(bad.status, 2);
	assert.match(bad.stderr, /aa-bad\.md/);
	assert.match(bad.stderr, /backlog\/tasks/);
	assert.doesNotMatch(bad.stderr, /Traceback/);
	rmSync(badPath);

	rmSync(join(tasks, TASK_FILE));
	writeFileSync(join(tasks, "task-noid.md"), "no frontmatter id here\n");
	const unmatched = run(env, ["check-plan", "TASK-60"]);
	assert.equal(unmatched.status, 2);
	assert.match(unmatched.stderr, /backlog\/tasks/);
	assert.match(unmatched.stderr, /TASK-60/);
	assert.doesNotMatch(unmatched.stderr, /Traceback/);
});

test("report, brief, and graph exit 2 with the corrupt ledger line number", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	writeLedgerRaw(env, [sampleLedger()[0], "not json"]);

	const report = run(env, ["report", "--json", "--sessions", env.sessionsDir]);
	assert.equal(report.status, 2);
	assert.match(report.stderr, /line 2/);
	assert.match(report.stderr, /invalid JSON/);
	assert.match(report.stderr, /check/);
	assert.doesNotMatch(report.stderr, /Traceback/);
	assert.equal(report.stdout, "");

	const brief = run(env, ["brief", "--json", "--sessions", env.sessionsDir]);
	assert.equal(brief.status, 2);
	assert.match(brief.stderr, /line 2/);
	assert.match(brief.stderr, /invalid JSON/);
	assert.doesNotMatch(brief.stderr, /Traceback/);
	assert.equal(brief.stdout, "");

	const graph = run(env, ["graph", "--task", "TASK-60", "--json"]);
	assert.equal(graph.status, 2);
	assert.match(graph.stderr, /line 2/);
	assert.match(graph.stderr, /invalid JSON/);
	assert.doesNotMatch(graph.stderr, /Traceback/);
	assert.equal(graph.stdout, "");
});

test("report counts degraded session fields and missing-header files", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const dir = join(env.root, "degraded");
	const startMs = env.startMs;
	writeSession(dir, "partial.jsonl", [
		{
			type: "session",
			version: 3,
			id: "sess-degraded",
			timestamp: iso(startMs),
			cwd: "/tmp/degraded",
		},
		{
			type: "message",
			id: "degraded-assistant",
			timestamp: iso(startMs + 10000),
			message: {
				role: "assistant",
				content: [{ type: "toolCall", id: "c1", name: "Agent", arguments: {} }],
				usage: { input: 10, output: 5 },
				timestamp: startMs + 10000,
			},
		},
		{
			type: "message",
			timestamp: iso(startMs + 11000),
			message: { role: "toolResult", durationMs: 1000 },
		},
		{
			type: "message",
			timestamp: iso(startMs + 12000),
			message: { role: "toolResult", durationMs: 2000 },
		},
		{
			type: "message",
			timestamp: iso(startMs + 13000),
			message: { role: "toolResult" },
		},
		{
			type: "message",
			timestamp: iso(startMs + 15000),
			message: { role: "user", content: [{ type: "text", text: "done" }] },
		},
	]);
	writeSession(dir, "headerless.jsonl", [
		{ type: "message", timestamp: iso(startMs), message: { role: "user" } },
	]);
	const result = run(env, ["report", "--json", "--sessions", dir]);
	assert.equal(result.status, 0, result.stderr);
	const data = JSON.parse(result.stdout);
	assert.equal(data.sessions.length, 1);
	assert.equal(data.sessions[0].id, "sess-degraded");
	assert.equal(data.sessions[0].wall_seconds, 15);
	assert.equal(data.sessions[0].assistant_turns, 1);
	assert.equal(data.sessions[0].tool_calls, 1);
	assert.equal(data.sessions[0].tool_seconds, 3);
	assert.deepEqual(data.sessions[0].tokens, {
		input: 10,
		output: 5,
		cacheRead: 0,
		cacheWrite: 0,
		reasoning: 0,
	});
	assert.equal(data.sessions[0].cost, 0);
	assert.equal(data.sessions[0].compactions, 0);
	assert.deepEqual(data.sessions[0].agent_calls, { unknown: 1 });
	assert.equal(data.sessions[0].bad_lines, 0);

	const human = run(env, ["report", "--sessions", dir]);
	assert.equal(human.status, 0, human.stderr);
	assert.match(human.stdout, /1 skipped line\(s\)/);
});

test("report --limit defaults to 20 and rejects bad values", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	for (let index = 1; index <= 20; index += 1) {
		const suffix = String(index).padStart(2, "0");
		writeSession(
			env.sessionsDir,
			`bulk/sess-${suffix}.jsonl`,
			simpleSessionLines({
				id: `bulk-${suffix}`,
				startMs: env.startMs + index * 1000,
			}),
		);
	}
	const result = run(env, ["report", "--json", "--sessions", env.sessionsDir]);
	assert.equal(result.status, 0, result.stderr);
	const data = JSON.parse(result.stdout);
	assert.equal(data.sessions.length, 20);
	assert.equal(data.child_sessions, 1);
	assert.equal(data.sessions[0].id, "bulk-01");
	assert.equal(data.sessions[19].id, "bulk-20");
	assert.equal(data.sessions.some((session) => session.id === "sess-top"), false);

	const negative = run(env, [
		"report",
		"--json",
		"--sessions",
		env.sessionsDir,
		"--limit",
		"-1",
	]);
	assert.equal(negative.status, 2);
	assert.match(negative.stderr, /--limit/);
	assert.match(negative.stderr, /positive integer/);
	assert.doesNotMatch(negative.stderr, /Traceback/);

	const word = run(env, [
		"report",
		"--json",
		"--sessions",
		env.sessionsDir,
		"--limit",
		"abc",
	]);
	assert.equal(word.status, 2);
	assert.match(word.stderr, /--limit/);
	assert.doesNotMatch(word.stderr, /Traceback/);
});

test("report median wall covers all top-level sessions beyond --limit", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	writeSession(
		env.sessionsDir,
		"project/early.jsonl",
		simpleSessionLines({
			id: "sess-early",
			startMs: env.startMs - 3600000,
			wallMs: 600000,
		}),
	);
	writeSession(
		env.sessionsDir,
		"project/mid.jsonl",
		simpleSessionLines({
			id: "sess-mid",
			startMs: env.startMs - 1800000,
			wallMs: 120000,
		}),
	);
	writeSession(
		env.sessionsDir,
		"project/late.jsonl",
		simpleSessionLines({
			id: "sess-late",
			startMs: env.startMs + 1000,
			wallMs: 180000,
			usage: { input: 100, output: 20, cacheRead: 5, cacheWrite: 3 },
		}),
	);
	const human = run(env, ["report", "--sessions", env.sessionsDir, "--limit", "1"]);
	assert.equal(human.status, 0, human.stderr);
	assert.match(human.stdout, /sess-late/);
	assert.match(human.stdout, /median wall: 2\.5 min/);
	assert.doesNotMatch(human.stdout, /sess-early/);
	assert.doesNotMatch(human.stdout, /sess-top/);
	const outputLines = human.stdout.split("\n");
	const header = outputLines.find((line) => line.startsWith("id "));
	const row = outputLines.find((line) => line.includes("sess-late"));
	assert.ok(header && row, human.stdout);
	const startText = iso(env.startMs + 1000);
	const endText = iso(env.startMs + 1000 + 180000);
	assert.equal(header.indexOf("start"), row.indexOf(startText));
	assert.equal(header.indexOf("end"), row.indexOf(endText));
	assert.equal(
		header.indexOf("tokens") + "tokens".length,
		row.indexOf("128") + "128".length,
	);
});

test("report groups out-of-order marks by time and leaves missing commit elapsed null", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	writeLedgerRaw(env, [
		{ schema: 1, event: "mark", ts: "2026-12-22T10:02:00Z", phase: "commit", task: "TASK-60" },
		{ schema: 1, event: "mark", ts: "2026-12-22T10:00:00Z", phase: "plan", task: "TASK-60" },
		{ schema: 1, event: "mark", ts: "2026-12-22T10:00:00Z", phase: "plan", task: "TASK-61" },
	]);
	const result = run(env, ["report", "--json", "--sessions", env.sessionsDir]);
	assert.equal(result.status, 0, result.stderr);
	const data = JSON.parse(result.stdout);
	assert.deepEqual(data.marks, {
		"TASK-60": { phases: ["plan", "commit"], elapsed_seconds: 120 },
		"TASK-61": { phases: ["plan"], elapsed_seconds: null },
	});
});

test("default sessions directory, ledger override, and home fallback", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const slug = env.root.replace(/^\//, "").replaceAll("/", "-");
	const defaultDir = join(env.homeDir, ".pi", "agent", "sessions", `--${slug}--`);
	writeSession(
		defaultDir,
		"session.jsonl",
		sessionLines({ id: "sess-default", startMs: env.startMs }),
	);
	const report = run(env, ["report", "--json"]);
	assert.equal(report.status, 0, report.stderr);
	assert.deepEqual(
		JSON.parse(report.stdout).sessions.map((session) => session.id),
		["sess-default"],
	);
	const brief = run(env, ["brief", "--json"]);
	assert.equal(brief.status, 0, brief.stderr);
	assert.equal(JSON.parse(brief.stdout).sessions, 1);

	const scratchXdg = join(env.root, "scratch-xdg");
	const marked = run(env, ["mark", "plan", "--task", "TASK-60"], {
		XDG_STATE_HOME: scratchXdg,
	});
	assert.equal(marked.status, 0, marked.stderr);
	assert.equal(existsSync(join(env.ledgerDir, "events.jsonl")), true);
	assert.equal(existsSync(join(scratchXdg, "rig")), false);

	const homeMarked = run(env, ["mark", "plan", "--task", "TASK-60"], {
		RIG_LOG_DIR: undefined,
		XDG_STATE_HOME: undefined,
	});
	assert.equal(homeMarked.status, 0, homeMarked.stderr);
	const homeCheck = run(env, ["check"], {
		RIG_LOG_DIR: undefined,
		XDG_STATE_HOME: undefined,
	});
	assert.equal(homeCheck.status, 0, homeCheck.stderr);
	assert.match(homeCheck.stdout, /1 event\(s\)/);
});

test("missing default sessions directory names the path on JSON stderr", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const slug = env.root.replace(/^\//, "").replaceAll("/", "-");
	const defaultDir = join(env.homeDir, ".pi", "agent", "sessions", `--${slug}--`);
	const report = run(env, ["report", "--json"]);
	assert.equal(report.status, 0, report.stderr);
	assert.ok(report.stderr.includes(defaultDir), report.stderr);
	assert.match(report.stderr, /missing/);
	assert.deepEqual(JSON.parse(report.stdout), {
		sessions: [],
		child_sessions: 0,
		marks: {},
	});
	const brief = run(env, ["brief", "--json"]);
	assert.equal(brief.status, 0, brief.stderr);
	assert.ok(brief.stderr.includes(defaultDir), brief.stderr);
	assert.match(brief.stderr, /missing/);
	assert.deepEqual(JSON.parse(brief.stdout), {
		marks: 0,
		sessions: 0,
		child_sessions: 0,
		tasks: 0,
		median_wall_minutes: 0,
		tokens: 0,
		cost: 0,
		ledger: env.ledgerDir,
	});
});

test("brief excludes old top-level and old child sessions from its 14-day metrics", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	writeLedgerRaw(env, sampleLedger());
	const oldMs = env.startMs - 20 * 24 * 60 * 60 * 1000;
	writeSession(
		env.sessionsDir,
		"project/old-top.jsonl",
		simpleSessionLines({
			id: "sess-old-top",
			startMs: oldMs,
			wallMs: 120000,
			usage: { input: 999, output: 2, cacheRead: 1, cacheWrite: 1, reasoning: 1 },
			cost: 9.99,
		}),
	);
	writeSession(
		env.sessionsDir,
		"project/old-child.jsonl",
		simpleSessionLines({
			id: "sess-old-child",
			startMs: oldMs,
			parentSession: join(env.sessionsDir, "project", "old-top.jsonl"),
			usage: { input: 500 },
			cost: 5,
		}),
	);
	const result = run(env, ["brief", "--json", "--sessions", env.sessionsDir]);
	assert.equal(result.status, 0, result.stderr);
	assert.deepEqual(JSON.parse(result.stdout), {
		marks: 2,
		sessions: 1,
		child_sessions: 1,
		tasks: 1,
		median_wall_minutes: 1,
		tokens: 128,
		cost: 0.25,
		ledger: env.ledgerDir,
	});
	const human = run(env, ["brief", "--sessions", env.sessionsDir]);
	assert.equal(human.status, 0, human.stderr);
	assert.match(human.stdout, /1 session\(s\) in 14d/);
	assert.match(human.stdout, /1 child session\(s\) in 14d/);
	assert.match(human.stdout, /median 1(?:\.0)? min/);
	assert.match(human.stdout, /128 tokens/);
	assert.match(human.stdout, /cost 0\.25/);
});

test("graph scopes marks to the task, orders mark edges, and rejects invalid graphs", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	writeLedgerRaw(env, [
		{ schema: 1, event: "mark", ts: "2026-12-22T10:02:00Z", phase: "commit", task: "TASK-60" },
		{ schema: 1, event: "mark", ts: "2026-12-22T10:01:00Z", phase: "plan", task: "TASK-61" },
		{ schema: 1, event: "mark", ts: "2026-12-22T10:00:00Z", phase: "plan", task: "TASK-60" },
	]);
	const mermaid = run(env, ["graph", "--task", "TASK-60"]);
	assert.equal(mermaid.status, 0, mermaid.stderr);
	const lines = mermaid.stdout.trim().split("\n");
	assert.ok(lines.includes('  mark0["TASK-60 plan"]'), mermaid.stdout);
	assert.ok(lines.includes('  mark1["TASK-60 commit"]'), mermaid.stdout);
	assert.ok(lines.includes("  mark0 --> mark1"), mermaid.stdout);
	assert.ok(lines.includes('  A["A"]'), mermaid.stdout);
	assert.ok(lines.includes('  B["B"]'), mermaid.stdout);
	assert.ok(lines.includes("  A --> B"), mermaid.stdout);
	assert.doesNotMatch(mermaid.stdout, /TASK-61/);
	assert.doesNotMatch(mermaid.stdout, /mark2/);

	const json = run(env, ["graph", "--task", "TASK-60", "--json"]);
	assert.equal(json.status, 0, json.stderr);
	const data = JSON.parse(json.stdout);
	assert.deepEqual(
		data.marks.map((mark) => mark.phase),
		["plan", "commit"],
	);
	assert.equal(data.marks.every((mark) => mark.task === "TASK-60"), true);
	assert.deepEqual(
		data.units.map((unit) => unit.turns),
		[50, 30],
	);
	assert.deepEqual(data.edges, [{ from: "A", to: "B" }]);

	writeTask(env.root, { fanout: null });
	const invalid = run(env, ["graph", "--task", "TASK-60"]);
	assert.equal(invalid.status, 2);
	assert.match(invalid.stderr, /missing Fan-out/);
	assert.match(invalid.stderr, /check-plan TASK-60/);
	assert.doesNotMatch(invalid.stderr, /Traceback/);

	writeTask(env.root, {
		block:
			"A | files=src/a.py | waits=none | check=node a | isolation=shared | turns=" +
			"9".repeat(5000),
		fanout: "Fan-out: A in one message.",
	});
	const huge = run(env, ["graph", "--task", "TASK-60"]);
	assert.equal(huge.status, 2);
	assert.match(huge.stderr, /positive integer/);
	assert.match(huge.stderr, /check-plan TASK-60/);
	assert.doesNotMatch(huge.stderr, /Traceback/);
});

test("check validates strict JSON and optional fields at each line", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const base = {
		schema: 1,
		event: "mark",
		ts: "2026-12-22T10:00:00Z",
		phase: "plan",
		task: "TASK-1",
	};
	writeLedgerRaw(env, [
		{ schema: 1, event: "mark", ts: "2026-12-22T10:00:00Z", phase: "plan" },
		{ ...base, task: "   " },
		"123",
		"",
		'{"schema": 1, "event": "mark", "ts": NaN, "phase": "plan", "task": "TASK-1"}',
		'{"schema": 1, "event": "mark", "ts": Infinity, "phase": "plan", "task": "TASK-1"}',
		{ ...base, unit: 7 },
		{ ...base, status: "maybe" },
		{ ...base, status: 3 },
		{ ...base, note: 5 },
		{ ...base, note: "x".repeat(4097) },
		{ ...base, owner: "extra" },
		'{"schema": 1.0, "event": "mark", "ts": "2026-12-22T10:00:00Z", "phase": "plan", "task": "TASK-1"}',
		{ ...base, unit: "B" },
		{ ...base, skipped: "plan-review" },
		{ ...base, skipped: [] },
		{ ...base, skipped: ["proceed"] },
		{ ...base, skipped: ["plan-review", "plan-review"] },
		{ ...base, skipped: ["review", "plan-review"] },
		{ ...base, skipped: ["plan-review", 3] },
		{ ...base, skipped: null },
		{ ...base, skipped: ["plan-review", "invariants", "dispatch", "review"] },
	]);
	const result = run(env, ["check"]);
	assert.equal(result.status, 1);
	assert.doesNotMatch(result.stderr, /Traceback/);
	const stderrLines = result.stderr.trim().split("\n");
	const expected = [
		[1, /missing required field task/],
		[2, /task must be a non-empty string/],
		[3, /expected one JSON object per line/],
		[4, /empty line; write one JSON object per line/],
		[5, /invalid JSON/],
		[6, /invalid JSON/],
		[7, /unit must be a non-empty string/],
		[8, /status 'maybe' must be ok or fail/],
		[9, /status 3 must be ok or fail/],
		[10, /note must be a string/],
		[11, /note is 4097 characters; keep it at 4096 or fewer/],
		[12, /unknown field owner/],
		[13, /schema must be 1/],
		[15, /skipped must be a non-empty list/],
		[16, /skipped must be a non-empty list/],
		[17, /skipped phase 'proceed' is not skippable/],
		[18, /skipped must list distinct phases/],
		[19, /skipped must list phases in chain order/],
		[20, /skipped must contain only phase strings/],
		[21, /skipped must be a non-empty list/],
	];
	for (const [lineNumber, pattern] of expected) {
		const matching = stderrLines.filter((line) =>
			line.startsWith(`line ${lineNumber}:`),
		);
		assert.ok(matching.length > 0, `missing line ${lineNumber}: ${result.stderr}`);
		assert.ok(
			matching.some((line) => pattern.test(line)),
			`line ${lineNumber} ${pattern}: ${result.stderr}`,
		);
	}
	assert.equal(stderrLines.length, expected.length);
	assert.doesNotMatch(result.stderr, /^line 14:/m);
	assert.doesNotMatch(result.stderr, /^line 22:/m);
});

test("mark handles a ledger without trailing newline and rejects non-regular paths", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const events = join(env.ledgerDir, "events.jsonl");
	mkdirSync(env.ledgerDir, { recursive: true });
	writeFileSync(events, JSON.stringify(sampleLedger()[0]));
	const marked = run(env, ["mark", "plan-review", "--task", "TASK-60"]);
	assert.equal(marked.status, 0, marked.stderr);
	const lines = readFileSync(events, "utf8").trim().split("\n");
	assert.equal(lines.length, 2);
	assert.equal(JSON.parse(lines[0]).phase, "plan");
	assert.equal(JSON.parse(lines[1]).phase, "plan-review");
	const checked = run(env, ["check"]);
	assert.equal(checked.status, 0, checked.stderr);
	assert.match(checked.stdout, /ledger: 2 event\(s\), 0 problem\(s\)/);

	const fileAsDir = join(env.root, "not-a-dir");
	writeFileSync(fileAsDir, "plain file\n");
	for (const args of [
		["check"],
		["report", "--json", "--sessions", env.sessionsDir],
		["brief", "--json", "--sessions", env.sessionsDir],
	]) {
		const result = run(env, args, { RIG_LOG_DIR: fileAsDir });
		assert.equal(result.status, 2, `${args.join(" ")}: ${result.stderr}`);
		assert.match(result.stderr, /events\.jsonl/);
		assert.match(result.stderr, /RIG_LOG_DIR/);
		assert.doesNotMatch(result.stderr, /Traceback/);
		assert.equal(result.stdout, "");
	}

	const dirEvents = join(env.root, "dir-ledger", "events.jsonl");
	mkdirSync(dirEvents, { recursive: true });
	const dirCheck = run(env, ["check"], {
		RIG_LOG_DIR: join(env.root, "dir-ledger"),
	});
	assert.equal(dirCheck.status, 2);
	assert.match(dirCheck.stderr, /not a regular file/);
	assert.match(dirCheck.stderr, /events\.jsonl/);
	assert.doesNotMatch(dirCheck.stderr, /Traceback/);
});

test("mark enforces the run graph successor order", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const refused = run(env, ["mark", "commit", "--task", "TASK-60"]);
	assert.equal(refused.status, 2, refused.stderr);
	assert.match(refused.stderr, /plan/);
	assert.match(refused.stderr, /next --task TASK-60/);
	assert.equal(existsSync(join(env.ledgerDir, "events.jsonl")), false);

	assert.equal(run(env, ["mark", "plan", "--task", "TASK-60"]).status, 0);
	const bad = run(env, ["mark", "commit", "--task", "TASK-60"]);
	assert.equal(bad.status, 2, bad.stderr);
	assert.match(bad.stderr, /plan-review/);
	assert.equal(run(env, ["mark", "plan-review", "--task", "TASK-60"]).status, 0);
	const repeat = run(env, ["mark", "plan-review", "--task", "TASK-60"]);
	assert.equal(repeat.status, 2, repeat.stderr);
});

test("verify fail returns to an owning node and bans skips during recovery", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	writeLedgerRaw(
		env,
		chainRecords("TASK-60", PHASES.slice(0, 5), { verify: { status: "fail" } }),
	);
	const next = run(env, ["next", "--task", "TASK-60", "--json"]);
	assert.equal(next.status, 0, next.stderr);
	const payload = JSON.parse(next.stdout);
	assert.equal(payload.failed, true);
	assert.equal(payload.mark, null);
	assert.deepEqual(payload.branches, [
		"step 1 plan defect",
		"step 3 build defect",
	]);
	const human = run(env, ["next", "--task", "TASK-60"]);
	assert.match(human.stdout, /mark build/);
	const wrong = run(env, ["mark", "review", "--task", "TASK-60"]);
	assert.equal(wrong.status, 2, wrong.stderr);
	assert.match(wrong.stderr, /plan/);
	assert.match(wrong.stderr, /build/);
	assert.equal(run(env, ["mark", "build", "--task", "TASK-60"]).status, 0);
	const skipDuring = run(env, [
		"mark",
		"verify",
		"--task",
		"TASK-60",
		"--skip",
		"review",
		"--note",
		"skip review",
	]);
	assert.equal(skipDuring.status, 2, skipDuring.stderr);
	assert.match(skipDuring.stderr, /verify/);
	assert.match(skipDuring.stderr, /unresolved/);
	assert.match(skipDuring.stderr, /next --task TASK-60/);
	assert.equal(run(env, ["mark", "review", "--task", "TASK-60"]).status, 0);
	assert.equal(run(env, ["mark", "verify", "--task", "TASK-60"]).status, 0);

	writeLedgerRaw(
		env,
		chainRecords("TASK-61", ["plan", "plan-review"], {
			"plan-review": { status: "fail" },
		}),
	);
	assert.equal(run(env, ["mark", "plan", "--task", "TASK-61"]).status, 0);
	const skipUnresolved = run(env, [
		"mark",
		"build",
		"--task",
		"TASK-61",
		"--skip",
		"plan-review",
		"--note",
		"single-file exemption",
	]);
	assert.equal(skipUnresolved.status, 2, skipUnresolved.stderr);
	assert.match(skipUnresolved.stderr, /plan-review/);
	assert.match(skipUnresolved.stderr, /unresolved/);
	assert.match(skipUnresolved.stderr, /allowed next: plan-review/);
	assert.doesNotMatch(skipUnresolved.stderr, /with --skip/);
	assert.equal(run(env, ["mark", "plan-review", "--task", "TASK-61"]).status, 0);
	assert.equal(run(env, ["mark", "build", "--task", "TASK-61"]).status, 0);
	const skipAfter = run(env, [
		"mark",
		"verify",
		"--task",
		"TASK-61",
		"--skip",
		"review",
		"--note",
		"single-file exemption",
	]);
	assert.equal(skipAfter.status, 0, skipAfter.stderr);
	assert.deepEqual(JSON.parse(skipAfter.stdout).skipped, ["review"]);
});

test("review fail return bans skips until review records without fail", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	writeLedgerRaw(env, chainRecords("TASK-60", PHASES.slice(0, 3)));
	const failed = run(env, ["mark", "review", "--task", "TASK-60", "--status", "fail"]);
	assert.equal(failed.status, 0, failed.stderr);
	assert.equal(JSON.parse(failed.stdout).status, "fail");
	const events = join(env.ledgerDir, "events.jsonl");
	const beforeRejectedPlan = readFileSync(events, "utf8");
	const rejectedPlan = run(env, ["mark", "plan", "--task", "TASK-60"]);
	assert.equal(rejectedPlan.status, 2, rejectedPlan.stderr);
	assert.match(
		rejectedPlan.stderr,
		/phase 'plan' is not an owning-node return after failed review/,
	);
	assert.ok(
		rejectedPlan.stderr.includes("; allowed next: build ("),
		rejectedPlan.stderr,
	);
	assert.equal(readFileSync(events, "utf8"), beforeRejectedPlan);
	assert.equal(run(env, ["mark", "build", "--task", "TASK-60"]).status, 0);
	const skipDuring = run(env, [
		"mark",
		"verify",
		"--task",
		"TASK-60",
		"--skip",
		"review",
		"--note",
		"x",
	]);
	assert.equal(skipDuring.status, 2, skipDuring.stderr);
	assert.match(skipDuring.stderr, /review/);
	assert.match(skipDuring.stderr, /unresolved/);
	assert.match(skipDuring.stderr, /allowed next: review/);
	assert.doesNotMatch(skipDuring.stderr, /with --skip/);
	assert.equal(run(env, ["mark", "review", "--task", "TASK-60"]).status, 0);
	const verified = run(env, ["mark", "verify", "--task", "TASK-60", "--status", "ok"]);
	assert.equal(verified.status, 0, verified.stderr);
});

test("stop reads through to the pre-stop state and rejects a second stop", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	assert.equal(run(env, ["mark", "plan", "--task", "TASK-60"]).status, 0);
	assert.equal(
		run(env, ["mark", "stop", "--task", "TASK-60", "--note", "needs user"]).status,
		0,
	);
	const second = run(env, ["mark", "stop", "--task", "TASK-60"]);
	assert.equal(second.status, 2, second.stderr);
	const next = run(env, ["next", "--task", "TASK-60", "--json"]);
	assert.equal(next.status, 0, next.stderr);
	const payload = JSON.parse(next.stdout);
	assert.equal(payload.state, "stopped");
	assert.equal(payload.phase, "plan-review");
	assert.equal(payload.mark, "plan-review");
	const human = run(env, ["next", "--task", "TASK-60"]);
	assert.match(human.stdout, /mark plan-review/);
	assert.equal(run(env, ["mark", "plan-review", "--task", "TASK-60"]).status, 0);
});

test("mark accepts status only on the verdict phases and omits it otherwise", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const rejected = run(env, ["mark", "plan", "--task", "TASK-60", "--status", "fail"]);
	assert.equal(rejected.status, 2, rejected.stderr);
	assert.match(rejected.stderr, /--status/);
	assert.match(rejected.stderr, /plan-review, review, verify/);
	const ok = run(env, ["mark", "plan", "--task", "TASK-60"]);
	assert.equal(ok.status, 0, ok.stderr);
	assert.equal("status" in JSON.parse(ok.stdout), false);
	const review = run(env, [
		"mark",
		"plan-review",
		"--task",
		"TASK-60",
		"--status",
		"fail",
	]);
	assert.equal(review.status, 0, review.stderr);
	assert.equal(JSON.parse(review.stdout).status, "fail");
	for (const [phase, seed] of [
		["plan-review", ["plan"]],
		["review", PHASES.slice(0, 3)],
		["verify", PHASES.slice(0, 4)],
	]) {
		writeLedgerRaw(env, chainRecords("TASK-61", seed));
		const marked = run(env, ["mark", phase, "--task", "TASK-61", "--status", "ok"]);
		assert.equal(marked.status, 0, `${phase}: ${marked.stderr}`);
		assert.equal(JSON.parse(marked.stdout).status, "ok");
	}
});

test("mark enforces every normal successor and the commit terminal state", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const events = join(env.ledgerDir, "events.jsonl");
	for (const phase of PHASES) {
		const marked = run(env, ["mark", phase, "--task", "TASK-60"]);
		assert.equal(marked.status, 0, `${phase}: ${marked.stderr}`);
	}
	assert.equal(readFileSync(events, "utf8").trim().split("\n").length, PHASES.length);

	const afterCommit = run(env, ["mark", "plan", "--task", "TASK-60"]);
	assert.equal(afterCommit.status, 2, afterCommit.stderr);
	assert.match(afterCommit.stderr, /done at commit/);
	assert.match(afterCommit.stderr, /next --task TASK-60/);
	const stopAfterCommit = run(env, ["mark", "stop", "--task", "TASK-60"]);
	assert.equal(stopAfterCommit.status, 2, stopAfterCommit.stderr);
	assert.match(stopAfterCommit.stderr, /after commit/);
	assert.equal(readFileSync(events, "utf8").trim().split("\n").length, PHASES.length);

	const failReturn = [
		["plan", []],
		["plan-review", ["--status", "fail"]],
		["plan", []],
	];
	for (const [phase, extra] of failReturn) {
		const marked = run(env, ["mark", phase, "--task", "TASK-61", ...extra]);
		assert.equal(marked.status, 0, `${phase}: ${marked.stderr}`);
	}

	writeLedgerRaw(env, [
		markRecord("plan", "2026-12-22T10:00:00Z"),
		markRecord("plan", "2026-12-22T10:00:01Z"),
	]);
	const resumed = run(env, ["mark", "plan-review", "--task", "TASK-60"]);
	assert.equal(resumed.status, 0, resumed.stderr);
	writeLedgerRaw(env, [
		markRecord("plan", "2026-12-22T10:00:00Z"),
		markRecord("commit", "2026-12-22T10:00:01Z"),
	]);
	const doneRefused = run(env, ["mark", "plan-review", "--task", "TASK-60"]);
	assert.equal(doneRefused.status, 2, doneRefused.stderr);
	assert.match(doneRefused.stderr, /done at commit/);
});

test("mark records the skippable phases and their recovery rules", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const cases = [
		{
			task: "TASK-60",
			phases: ["plan"],
			phase: "build",
			skip: "plan-review",
			note: "single-file exemption",
			skipped: ["plan-review"],
		},
		{
			task: "TASK-61",
			phases: ["plan", "plan-review", "build"],
			phase: "verify",
			skip: "review",
			note: "single-file exemption",
			skipped: ["review"],
		},
	];
	for (const entry of cases) {
		writeLedgerRaw(env, chainRecords(entry.task, entry.phases));
		const marked = run(env, [
			"mark",
			entry.phase,
			"--task",
			entry.task,
			"--skip",
			entry.skip,
			"--note",
			entry.note,
		]);
		assert.equal(marked.status, 0, `${entry.task} ${entry.phase}: ${marked.stderr}`);
		const record = JSON.parse(marked.stdout);
		assert.deepEqual(record.skipped, entry.skipped);
		assert.equal("unit" in record, false);
	}
	const checked = run(env, ["check"]);
	assert.equal(checked.status, 0, checked.stderr);
});

test("mark rejects invalid skip arguments and a first-mark skip", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const events = join(env.ledgerDir, "events.jsonl");
	writeLedgerRaw(env, chainRecords("TASK-65", ["plan"]));
	const before = readFileSync(events, "utf8");
	const reject = (args, pattern) => {
		const result = run(env, args);
		assert.equal(result.status, 2, `${args.join(" ")}: ${result.stdout}${result.stderr}`);
		assert.equal(result.stdout, "");
		assert.match(result.stderr, pattern);
		assert.doesNotMatch(result.stderr, /Traceback/);
	};
	reject(["mark", "build", "--task", "TASK-65", "--skip", "plan-review"], /--note/);
	reject(
		[
			"mark",
			"build",
			"--task",
			"TASK-65",
			"--skip",
			"review",
			"--note",
			"exempt",
		],
		/--skip plan-review/,
	);
	reject(["mark", "build", "--task", "TASK-65"], /--skip plan-review/);
	reject(
		[
			"mark",
			"build",
			"--task",
			"TASK-65",
			"--skip",
			"plan-review,build",
			"--note",
			"exempt",
		],
		/not skippable/,
	);
	reject(
		[
			"mark",
			"build",
			"--task",
			"TASK-65",
			"--skip",
			"plan-review,plan-review",
			"--note",
			"exempt",
		],
		/phase twice/,
	);
	reject(
		[
			"mark",
			"verify",
			"--task",
			"TASK-65",
			"--skip",
			"review,plan-review",
			"--note",
			"exempt",
		],
		/chain order/,
	);
	reject(
		["mark", "build", "--task", "TASK-65", "--skip", "", "--note", "exempt"],
		/--skip/,
	);
	reject(
		[
			"mark",
			"build",
			"--task",
			"TASK-65",
			"--skip",
			"plan-review",
			"--note",
			"   ",
		],
		/--note/,
	);
	assert.equal(readFileSync(events, "utf8"), before);
	reject(
		[
			"mark",
			"build",
			"--task",
			"TASK-70",
			"--skip",
			"plan-review",
			"--note",
			"exempt",
		],
		/first mark/,
	);
	assert.equal(readFileSync(events, "utf8"), before);
});

test("mark accepts a bootstrap first mark only with a note except plan and stop", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const events = join(env.ledgerDir, "events.jsonl");
	writeFileSync(
		join(env.root, "backlog", "tasks", "task-67 - Bootstrap.md"),
		"---\nid: TASK-67\n---\n",
	);
	assert.equal(run(env, ["mark", "plan", "--task", "TASK-60"]).status, 0);
	assert.equal(run(env, ["mark", "stop", "--task", "TASK-61"]).status, 0);
	const build = run(env, [
		"mark",
		"build",
		"--task",
		"TASK-62",
		"--note",
		"Phases: plan -> plan-review",
	]);
	assert.equal(build.status, 0, build.stderr);
	const buildRecord = JSON.parse(build.stdout);
	assert.equal(buildRecord.note, "Phases: plan -> plan-review");
	assert.equal("skipped" in buildRecord, false);
	assert.equal("status" in buildRecord, false);
	const review = run(env, [
		"mark",
		"review",
		"--task",
		"TASK-66",
		"--note",
		"Phases: plan -> build",
	]);
	assert.equal(review.status, 0, review.stderr);
	const done = run(env, [
		"mark",
		"commit",
		"--task",
		"TASK-67",
		"--note",
		"Phases: plan -> plan-review -> build -> review -> verify",
	]);
	assert.equal(done.status, 0, done.stderr);
	const doneNext = run(env, ["next", "--task", "TASK-67", "--json"]);
	assert.equal(doneNext.status, 0, doneNext.stderr);
	assert.equal(JSON.parse(doneNext.stdout).state, "done");
	const doneHuman = run(env, ["next", "--task", "TASK-67"]);
	assert.equal(doneHuman.status, 0, doneHuman.stderr);
	assert.match(doneHuman.stdout, /done at step 6/);

	const lines = readFileSync(events, "utf8").trim().split("\n");
	for (const [task, phase, extra, pattern] of [
		["TASK-63", "build", [], /--note/],
		["TASK-64", "review", ["--note", "   "], /--note/],
		["TASK-65", "commit", [], /commit/],
	]) {
		const bad = run(env, ["mark", phase, "--task", task, ...extra]);
		assert.equal(bad.status, 2, bad.stderr);
		assert.match(bad.stderr, pattern);
		assert.match(bad.stderr, /--note/);
		assert.match(bad.stderr, /plan/);
		assert.match(bad.stderr, /stop/);
	}
	assert.equal(readFileSync(events, "utf8").trim().split("\n").length, lines.length);
	const checked = run(env, ["check"]);
	assert.equal(checked.status, 0, checked.stderr);
});

test("mark keeps stop read-through legal and rejects stop misuse", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	assert.equal(run(env, ["mark", "plan", "--task", "TASK-60"]).status, 0);
	assert.equal(run(env, ["mark", "plan-review", "--task", "TASK-60"]).status, 0);
	assert.equal(run(env, ["mark", "build", "--task", "TASK-60"]).status, 0);
	const stop = run(env, ["mark", "stop", "--task", "TASK-60", "--note", "pause"]);
	assert.equal(stop.status, 0, stop.stderr);
	const resumed = run(env, ["mark", "review", "--task", "TASK-60"]);
	assert.equal(resumed.status, 0, resumed.stderr);
	const second = run(env, [
		"mark",
		"stop",
		"--task",
		"TASK-60",
		"--note",
		"pause again",
	]);
	assert.equal(second.status, 0, second.stderr);
	const consecutive = run(env, ["mark", "stop", "--task", "TASK-60"]);
	assert.equal(consecutive.status, 2, consecutive.stderr);
	assert.match(consecutive.stderr, /second consecutive stop/);
	assert.match(consecutive.stderr, /next --task TASK-60/);
	const skipFromStop = run(env, [
		"mark",
		"verify",
		"--task",
		"TASK-60",
		"--skip",
		"review",
		"--note",
		"exempt after stop",
	]);
	assert.equal(skipFromStop.status, 2, skipFromStop.stderr);
	assert.match(skipFromStop.stderr, /from a stopped state/);

	const nextStop = run(env, ["next", "--task", "TASK-60", "--json"]);
	assert.equal(nextStop.status, 0, nextStop.stderr);
	const payload = JSON.parse(nextStop.stdout);
	assert.equal(payload.state, "stopped");
	assert.equal(payload.phase, "verify");
	assert.equal(payload.mark, "verify");
	assert.equal(payload.note, "pause again");

	const skipStop = run(env, [
		"mark",
		"stop",
		"--task",
		"TASK-61",
		"--skip",
		"plan-review",
		"--note",
		"pause",
	]);
	assert.equal(skipStop.status, 2, skipStop.stderr);
	assert.match(skipStop.stderr, /--skip/);

	for (const phase of PHASES) {
		const marked = run(env, ["mark", phase, "--task", "TASK-62"]);
		assert.equal(marked.status, 0, `${phase}: ${marked.stderr}`);
	}
	const commitStop = run(env, ["mark", "stop", "--task", "TASK-62"]);
	assert.equal(commitStop.status, 2, commitStop.stderr);
	assert.match(commitStop.stderr, /after commit/);

	for (const [phase, status] of [
		["plan", null],
		["plan-review", "fail"],
		["plan", null],
		["plan-review", "fail"],
		["stop", null],
	]) {
		const args = ["mark", phase, "--task", "TASK-63"];
		if (status) args.push("--status", status);
		const marked = run(env, args);
		assert.equal(marked.status, 0, `${phase}: ${marked.stderr}`);
	}
	mkdirSync(join(env.root, "backlog", "tasks"), { recursive: true });
	writeFileSync(
		join(env.root, "backlog", "tasks", "task-63 - Cap.md"),
		"---\nid: TASK-63\n---\n",
	);
	const capStop = run(env, ["next", "--task", "TASK-63", "--json"]);
	assert.equal(capStop.status, 0, capStop.stderr);
	const capPayload = JSON.parse(capStop.stdout);
	assert.equal(capPayload.state, "stopped");
	assert.equal(capPayload.phase, "plan-review");
	assert.equal(capPayload.mark, null);
	assert.equal(capPayload.reason, "plan-review must-fix cap reached");
	const capHuman = run(env, ["next", "--task", "TASK-63"]);
	assert.equal(capHuman.status, 0, capHuman.stderr);
	assert.match(capHuman.stdout, /plan-review must-fix cap reached/);
	assert.doesNotMatch(capHuman.stdout, /mark /);
});

test("stop after every pre-commit phase reads through to the next resume mark", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	for (const [index, phase] of PHASES.slice(0, -1).entries()) {
		const resume = PHASES[index + 1];
		writeLedgerRaw(env, chainRecords("TASK-60", PHASES.slice(0, index + 1)));
		const stopped = run(env, ["mark", "stop", "--task", "TASK-60", "--note", "pause"]);
		assert.equal(stopped.status, 0, `${phase} stop: ${stopped.stderr}`);
		const next = run(env, ["next", "--task", "TASK-60", "--json"]);
		assert.equal(next.status, 0, next.stderr);
		const payload = JSON.parse(next.stdout);
		assert.equal(payload.state, "stopped");
		assert.equal(payload.phase, resume);
		assert.equal(payload.mark, resume);
		assert.equal(payload.note, "pause");
		const resumed = run(env, ["mark", resume, "--task", "TASK-60"]);
		assert.equal(resumed.status, 0, `${phase} resume: ${resumed.stderr}`);
	}
});

test("mark restricts status, returns failed verify to owning nodes, and refuses corrupt ledgers", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const events = join(env.ledgerDir, "events.jsonl");
	const nonVerdict = [
		["plan", []],
		["build", PHASES.slice(0, 2)],
		["commit", PHASES.slice(0, 5)],
		["stop", PHASES.slice(0, 5)],
	];
	for (const status of ["ok", "fail"]) {
		for (const [phase, seed] of nonVerdict) {
			if (seed.length === 0) {
				rmSync(events, { force: true });
			} else {
				writeLedgerRaw(env, chainRecords("TASK-60", seed));
			}
			const before = existsSync(events) ? readFileSync(events, "utf8") : null;
			const bad = run(env, ["mark", phase, "--task", "TASK-60", "--status", status]);
			assert.equal(bad.status, 2, `${phase} ${status}: ${bad.stderr}`);
			assert.match(bad.stderr, /--status/);
			assert.match(bad.stderr, /plan-review, review, verify/);
			const after = existsSync(events) ? readFileSync(events, "utf8") : null;
			assert.equal(after, before);
		}
	}

	const chain = chainRecords("TASK-61", PHASES.slice(0, 5), {
		"plan-review": { status: "ok" },
		verify: { status: "fail" },
	});
	writeLedgerRaw(env, chain);
	const refused = run(env, ["mark", "commit", "--task", "TASK-61"]);
	assert.equal(refused.status, 2, refused.stderr);
	assert.match(refused.stderr, /plan/);
	assert.match(refused.stderr, /build/);
	assert.doesNotMatch(refused.stderr, /invariants/);
	assert.match(refused.stderr, /next --task TASK-61/);
	assert.equal(readFileSync(events, "utf8").trim().split("\n").length, 5);

	const beforeRejectedReturns = readFileSync(events, "utf8");
	for (const phase of ["plan-review", "review", "verify"]) {
		const rejectedReturn = run(env, ["mark", phase, "--task", "TASK-61"]);
		assert.equal(rejectedReturn.status, 2, `${phase}: ${rejectedReturn.stderr}`);
		assert.match(
			rejectedReturn.stderr,
			new RegExp(`phase '${phase}' is not an owning-node return after failed verify`),
		);
		assert.ok(
			rejectedReturn.stderr.includes("; allowed next: plan, or build ("),
			rejectedReturn.stderr,
		);
		assert.equal(readFileSync(events, "utf8"), beforeRejectedReturns);
	}

	for (const [task, target] of [
		["TASK-61", "plan"],
		["TASK-62", "build"],
	]) {
		writeLedgerRaw(
			env,
			chainRecords(task, PHASES.slice(0, 5), {
				"plan-review": { status: "ok" },
				verify: { status: "fail" },
			}),
		);
		const accepted = run(env, ["mark", target, "--task", task]);
		assert.equal(accepted.status, 0, `${task} ${target}: ${accepted.stderr}`);
	}

	writeLedgerRaw(
		env,
		chainRecords("TASK-61", PHASES.slice(0, 4), {
			"plan-review": { status: "ok" },
		}),
	);
	const verifyOk = run(env, ["mark", "verify", "--task", "TASK-61", "--status", "ok"]);
	assert.equal(verifyOk.status, 0, verifyOk.stderr);
	assert.equal(JSON.parse(verifyOk.stdout).status, "ok");

	writeLedgerRaw(env, [markRecord("plan", "2026-12-22T10:00:01Z"), "not json"]);
	const before = readFileSync(events, "utf8");
	const corrupt = run(env, ["mark", "plan-review", "--task", "TASK-60"]);
	assert.equal(corrupt.status, 2, corrupt.stderr);
	assert.match(corrupt.stderr, /line 2/);
	assert.match(corrupt.stderr, /invalid JSON/);
	assert.match(corrupt.stderr, /check/);
	assert.doesNotMatch(corrupt.stderr, /Traceback/);
	assert.equal(corrupt.stdout, "");
	assert.equal(readFileSync(events, "utf8"), before);
});

test("legacy ledger records stay clean and readable", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const legacyPhases = [
		"plan",
		"plan-review",
		"proceed",
		"invariants",
		"dispatch",
		"review",
		"verify",
		"handoff",
		"commit",
	];
	const legacy = legacyPhases.map((phase, index) =>
		markRecord(phase, `2026-12-20T10:00:${String(index + 1).padStart(2, "0")}Z`, {
			...(phase === "dispatch" ? { skipped: ["invariants", "dispatch"] } : {}),
		}),
	);
	writeLedgerRaw(env, legacy);
	const checked = run(env, ["check"]);
	assert.equal(checked.status, 0, checked.stderr);
	assert.match(checked.stdout, /ledger: 9 event\(s\), 0 problem\(s\)/);
	const report = run(env, ["report", "--json", "--sessions", env.sessionsDir]);
	assert.equal(report.status, 0, report.stderr);
	const data = JSON.parse(report.stdout);
	assert.deepEqual(data.marks["TASK-60"].phases, legacyPhases);
});

test("a task whose last mark is a legacy phase advances into the current chain", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const prefix = ["plan", "plan-review", "proceed"];
	writeLedgerRaw(
		env,
		prefix.map((phase, index) => markRecord(phase, `2026-12-20T10:00:0${index + 1}Z`)),
	);
	const next = run(env, ["next", "--task", "TASK-60", "--json"]);
	assert.equal(next.status, 0, next.stderr);
	const payload = JSON.parse(next.stdout);
	assert.equal(payload.phase, "build");
	assert.equal(payload.step, 3);
	const refused = run(env, ["mark", "review", "--task", "TASK-60", "--note", "skip"]);
	assert.equal(refused.status, 2);
	assert.match(refused.stderr, /allowed next: build/);
	const marked = run(env, [
		"mark",
		"build",
		"--task",
		"TASK-60",
		"--note",
		"Phases: plan -> plan-review -> proceed -> build",
	]);
	assert.equal(marked.status, 0, marked.stderr);
	const checkedBuild = run(env, ["check"]);
	assert.equal(checkedBuild.status, 0, checkedBuild.stderr);
	const nextReview = run(env, ["next", "--task", "TASK-60", "--json"]);
	assert.equal(nextReview.status, 0, nextReview.stderr);
	assert.equal(JSON.parse(nextReview.stdout).phase, "review");

	const handoff = [
		"plan",
		"plan-review",
		"proceed",
		"invariants",
		"dispatch",
		"review",
		"verify",
		"handoff",
	];
	writeLedgerRaw(
		env,
		handoff.map((phase, index) => markRecord(phase, `2026-12-20T11:00:0${index + 1}Z`)),
	);
	const nextCommit = run(env, ["next", "--task", "TASK-60", "--json"]);
	assert.equal(nextCommit.status, 0, nextCommit.stderr);
	assert.equal(JSON.parse(nextCommit.stdout).phase, "commit");
	const early = run(env, ["mark", "verify", "--task", "TASK-60", "--note", "skip"]);
	assert.equal(early.status, 2);
	assert.match(early.stderr, /allowed next: commit/);
	const committed = run(env, [
		"mark",
		"commit",
		"--task",
		"TASK-60",
		"--note",
		"Phases: plan -> plan-review -> proceed -> invariants -> dispatch -> review -> verify -> handoff -> commit",
	]);
	assert.equal(committed.status, 0, committed.stderr);
	const checkedCommit = run(env, ["check"]);
	assert.equal(checkedCommit.status, 0, checkedCommit.stderr);
	const nextDone = run(env, ["next", "--task", "TASK-60", "--json"]);
	assert.equal(nextDone.status, 0, nextDone.stderr);
	const donePayload = JSON.parse(nextDone.stdout);
	assert.equal(donePayload.state, "done");
	assert.equal(donePayload.phase, "commit");
});


test("mark refuses legacy skippable phases while stored records still read them", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const events = join(env.ledgerDir, "events.jsonl");
	writeLedgerRaw(env, chainRecords("TASK-60", ["plan"]));
	const before = readFileSync(events, "utf8");
	for (const skip of ["invariants", "dispatch", "invariants,dispatch"]) {
		const refused = run(env, [
			"mark",
			"build",
			"--task",
			"TASK-60",
			"--skip",
			skip,
			"--note",
			"exempt",
		]);
		assert.equal(refused.status, 2, `${skip}: ${refused.stdout}${refused.stderr}`);
		assert.match(refused.stderr, /not skippable/);
		assert.match(refused.stderr, /skip only plan-review, review;/);
	}
	assert.equal(readFileSync(events, "utf8"), before);

	// Stored records still accept the legacy skip vocabulary in legacy chain order.
	writeLedgerRaw(env, [
		markRecord("plan", "2026-12-20T10:00:00Z"),
		markRecord("plan-review", "2026-12-20T10:00:01Z"),
		markRecord("proceed", "2026-12-20T10:00:02Z"),
		markRecord("invariants", "2026-12-20T10:00:03Z"),
		markRecord("dispatch", "2026-12-20T10:00:04Z", {
			skipped: ["invariants", "dispatch"],
		}),
	]);
	const legacyChecked = run(env, ["check"]);
	assert.equal(legacyChecked.status, 0, legacyChecked.stderr);
	writeLedgerRaw(env, [
		markRecord("plan", "2026-12-20T10:00:00Z"),
		markRecord("dispatch", "2026-12-20T10:00:01Z", {
			skipped: ["dispatch", "invariants"],
		}),
	]);
	const reversed = run(env, ["check"]);
	assert.equal(reversed.status, 1);
	assert.match(reversed.stderr, /skipped must list phases in chain order/);
});

test("a legacy last phase prints its current successor after a rejection", (t) => {
	const env = setup();
	t.after(() => rmSync(env.root, { recursive: true, force: true }));
	const legacyPrefixes = [
		["plan", "plan-review", "proceed"],
		["plan", "plan-review", "proceed", "invariants"],
		["plan", "plan-review", "proceed", "invariants", "dispatch"],
	];
	for (const prefix of legacyPrefixes) {
		writeLedgerRaw(
			env,
			prefix.map((phase, index) => markRecord(phase, `2026-12-20T10:00:0${index + 1}Z`)),
		);
		const refused = run(env, ["mark", "review", "--task", "TASK-60", "--note", "x"]);
		assert.equal(refused.status, 2, refused.stderr);
		assert.match(refused.stderr, /allowed next: build, or stop at a stop condition/);
		assert.doesNotMatch(refused.stderr, /allowed next: ;/);
	}

	writeLedgerRaw(
		env,
		["plan", "plan-review", "proceed", "invariants", "dispatch", "review", "verify", "handoff"].map(
			(phase, index) => markRecord(phase, `2026-12-20T11:00:0${index + 1}Z`),
		),
	);
	const refused = run(env, ["mark", "verify", "--task", "TASK-60", "--note", "x"]);
	assert.equal(refused.status, 2, refused.stderr);
	assert.match(refused.stderr, /allowed next: commit, or stop at a stop condition/);
});
