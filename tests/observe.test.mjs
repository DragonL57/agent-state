import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";

const OBSERVE = new URL("../tools/observe.py", import.meta.url).pathname;
const BODY = "## What happened\nOne rule was skipped.\n";

const FILES = [
	"shared/skills/instruction-craft/SKILL.md",
	"shared/agents/implementer.md",
	"shared/prompts/duo.md",
	".rig/playbooks/workflow.md",
	"tools/note.py",
];

function clone() {
	const root = mkdtempSync(join(tmpdir(), "observe-"));
	for (const target of [...FILES, "shared/AGENTS.md"]) {
		const path = join(root, target);
		mkdirSync(dirname(path), { recursive: true });
		writeFileSync(path, target === "shared/AGENTS.md" ? "# Metaprompting and self-repair\n" : "");
	}
	return root;
}

function run(root, args, input = "") {
	return spawnSync("python3", ["-I", OBSERVE, ...args], {
		env: { ...process.env, AGENT_STATE_DIR: root },
		encoding: "utf8",
		input,
	});
}

function create(root, args = [], body = BODY) {
	return run(
		root,
		[
			"new",
			"--target",
			"skill:instruction-craft",
			"--kind",
			"correction",
			"--title",
			"Reviewer line omitted",
			...args,
		],
		body,
	);
}

function files(root) {
	try {
		return readdirSync(join(root, "observations")).filter((name) => name.endsWith(".md"));
	} catch {
		return [];
	}
}

function closedEntry(target = "agent:implementer") {
	return `+++
title = "Closed entry"
date = 2099-01-01
targets = ["${target}"]
kind = "gap"
status = "done"
resolution = "landed"
resolved = 2099-01-02
+++

## What happened
x
`;
}

test("new writes a named observation and list prints it", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));

	const created = create(root, ["--task", "TASK-20"]);
	assert.equal(created.status, 0, created.stderr);
	const [name] = files(root);
	assert.match(name, /^\d{8}T\d{6}Z-reviewer-line-omitted\.md$/);

	const text = readFileSync(join(root, "observations", name), "utf8");
	assert.ok(text.startsWith("+++\n"));
	assert.match(text, /title = "Reviewer line omitted"/);
	assert.match(text, /targets = \["skill:instruction-craft"\]/);
	assert.match(text, /task = "TASK-20"/);
	assert.match(text, /## What happened/);

	const listed = run(root, ["list", "--open"]);
	assert.equal(listed.status, 0, listed.stderr);
	assert.match(listed.stdout, /open/);
	assert.match(listed.stdout, /Reviewer line omitted/);
	assert.match(listed.stdout, new RegExp(name.replaceAll(".", "\\.")));
});

test("new refuses a target that does not resolve", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));

	const result = run(
		root,
		[
			"new",
			"--target",
			"skill:not-a-skill",
			"--kind",
			"correction",
			"--title",
			"Bad target",
		],
		"## What happened\nx\n",
	);
	assert.equal(result.status, 1);
	assert.match(result.stderr, /skill:not-a-skill/);
	assert.deepEqual(files(root), []);
});

test("new refuses an empty body", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));

	const result = create(root, [], "   \n");
	assert.equal(result.status, 1);
	assert.match(result.stderr, /body is empty/);
	assert.deepEqual(files(root), []);
});

test("new refuses whitespace and control characters it would otherwise write", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));

	const blank = create(root, ["--task", "   "]);
	assert.equal(blank.status, 1);
	assert.match(blank.stderr, /task must be a non-empty string/);

	const control = create(root, ["--title", "Bad\u007fTitle"]);
	assert.equal(control.status, 1);
	assert.match(control.stderr, /title holds a control character/);

	const carriage = create(root, ["--title", "Bad\rTitle"]);
	assert.equal(carriage.status, 1);
	assert.match(carriage.stderr, /title holds a control character/);
	assert.deepEqual(files(root), []);
});

test("multiple targets round-trip through new and check", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));

	const created = run(
		root,
		[
			"new",
			"--target",
			"skill:instruction-craft",
			"--target",
			"agent:implementer",
			"--kind",
			"gap",
			"--title",
			"Two targets",
		],
		BODY,
	);
	assert.equal(created.status, 0, created.stderr);
	assert.equal(run(root, ["check"]).status, 0);

	const text = readFileSync(join(root, created.stdout.trim()), "utf8");
	assert.match(text, /targets = \["skill:instruction-craft", "agent:implementer"\]/);

	const filtered = run(root, ["list", "--target", "agent:implementer"]);
	assert.equal(filtered.status, 0);
	assert.match(filtered.stdout, /Two targets/);
});

test("tool and contract targets resolve or refuse", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));

	const contract = run(
		root,
		[
			"new",
			"--target",
			"contract:metaprompting-and-self-repair",
			"--kind",
			"blindspot",
			"--title",
			"Contract target",
		],
		BODY,
	);
	assert.equal(contract.status, 0, contract.stderr);

	const tool = run(
		root,
		["new", "--target", "tool:note.py", "--kind", "gap", "--title", "Tool target"],
		BODY,
	);
	assert.equal(tool.status, 0, tool.stderr);
	assert.equal(run(root, ["check"]).status, 0);

	const missing = run(
		root,
		["new", "--target", "contract:no-such-section", "--kind", "gap", "--title", "Bad"],
		BODY,
	);
	assert.equal(missing.status, 1);
	assert.match(missing.stderr, /not a heading/);

	for (const target of ["tool:../shared/AGENTS.md", "tool:/etc/passwd"]) {
		const traversal = run(
			root,
			["new", "--target", target, "--kind", "gap", "--title", "Bad"],
			BODY,
		);
		assert.equal(traversal.status, 1);
		assert.match(traversal.stderr, /one file name under tools/);
	}
});

test("check accepts a valid entry and names a closed status with no resolution", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));

	const created = create(root);
	assert.equal(created.status, 0, created.stderr);

	const clean = run(root, ["check"]);
	assert.equal(clean.status, 0, clean.stderr);
	assert.match(clean.stdout, /1 file\(s\), 0 problem\(s\)/);

	mkdirSync(join(root, "observations"), { recursive: true });
	writeFileSync(
		join(root, "observations", "20990101T000000Z-closed.md"),
		`+++
title = "Closed"
date = 2099-01-01
targets = ["skill:instruction-craft"]
kind = "correction"
status = "done"
+++

## What happened
x
`,
	);

	const broken = run(root, ["check"]);
	assert.equal(broken.status, 1);
	assert.match(broken.stderr, /needs resolution/);
	assert.match(broken.stderr, /needs resolved/);
});

test("check flags a date that disagrees with the file name", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	mkdirSync(join(root, "observations"), { recursive: true });
	writeFileSync(
		join(root, "observations", "20990101T000000Z-wrong-day.md"),
		`+++
title = "Wrong day"
date = 2020-01-01
targets = ["skill:instruction-craft"]
kind = "correction"
status = "open"
+++

## What happened
x
`,
	);

	const result = run(root, ["check"]);
	assert.equal(result.status, 1);
	assert.match(result.stderr, /does not match date 2020-01-01/);
});

test("check rejects a compact date and accepts a multiline resolution", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	mkdirSync(join(root, "observations"), { recursive: true });

	writeFileSync(
		join(root, "observations", "20261214T000000Z-compact.md"),
		`+++
title = "Compact date"
date = "20261214"
targets = ["skill:instruction-craft"]
kind = "correction"
status = "open"
+++

## What happened
x
`,
	);
	const compact = run(root, ["check"]);
	assert.equal(compact.status, 1);
	assert.match(compact.stderr, /date is not a YYYY-MM-DD date/);
	rmSync(join(root, "observations", "20261214T000000Z-compact.md"));

	writeFileSync(
		join(root, "observations", "20261214T000000Z-multiline.md"),
		`+++
title = "Multiline resolution"
date = 2026-12-14
targets = ["skill:instruction-craft"]
kind = "correction"
status = "done"
resolution = """
Landed in the review.
The rule now names the report line.
"""
resolved = 2026-12-14
+++

## What happened
x
`,
	);
	const multiline = run(root, ["check"]);
	assert.equal(multiline.status, 0, multiline.stderr);
});

test("check rejects a status that is not a string without a traceback", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	mkdirSync(join(root, "observations"), { recursive: true });
	writeFileSync(
		join(root, "observations", "20990101T000000Z-status-list.md"),
		`+++
title = "Status list"
date = 2099-01-01
targets = ["skill:instruction-craft"]
kind = "correction"
status = ["open"]
+++

## What happened
x
`,
	);

	const result = run(root, ["check"]);
	assert.equal(result.status, 1);
	assert.match(result.stderr, /status must be one of/);
	assert.doesNotMatch(result.stderr, /Traceback/);
});

test("check reads the local and archived stores", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	create(root);
	mkdirSync(join(root, "observations", "local"), { recursive: true });
	writeFileSync(join(root, "observations", "local", "private.md"), "no header\n");
	mkdirSync(join(root, "observations", "archive"), { recursive: true });
	writeFileSync(join(root, "observations", "archive", "old.md"), "no header\n");

	const result = run(root, ["check"]);
	assert.equal(result.status, 1);
	assert.match(result.stderr, /observations\/local\/private\.md/);
	assert.match(result.stderr, /observations\/archive\/old\.md/);
	assert.match(result.stdout, /3 file\(s\), 2 problem\(s\)/);
});

test("list filters by open and by target, and an empty open queue exits 0", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	create(root);
	writeFileSync(
		join(root, "observations", "20990101T000000Z-closed.md"),
		closedEntry(),
	);

	const open = run(root, ["list", "--open"]);
	assert.equal(open.status, 0, open.stderr);
	assert.match(open.stdout, /Reviewer line omitted/);
	assert.doesNotMatch(open.stdout, /Closed entry/);

	const target = run(root, ["list", "--target", "agent:implementer"]);
	assert.equal(target.status, 0);
	assert.match(target.stdout, /Closed entry/);
	assert.doesNotMatch(target.stdout, /Reviewer line omitted/);

	const onlyClosed = clone();
	t.after(() => rmSync(onlyClosed, { recursive: true, force: true }));
	mkdirSync(join(onlyClosed, "observations"), { recursive: true });
	writeFileSync(
		join(onlyClosed, "observations", "20990101T000000Z-closed.md"),
		closedEntry(),
	);
	const none = run(onlyClosed, ["list", "--open"]);
	assert.equal(none.status, 0, none.stderr);
	assert.equal(none.stdout.trim(), "");
});

test("list does not invent an open status for a missing one", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	mkdirSync(join(root, "observations"), { recursive: true });
	writeFileSync(
		join(root, "observations", "20990101T000000Z-no-status.md"),
		`+++
title = "No status"
date = 2099-01-01
targets = ["skill:instruction-craft"]
kind = "correction"
+++

## What happened
x
`,
	);

	const result = run(root, ["list", "--open"]);
	assert.equal(result.status, 2);
	assert.match(result.stderr, /missing title, targets, or status/);
	assert.match(result.stderr, /no observation parsed/);
	assert.doesNotMatch(result.stdout, /No status/);
});

test("new refuses a title that is not valid UTF-8", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));

	const script = `python3 -I ${JSON.stringify(OBSERVE)} new --target skill:instruction-craft --kind correction --title "$(printf 'Bad\\377Title')" <<'EOF'
## What happened
x
EOF`;
	const result = spawnSync("bash", ["-c", script], {
		env: { ...process.env, AGENT_STATE_DIR: root },
		encoding: "utf8",
	});
	assert.equal(result.status, 1);
	assert.match(result.stderr, /not valid UTF-8/);
	assert.doesNotMatch(result.stderr, /Traceback/);
	assert.deepEqual(files(root), []);
});

test("list treats an unparsed non-empty store as a broken scan", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	mkdirSync(join(root, "observations"), { recursive: true });
	writeFileSync(join(root, "observations", "notes.md"), "no header here\n");

	const result = run(root, ["list"]);
	assert.equal(result.status, 2);
	assert.match(result.stderr, /missing \+\+\+ header/);
	assert.match(result.stderr, /no observation parsed/);
});

test("--body-file and --local write the body where they promise", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	const bodyFile = join(root, "body.md");
	writeFileSync(bodyFile, "## What happened\nFrom a file.\n");

	const fromFile = run(
		root,
		[
			"new",
			"--target",
			"skill:instruction-craft",
			"--kind",
			"correction",
			"--title",
			"Body file",
			"--body-file",
			bodyFile,
		],
	);
	assert.equal(fromFile.status, 0, fromFile.stderr);
	assert.match(readFileSync(join(root, fromFile.stdout.trim()), "utf8"), /From a file/);

	const local = create(root, ["--local"]);
	assert.equal(local.status, 0, local.stderr);
	assert.match(local.stdout, /^observations\/local\//);
	const localPath = join(root, local.stdout.trim());
	assert.ok(existsSync(localPath));
	assert.match(readFileSync(localPath, "utf8"), /## What happened/);
	assert.equal(files(root).length, 1);
	assert.match(run(root, ["check"]).stdout, /2 file\(s\), 0 problem\(s\)/);
});
