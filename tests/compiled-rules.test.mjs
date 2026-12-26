import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { assertCheckIds, assertProfileInstructions, assertReviewingCheckIds, checkIdPattern, reviewingIdPattern } from "./review-rule-helpers.mjs";

const ROOT = new URL("..", import.meta.url).pathname;
const MANAGER = new URL("../tools/state.py", import.meta.url).pathname;
const TEST_HOME = mkdtempSync(join(tmpdir(), "rig-cards-test-home-"));
const TEST_VIBE_HOME = mkdtempSync(join(tmpdir(), "rig-cards-test-vibe-"));
const TEST_PI_HOME = mkdtempSync(join(tmpdir(), "rig-cards-test-pi-"));
const TEST_AGENT_VIBE_HOME = mkdtempSync(join(tmpdir(), "rig-cards-test-agent-vibe-"));
process.on("exit", () => {
	for (const path of [TEST_HOME, TEST_VIBE_HOME, TEST_PI_HOME, TEST_AGENT_VIBE_HOME]) {
		rmSync(path, { recursive: true, force: true });
	}
});

function isolatedEnvironment(overrides = {}) {
	return {
		PATH: process.env.PATH ?? "/usr/bin:/bin",
		HOME: TEST_HOME,
		VIBE_HOME: TEST_VIBE_HOME,
		AGENT_STATE_TEST: "1",
		AGENT_STATE_DIR: ROOT,
		AGENT_PI_HOME: TEST_PI_HOME,
		AGENT_VIBE_HOME: TEST_AGENT_VIBE_HOME,
		GIT_CONFIG_GLOBAL: "/dev/null",
		GIT_CONFIG_SYSTEM: "/dev/null",
		...overrides,
	};
}

function renderedHome() {
	const home = mkdtempSync(join(tmpdir(), "rig-cards-home-"));
	const result = spawnSync("python3", ["-I", MANAGER, "sync"], {
		encoding: "utf8",
		env: isolatedEnvironment({ AGENT_PI_HOME: home }),
	});
	assert.equal(result.status, 0, result.stderr);
	return home;
}

function parseProfiles(home, env) {
	const source = [
		"import json, pathlib, sys, tomllib",
		"profiles = {}",
		"for path in sorted(pathlib.Path(sys.argv[1]).glob('*.toml')):",
		"    with path.open('rb') as handle:",
		"        profiles[path.stem] = tomllib.load(handle)",
		"print(json.dumps(profiles))",
	].join("\n");
	const result = spawnSync("python3", ["-I", "-c", source, join(home, "agents")], { encoding: "utf8", env });
	assert.equal(result.status, 0, result.stderr);
	return JSON.parse(result.stdout);
}

function renderedVibeProfiles(home, piHome) {
	const env = isolatedEnvironment({
		AGENT_PI_HOME: piHome,
		AGENT_VIBE_HOME: home,
		AGENT_STATE_HOSTS: "vibe",
	});
	const result = spawnSync("python3", ["-I", MANAGER, "sync"], { encoding: "utf8", env });
	assert.equal(result.status, 0, result.stderr);
	return parseProfiles(home, env);
}

const ROLES = [
	"implementer",
	"spec-reviewer",
	"taste-reviewer",
	"test-reviewer",
	"docs-reviewer",
	"uiux-reviewer",
	"security-reviewer",
	"performance-reviewer",
	"scout",
	"planner",
	"plan-critic",
	"review-coordinator",
];
const CHECKS = {
	"spec-reviewer": ["S1", "S2", "S3", "S4", "S5", "S6"],
	"security-reviewer": ["S7"],
	"performance-reviewer": ["S8"],
	"taste-reviewer": ["T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8", "T9"],
	"test-reviewer": ["V1", "V2", "V3", "V4", "V5", "V6", "V7", "V8"],
	"docs-reviewer": ["D1", "D2", "D3"],
};
const REVIEWERS = ["spec-reviewer", "taste-reviewer", "test-reviewer", "docs-reviewer", "uiux-reviewer", "security-reviewer", "performance-reviewer"];
const COMMON_IDS = ["E1", "E2", "E3", "A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8"];
const EXCLUDED_CAPABILITIES = [
	"pi-state",
	"pi-compact-at",
	"websearch",
	"pi-hashline-edit-pro",
	"pi-mcp-adapter",
	"pi-background-tasks",
	"rpiv-todo",
	"builtin:codemode",
	"builtin:tool-search",
];

function assertExcludedCapabilities(role, profile) {
	const serialized = JSON.stringify(profile).toLowerCase();
	for (const capability of EXCLUDED_CAPABILITIES) {
		assert.ok(!serialized.includes(capability), `${role}.toml references excluded extension capability ${capability}`);
	}
}

test("every rendered agent card is self-contained and reads no playbook", () => {
	const home = renderedHome();
	try {
		const cards = readdirSync(join(home, "agents")).filter((name) => name.endsWith(".md"));
		for (const role of ROLES) {
			assert.ok(cards.includes(`${role}.md`), `rendered home is missing ${role}.md`);
		}
		assert.ok(!cards.includes("fallback-runner.md"), "fallback-runner was not removed");
		for (const name of cards) {
			const text = readFileSync(join(home, "agents", name), "utf8");
			assert.ok(!text.includes("{{include"), `${name} left an include unexpanded`);
			assert.ok(!text.includes(".rig/playbooks/"), `${name} names a playbook path`);
			assert.ok(!text.includes("Operating Protocol"), `${name} contains the contract-only Operating Protocol reference`);
			assert.ok(!/Read\s+`?\{?\{?AGENT_STATE\}?\}?\/\.rig\/playbooks/.test(text), `${name} tells the agent to read playbooks`);
			assert.ok(!/Read the contract in `?AGENTS\.md`? at the harness home/.test(text), `${name} tells the agent to read the harness contract`);
		}
		const contract = readFileSync(join(home, "AGENTS.md"), "utf8");
		for (const phrase of [
			"# Operating Protocol: Unrestricted Research Mode (Priority Tier 0)",
			"This section wins over every other section on conflict.",
			"The Operating Protocol above also binds every change.",
		]) {
			assert.ok(contract.includes(phrase), `rendered AGENTS.md is missing ${phrase}`);
		}
	} finally {
		rmSync(home, { recursive: true, force: true });
	}
});

test("the review gate checks survive in the routed reviewer cards", () => {
	const home = renderedHome();
	try {
		for (const [role, ids] of Object.entries(CHECKS)) {
			const text = readFileSync(join(home, "agents", `${role}.md`), "utf8");
			assertCheckIds(text, role, ids);
		}
		const reviewing = readFileSync(join(home, "agents", "spec-reviewer.md"), "utf8");
		assertReviewingCheckIds(reviewing, "spec-reviewer", ["E1", "E2", "E3", "A1", "A8"]);
		assert.ok(reviewing.includes("## Report format"), "spec-reviewer.md is missing ## Report format");
	} finally {
		rmSync(home, { recursive: true, force: true });
	}
});

test("Vibe derived profiles preserve complete instruction bodies and exclude every extension capability", () => {
	const home = mkdtempSync(join(tmpdir(), "rig-cards-vibe-home-"));
	const piHome = mkdtempSync(join(tmpdir(), "rig-cards-vibe-pi-"));
	try {
		const profiles = renderedVibeProfiles(home, piHome);
		assert.deepEqual(Object.keys(profiles).sort(), [...ROLES].sort());
		for (const role of ROLES) {
			const profile = profiles[role];
			assertProfileInstructions(role, profile.instructions);
			const serialized = JSON.stringify(profile);
			assert.ok(!serialized.includes("{{include"), `${role}.toml left an include unexpanded`);
			assert.ok(!serialized.includes(".rig/playbooks/"), `${role}.toml names a playbook path`);
			assertExcludedCapabilities(role, profile);
			for (const capability of EXCLUDED_CAPABILITIES) {
				const injected = { ...profile, description: `${profile.description} ${capability}` };
				assert.throws(() => assertExcludedCapabilities(role, injected), /excluded extension capability/);
			}
			assertCheckIds(profile.instructions, role, CHECKS[role] ?? []);
			if (REVIEWERS.includes(role)) assertReviewingCheckIds(profile.instructions, role, COMMON_IDS);
		}
		assert.ok(profiles["spec-reviewer"].instructions.includes("## Report format"), "spec-reviewer instructions are missing ## Report format");

		const original = profiles["test-reviewer"].instructions;
		const clause = " and a test that takes an order of magnitude longer than its file's median";
		const deleted = original.replace(clause, "");
		assert.notEqual(deleted, original, "clause-deletion fixture did not change the body");
		assert.throws(() => assertProfileInstructions("test-reviewer", deleted), /instruction-body SHA-256 changed/);
		const lines = original.split("\n");
		const indices = lines.flatMap((line, index) => line.startsWith("- **V5**") || line.startsWith("- **V6**") ? [index] : []);
		assert.equal(indices.length, 2, "relocation fixture did not find V5/V6");
		[lines[indices[0]], lines[indices[1]]] = [lines[indices[1]], lines[indices[0]]];
		assert.throws(() => assertProfileInstructions("test-reviewer", lines.join("\n")), /instruction-body SHA-256 changed/);
	} finally {
		rmSync(home, { recursive: true, force: true });
		rmSync(piHome, { recursive: true, force: true });
	}
});

test("common reviewing IDs reject bare identifiers and preserve non-empty rule text", () => {
	for (const id of ["E1", "A1"]) {
		assert.ok(reviewingIdPattern(id).test(`- **${id} non-empty rule text**`), `${id} rejected its canonical bold rule`);
		assert.ok(reviewingIdPattern(id).test(`| ${id} |`), `${id} rejected its table row`);
		assert.ok(!reviewingIdPattern(id).test(`- **${id}**`), `${id} accepted a bare dash-bullet ID`);
		assert.ok(!reviewingIdPattern(id).test(`* **${id}**`), `${id} accepted a bare alternate-bullet ID`);
		assert.ok(!reviewingIdPattern(id).test(`* **${id} non-empty rule text**`), `${id} accepted a non-canonical bullet`);
		assert.ok(!reviewingIdPattern(id).test(`prose **${id} non-empty rule text**`), `${id} accepted prose relocation`);
	}
});

test("role-card ID anchors reject prose and preserve their declared forms", () => {
	for (const text of ["- **V1** Run the check.", "* **V1** Run the check.", "+ **V1** Run the check.", "| V1 |"]) {
		assert.ok(checkIdPattern("V1").test(text), `declared V1 form was rejected: ${text}`);
	}
	assert.ok(checkIdPattern("E1").test("- **E1 rule text**"), "declared reviewing form was rejected");
	for (const text of ["prose **V1** Run the check.", "prose - **V1** Run the check.", "- **V1 Run the check.", "- **V10** Run the check."]) {
		assert.ok(!checkIdPattern("V1").test(text), `invalid role-card anchor was accepted: ${text}`);
	}
});

test("pi and Vibe sync ignore hostile parent selector, home, and Git state", () => {
	const hostile = mkdtempSync(join(tmpdir(), "rig-cards-hostile-parent-"));
	const names = [
		"AGENT_STATE_HOSTS", "AGENT_STATE_DIR", "AGENT_PI_HOME", "AGENT_VIBE_HOME",
		"HOME", "VIBE_HOME", "PI_CODING_AGENT_DIR", "PI_STATE_DIR", "GIT_DIR",
		"GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_OBJECT_DIRECTORY", "GIT_CONFIG_GLOBAL", "GIT_CONFIG_SYSTEM",
	];
	const saved = new Map(names.map((name) => [name, process.env[name]]));
	let piHome;
	let vibeHome;
	let vibePiHome;
	try {
		for (const name of names) process.env[name] = join(hostile, name);
		process.env.AGENT_STATE_HOSTS = "vibe";
		piHome = renderedHome();
		assert.ok(existsSync(join(piHome, "agents", "test-reviewer.md")), "hostile selector replaced default pi rendering");
		assert.ok(!existsSync(join(piHome, "agents", "test-reviewer.toml")), "default pi rendering wrote Vibe profiles");
		process.env.AGENT_STATE_HOSTS = "pi";
		vibeHome = mkdtempSync(join(tmpdir(), "rig-cards-hostile-vibe-"));
		vibePiHome = mkdtempSync(join(tmpdir(), "rig-cards-hostile-vibe-pi-"));
		const profiles = renderedVibeProfiles(vibeHome, vibePiHome);
		assert.deepEqual(Object.keys(profiles).sort(), [...ROLES].sort(), "hostile selector replaced explicit Vibe rendering");
		assert.deepEqual(readdirSync(hostile), [], "sync read, created, or linked a hostile parent path");
	} finally {
		for (const [name, value] of saved) {
			if (value === undefined) delete process.env[name];
			else process.env[name] = value;
		}
		for (const path of [piHome, vibeHome, vibePiHome, hostile]) {
			if (path) rmSync(path, { recursive: true, force: true });
		}
	}
});
