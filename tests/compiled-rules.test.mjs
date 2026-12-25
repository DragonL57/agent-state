import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const ROOT = new URL("..", import.meta.url).pathname;
const MANAGER = new URL("../tools/state.py", import.meta.url).pathname;

function renderedHome() {
	const home = mkdtempSync(join(tmpdir(), "rig-cards-home-"));
	const result = spawnSync("python3", ["-I", MANAGER, "sync"], {
		encoding: "utf8",
		env: { ...process.env, AGENT_STATE_DIR: ROOT, AGENT_PI_HOME: home, AGENT_STATE_TEST: "1" },
	});
	assert.equal(result.status, 0, result.stderr);
	return home;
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
	const checks = {
		"spec-reviewer": ["S1", "S2", "S3", "S4", "S5", "S6"],
		"security-reviewer": ["S7"],
		"performance-reviewer": ["S8"],
		"taste-reviewer": ["T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8", "T9"],
		"test-reviewer": ["V1", "V2", "V3", "V4", "V5", "V6", "V7", "V8"],
		"docs-reviewer": ["D1", "D2", "D3"],
	};
	const home = renderedHome();
	try {
		for (const [role, ids] of Object.entries(checks)) {
			const text = readFileSync(join(home, "agents", `${role}.md`), "utf8");
			for (const id of ids) {
				assert.ok(new RegExp(`\\*\\*${id}\\*\\*|\\| ${id} \\|`).test(text), `${role}.md is missing check ${id}`);
			}
		}
		const reviewing = readFileSync(join(home, "agents", "spec-reviewer.md"), "utf8");
		for (const id of ["E1", "E2", "E3", "A1", "A8"]) {
			assert.ok(new RegExp(`^[ \\t]*- \\*\\*${id}[ \\t]+[^ \\t\\n][^\\n]*?\\*\\*(?=[ \\t]|$)|^[ \\t]*\\| ${id} \\|`, "m").test(reviewing), `spec-reviewer.md is missing closed bold or table entry ${id}`);
		}
		assert.ok(reviewing.includes("## Report format"), "spec-reviewer.md is missing ## Report format");
	} finally {
		rmSync(home, { recursive: true, force: true });
	}
});
