import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const ROOT = new URL("..", import.meta.url).pathname;
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

function loadScript(name, args, stub = () => null) {
	const calls = [];
	const parallelCalls = [];
	const phases = [];
	const agent = async (prompt, options = {}) => {
		calls.push({ prompt, options });
		return stub(prompt, options);
	};
	const parallel = async (thunks) => {
		parallelCalls.push(thunks.length);
		const results = [];
		for (const thunk of thunks) results.push(await thunk());
		return results;
	};
	const phase = (title) => phases.push(title);
	const log = () => {};
	const source = readFileSync(join(ROOT, "pi", "workflows", name), "utf8").replace(
		/^export const meta\b/m,
		"const meta",
	);
	const run = new AsyncFunction("args", "agent", "parallel", "phase", "log", `"use strict";\n${source}`);
	return {
		calls,
		parallelCalls,
		phases,
		promise: run(args, agent, parallel, phase, log),
	};
}

function planArgs(overrides = {}) {
	return {
		task: "TASK-73",
		context: "Shared repository context for every plan-swarm role.",
		areas: [{ id: "A1", question: "Where does the render live?", paths: ["tools/state.py"] }],
		units: [{ id: "W", files: ["tools/state.py"], waits: [], focus: "runtime" }],
		lenses: ["product"],
		...overrides,
	};
}

const STUB = (prompt, options) => {
	if (options.agentType === "scout") return { area: "A1", facts: [], risks: [], open: [] };
	if (options.agentType === "planner" && options.schema?.properties?.plan_markdown) {
		return { plan_markdown: "# Plan", card: { goal: "g", scope: "s", units: ["W"], risks: [] }, open_decisions: [] };
	}
	if (options.agentType === "planner") {
		return { unit: "W", steps: [], files: [], checks: [], risks: [], decisions: [] };
	}
	if (options.agentType === "plan-critic") return { lens: "product", must_fix: [], minor: [] };
	return null;
};

test("plan-swarm rejects oversized unit, area-path, and unit-file lists before spawning any child", async () => {
	const cases = [
		[
			"9 units",
			planArgs({
				units: Array.from({ length: 9 }, (_, i) => ({
					id: `U${i}`,
					files: ["a"],
					waits: [],
					focus: "f",
				})),
			}),
			/args\.units.*between 0 and 8/,
		],
		[
			"65 area paths",
			planArgs({
				areas: [
					{
						id: "A1",
						question: "q",
						paths: Array.from({ length: 65 }, (_, i) => `src/f${i}.js`),
					},
				],
			}),
			/args\.areas\[0\]\.paths.*between 0 and 64/,
		],
		[
			"65 unit files",
			planArgs({
				units: [
					{
						id: "W",
						files: Array.from({ length: 65 }, (_, i) => `src/f${i}.js`),
						waits: [],
						focus: "f",
					},
				],
			}),
			/args\.units\[0\]\.files.*between 1 and 64/,
		],
	];
	for (const [label, args, pattern] of cases) {
		const script = loadScript("plan-swarm.js", args, STUB);
		await assert.rejects(script.promise, pattern, label);
		assert.equal(script.calls.length, 0, `${label} spawned a child`);
		assert.equal(script.parallelCalls.length, 0, `${label} ran parallel`);
	}
});

test("Scout and Draft prompts both carry the shared repository context", async () => {
	const args = planArgs({
		units: [
			{ id: "W", files: ["tools/state.py"], waits: [], focus: "runtime" },
			{ id: "I", files: ["tests/state.test.mjs"], waits: ["W"], focus: "tests" },
		],
	});
	const script = loadScript("plan-swarm.js", args, STUB);
	await script.promise;
	const expected = `Repository context:\n${args.context}`;
	const scouts = script.calls.filter((call) => call.options.agentType === "scout");
	const drafts = script.calls.filter((call) => call.options.agentType === "planner" && call.options.schema?.properties?.unit);
	const synthesize = script.calls.filter((call) => call.options.agentType === "planner" && call.options.schema?.properties?.plan_markdown);
	const critics = script.calls.filter((call) => call.options.agentType === "plan-critic");
	assert.equal(scouts.length, 1);
	assert.equal(drafts.length, 2);
	assert.equal(synthesize.length, 1);
	assert.equal(critics.length, 1);
	for (const [label, calls] of [
		["scout", scouts],
		["draft", drafts],
		["synthesize", synthesize],
		["critic", critics],
	]) {
		for (const call of calls) {
			assert.ok(call.prompt.includes(expected), `${label} prompt omitted the shared repository context`);
		}
	}
});

test("plan-swarm rejects duplicate lens names before spawning any child", async () => {
	const script = loadScript(
		"plan-swarm.js",
		planArgs({ lenses: ["product", "product"] }),
		STUB,
	);
	await assert.rejects(script.promise, /args\.lenses\[1\].*duplicates lens name product/);
	assert.equal(script.calls.length, 0);
	assert.equal(script.parallelCalls.length, 0);
});

test("plan-swarm returns before Draft when Scout output is null or undefined", async () => {
	for (const missing of [null, undefined]) {
		const script = loadScript("plan-swarm.js", planArgs(), (prompt, options) => {
			if (options.agentType === "scout") return missing;
			throw new Error("Draft or a later phase started after missing Scout output");
		});
		const result = await script.promise;
		assert.deepEqual(result, { recon: [missing], drafts: [], plan: null, critics: [] });
		assert.deepEqual(script.phases, ["Scout"]);
		assert.equal(script.calls.length, 1);
		assert.deepEqual(script.calls.map((call) => call.options.agentType), ["scout"]);
		assert.deepEqual(script.parallelCalls, []);
	}
});

test("plan-swarm returns before Synthesize when Draft output is null or undefined", async () => {
	for (const missing of [null, undefined]) {
		const script = loadScript("plan-swarm.js", planArgs(), (prompt, options) => {
			if (options.agentType === "scout") return { area: "A1", facts: [], risks: [], open: [] };
			if (options.agentType === "planner" && options.schema?.properties?.unit) return missing;
			throw new Error("Synthesize or a later phase started after missing Draft output");
		});
		const result = await script.promise;
		assert.deepEqual(result, {
			recon: [{ area: "A1", facts: [], risks: [], open: [] }],
			drafts: [missing],
			plan: null,
			critics: [],
		});
		assert.deepEqual(script.phases, ["Scout", "Draft"]);
		assert.equal(script.calls.length, 2);
		assert.deepEqual(script.calls.map((call) => call.options.agentType), ["scout", "planner"]);
		assert.deepEqual(script.parallelCalls, []);
	}
});

test("plan-swarm keeps ordered Scout identities when the second result is missing", async () => {
	const successes = [];
	for (const missing of [null, undefined]) {
		const first = {
			area: "A1",
			facts: [{ ref: `first-${String(missing)}`, fact: "first" }],
			risks: ["risk"],
			open: [],
		};
		successes.push(first);
		const script = loadScript(
			"plan-swarm.js",
			planArgs({
				areas: [
					{ id: "A1", question: "q1", paths: ["a"] },
					{ id: "A2", question: "q2", paths: ["b"] },
				],
			}),
			(prompt, options) => {
				if (options.agentType === "scout") return options.label === "scout:A1" ? first : missing;
				throw new Error("Draft or a later phase started after missing Scout output");
			},
		);
		const result = await script.promise;
		assert.deepEqual(result, { recon: [first, missing], drafts: [], plan: null, critics: [] });
		assert.strictEqual(result.recon[0], first);
		assert.deepEqual(script.phases, ["Scout"]);
		assert.equal(script.calls.length, 2);
		assert.deepEqual(script.calls.map((call) => call.options.label), ["scout:A1", "scout:A2"]);
		assert.deepEqual(script.parallelCalls, [2]);
	}
	assert.equal(new Set(successes).size, successes.length);
});

test("plan-swarm keeps ordered Draft identities when the second result is missing", async () => {
	const successes = [];
	for (const missing of [null, undefined]) {
		const recon = {
			area: "A1",
			facts: [{ ref: `recon-${String(missing)}`, fact: "recon" }],
			risks: [],
			open: [],
		};
		const first = {
			unit: "W",
			steps: [`step-${String(missing)}`],
			files: ["a"],
			checks: [],
			risks: [],
			decisions: [],
		};
		successes.push(recon, first);
		const script = loadScript(
			"plan-swarm.js",
			planArgs({
				units: [
					{ id: "W", files: ["a"], waits: [], focus: "first" },
					{ id: "I", files: ["b"], waits: ["W"], focus: "second" },
				],
			}),
			(prompt, options) => {
				if (options.agentType === "scout") return recon;
				if (options.agentType === "planner" && options.schema?.properties?.unit) {
					return options.label === "draft:W" ? first : missing;
				}
				throw new Error("Synthesize or a later phase started after missing Draft output");
			},
		);
		const result = await script.promise;
		assert.deepEqual(result, { recon: [recon], drafts: [first, missing], plan: null, critics: [] });
		assert.strictEqual(result.recon[0], recon);
		assert.strictEqual(result.drafts[0], first);
		assert.notStrictEqual(result.recon[0], result.drafts[0]);
		assert.deepEqual(script.phases, ["Scout", "Draft"]);
		assert.equal(script.calls.length, 3);
		assert.deepEqual(script.calls.map((call) => call.options.label), ["scout:A1", "draft:W", "draft:I"]);
		assert.deepEqual(script.parallelCalls, [2]);
	}
	assert.equal(new Set(successes).size, successes.length);
});
