import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const ROOT = new URL("..", import.meta.url).pathname;
const MANAGER = new URL("../tools/state.py", import.meta.url).pathname;
const read = (path) => readFileSync(join(ROOT, path), "utf8");
const TEST_ENV_ROOT = mkdtempSync(join(tmpdir(), "rig-include-env-"));
const TEST_HOME = join(TEST_ENV_ROOT, "home");
const TEST_VIBE_HOME = join(TEST_ENV_ROOT, "vibe");
mkdirSync(TEST_HOME, { recursive: true });
mkdirSync(TEST_VIBE_HOME, { recursive: true });
process.on("exit", () => rmSync(TEST_ENV_ROOT, { recursive: true, force: true }));
function cleanEnv(overrides = {}) {
	const env = Object.assign({}, process.env, overrides);
	for (const name of ["AGENT_STATE_HOSTS", "AGENT_PI_HOME", "AGENT_STATE_DIR", "AGENT_VIBE_HOME", "VIBE_HOME", "AGENT_CLAUDE_HOME", "AGENT_OMP_HOME", "PI_CODING_AGENT_DIR", "PI_STATE_DIR"]) {
		if (!Object.hasOwn(overrides, name)) delete env[name];
	}
	for (const name of Object.keys(env)) {
		if (name.startsWith("GIT_") && !Object.hasOwn(overrides, name)) delete env[name];
	}
	if (!Object.hasOwn(overrides, "GIT_CONFIG_GLOBAL")) env.GIT_CONFIG_GLOBAL = "/dev/null";
	if (!Object.hasOwn(overrides, "GIT_CONFIG_SYSTEM")) env.GIT_CONFIG_SYSTEM = "/dev/null";
	if (!Object.hasOwn(overrides, "HOME")) env.HOME = TEST_HOME;
	if (!Object.hasOwn(overrides, "VIBE_HOME")) env.VIBE_HOME = TEST_VIBE_HOME;
	return env;
}

test("cleanEnv strips hostile Git, selector, and home variables through fixture and sync", () => {
	const names = [
		"GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_OBJECT_DIRECTORY", "GIT_CONFIG_COUNT",
		"AGENT_PI_HOME", "AGENT_STATE_DIR", "AGENT_STATE_HOSTS", "AGENT_VIBE_HOME", "HOME", "VIBE_HOME",
	];
	const saved = new Map(names.map((name) => [name, process.env[name]]));
	let root;
	let home;
	try {
		for (const name of names) process.env[name] = join(TEST_ENV_ROOT, `hostile-${name}`);
		process.env.AGENT_STATE_HOSTS = "vibe";
		const env = cleanEnv();
		for (const name of names) {
			if (name === "HOME") assert.equal(env[name], TEST_HOME, "HOME did not receive its disposable default");
			else if (name === "VIBE_HOME") assert.equal(env[name], TEST_VIBE_HOME, "VIBE_HOME did not receive its disposable default");
			else assert.ok(!Object.hasOwn(env, name), `${name} leaked into cleanEnv`);
			assert.equal(cleanEnv({ [name]: "explicit" })[name], "explicit", `${name} lost its intentional override`);
		}
		assert.equal(env.GIT_CONFIG_GLOBAL, "/dev/null");
		assert.equal(env.GIT_CONFIG_SYSTEM, "/dev/null");
		assert.equal(cleanEnv({ GIT_CONFIG_GLOBAL: "explicit-global" }).GIT_CONFIG_GLOBAL, "explicit-global");
		assert.equal(cleanEnv({ GIT_CONFIG_SYSTEM: "explicit-system" }).GIT_CONFIG_SYSTEM, "explicit-system");
		root = fixture({ "tools/state.py": read("tools/state.py"), "pi/AGENTS.md": "# Contract\n" });
		assert.ok(readdirSync(root).includes(".git"), "fixture did not initialize .git inside its temporary root");
		home = mkdtempSync(join(tmpdir(), "rig-include-hostile-home-"));
		const result = sync(ROOT, home);
		assert.equal(result.status, 0, result.stderr);
		assert.ok(readFileSync(join(home, "AGENTS.md"), "utf8").includes("# Operating Protocol"), "sync did not render the explicit pi home");
		assert.ok(readdirSync(join(home, "agents")).includes("test-reviewer.md"), "sync did not render pi agent cards");
		assert.deepEqual(readdirSync(TEST_ENV_ROOT).filter((name) => name.startsWith("hostile-")), [], "hostile selector, home, or Git paths were used");
	} finally {
		for (const [name, value] of saved) {
			if (value === undefined) delete process.env[name];
			else process.env[name] = value;
		}
		if (root) rmSync(root, { recursive: true, force: true });
		if (home) rmSync(home, { recursive: true, force: true });
	}
});

function fixture(files) {
	const root = mkdtempSync(join(tmpdir(), "rig-include-refusals-"));
	for (const [path, text] of Object.entries(files)) {
		const target = join(root, path);
		mkdirSync(join(target, ".."), { recursive: true });
		writeFileSync(target, text);
	}
	const init = spawnSync("git", ["-C", root, "init", "-q", "-b", "main"], { encoding: "utf8", env: cleanEnv() });
	assert.equal(init.status, 0, init.stderr);
	const add = spawnSync("git", ["-C", root, "add", "-A"], { encoding: "utf8", env: cleanEnv() });
	assert.equal(add.status, 0, add.stderr);
	return root;
}

function sync(root, home) {
	return spawnSync("python3", ["-I", MANAGER, "sync"], {
		encoding: "utf8",
		env: { ...cleanEnv(), AGENT_STATE_DIR: root, AGENT_PI_HOME: home, AGENT_STATE_TEST: "1" },
	});
}

for (const [label, include, pattern] of [
	["empty include target", "{{include: }}", /empty include target/],
	["blank include target", "{{include:   }}", /empty include target/],
	["directory include target", "{{include: .rig/dir}}", /not a regular file/],
]) {
	test(`include expansion refuses: ${label}`, () => {
		const files = {
			"tools/state.py": read("tools/state.py"),
			"pi/AGENTS.md": `# Contract\n\n${include}\n`,
			"pi/agents/worker.md": "worker\n",
			"pi/workflows/demo.js": "export const meta = { name: 'demo', description: 'd' }\n",
		};
		const root = fixture(files);
		mkdirSync(join(root, ".rig", "dir"), { recursive: true });
		const home = mkdtempSync(join(tmpdir(), "rig-include-refusals-home-"));
		try {
			const result = sync(root, home);
			assert.notEqual(result.status, 0, `${label} was accepted`);
			assert.match(result.stderr, pattern, `${label} gave the wrong error: ${result.stderr}`);
			assert.deepEqual(readdirSync(home), [], `${label} wrote into the home`);
		} finally {
			rmSync(root, { recursive: true, force: true });
			rmSync(home, { recursive: true, force: true });
		}
	});
}

test("include expansion refuses a symlinked ancestor path component", () => {
	const outside = mkdtempSync(join(tmpdir(), "rig-include-refusals-outside-"));
	writeFileSync(join(outside, "rules.md"), "Outside rules.\n");
	const root = fixture({
		"tools/state.py": read("tools/state.py"),
		"pi/AGENTS.md": "# Contract\n\n{{include: .rig/rules.md}}\n",
	});
	// `.rig` itself is the symlinked ancestor component.
	symlinkSync(outside, join(root, ".rig"), { type: "dir" });
	const home = mkdtempSync(join(tmpdir(), "rig-include-refusals-home-"));
	try {
		const result = sync(root, home);
		assert.notEqual(result.status, 0, "symlinked ancestor include was accepted");
		assert.match(result.stderr, /symlink/);
		assert.deepEqual(readdirSync(home), [], "symlinked ancestor wrote into the home");
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(home, { recursive: true, force: true });
		rmSync(outside, { recursive: true, force: true });
	}
});

test("include expansion refuses a later rendered source and leaves the home empty", () => {
	const root = fixture({
		"tools/state.py": read("tools/state.py"),
		"pi/AGENTS.md": "# Contract\n\nValid contract.\n",
		"pi/workflows/bad.js": "export const meta = { name: 'bad', description: 'bad' }\n// {{include: }}\n",
	});
	const home = mkdtempSync(join(tmpdir(), "rig-include-refusals-home-"));
	try {
		const result = sync(root, home);
		assert.notEqual(result.status, 0, "a later invalid workflow include was accepted");
		assert.match(result.stderr, /empty include target/);
		assert.deepEqual(readdirSync(home), [], "sync wrote files before the full plan validated");
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(home, { recursive: true, force: true });
	}
});
