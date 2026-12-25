import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const flat = (text) => text.replace(/\s+/g, " ");

const frontmatter = (path) => {
	const match = read(path).match(/^---\n([\s\S]*?)\n---/);
	assert.ok(match, `${path} has no frontmatter`);
	return match[1];
};

const field = (fm, name) => {
	const line = fm.split("\n").find((item) => item.startsWith(`${name}:`));
	return line ? line.slice(name.length + 1).trim() : undefined;
};

const excludes = (path) =>
	(field(frontmatter(path), "exclude_extensions") ?? "")
		.split(",")
		.map((item) => item.trim())
		.filter(Boolean);

test("the tracked launcher supplies lean env defaults and keeps explicit values", () => {
	const launcher = read("pi/bin/pi");
	assert.ok(launcher.includes("MCP_DIRECT_TOOLS=__none__"), "launcher does not default MCP direct tools off");
	assert.ok(launcher.includes("PI_BG_FEATURES=process"), "launcher does not default background features to process");
	assert.ok(launcher.includes("pi 1.10.0"), "launcher does not record its pi provenance");

	const root = mkdtempSync(join(tmpdir(), "agent-launcher-"));
	try {
		const agent = join(root, "agent");
		const bin = join(agent, "install", "releases", "1.0.0", "node_modules", ".bin");
		mkdirSync(bin, { recursive: true });
		writeFileSync(join(agent, "install", "current-version"), "1.0.0\n");
		const fake = join(bin, "pi");
		writeFileSync(
			fake,
			[
				"#!/bin/sh",
				"printf 'MCP_DIRECT_TOOLS=%s\\n' \"${MCP_DIRECT_TOOLS-<unset>}\"",
				"printf 'PI_BG_FEATURES=%s\\n' \"${PI_BG_FEATURES-<unset>}\"",
				"printf 'ROOT=%s\\n' \"$PI_MANAGED_INSTALL_ROOT\"",
				"printf 'ARGS=%s\\n' \"$*\"",
				"",
			].join("\n"),
		);
		chmodSync(fake, 0o755);
		const installed = join(agent, "bin", "pi");
		mkdirSync(join(agent, "bin"), { recursive: true });
		writeFileSync(installed, launcher);
		chmodSync(installed, 0o755);

		const env = { ...process.env, HOME: join(root, "home"), XDG_DATA_HOME: join(root, "data") };
		delete env.MCP_DIRECT_TOOLS;
		delete env.PI_BG_FEATURES;
		let result = spawnSync(installed, ["alpha", "beta"], { env, encoding: "utf8" });
		assert.equal(result.status, 0, result.stderr);
		assert.match(result.stdout, /^MCP_DIRECT_TOOLS=__none__$/m);
		assert.match(result.stdout, /^PI_BG_FEATURES=process$/m);
		assert.match(result.stdout, /^ARGS=alpha beta$/m);
		assert.match(result.stdout, new RegExp(`^ROOT=${agent.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/install$`, "m"));

		result = spawnSync(installed, [], {
			env: { ...env, MCP_DIRECT_TOOLS: "direct-tools", PI_BG_FEATURES: "process,delegate" },
			encoding: "utf8",
		});
		assert.equal(result.status, 0, result.stderr);
		assert.match(result.stdout, /^MCP_DIRECT_TOOLS=direct-tools$/m);
		assert.match(result.stdout, /^PI_BG_FEATURES=process,delegate$/m);

		result = spawnSync(installed, [], { env: { ...env, MCP_DIRECT_TOOLS: "" }, encoding: "utf8" });
		assert.equal(result.status, 0, result.stderr);
		assert.match(result.stdout, /^MCP_DIRECT_TOOLS=$/m, "an explicit empty value wins");
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("the tracked settings and subagents files expose the lean surface", () => {
	const settings = JSON.parse(read("pi/settings.json"));
	assert.deepEqual(settings.defaultTools, ["read", "bash", "write"]);
	assert.ok(settings.packages.includes("npm:pi-mcp-adapter"));
	assert.ok(settings.packages.includes("npm:@tintinweb/pi-subagents"));
	assert.ok(settings.packages.includes("npm:pi-background-tasks"));
	assert.ok(settings.extensions.includes("-builtin:codemode"));
	assert.ok(settings.extensions.includes("-builtin:tool-search"));

	const subagents = JSON.parse(read("pi/subagents.json"));
	assert.deepEqual(subagents, {
		defaultMaxTurns: 40,
		toolDescriptionMode: "compact",
		workflowsEnabled: true,
		workflowToolExposure: "skill",
		maxConcurrent: 8,
		maxConcurrentForeground: 8,
	});
});

test("role definitions exclude tool packages and keep hook extensions loaded", () => {
	const readOnly = [
		"pi/agents/spec-reviewer.md",
		"pi/agents/taste-reviewer.md",
		"pi/agents/test-reviewer.md",
		"pi/agents/docs-reviewer.md",
		"pi/agents/security-reviewer.md",
		"pi/agents/performance-reviewer.md",
		"pi/agents/scout.md",
		"pi/agents/planner.md",
		"pi/agents/plan-critic.md",
		"pi/agents/review-coordinator.md",
	];
	for (const path of [...readOnly, "pi/agents/implementer.md", "pi/agents/uiux-reviewer.md"]) {
		const fm = frontmatter(path);
		assert.ok(!/^extensions:\s*false\s*$/m.test(fm), `${path} disables all hooks with extensions: false`);
		assert.equal(field(fm, "extensions"), undefined, `${path} overrides extension loading`);
		for (const hook of ["pi-permission-system", "pi-state"]) {
			assert.ok(!excludes(path).includes(hook), `${path} excludes hook extension ${hook}`);
		}
	}
	for (const path of readOnly) {
		const list = excludes(path);
		for (const name of [
			"pi-mcp-adapter",
			"pi-background-tasks",
			"rpiv-todo",
			"pi-hashline-edit-pro",
			"builtin:codemode",
			"builtin:tool-search",
		]) {
			assert.ok(list.includes(name), `${path} does not exclude ${name}`);
		}
	}
	const implementer = excludes("pi/agents/implementer.md");
	for (const name of ["pi-mcp-adapter", "pi-background-tasks", "rpiv-todo", "builtin:codemode", "builtin:tool-search"]) {
		assert.ok(implementer.includes(name), `implementer.md does not exclude ${name}`);
	}
	assert.ok(!implementer.includes("pi-hashline-edit-pro"), "implementer.md must keep anchored edit tools");

	const uiuxFm = frontmatter("pi/agents/uiux-reviewer.md");
	const uiux = excludes("pi/agents/uiux-reviewer.md");
	for (const name of ["pi-background-tasks", "rpiv-todo", "pi-hashline-edit-pro", "builtin:codemode", "builtin:tool-search"]) {
		assert.ok(uiux.includes(name), `uiux-reviewer.md does not exclude ${name}`);
	}
	assert.ok(!uiux.includes("pi-mcp-adapter"), "uiux-reviewer.md must keep MCP tools");
	const tools = field(uiuxFm, "tools");
	assert.ok(tools.includes("mcp__*"), "uiux-reviewer.md does not admit namespace proxies");
	assert.ok(tools.includes("read") && tools.includes("bash"));
});

test("browser sessions use namespace proxies and one isolated browser per session", () => {
	const text = flat(read("pi/skills/browser-sessions/SKILL.md"));
	for (const phrase of [
		"mcp__chrome_devtools",
		"tool: \"evaluate_script\"",
		"mcp({ server: \"chrome-devtools\" })",
		"cold cache",
		"--isolated",
		"PI_CHROME_TARGET",
		"Windows Chrome",
		"native Linux",
		"~/.pi/agent/skills/browser-sessions/assets/chrome-devtools-mcp.mjs",
		"no claim is needed",
		"Leave the server args empty",
		"adding `--userDataDir` would share one profile",
	]) {
		assert.ok(text.includes(phrase), `browser-sessions SKILL.md is missing: ${phrase}`);
	}
	for (const stale of [
		"mcp__chrome_devtools_2",
		"mcp__chrome_devtools_3",
		"Claims a free",
		"Claim an instance",
		"pi-1",
		"one instance per session",
		"Claim the first free",
		"busy profile",
	]) {
		assert.ok(!text.includes(stale), `browser-sessions SKILL.md still has: ${stale}`);
	}

	const uiux = flat(read("pi/agents/uiux-reviewer.md"));
	for (const phrase of ["isolated browser", "Windows Chrome", "native Linux Chrome", "PI_CHROME_TARGET"]) {
		assert.ok(uiux.includes(phrase), `uiux-reviewer.md is missing: ${phrase}`);
	}
	assert.ok(!uiux.includes("claim a free instance"), "uiux-reviewer.md still claims a free instance");
});

test("parallel playbooks run feature streams with a counted cap and per-tree review", () => {
	const parallel = flat(read(".rig/playbooks/parallel.md"));
	for (const phrase of [
		"A feature stream is one ready Backlog task",
		"Count implementers and reviewers together",
		"eight active subagents by default",
		"one explicit current-turn go-ahead names every planned worktree or workspace",
		"destroy keeps its own go-ahead",
		"combined diff stays within the 400-line cap",
		"one verdict per stream",
	]) {
		assert.ok(parallel.includes(phrase), `parallel.md is missing: ${phrase}`);
	}
	for (const stale of ["Five at a time, then review", "up to five ready slices", "wave of up to five"]) {
		assert.ok(!parallel.includes(stale), `parallel.md still has: ${stale}`);
	}

	const review = flat(read(".rig/playbooks/review.md"));
	for (const phrase of [
		"once the stream or batch lands",
		"active-subagent cap in `AGENTS.md`",
		"combined diff stays within",
		"400-line cap",
		"one verdict per stream or tree",
	]) {
		assert.ok(review.includes(phrase), `review.md is missing: ${phrase}`);
	}
	assert.ok(!review.includes("five-subagent ceiling"), "review.md still has the five-subagent ceiling");

	const workflow = flat(read(".rig/playbooks/workflow.md"));
	assert.ok(workflow.includes("when several Backlog tasks are ready, and start feature streams"), "workflow does not route parallel.md");
	assert.ok(workflow.includes("feature streams"), "workflow does not use feature streams");
	assert.ok(workflow.includes("any work that writes two or more files, or several ready Backlog tasks"), "workflow step 1 does not route parallel.md");
	assert.ok(!workflow.includes("Spawn the slices in waves"), "workflow still spawns waves");

	const workspaces = flat(read(".rig/playbooks/workspaces.md"));
	assert.ok(
		workspaces.includes("Name every workspace the batch needs in one go-ahead request in the current turn"),
		"workspaces.md does not batch the current-turn go-ahead",
	);
	assert.ok(workspaces.includes("destroy keeps its own go-ahead"), "workspaces.md dropped destroy's own go-ahead");

	const contract = flat(read("pi/AGENTS.md"));
	for (const phrase of [
		"A feature stream is one ready Backlog task that fans out into units",
		"Count implementers and reviewers together",
		"eight active subagents by default",
		"one explicit go-ahead in the current turn naming each planned worktree or workspace",
		"Review a landed unit or stream while other units and streams run",
		"one review round when the combined diff stays within the 400-line cap",
		"one verdict per stream or tree",
	]) {
		assert.ok(contract.includes(phrase), `pi/AGENTS.md is missing: ${phrase}`);
	}
	for (const stale of ["Never run more than five subagents at the same time", "Work in waves", "Review the finished wave"]) {
		assert.ok(!contract.includes(stale), `pi/AGENTS.md still has: ${stale}`);
	}
	for (const phrase of [
		"This host runs the pi harness; everything in the contract applies as written.",
		"~/.pi/agent/settings.json",
		"Every `/agent-state` verb (`status`, `snapshot`, `pull`, `push`, `sync`, `check`, `info`) shells out to `{{AGENT_STATE}}/tools/state.py`.",
	]) {
		assert.ok(contract.includes(phrase), `pi/AGENTS.md is missing: ${phrase}`);
	}
});
