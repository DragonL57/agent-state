import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	symlinkSync,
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

function newOpen(root, title, args = []) {
	return run(
		root,
		["new", "--target", "skill:instruction-craft", "--kind", "gap", "--title", title, ...args],
		BODY,
	);
}

function utcDay(offset = 0) {
	return new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
}

function writeOpen(root, day, title) {
	const name = `${day.replaceAll("-", "")}T000000Z-${title.toLowerCase().replaceAll(" ", "-")}.md`;
	writeFileSync(join(root, "observations", name), openEntry(day, title));
	return name;
}

function files(root) {
	try {
		return readdirSync(join(root, "observations")).filter((name) => name.endsWith(".md"));
	} catch {
		return [];
	}
}

function openEntry(day = "2026-12-14", title = "Open entry") {
	return `+++
title = "${title}"
date = ${day}
targets = ["skill:instruction-craft"]
kind = "correction"
status = "open"
+++

## What happened
x
`;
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

test("check reports a tracked local entry in the index and at HEAD", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	assert.equal(spawnSync("git", ["-C", root, "init", "-q"], { encoding: "utf8" }).status, 0);
	const created = newOpen(root, "Private note", ["--local"]);
	assert.equal(created.status, 0, created.stderr);
	const name = `observations/local/${readdirSync(join(root, "observations", "local"))[0]}`;
	assert.equal(spawnSync("git", ["-C", root, "add", "-f", name], { encoding: "utf8" }).status, 0);

	let result = run(root, ["check"]);
	assert.equal(result.status, 1);
	assert.ok(result.stderr.includes("local entry is tracked or in HEAD"), result.stderr);
	assert.ok(result.stderr.includes(name), result.stderr);

	// The index scan is not enough: a committed entry removed from the index is
	// still in HEAD, and a plain push publishes HEAD.
	const commit = spawnSync(
		"git",
		["-C", root, "-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "note"],
		{ encoding: "utf8" },
	);
	assert.equal(commit.status, 0, commit.stderr);
	assert.equal(spawnSync("git", ["-C", root, "rm", "--cached", "-q", name], { encoding: "utf8" }).status, 0);
	result = run(root, ["check"]);
	assert.equal(result.status, 1);
	assert.ok(result.stderr.includes("local entry is tracked or in HEAD"), result.stderr);
	assert.ok(result.stderr.includes(name), result.stderr);
});

test("check reports a tracked bare local-store path", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	assert.equal(spawnSync("git", ["-C", root, "init", "-q"], { encoding: "utf8" }).status, 0);
	mkdirSync(join(root, "observations"), { recursive: true });
	symlinkSync(join(root, "hosts"), join(root, "observations", "local"));
	assert.equal(
		spawnSync("git", ["-C", root, "add", "-f", "observations/local"], { encoding: "utf8" }).status,
		0,
	);

	const result = run(root, ["check"]);
	assert.equal(result.status, 1);
	assert.ok(result.stderr.includes("observations/local"), result.stderr);
	assert.ok(result.stderr.includes("local entry is tracked or in HEAD"), result.stderr);
});

test("check accepts tracked observations beside the local store", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	assert.equal(spawnSync("git", ["-C", root, "init", "-q"], { encoding: "utf8" }).status, 0);
	const day = utcDay();
	mkdirSync(join(root, "observations", "locality"), { recursive: true });
	writeFileSync(
		join(root, "observations", "locality", `${day.replaceAll("-", "")}T120000Z-note.md`),
		openEntry(day, "Locality note"),
	);
	assert.equal(spawnSync("git", ["-C", root, "add", "observations"], { encoding: "utf8" }).status, 0);

	const result = run(root, ["check"]);
	assert.equal(result.status, 0, result.stderr);
});

test("check scans a store inside a parent repository", (t) => {
	const source = clone();
	const outer = mkdtempSync(join(tmpdir(), "observe-parent-"));
	const root = join(outer, "state");
	t.after(() => {
		rmSync(source, { recursive: true, force: true });
		rmSync(outer, { recursive: true, force: true });
	});
	cpSync(source, root, { recursive: true });
	const created = newOpen(root, "Private note", ["--local"]);
	assert.equal(created.status, 0, created.stderr);
	assert.equal(spawnSync("git", ["-C", outer, "init", "-q"], { encoding: "utf8" }).status, 0);
	assert.equal(
		spawnSync("git", ["-C", outer, "add", "-f", "state/observations/local"], { encoding: "utf8" })
			.status,
		0,
	);

	const result = run(root, ["check"]);
	assert.equal(result.status, 1);
	assert.ok(result.stderr.includes("local entry is tracked or in HEAD"), result.stderr);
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

test("brief reports the open queue and due by age", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	mkdirSync(join(root, "observations"), { recursive: true });

	const empty = run(root, ["brief"]);
	assert.equal(empty.status, 0, empty.stderr);
	assert.match(empty.stdout, /0 open; review due: no/);

	mkdirSync(join(root, "observations"), { recursive: true });
	writeFileSync(
		join(root, "observations", "20200101T000000Z-old.md"),
		openEntry("2020-01-01", "Old finding"),
	);

	const due = run(root, ["brief"]);
	assert.equal(due.status, 0, due.stderr);
	assert.match(due.stdout, /1 open, oldest \d+ day\(s\); review due: yes/);
});

test("brief reports an unreadable store instead of zero open", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	mkdirSync(join(root, "observations"), { recursive: true });
	writeFileSync(join(root, "observations", "notes.md"), "no header\n");

	const result = run(root, ["brief"]);
	assert.equal(result.status, 2);
	assert.equal(result.stdout, "");
	assert.match(result.stderr, /missing \+\+\+ header/);
	assert.match(result.stderr, /scan broken; no entry parsed/);
});

test("brief is due at ten open and counts a local entry", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	mkdirSync(join(root, "observations"), { recursive: true });

	for (let index = 1; index <= 9; index += 1) {
		assert.equal(newOpen(root, `Entry ${index}`).status, 0);
	}
	const nine = run(root, ["brief"]);
	assert.equal(nine.status, 0, nine.stderr);
	assert.match(nine.stdout, /9 open.*review due: no/);

	assert.equal(newOpen(root, "Local entry", ["--local"]).status, 0);
	const ten = run(root, ["brief"]);
	assert.equal(ten.status, 0, ten.stderr);
	assert.match(ten.stdout, /10 open.*review due: yes/);
});

test("brief is due at exactly fourteen days and not at thirteen", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	mkdirSync(join(root, "observations"), { recursive: true });

	writeOpen(root, utcDay(-13), "Thirteen days");
	const thirteen = run(root, ["brief"]);
	assert.equal(thirteen.status, 0, thirteen.stderr);
	assert.match(thirteen.stdout, /1 open, oldest 13 day\(s\); review due: no/);

	writeOpen(root, utcDay(-14), "Fourteen days");
	const fourteen = run(root, ["brief"]);
	assert.equal(fourteen.status, 0, fourteen.stderr);
	assert.match(fourteen.stdout, /2 open, oldest 14 day\(s\); review due: yes/);
});

test("brief does not count parked or closed entries as open", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	mkdirSync(join(root, "observations"), { recursive: true });
	create(root);
	const day = utcDay();
	writeFileSync(
		join(root, "observations", `${day.replaceAll("-", "")}T000001Z-parked.md`),
		`+++
title = "Parked entry"
date = ${day}
targets = ["skill:instruction-craft"]
kind = "gap"
status = "parked"
parked_until = "When X lands"
+++

## What happened
x
`,
	);
	writeFileSync(
		join(root, "observations", `${day.replaceAll("-", "")}T000002Z-closed.md`),
		closedEntry(),
	);

	const result = run(root, ["brief"]);
	assert.equal(result.status, 0, result.stderr);
	assert.match(result.stdout, /1 open, 1 parked.*review due: no/);
});

test("brief reports a mistyped status instead of dropping the entry", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	mkdirSync(join(root, "observations"), { recursive: true });
	const day = utcDay();
	writeFileSync(
		join(root, "observations", `${day.replaceAll("-", "")}T000000Z-typo.md`),
		`+++
title = "Typo"
date = ${day}
targets = ["skill:instruction-craft"]
kind = "gap"
status = "Opned"
+++

## What happened
x
`,
	);

	const result = run(root, ["brief"]);
	assert.equal(result.status, 1);
	assert.match(result.stderr, /status 'Opned' is not one of/);
	assert.match(result.stdout, /0 open, 1 unreadable; review due: no/);
});

test("resolve closes, records the commit, and archives a tracked entry", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	const created = create(root);
	const name = created.stdout.trim().split("/").pop();

	const resolved = run(root, [
		"resolve",
		name,
		"--status",
		"done",
		"--note",
		"Landed in the review",
		"--commit",
		"abc1234",
		"--archive",
	]);
	assert.equal(resolved.status, 0, resolved.stderr);
	assert.match(resolved.stdout, /^observations\/archive\//);

	const text = readFileSync(join(root, resolved.stdout.trim()), "utf8");
	assert.match(text, /status = "done"/);
	assert.match(text, /resolution = "Landed in the review \(commit abc1234\)"/);
	assert.match(text, /resolved = \d{4}-\d{2}-\d{2}/);
	assert.equal(files(root).length, 0);
	assert.equal(run(root, ["check"]).status, 0);
});

test("resolve archives a local entry under the ignored tree", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	const created = create(root, ["--local"]);
	const name = created.stdout.trim().split("/").pop();

	const resolved = run(root, [
		"resolve",
		name,
		"--status",
		"declined",
		"--note",
		"Not a shared rule",
		"--archive",
	]);
	assert.equal(resolved.status, 0, resolved.stderr);
	assert.match(resolved.stdout, /^observations\/local\/archive\//);
	assert.ok(!existsSync(join(root, "observations", "archive", name)));
	assert.equal(run(root, ["check"]).status, 0);
});

test("resolve parks with until and refuses to archive it", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	const created = create(root);
	const name = created.stdout.trim().split("/").pop();

	const parked = run(root, [
		"resolve",
		name,
		"--status",
		"parked",
		"--until",
		"When the release lands",
	]);
	assert.equal(parked.status, 0, parked.stderr);
	const text = readFileSync(join(root, "observations", name), "utf8");
	assert.match(text, /status = "parked"/);
	assert.match(text, /parked_until = "When the release lands"/);
	assert.equal(run(root, ["check"]).status, 0);

	const archived = run(root, [
		"resolve",
		name,
		"--status",
		"parked",
		"--until",
		"Later",
		"--archive",
	]);
	assert.equal(archived.status, 1);
	assert.match(archived.stderr, /drop --archive/);
});

test("resolve accepts the relative path that list prints", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	const created = create(root);

	const resolved = run(root, [
		"resolve",
		created.stdout.trim(),
		"--status",
		"done",
		"--note",
		"Landed",
	]);
	assert.equal(resolved.status, 0, resolved.stderr);
	assert.match(readFileSync(join(root, created.stdout.trim()), "utf8"), /status = "done"/);
});

test("resolve refuses an ambiguous prefix and keeps both entries open", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	mkdirSync(join(root, "observations"), { recursive: true });
	create(root);
	newOpen(root, "Second entry");

	const ambiguous = run(root, [
		"resolve",
		"observations/",
		"--status",
		"done",
		"--note",
		"x",
	]);
	assert.equal(ambiguous.status, 1);
	assert.match(ambiguous.stderr, /matches more than one observation/);
	for (const name of files(root)) {
		assert.match(readFileSync(join(root, "observations", name), "utf8"), /status = "open"/);
	}

	const exact = run(root, [
		"resolve",
		`observations/${files(root)[0]}`,
		"--status",
		"done",
		"--note",
		"x",
	]);
	assert.equal(exact.status, 0, exact.stderr);
});

test("resolve closes a parked entry, drops parked_until, and keeps the body", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	const created = create(root);
	const name = created.stdout.trim().split("/").pop();

	assert.equal(
		run(root, ["resolve", name, "--status", "parked", "--until", "When X lands"]).status,
		0,
	);
	const done = run(root, [
		"resolve",
		name,
		"--status",
		"done",
		"--note",
		"Landed in the review",
		"--commit",
		"abc1234",
		"--archive",
	]);
	assert.equal(done.status, 0, done.stderr);
	const text = readFileSync(join(root, done.stdout.trim()), "utf8");
	assert.match(text, /status = "done"/);
	assert.doesNotMatch(text, /parked_until/);
	assert.match(text, /## What happened\nOne rule was skipped\./);
	assert.ok(text.includes("+++\n\n## What happened"));
	assert.ok(!text.includes("\n\n\n## What happened"));
	assert.equal(run(root, ["check"]).status, 0);
});

test("resolve reopens a parked entry into the queue", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	const created = create(root);
	const name = created.stdout.trim().split("/").pop();
	assert.equal(
		run(root, ["resolve", name, "--status", "parked", "--until", "When X lands"]).status,
		0,
	);

	const reopened = run(root, ["resolve", name, "--status", "open"]);
	assert.equal(reopened.status, 0, reopened.stderr);
	const text = readFileSync(join(root, "observations", name), "utf8");
	assert.match(text, /status = "open"/);
	assert.doesNotMatch(text, /parked_until/);
	assert.match(run(root, ["brief"]).stdout, /1 open.*review due: no/);
	assert.equal(run(root, ["check"]).status, 0);
});

test("resolve archives a local entry without touching the tracked tree", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	const created = create(root, ["--local"]);
	const name = created.stdout.trim().split("/").pop();

	const resolved = run(root, [
		"resolve",
		name,
		"--status",
		"declined",
		"--note",
		"Not a shared rule",
		"--archive",
	]);
	assert.equal(resolved.status, 0, resolved.stderr);
	assert.match(resolved.stdout, /^observations\/local\/archive\//);
	const text = readFileSync(join(root, resolved.stdout.trim()), "utf8");
	assert.match(text, /status = "declined"/);
	assert.match(text, /resolution = "Not a shared rule"/);
	assert.match(text, /## What happened/);
	assert.ok(!existsSync(join(root, "observations", "local", name)));
	assert.ok(!existsSync(join(root, "observations", "archive", name)));
	assert.match(run(root, ["brief"]).stdout, /0 open/);
	assert.equal(run(root, ["check"]).status, 0);
});

test("resolve refuses an archive collision and leaves the live entry open", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	const created = create(root);
	const name = created.stdout.trim().split("/").pop();
	const live = join(root, "observations", name);
	const archived = join(root, "observations", "archive", name);
	mkdirSync(join(root, "observations", "archive"), { recursive: true });
	writeFileSync(archived, "the earlier copy\n");
	const before = readFileSync(live, "utf8");

	const result = run(root, [
		"resolve",
		name,
		"--status",
		"done",
		"--note",
		"x",
		"--archive",
	]);
	assert.equal(result.status, 1);
	assert.match(result.stderr, /already exists/);
	assert.equal(readFileSync(live, "utf8"), before);
	assert.equal(readFileSync(archived, "utf8"), "the earlier copy\n");
});

test("resolve leaves the file byte-identical when the note is refused", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	const created = create(root);
	const name = created.stdout.trim().split("/").pop();
	const path = join(root, "observations", name);
	const before = readFileSync(path, "utf8");

	const result = run(root, ["resolve", name, "--status", "done", "--note", "bad\u0001note"]);
	assert.equal(result.status, 1);
	assert.match(result.stderr, /resolution holds a control character/);
	assert.equal(readFileSync(path, "utf8"), before);
});

test("resolve closes an entry whose target was removed", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	const created = create(root);
	const name = created.stdout.trim().split("/").pop();
	rmSync(join(root, "shared", "skills", "instruction-craft"), {
		recursive: true,
		force: true,
	});

	const resolved = run(root, [
		"resolve",
		name,
		"--status",
		"done",
		"--note",
		"Deleted the obsolete skill",
		"--archive",
	]);
	assert.equal(resolved.status, 0, resolved.stderr);
	assert.equal(run(root, ["check"]).status, 0);
});

test("check accepts a closed entry whose target was removed", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	mkdirSync(join(root, "observations"), { recursive: true });
	writeFileSync(
		join(root, "observations", "20990101T000000Z-removed.md"),
		`+++
title = "Removed target"
date = 2099-01-01
targets = ["skill:gone"]
kind = "gap"
status = "done"
resolution = "Deleted the obsolete skill"
resolved = 2099-01-02
+++

## What happened
x
`,
	);

	const result = run(root, ["check"]);
	assert.equal(result.status, 0, result.stderr);
});

test("resolve refuses unknown keys, a missing note, and a closed entry", (t) => {
	const root = clone();
	t.after(() => rmSync(root, { recursive: true, force: true }));
	mkdirSync(join(root, "observations"), { recursive: true });

	const unknown = run(root, ["resolve", "nope", "--status", "done", "--note", "x"]);
	assert.equal(unknown.status, 1);
	assert.match(unknown.stderr, /no observation matches/);

	const created = create(root);
	const name = created.stdout.trim().split("/").pop();
	const noNote = run(root, ["resolve", name, "--status", "done"]);
	assert.equal(noNote.status, 1);
	assert.match(noNote.stderr, /needs --note/);

	const emptyNote = run(root, ["resolve", name, "--status", "done", "--note", "   "]);
	assert.equal(emptyNote.status, 1);
	assert.match(emptyNote.stderr, /non-empty --note/);

	mkdirSync(join(root, "observations"), { recursive: true });
	writeFileSync(join(root, "observations", "20990101T000000Z-done.md"), closedEntry());
	const closed = run(root, [
		"resolve",
		"20990101T000000Z-done.md",
		"--status",
		"done",
		"--note",
		"x",
	]);
	assert.equal(closed.status, 1);
	assert.match(closed.stderr, /already 'done'/);
});
