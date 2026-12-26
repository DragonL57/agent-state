import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const MANAGER = new URL("../tools/state.py", import.meta.url).pathname;

// A commit needs an identity, and a CI runner has no global one. Both helpers
// pass these, so a commit made here and one made by the manager both work.
const IDENTITY = {
	GIT_AUTHOR_NAME: "t",
	GIT_AUTHOR_EMAIL: "t@example.com",
	GIT_COMMITTER_NAME: "t",
	GIT_COMMITTER_EMAIL: "t@example.com",
};
const AMBIENT_HOST_VARIABLES = [
	"AGENT_STATE_HOSTS",
	"AGENT_PI_HOME",
	"AGENT_STATE_DIR",
	"AGENT_VIBE_HOME",
	"VIBE_HOME",
	"AGENT_CLAUDE_HOME",
	"AGENT_OMP_HOME",
	"PI_CODING_AGENT_DIR",
	"PI_STATE_DIR",
];
const TEST_ENV_ROOT = mkdtempSync(join(tmpdir(), "agent-state-test-env-"));
const TEST_HOME = join(TEST_ENV_ROOT, "home");
const TEST_VIBE_HOME = join(TEST_ENV_ROOT, "vibe");
mkdirSync(TEST_HOME, { recursive: true });
mkdirSync(TEST_VIBE_HOME, { recursive: true });
process.on("exit", () => rmSync(TEST_ENV_ROOT, { recursive: true, force: true }));

function cleanEnv(overrides = {}) {
	const env = Object.assign({}, process.env, IDENTITY, overrides);
	for (const name of AMBIENT_HOST_VARIABLES) {
		if (!Object.hasOwn(overrides, name)) delete env[name];
	}
	for (const name of Object.keys(env)) {
		if (name.startsWith("GIT_") && !Object.hasOwn(IDENTITY, name) && !Object.hasOwn(overrides, name)) delete env[name];
	}
	if (!Object.hasOwn(overrides, "HOME")) env.HOME = TEST_HOME;
	if (!Object.hasOwn(overrides, "VIBE_HOME")) env.VIBE_HOME = TEST_VIBE_HOME;
	if (!Object.hasOwn(overrides, "GIT_CONFIG_GLOBAL")) env.GIT_CONFIG_GLOBAL = "/dev/null";
	if (!Object.hasOwn(overrides, "GIT_CONFIG_SYSTEM")) env.GIT_CONFIG_SYSTEM = "/dev/null";
	return env;
}

test("AC3 cleanEnv defaults HOME unless explicitly overridden", () => {
	const hadHome = Object.hasOwn(process.env, "HOME");
	const original = process.env.HOME;
	try {
		process.env.HOME = `${original}-changed-after-import`;
		assert.equal(cleanEnv().HOME, TEST_HOME);
		const canary = join(TEST_ENV_ROOT, "explicit-home-canary");
		assert.equal(cleanEnv({ HOME: canary }).HOME, canary);
	} finally {
		if (hadHome) process.env.HOME = original;
		else delete process.env.HOME;
	}
	assert.equal(Object.hasOwn(process.env, "HOME"), hadHome);
});

test("cleanEnv scrubs ambient host and Git variables but preserves explicit overrides", () => {
	const names = [
		"AGENT_STATE_HOSTS",
		"AGENT_PI_HOME",
		"AGENT_STATE_DIR",
		"AGENT_VIBE_HOME",
		"VIBE_HOME",
		"AGENT_CLAUDE_HOME",
		"AGENT_OMP_HOME",
		"PI_CODING_AGENT_DIR",
		"PI_STATE_DIR",
		"GIT_DIR",
		"GIT_WORK_TREE",
		"GIT_INDEX_FILE",
		"GIT_OBJECT_DIRECTORY",
		"GIT_CONFIG_COUNT",
	];
	const saved = new Map(names.map((name) => [name, process.env[name]]));
	try {
		for (const name of names) process.env[name] = `ambient-${name}`;
		const env = cleanEnv();
		for (const name of names) {
			if (name === "VIBE_HOME") assert.equal(env[name], TEST_VIBE_HOME, "VIBE_HOME lost its disposable default");
			else assert.ok(!Object.hasOwn(env, name), `${name} leaked into cleanEnv`);
			assert.equal(cleanEnv({ [name]: "explicit" })[name], "explicit", `${name} lost its intentional override`);
		}
		assert.equal(env.VIBE_HOME, TEST_VIBE_HOME);
		assert.equal(cleanEnv({ VIBE_HOME: "explicit-vibe" }).VIBE_HOME, "explicit-vibe");
		assert.equal(env.GIT_CONFIG_GLOBAL, "/dev/null");
		assert.equal(env.GIT_CONFIG_SYSTEM, "/dev/null");
	} finally {
		for (const [name, value] of saved) {
			if (value === undefined) delete process.env[name];
			else process.env[name] = value;
		}
	}
});

test("manager ignores an ambient pi home and leaves its canary untouched", () => {
	const root = fixture();
	const ambient = mkdtempSync(join(tmpdir(), "agent-ambient-pi-"));
	const canary = join(ambient, "CANARY");
	const previous = process.env.AGENT_PI_HOME;
	writeFileSync(canary, "untouched\n");
	process.env.AGENT_PI_HOME = ambient;
	try {
		const result = manager(root, "sync");
		assert.equal(result.code, 0, result.err);
		assert.equal(readFileSync(canary, "utf8"), "untouched\n");
		assert.deepEqual(readdirSync(ambient), ["CANARY"], "manager rendered into the ambient home");
	} finally {
		if (previous === undefined) delete process.env.AGENT_PI_HOME;
		else process.env.AGENT_PI_HOME = previous;
		rmSync(root, { recursive: true, force: true });
		rmSync(ambient, { recursive: true, force: true });
	}
});

function git(root, ...args) {
	const env = { ...cleanEnv(), ...IDENTITY };
	return execFileSync("git", ["-C", root, ...args], { encoding: "utf8", env }).trim();
}

/** A path as a literal inside a RegExp. */
function literal(path) {
	return path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function manager(root, ...args) {
	// Every default home is disposable and owned by this call. Ambient home
	// variables are never reused as authorization to render.
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	try {
		return managerAtHome(pi, root, ...args);
	} finally {
		rmSync(pi, { recursive: true, force: true });
	}
}

/** The manager with an intentional, test-owned pi home. */
function managerAtHome(pi, root, ...args) {
	const env = { ...cleanEnv(), ...IDENTITY, AGENT_STATE_DIR: root, AGENT_STATE_TEST: "1", AGENT_PI_HOME: pi };
	const result = spawnSync("python3", ["-I", MANAGER, ...args], { env, encoding: "utf8" });
	return { code: result.status, out: result.stdout, err: result.stderr };
}

/** The manager as normally invoked, with one managed pi home. */
function managerWithHome(pi) {
	const env = {
		...cleanEnv(),
		...IDENTITY,
		AGENT_PI_HOME: pi,
	};
	delete env.AGENT_STATE_TEST;
	return (root, ...args) => {
		const result = spawnSync("python3", ["-I", MANAGER, ...args], {
			env: { ...env, AGENT_STATE_DIR: root },
			encoding: "utf8",
		});
		return { code: result.status, out: result.stdout, err: result.stderr };
	};
}

/** A git repo holding a copy of the manager and one task, for the task-code rule. */
function taskRepo() {
	const root = mkdtempSync(join(tmpdir(), "agent-task-"));
	cpSync(new URL("../tools/state.py", import.meta.url).pathname, join(root, "tools", "state.py"));
	mkdirSync(join(root, "pi"), { recursive: true });
	mkdirSync(join(root, "backlog", "tasks"), { recursive: true });
	writeFileSync(join(root, "backlog", "tasks", "task-1 - A-Thing Done.md"), "---\nid: TASK-1\n---\n");
	git(root, "init", "-q", "-b", "main");
	git(root, "add", "-A");
	git(root, "commit", "-qm", "chore: first task");
	return root;
}

/** A minimal pi-only state tree: the pi source the manager reads. */
function fixture() {
	const root = mkdtempSync(join(tmpdir(), "agent-state-"));
	mkdirSync(join(root, "tools"), { recursive: true });
	mkdirSync(join(root, "pi", "agents"), { recursive: true });
	mkdirSync(join(root, "pi", "skills", "example"), { recursive: true });
	mkdirSync(join(root, "pi"), { recursive: true });
	writeFileSync(
		join(root, "pi", "AGENTS.md"),
		"# Contract\n\nRead the playbooks.\n\n| Tool | Load it when | Never when |\n|---|---|---|\n| `example` | always | never |\n\n# Environment facts\n\n- **Disabled built-in tools:** pi.\n",
	);
	mkdirSync(join(root, "pi", "prompts"), { recursive: true });
	writeFileSync(
		join(root, "pi", "prompts", "duo.md"),
		"---\ndescription: Pair up\n---\n\nRead `{{AGENT_STATE}}/.rig/playbooks/workflow.md`.\n",
	);
	writeFileSync(
		join(root, "pi", "skills", "example", "SKILL.md"),
		"---\nname: example\n---\n\nRead `{{AGENT_STATE}}/.rig/playbooks/workflow.md`.\n",
	);
	writeFileSync(join(root, "pi", "settings.json"), "{}\n");
	git(root, "init", "-q", "-b", "main");
	cpSync(new URL("../tools/state.py", import.meta.url).pathname, join(root, "tools", "state.py"));
	git(root, "add", "-A");
	git(root, "commit", "-qm", "init");
	return root;
}

test("snapshot refuses a host-only file even when it is in the tree", () => {
	const root = fixture();
	try {
		const head = git(root, "rev-parse", "HEAD");
		writeFileSync(join(root, "auth.json"), '{"token":"host"}\n');
		const { code, err } = manager(root, "snapshot", "chore: leak");
		assert.equal(code, 1);
		assert.match(err, /host-only/);
		assert.equal(git(root, "rev-parse", "HEAD"), head, "the refusal committed nothing");
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("snapshot refuses a host-only subagents.json", () => {
	const root = fixture();
	try {
		const head = git(root, "rev-parse", "HEAD");
		writeFileSync(join(root, "subagents.json"), '{"defaultMaxTurns":20}\n');
		const { code, err } = manager(root, "snapshot", "chore: leak");
		assert.equal(code, 1);
		assert.match(err, /host-only/);
		assert.equal(git(root, "rev-parse", "HEAD"), head, "the refusal committed nothing");
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("snapshot refuses a tracked local observation", () => {
	const root = fixture();
	try {
		const head = git(root, "rev-parse", "HEAD");
		const note = "observations/local/20261214T120000Z-note.md";
		mkdirSync(join(root, "observations", "local"), { recursive: true });
		writeFileSync(join(root, note), "+++\ntitle = \"private\"\n+++\n\nKeep this out.\n");
		git(root, "add", "-f", note);
		const { code, err } = manager(root, "snapshot", "chore: leak");
		assert.equal(code, 1);
		assert.match(err, /Tracked host-only files/);
		assert.equal(git(root, "rev-parse", "HEAD"), head, "the refusal committed nothing");

		// A leak already in HEAD is invisible to the staged diff; the tracked scan is
		// the only guard that sees it. Re-add first so this case does not depend on
		// the refused snapshot leaving the index as it found it.
		git(root, "add", "-f", note);
		git(root, "commit", "-qm", "host note");
		const committed = git(root, "rev-parse", "HEAD");
		writeFileSync(join(root, "pi", "AGENTS.md"), "# Contract\n\nchanged\n");
		const second = manager(root, "snapshot", "chore: leak again");
		assert.equal(second.code, 1);
		assert.match(second.err, /Tracked host-only files/);
		assert.equal(git(root, "rev-parse", "HEAD"), committed, "the refusal committed nothing");
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("snapshot refuses a case variant of the local store", () => {
	const root = fixture();
	try {
		const head = git(root, "rev-parse", "HEAD");
		const note = "Observations/local/20261214T120000Z-note.md";
		mkdirSync(join(root, "Observations", "local"), { recursive: true });
		writeFileSync(join(root, note), "private\n");
		git(root, "add", "-f", note);
		const { code, err } = manager(root, "snapshot", "chore: leak");
		assert.equal(code, 1);
		assert.match(err, /Tracked host-only files/);
		assert.equal(git(root, "rev-parse", "HEAD"), head, "the refusal committed nothing");
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("snapshot refuses a bare local-store path", () => {
	const root = fixture();
	try {
		const head = git(root, "rev-parse", "HEAD");
		mkdirSync(join(root, "observations"), { recursive: true });
		symlinkSync(join(root, "pi"), join(root, "observations", "local"));
		git(root, "add", "-f", "observations/local");
		const { code, err } = manager(root, "snapshot", "chore: leak");
		assert.equal(code, 1);
		assert.match(err, /Tracked host-only files/);
		assert.equal(git(root, "rev-parse", "HEAD"), head, "the refusal committed nothing");
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("snapshot accepts a tracked observation outside the local store", () => {
	const root = fixture();
	try {
		const head = git(root, "rev-parse", "HEAD");
		const note = "observations/20261214T120000Z-note.md";
		mkdirSync(join(root, "observations", "locality"), { recursive: true });
		writeFileSync(join(root, note), "+++\ntitle = \"shared\"\n+++\n\nSafe to publish.\n");
		writeFileSync(join(root, "observations", "local.md"), "Safe to publish.\n");
		writeFileSync(join(root, "observations", "locality", "note.md"), "Safe to publish.\n");
		git(root, "add", "observations");
		const { code, err } = manager(root, "snapshot", "chore: note");
		assert.equal(code, 0, err);
		assert.notEqual(git(root, "rev-parse", "HEAD"), head, "the note committed");
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("push refuses a committed local observation", () => {
	const origin = mkdtempSync(join(tmpdir(), "agent-origin-"));
	const seed = fixture();
	const clone = join(origin, "clone");
	try {
		cpSync(seed, join(origin, "seed"), { recursive: true });
		git(origin, "clone", "-q", "--bare", join(origin, "seed"), join(origin, "remote.git"));
		git(origin, "clone", "-q", join(origin, "remote.git"), clone);
		const remote = join(origin, "remote.git");
		const remoteHead = () => git(origin, "ls-remote", remote, "refs/heads/main");
		const before = remoteHead();

		const note = "observations/local/20261214T120000Z-note.md";
		mkdirSync(join(clone, "observations", "local"), { recursive: true });
		writeFileSync(join(clone, note), "+++\ntitle = \"private\"\n+++\n\nKeep this out.\n");
		git(clone, "add", "-f", note);
		git(clone, "commit", "-qm", "host note");

		const { code, err } = manager(clone, "push");
		assert.equal(code, 1);
		assert.match(err, /Tracked host-only files/);
		assert.equal(remoteHead(), before, "the remote ref did not move");

		// HEAD alone: untracking the note leaves the commit that carries it.
		git(clone, "rm", "--cached", "-q", note);
		const headOnly = manager(clone, "push");
		assert.equal(headOnly.code, 1);
		assert.match(headOnly.err, /Tracked host-only files/);
		assert.equal(remoteHead(), before, "the remote ref did not move");
	} finally {
		rmSync(origin, { recursive: true, force: true });
		rmSync(seed, { recursive: true, force: true });
	}
});

test("snapshot refuses a literal secret and accepts an env reference", () => {
	const root = fixture();
	try {
		writeFileSync(join(root, "pi", "settings.json"), '{"apiKey":"sk-live-123"}\n');
		let result = manager(root, "snapshot", "chore: secret");
		assert.equal(result.code, 1);
		assert.match(result.err, /Literal secrets/);
		writeFileSync(join(root, "pi", "settings.json"), '{"apiKey":"$REAL_KEY"}\n');
		result = manager(root, "snapshot", "chore: reference");
		assert.equal(result.code, 0);
		assert.match(git(root, "log", "-1", "--format=%s"), /reference/);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("snapshot reads a lockfile version as a version, and still refuses a real secret", () => {
	const root = fixture();
	try {
		writeFileSync(
			join(root, "package-lock.json"),
			'{"packages":{"node_modules/a":{"dependencies":{"@aws-sdk/token-providers":"3.1048.0"}}}}\n',
		);
		let result = manager(root, "snapshot", "chore: lockfile");
		assert.equal(result.code, 0, result.err);

		writeFileSync(join(root, "package-lock.json"), '{"token":"sk-live-abc123"}\n');
		result = manager(root, "snapshot", "chore: leak");
		assert.equal(result.code, 1);
		assert.match(result.err, /Literal secrets/);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("snapshot refuses a code change whose message names no Backlog task", () => {
	const root = taskRepo();
	try {
		writeFileSync(join(root, "pi", "example.ts"), "work\n");
		let result = manager(root, "snapshot", "chore: untracked work");
		assert.equal(result.code, 1);
		assert.match(result.err, /No Backlog task/);
		assert.match(result.err, /TASK-3/);
		assert.match(result.err, /Tasks here: TASK-1/);
		// A refused snapshot leaves the index as it found it.
		assert.equal(git(root, "diff", "--cached", "--name-only"), "", "the refusal staged nothing");

		// A glob character is not a task code.
		result = manager(root, "snapshot", "task-* feat: wildcard");
		assert.equal(result.code, 1);

		// An empty message has no code to find, so it is refused the same way.
		result = manager(root, "snapshot", "");
		assert.equal(result.code, 1);
		assert.match(result.err, /No Backlog task/);

		// Code needs its task file named even when a task file shares the stage.
		writeFileSync(join(root, "backlog", "tasks", "task-2 - B.md"), "---\nid: TASK-2\n---\n");
		writeFileSync(join(root, "backlog", "tasks", "task-1 - A-Thing Done.md"), "---\nid: TASK-1\nstatus: in progress\n---\n");
		result = manager(root, "snapshot", "chore: untracked work");
		assert.equal(result.code, 1);
		assert.match(result.err, /No Backlog task/);

		// A task code in any case names its task.
		for (const message of ["TASK-1 feat: upper", "task-1 feat: lower", "Task-1 feat: mixed"]) {
			writeFileSync(join(root, "pi", "example.txt"), message);
			result = manager(root, "snapshot", message);
			assert.equal(result.code, 0, result.err);
			assert.equal(git(root, "log", "-1", "--format=%s"), message);
		}
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("a prose change needs no task, and a task file alone commits", () => {
	const root = taskRepo();
	try {
		// The bootstrap path the refusal names: create the task, then its code.
		writeFileSync(join(root, "backlog", "tasks", "task-2 - B.md"), "---\nid: TASK-2\n---\n");
		let result = manager(root, "snapshot", "chore: add a task");
		assert.equal(result.code, 0, result.err);

		// Prose outside `docs/` is a document stage, and the playbooks are most of it.
		mkdirSync(join(root, "agents"), { recursive: true });
		writeFileSync(join(root, "agents", "worker.md"), "rule\n");
		writeFileSync(join(root, "pi", "AGENTS.MD"), "contract\n");
		result = manager(root, "snapshot", "chore: tighten a playbook");
		assert.equal(result.code, 0, result.err);
		assert.equal(git(root, "log", "-1", "--format=%s"), "chore: tighten a playbook");

		// One non-prose path beside the prose needs the task.
		writeFileSync(join(root, "agents", "worker.md"), "rule 2\n");
		writeFileSync(join(root, "pi", "secret.env"), "KEY=1\n");
		result = manager(root, "snapshot", "chore: prose and a config");
		assert.equal(result.code, 1);
		assert.match(result.err, /No Backlog task/);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("a repo's first commit needs no task, whatever it changes", () => {
	const fresh = mkdtempSync(join(tmpdir(), "agent-first-"));
	try {
		cpSync(new URL("../tools/state.py", import.meta.url).pathname, join(fresh, "tools", "state.py"));
		mkdirSync(join(fresh, "pi"), { recursive: true });
		mkdirSync(join(fresh, "backlog", "tasks"), { recursive: true });
		writeFileSync(join(fresh, "pi", "example.txt"), "work\n");
		git(fresh, "init", "-q", "-b", "main");
		const result = manager(fresh, "snapshot", "chore: first commit");
		assert.equal(result.code, 0, result.err);
		assert.equal(git(fresh, "log", "-1", "--format=%s"), "chore: first commit");
	} finally {
		rmSync(fresh, { recursive: true, force: true });
	}
});

test("snapshot with nothing changed says so and does not commit", () => {
	const root = fixture();
	try {
		const head = git(root, "rev-parse", "HEAD");
		const { code, out } = manager(root, "snapshot", "chore: nothing");
		assert.equal(code, 0);
		assert.match(out, /Nothing to commit/);
		assert.equal(git(root, "rev-parse", "HEAD"), head);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("sync renders the pi home and check reports a stale copy", () => {
	const root = fixture();
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	try {
		let result = managerAtHome(pi, root, "sync");
		assert.equal(result.code, 0, result.err);
		const piContract = readFileSync(join(pi, "AGENTS.md"), "utf8");
		assert.match(piContract, /^# Contract\n\nRead the playbooks\.\n/);
		assert.match(piContract, /# Environment facts\n\n- \*\*Disabled built-in tools:\*\* pi\./);

		for (const rel of ["prompts/duo.md", "skills/example/SKILL.md"]) {
			const text = readFileSync(join(pi, rel), "utf8");
			assert.ok(text.includes(root), `${rel} resolves the token to the clone`);
			assert.ok(!text.includes("{{AGENT_STATE}}"), `${rel} keeps no token`);
		}

		result = managerAtHome(pi, root, "check");
		assert.equal(result.code, 0, "a fresh render is not drift");

		writeFileSync(join(pi, "AGENTS.md"), "# hand edit\n");
		result = managerAtHome(pi, root, "check");
		assert.equal(result.code, 1);
		assert.match(result.out, new RegExp("the pi copy at " + literal(join(pi, "AGENTS.md")) + " is stale"));

		managerAtHome(pi, root, "sync");
		assert.equal(managerAtHome(pi, root, "check").code, 0);
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(pi, { recursive: true, force: true });
	}
});

test("pi settings merge keeps the owner's keys and adds tracked packages", () => {
	const root = fixture();
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	const run = managerWithHome(pi);
	try {
		writeFileSync(
			join(root, "pi", "settings.json"),
			JSON.stringify({
				defaultTools: ["read", "bash", "write"],
				packages: ["npm:tracked-one", "npm:shared"],
				extensions: ["{{AGENT_STATE}}/extensions/pi-state/index.ts"],
				quietStartup: true,
			}) + "\n",
		);
		const read = () => JSON.parse(readFileSync(join(pi, "settings.json"), "utf8"));

		// A fresh home gets every tracked key, including the additive lists.
		let result = run(root, "sync");
		assert.equal(result.code, 0, result.err);
		let settings = read();
		assert.deepEqual([...settings.packages].sort(), ["npm:shared", "npm:tracked-one"]);
		assert.deepEqual(settings.extensions, [join(root, "extensions", "pi-state", "index.ts")]);
		assert.deepEqual(settings.defaultTools, ["read", "bash", "write"]);
		assert.equal(settings.quietStartup, true);

		writeFileSync(
			join(pi, "settings.json"),
			JSON.stringify({
				defaultProvider: "commandcode",
				defaultModel: "deepseek/deepseek-v4.1-flash",
				defaultThinkingLevel: "max",
				packages: ["npm:local-only", "npm:shared"],
				extensions: ["-builtin:mcp"],
				theme: "dark",
			}) + "\n",
		);
		result = run(root, "sync");
		assert.equal(result.code, 0, result.err);
		settings = read();
		assert.equal(settings.defaultProvider, "commandcode", "the owner's provider survives");
		assert.equal(settings.defaultModel, "deepseek/deepseek-v4.1-flash");
		assert.equal(settings.defaultThinkingLevel, "max");
		assert.equal(settings.theme, "dark");
		assert.deepEqual([...settings.packages].sort(), ["npm:local-only", "npm:shared", "npm:tracked-one"]);
		assert.deepEqual([...settings.extensions].sort(), ["-builtin:mcp", join(root, "extensions", "pi-state", "index.ts")].sort());
		assert.deepEqual(settings.defaultTools, ["read", "bash", "write"]);
		assert.equal(settings.quietStartup, true);
		assert.equal(run(root, "check").code, 0);

		// Drift in a non-additive tracked key is named and restored.
		settings.quietStartup = false;
		writeFileSync(join(pi, "settings.json"), `${JSON.stringify(settings, null, 2)}\n`);
		result = run(root, "check");
		assert.equal(result.code, 1);
		assert.match(result.out, /settings\.json is stale/);
		result = run(root, "sync");
		assert.equal(result.code, 0, result.err);
		assert.equal(read().quietStartup, true);

		// A tracked entry missing from the home is drift until sync restores it;
		// the host-only package still stays.
		settings = read();
		settings.packages = settings.packages.filter((name) => name !== "npm:tracked-one");
		writeFileSync(join(pi, "settings.json"), `${JSON.stringify(settings, null, 2)}\n`);
		result = run(root, "check");
		assert.equal(result.code, 1);
		assert.match(result.out, /settings\.json is stale/);
		result = run(root, "sync");
		assert.equal(result.code, 0, result.err);
		settings = read();
		assert.deepEqual([...settings.packages].sort(), ["npm:local-only", "npm:shared", "npm:tracked-one"]);
		assert.equal(run(root, "check").code, 0);
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(pi, { recursive: true, force: true });
	}
});

test("JSON category equality covers additive, stale, replacement, and merged-object drift", () => {
	const script = String.raw`
import importlib.util
import json
import sys
import tempfile
from pathlib import Path

spec = importlib.util.spec_from_file_location("agent_state_json_probe", sys.argv[1])
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
failures = []

def shape(value):
    if value is None:
        return ("null",)
    if isinstance(value, bool):
        return ("bool", value)
    if isinstance(value, (int, float)):
        return ("number", value)
    if isinstance(value, str):
        return ("string", value)
    if isinstance(value, list):
        return ("array", tuple(shape(item) for item in value))
    if isinstance(value, dict):
        return ("object", tuple(sorted((key, shape(item)) for key, item in value.items())))
    return (type(value).__name__, repr(value))

def expect(label, actual, expected):
    if shape(actual) != shape(expected):
        failures.append({"case": label, "actual": shape(actual), "expected": shape(expected)})

cases = [
    (True, 1, False),
    (False, 0, False),
    (1, 1.0, True),
    ({"nested": [True]}, {"nested": [1]}, False),
    ({"nested": [False]}, {"nested": [0]}, False),
    ({"nested": [1]}, {"nested": [1.0]}, True),
    ([{"value": True}], [{"value": 1}], False),
    (None, False, False),
    (1, "1", False),
]
for left, right, equal in cases:
    label = json.dumps([left, right], sort_keys=True)
    additive = module._merge_additive(
        Path("/unused"), Path("/tracked"), {"packages": [left]}, "packages", [right]
    )
    expect(f"additive {label}", additive, [left] if equal else [left, right])
    action = module.MergeAction(Path("/unused"), {"value": left}, {"value": right}, False)
    expect(f"stale {label}", module._merge_stale(action), not equal)
    reverse = module.MergeAction(Path("/unused"), {"value": right}, {"value": left}, False)
    expect(f"reverse stale {label}", module._merge_stale(reverse), not equal)

with tempfile.TemporaryDirectory() as temporary:
    base = Path(temporary)
    root = base / "clone"
    home = base / "home"
    (root / "pi").mkdir(parents=True)
    home.mkdir()
    module._bind(root)
    tracked = root / "pi" / "settings.json"
    target = home / "settings.json"
    tracked.write_text(json.dumps({
        "quietStartup": True,
        "packages": [True, 1],
        "nested": {"items": [False]},
    }), encoding="utf-8")
    target.write_text(json.dumps({
        "quietStartup": 1,
        "packages": [1],
        "nested": {"items": [0]},
    }), encoding="utf-8")
    action = module._merge_action("settings.json", home, root)
    expect("tracked replacement and merged object", action.merged, {
        "quietStartup": True,
        "packages": [1, True],
        "nested": {"items": [False]},
    })
    expect("merged object is stale", module._merge_stale(action), True)

    tracked.write_text(json.dumps({
        "quietStartup": 1,
        "packages": [1],
        "nested": {"items": [1]},
    }), encoding="utf-8")
    target.write_text(json.dumps({
        "quietStartup": 1.0,
        "packages": [1.0],
        "nested": {"items": [1.0]},
    }), encoding="utf-8")
    numeric = module._merge_action("settings.json", home, root)
    expect("numeric merged object", numeric.merged, {
        "quietStartup": 1,
        "packages": [1.0],
        "nested": {"items": [1]},
    })
    expect("numeric 1 and 1.0 are not stale", module._merge_stale(numeric), False)

if failures:
    print(json.dumps(failures, indent=2, default=repr))
    raise SystemExit(1)
print("JSON category probes OK")
`;
	const result = spawnSync("python3", ["-I", "-c", script, MANAGER], {
		encoding: "utf8",
		env: { ...cleanEnv(), AGENT_STATE_TEST: "1" },
	});
	assert.equal(result.status, 0, result.stdout + result.stderr);
	assert.match(result.stdout, /JSON category probes OK/);
});

test("the tracked Pi subset leaves host-written keys to the host", () => {
	const tracked = JSON.parse(readFileSync(new URL("../pi/settings.json", import.meta.url), "utf8"));
	for (const key of [
		"defaultProvider",
		"defaultModel",
		"defaultThinkingLevel",
		"lastChangelogVersion",
		"extensionChangelogVersions",
	]) {
		assert.ok(!(key in tracked), `${key} belongs to the Pi host, not the tracked subset`);
	}
	assert.ok(tracked.packages.includes("npm:pi-commandcode-provider"));
	assert.ok(tracked.packages.includes("npm:pi-background-tasks"));
	assert.ok(tracked.extensions.includes("{{AGENT_STATE}}/extensions/pi-state/index.ts"));
	assert.ok(tracked.extensions.includes("{{AGENT_STATE}}/extensions/pi-compact-at/index.ts"));
});

test("pi settings refuses malformed or mis-shaped JSON", () => {
	const root = fixture();
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	const run = managerWithHome(pi);
	const refuse = (pattern) => {
		const result = run(root, "sync");
		assert.equal(result.code, 1);
		assert.match(result.err, pattern);
		assert.equal(result.err.trim().split("\n").length, 1, result.err);
		assert.doesNotMatch(result.err, /Traceback/);
		return result;
	};
	try {
		assert.equal(run(root, "sync").code, 0);
		writeFileSync(join(root, "pi", "settings.json"), "{not json\n");
		writeFileSync(join(pi, "settings.json"), "{}\n");
		refuse(/not valid JSON/);
		assert.equal(readFileSync(join(pi, "settings.json"), "utf8"), "{}\n");

		writeFileSync(join(root, "pi", "settings.json"), '{"packages":["npm:x"]}\n');
		writeFileSync(join(pi, "settings.json"), "{not json\n");
		refuse(/not valid JSON/);
		assert.equal(readFileSync(join(pi, "settings.json"), "utf8"), "{not json\n");

		writeFileSync(join(pi, "settings.json"), "[]\n");
		refuse(/not a JSON object/);
		assert.equal(readFileSync(join(pi, "settings.json"), "utf8"), "[]\n");

		for (const value of ['"npm:x"', "null"]) {
			writeFileSync(join(pi, "settings.json"), `{"packages":${value}}\n`);
			refuse(/not a JSON array/);
		}

		writeFileSync(join(pi, "settings.json"), "{}\n");
		writeFileSync(join(root, "pi", "settings.json"), "[]\n");
		refuse(/not a JSON object/);
		assert.equal(readFileSync(join(pi, "settings.json"), "utf8"), "{}\n");

		writeFileSync(join(root, "pi", "settings.json"), '{"packages":"npm:x"}\n');
		refuse(/not a JSON array/);
		assert.equal(readFileSync(join(pi, "settings.json"), "utf8"), "{}\n");

		writeFileSync(join(root, "pi", "settings.json"), '{"packages":["npm:x"]}\n');
		writeFileSync(join(pi, "settings.json"), Buffer.from([0xff, 0xfe]));
		refuse(/cannot be read/);
		let check = run(root, "check");
		assert.equal(check.code, 1);
		assert.match(check.out, /cannot be read/);
		assert.equal(check.out.trim().split("\n").length, 1, check.out);
		assert.doesNotMatch(check.out + check.err, /Traceback/);

		writeFileSync(join(pi, "settings.json"), "{}\n");
		writeFileSync(join(root, "pi", "settings.json"), Buffer.from([0xff, 0xfe]));
		refuse(/cannot be read/);
		check = run(root, "check");
		assert.equal(check.code, 1);
		assert.match(check.out, /cannot be read/);
		assert.doesNotMatch(check.out + check.err, /Traceback/);
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(pi, { recursive: true, force: true });
	}
});

test("sync merges the tracked mcp-adapter subset and preserves host adapter entries", () => {
	const root = fixture();
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	const run = managerWithHome(pi);
	const tracked = { mcpServers: { "chrome-devtools": { lifecycle: "lazy-keep-alive" } } };
	const writeTracked = (value) =>
		writeFileSync(join(root, "pi", "mcp-adapter.json"), `${JSON.stringify(value, null, 2)}\n`);
	const writeAdapter = (value) =>
		writeFileSync(join(pi, "mcp-adapter.json"), `${JSON.stringify(value, null, 2)}\n`);
	const readAdapter = () => JSON.parse(readFileSync(join(pi, "mcp-adapter.json"), "utf8"));
	try {
		writeTracked(tracked);
		writeAdapter({
			settings: { idleTimeout: 10 },
			imports: ["claude-code"],
			mcpServers: {
				"chrome-devtools": { directTools: true, extra: "keep", lifecycle: "lazy" },
				"llm-wiki": { url: "https://example.test/mcp" },
			},
		});

		let result = run(root, "sync");
		assert.equal(result.code, 0, result.err);
		let adapter = readAdapter();
		assert.deepEqual(adapter.settings, { idleTimeout: 10 });
		assert.deepEqual(adapter.imports, ["claude-code"]);
		assert.deepEqual(adapter.mcpServers["chrome-devtools"], {
			directTools: true,
			extra: "keep",
			lifecycle: "lazy-keep-alive",
		});
		assert.deepEqual(adapter.mcpServers["llm-wiki"], { url: "https://example.test/mcp" });
		assert.equal(run(root, "check").code, 0);

		adapter.settings.idleTimeout = 99;
		adapter.mcpServers["chrome-devtools"].directTools = false;
		writeAdapter(adapter);
		assert.equal(run(root, "check").code, 0, "host-only keys and fields are not drift");

		adapter.mcpServers["chrome-devtools"].lifecycle = "lazy";
		writeAdapter(adapter);
		result = run(root, "check");
		assert.equal(result.code, 1);
		assert.match(result.out, /mcp-adapter\.json is stale/);
		assert.equal(run(root, "sync").code, 0);
		assert.equal(readAdapter().mcpServers["chrome-devtools"].lifecycle, "lazy-keep-alive");
		assert.equal(run(root, "check").code, 0);

		adapter = readAdapter();
		delete adapter.mcpServers["chrome-devtools"];
		adapter.mcpServers["llm-wiki"] = { url: "https://other.test/mcp" };
		writeAdapter(adapter);
		result = run(root, "check");
		assert.equal(result.code, 1);
		assert.match(result.out, /mcp-adapter\.json is stale/);
		assert.equal(run(root, "sync").code, 0);
		adapter = readAdapter();
		assert.equal(adapter.mcpServers["chrome-devtools"].lifecycle, "lazy-keep-alive");
		assert.equal(adapter.mcpServers["llm-wiki"].url, "https://other.test/mcp");
		assert.equal(run(root, "check").code, 0);

		// A home object without mcpServers is valid and keeps its other keys.
		writeAdapter({ settings: { idleTimeout: 7 }, imports: ["opencode"] });
		assert.equal(run(root, "check").code, 1);
		assert.equal(run(root, "sync").code, 0);
		adapter = readAdapter();
		assert.deepEqual(adapter.settings, { idleTimeout: 7 });
		assert.deepEqual(adapter.imports, ["opencode"]);
		assert.equal(adapter.mcpServers["chrome-devtools"].lifecycle, "lazy-keep-alive");
		assert.equal(run(root, "check").code, 0);

		// A tracked top-level key replaces a differing home value while mcpServers still merges.
		writeTracked({
			settings: { idleTimeout: 3 },
			mcpServers: { "chrome-devtools": { lifecycle: "lazy-keep-alive" } },
		});
		writeAdapter({
			settings: { idleTimeout: 10, extra: true },
			imports: ["claude-code"],
			mcpServers: { "chrome-devtools": { lifecycle: "lazy", directTools: true } },
		});
		result = run(root, "sync");
		assert.equal(result.code, 0, result.err);
		adapter = readAdapter();
		assert.deepEqual(adapter.settings, { idleTimeout: 3 });
		assert.deepEqual(adapter.imports, ["claude-code"]);
		assert.deepEqual(adapter.mcpServers["chrome-devtools"], {
			lifecycle: "lazy-keep-alive",
			directTools: true,
		});
		assert.equal(run(root, "check").code, 0);
		writeTracked(tracked);

		rmSync(join(pi, "mcp-adapter.json"));
		assert.equal(run(root, "check").code, 1);
		assert.equal(run(root, "sync").code, 0);
		assert.deepEqual(readAdapter(), tracked);
		assert.equal(run(root, "check").code, 0);

		writeAdapter({ mcpServers: { custom: { url: "https://custom.test/mcp" } } });
		const before = readFileSync(join(pi, "mcp-adapter.json"), "utf8");
		rmSync(join(root, "pi", "mcp-adapter.json"));
		assert.equal(run(root, "sync").code, 0);
		assert.equal(readFileSync(join(pi, "mcp-adapter.json"), "utf8"), before);
		assert.equal(run(root, "check").code, 0);
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(pi, { recursive: true, force: true });
	}
});

test("the tracked mcp-adapter subset pins the chrome-devtools lifecycle", () => {
	const tracked = JSON.parse(readFileSync(new URL("../pi/mcp-adapter.json", import.meta.url), "utf8"));
	assert.deepEqual(tracked, {
		mcpServers: { "chrome-devtools": { lifecycle: "lazy-keep-alive" } },
	});
});

test("mcp adapter refuses malformed or mis-shaped JSON atomically", () => {
	const root = fixture();
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	const run = managerWithHome(pi);
	const validTracked = '{"mcpServers":{"chrome-devtools":{"lifecycle":"lazy-keep-alive"}}}\n';
	const validHome = '{"mcpServers":{"chrome-devtools":{"lifecycle":"lazy"}}}\n';
	const refuse = (pattern) => {
		const result = run(root, "sync");
		assert.equal(result.code, 1);
		assert.match(result.err, pattern);
		assert.equal(result.err.trim().split("\n").length, 1, result.err);
		assert.doesNotMatch(result.err, /Traceback/);
		assert.equal(readFileSync(join(pi, "AGENTS.md"), "utf8"), "# kept\n");
	};
	try {
		writeFileSync(join(root, "pi", "mcp-adapter.json"), validTracked);
		assert.equal(run(root, "sync").code, 0);
		writeFileSync(join(pi, "AGENTS.md"), "# kept\n");

		for (const [bad, pattern] of [
			["{not json\n", /not valid JSON/],
			["[]\n", /not a JSON object/],
			['{"mcpServers":[]}\n', /mcp-adapter\.json.*mcpServers/],
			['{"mcpServers":{"chrome-devtools":[]}}\n', /mcp-adapter\.json.*chrome-devtools/],
			['{"mcpServers":{"bad\\nname":[]}}\n', /mcp-adapter\.json.*bad\\nname/],
		]) {
			writeFileSync(join(pi, "mcp-adapter.json"), validHome);
			writeFileSync(join(root, "pi", "mcp-adapter.json"), bad);
			refuse(pattern);
			assert.equal(readFileSync(join(pi, "mcp-adapter.json"), "utf8"), validHome);
		}

		writeFileSync(join(root, "pi", "mcp-adapter.json"), validTracked);
		for (const [bad, pattern] of [
			["{not json\n", /not valid JSON/],
			["[]\n", /not a JSON object/],
			['{"mcpServers":[]}\n', /mcp-adapter\.json.*mcpServers/],
			['{"mcpServers":{"chrome-devtools":[]}}\n', /mcp-adapter\.json.*chrome-devtools/],
			['{"mcpServers":{"llm-wiki":[]}}\n', /mcp-adapter\.json.*llm-wiki/],
			['{"mcpServers":null}\n', /mcp-adapter\.json.*mcpServers/],
		]) {
			writeFileSync(join(pi, "mcp-adapter.json"), bad);
			refuse(pattern);
			assert.equal(readFileSync(join(pi, "mcp-adapter.json"), "utf8"), bad);
		}

		// A malformed home mcpServers is refused even when the tracked subset omits it.
		writeFileSync(join(root, "pi", "mcp-adapter.json"), '{"settings":{"idleTimeout":3}}\n');
		writeFileSync(join(pi, "mcp-adapter.json"), '{"mcpServers":[]}\n');
		refuse(/mcp-adapter\.json.*mcpServers/);
		assert.equal(readFileSync(join(pi, "mcp-adapter.json"), "utf8"), '{"mcpServers":[]}\n');

	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(pi, { recursive: true, force: true });
	}
});

test("sync replaces a symlinked home mcp-adapter file without touching its target", () => {
	const root = fixture();
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	const run = managerWithHome(pi);
	try {
		writeFileSync(
			join(root, "pi", "mcp-adapter.json"),
			'{"mcpServers":{"chrome-devtools":{"lifecycle":"lazy-keep-alive"}}}\n',
		);
		const target = join(pi, "adapter-target.json");
		writeFileSync(target, '{"keep":true}\n');
		symlinkSync(target, join(pi, "mcp-adapter.json"));
		let result = run(root, "check");
		assert.equal(result.code, 1);
		assert.match(result.out, /mcp-adapter\.json is stale/);
		result = run(root, "sync");
		assert.equal(result.code, 0, result.err);
		assert.ok(!lstatSync(join(pi, "mcp-adapter.json")).isSymbolicLink());
		assert.deepEqual(JSON.parse(readFileSync(join(pi, "mcp-adapter.json"), "utf8")), {
			mcpServers: { "chrome-devtools": { lifecycle: "lazy-keep-alive" } },
		});
		assert.equal(readFileSync(target, "utf8"), '{"keep":true}\n');
		assert.equal(run(root, "check").code, 0);
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(pi, { recursive: true, force: true });
	}
});

test("HARNESS.md is rendered beside the pi contract and a stale copy is drift", () => {
	const root = fixture();
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	const run = managerWithHome(pi);
	try {
		// The contract tells the agent to read HARNESS.md beside it, so a home
		// without one is a broken promise.
		writeFileSync(join(root, "pi", "HARNESS.md"), "# Harness\n\nOpen: `{{AGENT_STATE}}/decisions/`.\n");
		const result = run(root, "sync");
		assert.equal(result.code, 0, result.err);
		// The token resolves to the clone, as it does in every other render.
		assert.equal(readFileSync(join(pi, "HARNESS.md"), "utf8"), `# Harness\n\nOpen: \`${root}/decisions/\`.\n`);
		assert.equal(run(root, "check").code, 0);

		writeFileSync(join(pi, "HARNESS.md"), "# stale\n");
		const check = run(root, "check");
		assert.equal(check.code, 1);
		assert.match(check.out, /the pi copy at .*HARNESS\.md is stale/);

		// The clone dropped it, so a copy left in a home is this renderer's orphan.
		rmSync(join(root, "pi", "HARNESS.md"));
		const orphan = run(root, "check");
		assert.equal(orphan.code, 1);
		assert.match(orphan.out, /the pi copy at .*HARNESS\.md is stale/);
		assert.equal(run(root, "sync").code, 0);
		assert.ok(!existsSync(join(pi, "HARNESS.md")), "the orphan copy is gone");
		assert.equal(run(root, "check").code, 0);
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(pi, { recursive: true, force: true });
	}
});

test("status reports a drifted file beside the git summary", () => {
	const root = fixture();
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	const run = managerWithHome(pi);
	try {
		assert.equal(run(root, "sync").code, 0);
		writeFileSync(join(pi, "AGENTS.md"), "# hand edit\n");
		const result = run(root, "status");
		assert.equal(result.code, 0, result.err);
		assert.match(result.out, /^clean$/m, "the tree itself is clean");
		assert.match(
			result.out,
			new RegExp("^drifted \\(pi\\): " + literal(join(pi, "AGENTS.md")) + "$", "m"),
		);
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(pi, { recursive: true, force: true });
	}
});

test("a template of a host-only file is trackable, and the file itself is not", () => {
	const root = taskRepo();
	try {
		writeFileSync(join(root, ".env.example"), "TOKEN=\n");
		writeFileSync(join(root, "settings.json.example"), "{}\n");
		writeFileSync(join(root, ".env"), "TOKEN=secret\n");
		const refused = manager(root, "snapshot", "TASK-1 chore: add a template");
		assert.equal(refused.code, 1);
		assert.match(refused.err, /host-only/);
		rmSync(join(root, ".env"));
		const accepted = manager(root, "snapshot", "TASK-1 chore: add a template");
		assert.equal(accepted.code, 0, accepted.err);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("a source the clone does not have is not counted as rendered", () => {
	const root = fixture();
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	const run = managerWithHome(pi);
	try {
		rmSync(join(root, "pi", "settings.json"));
		rmSync(join(root, "pi", "skills", "example"), { recursive: true, force: true });
		const result = run(root, "sync");
		assert.equal(result.code, 0, result.err);
		assert.ok(!existsSync(join(pi, "settings.json")), "nothing was written");
		assert.match(result.out, /^Rendered 2 files into: pi\.$/m);
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(pi, { recursive: true, force: true });
	}
});

test("info prints state, pi home, and origin", () => {
	const root = fixture();
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	const run = managerWithHome(pi);
	try {
		const result = run(root, "info");
		assert.equal(result.code, 0, result.err);
		assert.match(result.out, new RegExp("^state:\\s+" + literal(root) + "$", "m"));
		assert.match(result.out, new RegExp("^pi:\\s+" + literal(pi) + "$", "m"));
		assert.match(result.out, /^origin: not set$/m);
		git(root, "remote", "add", "origin", "https://example.com/agent-state.git");
		const withOrigin = run(root, "info");
		assert.equal(withOrigin.code, 0, withOrigin.err);
		assert.match(withOrigin.out, /^origin: https:\/\/example\.com\/agent-state\.git$/m);
		assert.doesNotMatch(result.out, /^hosts:/m);
		assert.doesNotMatch(result.out, /^(?:claude|vibe|omp):/m);
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(pi, { recursive: true, force: true });
	}
});

test("info prints the default pi home when no override is set", () => {
	const root = fixture();
	const home = mkdtempSync(join(tmpdir(), "agent-home-"));
	const env = { ...cleanEnv(), AGENT_STATE_DIR: root, HOME: home };
	delete env.AGENT_PI_HOME;
	delete env.AGENT_STATE_TEST;
	try {
		const result = spawnSync("python3", ["-I", MANAGER, "info"], { env, encoding: "utf8" });
		assert.equal(result.status, 0, result.stderr);
		assert.match(result.stdout, new RegExp("^state:\\s+" + literal(root) + "$", "m"));
		assert.match(result.stdout, new RegExp("^pi:\\s+" + literal(join(home, ".pi", "agent")) + "$", "m"));
		assert.match(result.stdout, /^origin: not set$/m);
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(home, { recursive: true, force: true });
	}
});

test("hosts is no longer a command", () => {
	const root = fixture();
	try {
		const result = manager(root, "hosts");
		assert.notEqual(result.code, 0);
		assert.match(result.err, /hosts/);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("sync and check with unset hosts touch only pi and ignore config.json", () => {
	const root = fixture();
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	const others = ["claude", "vibe", "omp"].map((host) => mkdtempSync(join(tmpdir(), `agent-${host}-`)));
	const config = JSON.stringify({ hosts: ["claude", "vibe", "omp"] }) + "\n";
	writeFileSync(join(root, "config.json"), config);
	const env = {
		...cleanEnv(),
		...IDENTITY,
		AGENT_STATE_DIR: root,
		AGENT_PI_HOME: pi,
		AGENT_CLAUDE_HOME: others[0],
		AGENT_VIBE_HOME: others[1],
		AGENT_OMP_HOME: others[2],
	};
	delete env.AGENT_STATE_TEST;
	try {
		let result = spawnSync("python3", ["-I", MANAGER, "sync"], { env, encoding: "utf8" });
		assert.equal(result.status, 0, result.stderr);
		assert.equal(result.stdout.trim(), "Rendered 3 files into: pi.");
		for (const home of others) assert.deepEqual(readdirSync(home), [], "no removed host home is touched");
		assert.equal(readFileSync(join(root, "config.json"), "utf8"), config, "sync ignores config.json");
		result = spawnSync("python3", ["-I", MANAGER, "check"], { env, encoding: "utf8" });
		assert.equal(result.status, 0, result.stderr);
		for (const home of others) assert.deepEqual(readdirSync(home), [], "check leaves removed host homes alone");
		assert.equal(readFileSync(join(root, "config.json"), "utf8"), config, "check ignores config.json");
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(pi, { recursive: true, force: true });
		for (const home of others) rmSync(home, { recursive: true, force: true });
	}
});

test("a dot-prefixed or dated host-only name is refused, not stripped to a harmless one", () => {
	const root = fixture();
	try {
		for (const name of [
			".env",
			".env.keys",
			".last-cleanup",
			"settings.json.bak",
			"settings.json.bak.20261119144853",
			"auth.json.bak",
		]) {
			writeFileSync(join(root, name), "x\n");
			const { code, err } = manager(root, "snapshot", "chore: leak");
			assert.equal(code, 1, name);
			assert.match(err, /host-only/, name);
			unlinkSync(join(root, name));
		}
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("pull refuses a dirty tree and fast-forwards a clean one", () => {
	const origin = mkdtempSync(join(tmpdir(), "agent-origin-"));
	const clone = join(origin, "clone");
	try {
		const seed = fixture();
		cpSync(seed, join(origin, "seed"), { recursive: true });
		git(origin, "clone", "-q", "--bare", join(origin, "seed"), join(origin, "remote.git"));
		git(origin, "clone", "-q", join(origin, "remote.git"), clone);
		const other = mkdtempSync(join(tmpdir(), "agent-other-"));
		git(origin, "clone", "-q", join(origin, "remote.git"), other);
		writeFileSync(join(other, "pi", "AGENTS.md"), "# Contract v2\n");
		git(other, "add", "-A");
		git(other, "commit", "-qm", "chore: v2");
		git(other, "push", "-q");

		const pihome = join(origin, "pihome");
		writeFileSync(join(clone, "dirty.txt"), "x");
		let result = managerAtHome(pihome, clone, "pull");
		assert.equal(result.code, 1);
		assert.match(result.err, /dirty/);

		rmSync(join(clone, "dirty.txt"));
		result = managerAtHome(pihome, clone, "pull");
		assert.equal(result.code, 0, result.err);
		assert.match(readFileSync(join(clone, "pi", "AGENTS.md"), "utf8"), /v2/);
		assert.ok(existsSync(join(origin, "pihome", "AGENTS.md")), "the pull rendered the pi home");

		rmSync(seed, { recursive: true, force: true });
		rmSync(other, { recursive: true, force: true });
		rmSync(origin, { recursive: true, force: true });
	} catch (error) {
		rmSync(origin, { recursive: true, force: true });
		throw error;
	}
});

test("a rendered file names a target that exists on this machine", () => {
	const root = fixture();
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	// A `~/` path in a rendered file, resolved against a temp HOME so the
	// check's `~/` branch runs without touching the real home.
	const fakeHome = mkdtempSync(join(tmpdir(), "agent-fakehome-"));
	const realHome = process.env.HOME;
	try {
		mkdirSync(join(root, ".rig", "playbooks"), { recursive: true });
		writeFileSync(join(root, ".rig", "playbooks", "workflow.md"), "# Workflow\n");
		writeFileSync(
			join(root, "pi", "AGENTS.md"),
			"# Contract\n\nRead `{{AGENT_STATE}}/.rig/playbooks/workflow.md`.\n",
		);
		mkdirSync(join(root, "pi", "agents"), { recursive: true });
		writeFileSync(
			join(root, "pi", "agents", "worker.md"),
			"---\ndescription: worker\ntools: read\n---\n\nRead `{{AGENT_STATE}}/.rig/playbooks/workflow.md`.\n",
		);
		mkdirSync(join(fakeHome, ".probe"), { recursive: true });
		process.env.HOME = fakeHome;
		writeFileSync(
			join(root, "pi", "AGENTS.md"),
			"# Contract\n\nRead `{{AGENT_STATE}}/.rig/playbooks/workflow.md`.\n\nRead `~/.probe`.\n",
		);
		git(root, "add", "-A");
		git(root, "commit", "-qm", "chore: target");
		const result = managerAtHome(pi, root, "sync");
		assert.equal(result.code, 0, result.err);
		for (const rel of ["agents/worker.md", "prompts/duo.md", "skills/example/SKILL.md"]) {
			const source = readFileSync(join(root, "pi", rel), "utf8");
			assert.equal(
				readFileSync(join(pi, rel), "utf8"),
				source.replaceAll("{{AGENT_STATE}}", root),
				`${rel} renders with the clone path`,
			);
		}
		let tilde = 0;
		for (const text of [
			readFileSync(join(pi, "AGENTS.md"), "utf8"),
			readFileSync(join(pi, "agents", "worker.md"), "utf8"),
			readFileSync(join(pi, "prompts", "duo.md"), "utf8"),
			readFileSync(join(pi, "skills", "example", "SKILL.md"), "utf8"),
		]) {
			// A rendered file that names another home is a broken promise. `*` is a
			// glob in prose, not a path.
			for (const [, target] of text.matchAll(/`((?:~|\/)[^`*]+)`/g)) {
				if (target.startsWith("~/")) tilde += 1;
				const path = target.startsWith("~/") ? join(homedir(), target.slice(2)) : target;
				assert.ok(existsSync(path), `${target} is named by a rendered file but does not exist`);
			}
		}
		// Without this the `~/` half of the pattern could stop matching and the
		// loop above would pass on the absolute paths alone.
		assert.ok(tilde > 0, "the `~/` branch of the check ran");

	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(pi, { recursive: true, force: true });
		rmSync(fakeHome, { recursive: true, force: true });
		process.env.HOME = realHome;
	}
});

test("AGENT_STATE_TEST refuses to render a home it was not handed", () => {
	const root = fixture();
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	// A canary home: with the guard gone the manager renders the default home,
	// and this is where that lands.
	const home = mkdtempSync(join(tmpdir(), "agent-home-"));
	const env = { ...cleanEnv(), AGENT_STATE_DIR: root, AGENT_STATE_TEST: "1", HOME: home };
	delete env.AGENT_PI_HOME;
	try {
		let result = spawnSync("python3", ["-I", MANAGER, "sync"], { env, encoding: "utf8" });
		assert.equal(result.status, 1);
		assert.match(result.stderr, /AGENT_PI_HOME/);
		assert.deepEqual(readdirSync(home), [], "the default home stays untouched");

		result = spawnSync("python3", ["-I", MANAGER, "sync"], {
			env: { ...env, AGENT_PI_HOME: pi },
			encoding: "utf8",
		});
		assert.equal(result.status, 0, result.stderr);
		assert.ok(existsSync(join(pi, "AGENTS.md")), "the handed pi home renders");
		assert.deepEqual(readdirSync(home), [], "the default home stays untouched");
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(pi, { recursive: true, force: true });
		rmSync(home, { recursive: true, force: true });
	}
});

test("check is silent and exit 0 outside a checkout, so a hook can never block", () => {
	const empty = mkdtempSync(join(tmpdir(), "agent-empty-"));
	try {
		const { code, out } = manager(empty, "check");
		assert.equal(code, 0);
		assert.equal(out.trim(), "");
	} finally {
		rmSync(empty, { recursive: true, force: true });
	}
});

test("a clone inside a home it renders is refused instead of overwriting itself", () => {
	const home = mkdtempSync(join(tmpdir(), "agent-home-"));
	try {
		const root = join(home, "state");
		cpSync(fixture(), root, { recursive: true });
		// The clone's pi home is handed over so the guard fires on the temp home
		// instead of the real one.
		const result = spawnSync("python3", ["-I", MANAGER, "sync"], {
			env: {
				...cleanEnv(),
				AGENT_STATE_DIR: root,
				AGENT_PI_HOME: home,
			},
			encoding: "utf8",
		});
		assert.equal(result.status, 1);
		assert.match(result.stderr, /sits inside the home it renders/);
	} finally {
		rmSync(home, { recursive: true, force: true });
	}
});


test("sync renders subagents.json and bin/pi with drift and mode checks", () => {
	const root = fixture();
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	const run = managerWithHome(pi);
	const trackedSubagents =
		JSON.stringify({
			defaultMaxTurns: 20,
			toolDescriptionMode: "compact",
			workflowsEnabled: false,
			maxConcurrent: 8,
			maxConcurrentForeground: 8,
		}) + "\n";
	const snapshot = (...names) =>
		Object.fromEntries(names.map((name) => [name, readFileSync(join(pi, name), "utf8")]));
	try {
		writeFileSync(join(root, "pi", "subagents.json"), trackedSubagents);
		mkdirSync(join(root, "pi", "bin"), { recursive: true });
		writeFileSync(
			join(root, "pi", "bin", "pi"),
			"#!/bin/sh\n# copy of {{AGENT_STATE}} pi 1.10.0\n: \"${MCP_DIRECT_TOOLS=__none__}\"\n",
		);
		chmodSync(join(root, "pi", "bin", "pi"), 0o755);
		writeFileSync(
			join(pi, "subagents.json"),
			JSON.stringify({ outputTranscript: false, defaultMaxTurns: 5 }) + "\n",
		);

		let result = run(root, "sync");
		assert.equal(result.code, 0, result.err);
		const subagents = JSON.parse(readFileSync(join(pi, "subagents.json"), "utf8"));
		assert.equal(subagents.outputTranscript, false, "the host-only key survives the merge");
		assert.equal(subagents.defaultMaxTurns, 20, "the tracked key replaces the host value");
		assert.equal(subagents.toolDescriptionMode, "compact");
		assert.equal(subagents.workflowsEnabled, false);
		assert.equal(subagents.maxConcurrent, 8);
		assert.equal(subagents.maxConcurrentForeground, 8);
		const launcher = join(pi, "bin", "pi");
		assert.equal(
			readFileSync(launcher, "utf8"),
			"#!/bin/sh\n# copy of " + root + " pi 1.10.0\n: \"${MCP_DIRECT_TOOLS=__none__}\"\n",
		);
		assert.equal(statSync(launcher).mode & 0o777, 0o755);
		assert.equal(run(root, "check").code, 0);

		const homeSubagents = JSON.parse(readFileSync(join(pi, "subagents.json"), "utf8"));
		homeSubagents.toolDescriptionMode = "full";
		writeFileSync(join(pi, "subagents.json"), JSON.stringify(homeSubagents) + "\n");
		result = run(root, "check");
		assert.equal(result.code, 1);
		assert.match(result.out, /subagents\.json is stale/);
		assert.equal(run(root, "sync").code, 0);

		writeFileSync(join(pi, "bin", "pi"), "#!/bin/sh\necho edited\n");
		result = run(root, "check");
		assert.equal(result.code, 1);
		assert.match(result.out, /bin[\\/]pi is stale/);
		assert.equal(run(root, "sync").code, 0);

		chmodSync(launcher, 0o444);
		result = run(root, "check");
		assert.equal(result.code, 1, "a missing execute bit is drift");
		assert.match(result.out, /bin[\\/]pi is stale/);
		assert.equal(run(root, "sync").code, 0);
		assert.equal(statSync(launcher).mode & 0o777, 0o755, "sync repairs a read-only launcher's execute bit");

		// One malformed source refuses the whole render, not just its own file.
		writeFileSync(join(pi, "AGENTS.md"), "# kept\n");
		writeFileSync(join(pi, "settings.json"), '{"hostOnly":true,"defaultTools":["read"]}\n');
		writeFileSync(join(pi, "subagents.json"), '{"hostOnly":true,"defaultMaxTurns":1}\n');
		writeFileSync(join(pi, "bin", "pi"), "#!/bin/sh\necho old\n");
		chmodSync(join(pi, "bin", "pi"), 0o755);
		const before = snapshot("AGENTS.md", "settings.json", "subagents.json", "bin/pi");
		writeFileSync(join(root, "pi", "subagents.json"), "{not json\n");
		result = run(root, "sync");
		assert.equal(result.code, 1);
		assert.match(result.err, /not valid JSON/);
		assert.deepEqual(snapshot("AGENTS.md", "settings.json", "subagents.json", "bin/pi"), before);
		assert.equal(statSync(join(pi, "bin", "pi")).mode & 0o777, 0o755);

		writeFileSync(join(root, "pi", "subagents.json"), trackedSubagents);
		for (const [bad, pattern] of [
			['{"defaultMaxTurns":-1}\n', /defaultMaxTurns/],
			['{"defaultMaxTurns":true}\n', /defaultMaxTurns/],
			['{"maxConcurrent":0}\n', /maxConcurrent/],
			['{"maxConcurrentForeground":-1}\n', /maxConcurrentForeground/],
			['{"toolDescriptionMode":1}\n', /toolDescriptionMode/],
			['{"workflowsEnabled":"no"}\n', /workflowsEnabled/],
			['{"workflowToolExposure":"lazy"}\n', /workflowToolExposure/],
		]) {
			writeFileSync(join(pi, "AGENTS.md"), "# kept\n");
			writeFileSync(join(root, "pi", "subagents.json"), bad);
			result = run(root, "sync");
			assert.equal(result.code, 1, bad);
			assert.match(result.err, pattern);
			assert.equal(readFileSync(join(pi, "AGENTS.md"), "utf8"), "# kept\n", `no write on ${bad}`);
		}

		writeFileSync(join(root, "pi", "subagents.json"), trackedSubagents);
		for (const [bad, pattern] of [
			["{not json\n", /not valid JSON/],
			['{"maxConcurrent":0}\n', /maxConcurrent/],
			['{"workflowToolExposure":"full"}\n', /workflowToolExposure/],
		]) {
			writeFileSync(join(pi, "AGENTS.md"), "# kept\n");
			writeFileSync(join(pi, "subagents.json"), bad);
			result = run(root, "sync");
			assert.equal(result.code, 1, bad);
			assert.match(result.err, pattern);
			assert.equal(readFileSync(join(pi, "AGENTS.md"), "utf8"), "# kept\n", `no write on home ${bad}`);
			assert.equal(readFileSync(join(pi, "subagents.json"), "utf8"), bad, "bad home file untouched");
		}
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(pi, { recursive: true, force: true });
	}
});

test("sync and check accept every positive workflowToolExposure value", () => {
	for (const exposure of ["inline", "skill", "deferred"]) {
		const root = fixture();
		const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
		const run = managerWithHome(pi);
		try {
			writeFileSync(
				join(root, "pi", "subagents.json"),
				JSON.stringify({ workflowsEnabled: true, workflowToolExposure: exposure }) + "\n",
			);
			let result = run(root, "sync");
			assert.equal(result.code, 0, `${exposure}: ${result.err}`);
			const merged = JSON.parse(readFileSync(join(pi, "subagents.json"), "utf8"));
			assert.equal(merged.workflowToolExposure, exposure);
			result = run(root, "check");
			assert.equal(result.code, 0, `${exposure}: ${result.out}${result.err}`);
		} finally {
			rmSync(root, { recursive: true, force: true });
			rmSync(pi, { recursive: true, force: true });
		}
	}
});

test("a .js skill asset has AGENT_STATE rewritten as text", () => {
	const root = fixture();
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	const run = managerWithHome(pi);
	try {
		const source = join(root, "pi", "skills", "example", "helper.js");
		writeFileSync(source, "// root={{AGENT_STATE}}\n");
		chmodSync(source, 0o755);
		let result = run(root, "sync");
		assert.equal(result.code, 0, result.err);
		const rendered = join(pi, "skills", "example", "helper.js");
		const text = readFileSync(rendered, "utf8");
		assert.ok(text.includes(`// root=${root}`), "the .js skill asset was not rewritten");
		assert.ok(!text.includes("{{AGENT_STATE}}"), "the .js skill asset kept the token");
		assert.equal(statSync(rendered).mode & 0o777, 0o755, "the .js skill asset mode is preserved");
		result = run(root, "check");
		assert.equal(result.code, 0, result.out + result.err);
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(pi, { recursive: true, force: true });
	}
});

test("missing subagents and launcher sources are skipped without touching home files", () => {
	const root = fixture();
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	const run = managerWithHome(pi);
	try {
		mkdirSync(join(pi, "bin"), { recursive: true });
		writeFileSync(join(pi, "subagents.json"), '{"defaultMaxTurns":7}\n');
		writeFileSync(join(pi, "bin", "pi"), "#!/bin/sh\necho kept\n");
		chmodSync(join(pi, "bin", "pi"), 0o755);
		const result = run(root, "sync");
		assert.equal(result.code, 0, result.err);
		assert.equal(readFileSync(join(pi, "subagents.json"), "utf8"), '{"defaultMaxTurns":7}\n');
		assert.equal(readFileSync(join(pi, "bin", "pi"), "utf8"), "#!/bin/sh\necho kept\n");
		assert.equal(run(root, "check").code, 0, "missing sources are not drift");
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(pi, { recursive: true, force: true });
	}
});

test("the root bin ignore stays anchored so pi/bin/pi is trackable", () => {
	const repo = new URL("..", import.meta.url).pathname;
	const ignored = (path) =>
		spawnSync("git", ["-C", repo, "check-ignore", "--no-index", "-q", path], { encoding: "utf8" }).status === 0;
	assert.ok(readFileSync(join(repo, ".gitignore"), "utf8").split("\n").includes("/bin/"));
	assert.ok(ignored("bin/pi"), "the clone root bin path stays ignored");
	assert.ok(!ignored("pi/bin/pi"), "the tracked launcher source is ignored");
	assert.ok(readFileSync(join(repo, ".gitignore"), "utf8").split("\n").includes("/pi-permissions.jsonc"));
	assert.ok(ignored("pi-permissions.jsonc"), "the clone root policy stays ignored");
	assert.ok(!ignored("pi/pi-permissions.jsonc"), "the tracked policy source is ignored");
});


test("snapshot refuses a host-only pi-permissions.jsonc", () => {
	const root = fixture();
	try {
		const head = git(root, "rev-parse", "HEAD");
		writeFileSync(join(root, "pi-permissions.jsonc"), "{}\n");
		const { code, err } = manager(root, "snapshot", "chore: leak");
		assert.equal(code, 1);
		assert.match(err, /host-only/);
		assert.equal(git(root, "rev-parse", "HEAD"), head, "the refusal committed nothing");
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("sync renders the tracked pi-permissions.jsonc and reports drift", () => {
	const root = fixture();
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	const run = managerWithHome(pi);
	const tracked = '{\n  // {{AGENT_STATE}} policy\n  "tools": {"powershell": "deny"}\n}\n';
	const expected = tracked.replace("{{AGENT_STATE}}", root);
	try {
		writeFileSync(join(root, "pi", "pi-permissions.jsonc"), tracked);
		let result = run(root, "sync");
		assert.equal(result.code, 0, result.err);
		const target = join(pi, "pi-permissions.jsonc");
		assert.equal(readFileSync(target, "utf8"), expected);
		assert.equal(run(root, "check").code, 0);

		writeFileSync(target, "{}\n");
		result = run(root, "check");
		assert.equal(result.code, 1);
		assert.match(result.out, /pi-permissions\.jsonc is stale/);
		assert.equal(run(root, "sync").code, 0);
		assert.equal(readFileSync(target, "utf8"), expected);

		rmSync(join(root, "pi", "pi-permissions.jsonc"));
		assert.equal(run(root, "sync").code, 0);
		assert.equal(readFileSync(target, "utf8"), expected, "a missing source leaves the home copy");
		assert.equal(run(root, "check").code, 0, "a missing source is not drift");
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(pi, { recursive: true, force: true });
	}
});

test("render_pi renders from the given root and validates tracked JSON before writing", () => {
	const root = fixture();
	const home = mkdtempSync(join(tmpdir(), "agent-render-"));
	const badHome = mkdtempSync(join(tmpdir(), "agent-render-bad-"));
	const script = [
		"import importlib.util, json, sys",
		"from pathlib import Path",
		"spec = importlib.util.spec_from_file_location('agent_state_state', sys.argv[1])",
		"module = importlib.util.module_from_spec(spec)",
		"spec.loader.exec_module(module)",
		"written = module.render_pi(Path(sys.argv[2]), Path(sys.argv[3]))",
		"print(json.dumps(written))",
	].join("\n");
	const env = { ...cleanEnv(), AGENT_STATE_TEST: "1" };
	delete env.AGENT_PI_HOME;
	const run = (target) => spawnSync("python3", ["-I", "-c", script, MANAGER, root, target], { encoding: "utf8", env });
	try {
		writeFileSync(join(root, "pi", "settings.json"), '{"quietStartup":true}\n');
		let result = run(home);
		assert.equal(result.status, 0, result.stderr);
		const written = JSON.parse(result.stdout);
		assert.ok(written.includes(join(home, "settings.json")));
		assert.ok(written.some((path) => path.startsWith(join(home, "skills"))));
		assert.match(readFileSync(join(home, "AGENTS.md"), "utf8"), /^# Contract\n/);
		assert.ok(readFileSync(join(home, "prompts", "duo.md"), "utf8").includes(root));
		assert.deepEqual(JSON.parse(readFileSync(join(home, "settings.json"), "utf8")), { quietStartup: true });

		writeFileSync(join(root, "pi", "settings.json"), "{not json\n");
		result = run(badHome);
		assert.equal(result.status, 1);
		assert.match(result.stderr, /not valid JSON/);
		assert.deepEqual(readdirSync(badHome), [], "no write happened before validation failed");
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(home, { recursive: true, force: true });
		rmSync(badHome, { recursive: true, force: true });
	}
});

test("drift and sync cover agents and skills, modes, and orphans", () => {
	const root = fixture();
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	const run = managerWithHome(pi);
	try {
		writeFileSync(
			join(root, "pi", "agents", "worker.md"),
			"---\ndescription: worker\n---\n\nRead `{{AGENT_STATE}}/.rig/playbooks/workflow.md`.\n",
		);
		chmodSync(join(root, "pi", "skills", "example", "SKILL.md"), 0o755);
		assert.equal(run(root, "sync").code, 0);
		const worker = join(pi, "agents", "worker.md");
		assert.equal(
			readFileSync(worker, "utf8"),
			`---\ndescription: worker\n---\n\nRead \`${root}/.rig/playbooks/workflow.md\`.\n`,
		);
		assert.equal(run(root, "check").code, 0);

		writeFileSync(worker, "# edited\n");
		let check = run(root, "check");
		assert.equal(check.code, 1);
		assert.match(check.out, new RegExp("the pi copy at " + literal(worker) + " is stale"));
		assert.equal(run(root, "sync").code, 0);

		const skillFile = join(pi, "skills", "example", "SKILL.md");
		assert.equal(statSync(skillFile).mode & 0o777, 0o755);
		chmodSync(skillFile, 0o644);
		check = run(root, "check");
		assert.equal(check.code, 1, "a changed skill mode is drift");
		assert.match(check.out, new RegExp(literal(skillFile) + " is stale"));
		assert.equal(run(root, "sync").code, 0);
		assert.equal(statSync(skillFile).mode & 0o777, 0o755);

		writeFileSync(join(pi, "agents", "extra.md"), "extra\n");
		writeFileSync(join(pi, "prompts", "old.md"), "old\n");
		mkdirSync(join(pi, "skills", "olddir"), { recursive: true });
		writeFileSync(join(pi, "skills", "olddir", "note.txt"), "old\n");
		mkdirSync(join(pi, "skills", "empty"), { recursive: true });
		check = run(root, "check");
		assert.equal(check.code, 1);
		for (const path of [
			join(pi, "agents", "extra.md"),
			join(pi, "prompts", "old.md"),
			join(pi, "skills", "olddir", "note.txt"),
		]) {
			assert.match(check.out, new RegExp("the pi copy at " + literal(path) + " is stale"));
		}
		assert.match(
			check.out,
			new RegExp("the pi copy at " + literal(join(pi, "skills", "empty")) + "/ is stale"),
		);
		assert.equal(run(root, "sync").code, 0);
		assert.ok(!existsSync(join(pi, "agents", "extra.md")));
		assert.ok(!existsSync(join(pi, "prompts", "old.md")));
		assert.ok(!existsSync(join(pi, "skills", "olddir")));
		assert.ok(!existsSync(join(pi, "skills", "empty")));
		assert.ok(existsSync(worker), "expected rendered files stay");
		assert.equal(run(root, "check").code, 0);
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(pi, { recursive: true, force: true });
	}
});

test("drift and sync prune orphan symlinks without touching targets outside the home", () => {
	const root = fixture();
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	const outside = mkdtempSync(join(tmpdir(), "agent-outside-"));
	const outsideFile = join(outside, "keep.txt");
	const outsideDir = join(outside, "dir");
	const run = managerWithHome(pi);
	try {
		writeFileSync(outsideFile, "keep\n");
		mkdirSync(outsideDir, { recursive: true });
		writeFileSync(join(outsideDir, "inside.txt"), "keep\n");
		assert.equal(run(root, "sync").code, 0);

		const fileLink = join(pi, "skills", "link.md");
		const dirLink = join(pi, "agents", "linked");
		symlinkSync(outsideFile, fileLink);
		symlinkSync(outsideDir, dirLink);
		let check = run(root, "check");
		assert.equal(check.code, 1);
		assert.match(check.out, new RegExp("the pi copy at " + literal(fileLink) + " is stale"));
		assert.match(check.out, new RegExp("the pi copy at " + literal(dirLink) + " is stale"));
		assert.equal(run(root, "sync").code, 0);
		assert.ok(!existsSync(fileLink));
		assert.ok(!existsSync(dirLink));
		assert.equal(readFileSync(outsideFile, "utf8"), "keep\n");
		assert.equal(readFileSync(join(outsideDir, "inside.txt"), "utf8"), "keep\n");

		unlinkSync(join(pi, "AGENTS.md"));
		symlinkSync(outsideFile, join(pi, "AGENTS.md"));
		check = run(root, "check");
		assert.equal(check.code, 1);
		assert.match(check.out, new RegExp("the pi copy at " + literal(join(pi, "AGENTS.md")) + " is stale"));
		assert.equal(run(root, "sync").code, 0);
		assert.ok(!lstatSync(join(pi, "AGENTS.md")).isSymbolicLink(), "the leaf link is replaced, not followed");
		assert.equal(readFileSync(outsideFile, "utf8"), "keep\n");
		assert.equal(run(root, "check").code, 0);
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(pi, { recursive: true, force: true });
		rmSync(outside, { recursive: true, force: true });
	}
});

test("missing contract refuses before writes; removed agents, prompts, and skills prune copies", () => {
	const root = fixture();
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	const run = managerWithHome(pi);
	try {
		writeFileSync(join(root, "pi", "agents", "worker.md"), "worker\n");
		assert.equal(run(root, "sync").code, 0);
		rmSync(join(root, "pi", "agents"), { recursive: true, force: true });
		rmSync(join(root, "pi", "prompts", "duo.md"));
		rmSync(join(root, "pi", "skills", "example"), { recursive: true, force: true });
		let check = run(root, "check");
		assert.equal(check.code, 1);
		for (const path of [
			join(pi, "agents", "worker.md"),
			join(pi, "prompts", "duo.md"),
			join(pi, "skills", "example", "SKILL.md"),
		]) {
			assert.match(check.out, new RegExp("the pi copy at " + literal(path) + " is stale"));
		}
		assert.equal(run(root, "sync").code, 0);
		assert.ok(!existsSync(join(pi, "agents")));
		assert.ok(!existsSync(join(pi, "prompts", "duo.md")));
		assert.ok(!existsSync(join(pi, "skills", "example")));
		assert.equal(run(root, "check").code, 0);

		const kept = readFileSync(join(pi, "AGENTS.md"), "utf8");
		rmSync(join(root, "pi", "AGENTS.md"));
		const result = run(root, "sync");
		assert.equal(result.code, 1);
		assert.match(result.err, /AGENTS\.md/);
		assert.equal(readFileSync(join(pi, "AGENTS.md"), "utf8"), kept, "no write happened");
		check = run(root, "check");
		assert.equal(check.code, 1);
		assert.match(check.out, /AGENTS\.md/);
		assert.doesNotMatch(check.out + check.err, /Traceback/);
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(pi, { recursive: true, force: true });
	}
});

test("a symlinked source or owned home tree refuses sync before writing", () => {
	const root = fixture();
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	const outside = mkdtempSync(join(tmpdir(), "agent-outside-"));
	const outsideFile = join(outside, "keep.txt");
	const outsideDir = join(outside, "dir");
	const run = managerWithHome(pi);
	try {
		writeFileSync(outsideFile, "keep\n");
		mkdirSync(outsideDir, { recursive: true });
		writeFileSync(join(outsideDir, "inside.txt"), "keep\n");
		symlinkSync(outsideFile, join(root, "pi", "agents", "evil.md"));
		let result = run(root, "sync");
		assert.equal(result.code, 1);
		assert.match(result.err, /symlink/i);
		assert.deepEqual(readdirSync(pi), [], "nothing was written");
		rmSync(join(root, "pi", "agents", "evil.md"));

		symlinkSync(outsideDir, join(pi, "skills"));
		result = run(root, "sync");
		assert.equal(result.code, 1);
		assert.match(result.err, /symlink/i);
		assert.deepEqual(readdirSync(pi), ["skills"], "the symlink is not replaced");
		assert.equal(readFileSync(join(outsideDir, "inside.txt"), "utf8"), "keep\n");
		assert.equal(readFileSync(outsideFile, "utf8"), "keep\n");
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(pi, { recursive: true, force: true });
		rmSync(outside, { recursive: true, force: true });
	}
});
test("a symlinked pi root, nested source entry, or mapped home parent refuses sync before writing", () => {
	const root = fixture();
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	const outside = mkdtempSync(join(tmpdir(), "agent-outside-"));
	const outsideDir = join(outside, "dir");
	const run = managerWithHome(pi);
	try {
		mkdirSync(outsideDir, { recursive: true });
		writeFileSync(join(outsideDir, "inside.txt"), "keep\n");
		const movedPi = join(outside, "pi");
		renameSync(join(root, "pi"), movedPi);
		symlinkSync(movedPi, join(root, "pi"));
		let result = run(root, "sync");
		assert.equal(result.code, 1);
		assert.match(result.err, /symlink/i);
		assert.deepEqual(readdirSync(pi), [], "a symlinked pi root writes nothing");
		unlinkSync(join(root, "pi"));
		renameSync(movedPi, join(root, "pi"));

		symlinkSync(outsideDir, join(root, "pi", "skills", "linked"));
		result = run(root, "sync");
		assert.equal(result.code, 1);
		assert.match(result.err, /symlink/i);
		assert.deepEqual(readdirSync(pi), [], "a nested source symlink writes nothing");
		unlinkSync(join(root, "pi", "skills", "linked"));

		mkdirSync(join(root, "pi", "agents", "sub"));
		symlinkSync(outsideDir, join(root, "pi", "agents", "sub", "linked"));
		result = run(root, "sync");
		assert.equal(result.code, 1);
		assert.match(result.err, /symlink/i);
		assert.deepEqual(readdirSync(pi), [], "a symlink nested under a source subdirectory writes nothing");
		unlinkSync(join(root, "pi", "agents", "sub", "linked"));
		rmSync(join(root, "pi", "agents", "sub"), { recursive: true, force: true });

		symlinkSync(outsideDir, join(root, "pi", "skills", "example", "linked"));
		result = run(root, "sync");
		assert.equal(result.code, 1);
		assert.match(result.err, /symlink/i);
		assert.deepEqual(readdirSync(pi), [], "a skill subdirectory symlink writes nothing");
		unlinkSync(join(root, "pi", "skills", "example", "linked"));

		writeFileSync(join(outsideDir, "pi"), "#!/bin/sh\necho outside\n");
		symlinkSync(outsideDir, join(root, "pi", "bin"));
		result = run(root, "sync");
		assert.equal(result.code, 1);
		assert.match(result.err, /symlink/i);
		assert.deepEqual(readdirSync(pi), [], "a symlinked source parent writes nothing");
		unlinkSync(join(root, "pi", "bin"));

		symlinkSync(join(outside, "missing"), join(root, "pi", "bin"));
		result = run(root, "sync");
		assert.equal(result.code, 1);
		assert.match(result.err, /symlink/i);
		assert.deepEqual(readdirSync(pi), [], "a dangling source parent symlink writes nothing");
		unlinkSync(join(root, "pi", "bin"));

		mkdirSync(join(root, "pi", "bin"));
		writeFileSync(join(root, "pi", "bin", "pi"), "#!/bin/sh\necho tracked\n");
		symlinkSync(outsideDir, join(pi, "bin"));
		result = run(root, "sync");
		assert.equal(result.code, 1);
		assert.match(result.err, /symlink/i);
		assert.deepEqual(readdirSync(pi), ["bin"], "a symlinked mapped parent writes nothing");
		assert.equal(readFileSync(join(outsideDir, "pi"), "utf8"), "#!/bin/sh\necho outside\n");
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(pi, { recursive: true, force: true });
		rmSync(outside, { recursive: true, force: true });
	}
});

test("a symlinked JSON leaf is drift and sync replaces it without touching its target", () => {
	const root = fixture();
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	const outside = mkdtempSync(join(tmpdir(), "agent-outside-"));
	const outsideFile = join(outside, "keep.json");
	const run = managerWithHome(pi);
	try {
		writeFileSync(outsideFile, '{"keep":true}\n');
		symlinkSync(outsideFile, join(pi, "settings.json"));
		let check = run(root, "check");
		assert.equal(check.code, 1);
		assert.match(check.out, new RegExp("the pi copy at " + literal(join(pi, "settings.json")) + " is stale"));
		const result = run(root, "sync");
		assert.equal(result.code, 0, result.err);
		assert.ok(!lstatSync(join(pi, "settings.json")).isSymbolicLink());
		assert.deepEqual(JSON.parse(readFileSync(join(pi, "settings.json"), "utf8")), {});
		assert.equal(readFileSync(outsideFile, "utf8"), '{"keep":true}\n');
		check = run(root, "check");
		assert.equal(check.code, 0, check.out);
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(pi, { recursive: true, force: true });
		rmSync(outside, { recursive: true, force: true });
	}
});

test("owned-tree roots are drift when empty and orphaned, and an empty source tree keeps its home directory", () => {
	const root = fixture();
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	const run = managerWithHome(pi);
	try {
		assert.equal(run(root, "sync").code, 0);
		const agentsDir = join(pi, "agents");
		assert.ok(statSync(agentsDir).isDirectory());
		assert.equal(run(root, "check").code, 0);

		const skillDir = join(root, "pi", "skills", "example");
		const emptyDir = join(pi, "skills", "example", "empty");
		mkdirSync(join(skillDir, "empty"));
		let check = run(root, "check");
		assert.equal(check.code, 1);
		assert.match(check.out, new RegExp("the pi copy at " + literal(emptyDir) + "/ is stale"));
		assert.equal(run(root, "sync").code, 0);
		assert.ok(statSync(emptyDir).isDirectory());
		assert.equal(run(root, "check").code, 0);

		rmSync(join(skillDir, "empty"), { recursive: true, force: true });
		check = run(root, "check");
		assert.equal(check.code, 1);
		assert.match(check.out, new RegExp("the pi copy at " + literal(emptyDir) + "/ is stale"));
		assert.equal(run(root, "sync").code, 0);
		assert.ok(!existsSync(emptyDir));
		assert.equal(run(root, "check").code, 0);

		rmSync(join(root, "pi", "agents"), { recursive: true, force: true });
		check = run(root, "check");
		assert.equal(check.code, 1);
		assert.match(check.out, new RegExp("the pi copy at " + literal(agentsDir) + "/ is stale"));
		assert.equal(run(root, "sync").code, 0);
		assert.ok(!existsSync(agentsDir));

		mkdirSync(join(root, "pi", "agents"));
		check = run(root, "check");
		assert.equal(check.code, 1);
		assert.match(check.out, new RegExp("the pi copy at " + literal(agentsDir) + "/ is stale"));
		assert.equal(run(root, "sync").code, 0);
		assert.ok(statSync(agentsDir).isDirectory());
		assert.equal(run(root, "check").code, 0);
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(pi, { recursive: true, force: true });
	}
});

test("drift and sync cover pi/workflows as a flat .js text tree with modes and orphans", () => {
	const root = fixture();
	const pi = mkdtempSync(join(tmpdir(), "agent-pi-"));
	const run = managerWithHome(pi);
	try {
		mkdirSync(join(root, "pi", "workflows"), { recursive: true });
		writeFileSync(
			join(root, "pi", "workflows", "demo.js"),
			"export const meta = { name: 'demo', description: 'demo' }\n// {{AGENT_STATE}}\n",
		);
		chmodSync(join(root, "pi", "workflows", "demo.js"), 0o755);
		writeFileSync(join(root, "pi", "workflows", "notes.md"), "ignored\n");
		assert.equal(run(root, "sync").code, 0);
		const rendered = join(pi, "workflows", "demo.js");
		assert.ok(existsSync(rendered), "pi/workflows was not rendered");
		assert.equal(
			readFileSync(rendered, "utf8"),
			`export const meta = { name: 'demo', description: 'demo' }\n// ${root}\n`,
		);
		assert.equal(statSync(rendered).mode & 0o777, 0o755, "the workflow source mode is preserved");
		assert.ok(!existsSync(join(pi, "workflows", "notes.md")), "non-.js workflow sources are ignored");
		assert.equal(run(root, "check").code, 0);

		writeFileSync(rendered, "// edited\n");
		let check = run(root, "check");
		assert.equal(check.code, 1);
		assert.match(check.out, new RegExp("the pi copy at " + literal(rendered) + " is stale"));
		assert.equal(run(root, "sync").code, 0);

		chmodSync(rendered, 0o644);
		check = run(root, "check");
		assert.equal(check.code, 1, "a changed workflow mode is drift");
		assert.equal(run(root, "sync").code, 0);
		assert.equal(statSync(rendered).mode & 0o777, 0o755);

		const orphan = join(pi, "workflows", "orphan.js");
		writeFileSync(orphan, "orphan\n");
		check = run(root, "check");
		assert.equal(check.code, 1);
		assert.match(check.out, new RegExp("the pi copy at " + literal(orphan) + " is stale"));
		assert.equal(run(root, "sync").code, 0);
		assert.ok(!existsSync(orphan));

		rmSync(join(root, "pi", "workflows"), { recursive: true, force: true });
		check = run(root, "check");
		assert.equal(check.code, 1);
		assert.match(check.out, new RegExp("the pi copy at " + literal(rendered) + " is stale"));
		assert.equal(run(root, "sync").code, 0);
		assert.ok(!existsSync(join(pi, "workflows")));
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(pi, { recursive: true, force: true });
	}
});
