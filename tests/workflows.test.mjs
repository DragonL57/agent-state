import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import ts from "typescript";

const ROOT = new URL("..", import.meta.url).pathname;
const MANAGER = new URL("../tools/state.py", import.meta.url).pathname;
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

const read = (path) => readFileSync(join(ROOT, path), "utf8");
const TEST_ENV_ROOT = mkdtempSync(join(tmpdir(), "rig-workflows-env-"));
const TEST_HOME = join(TEST_ENV_ROOT, "home");
const TEST_VIBE_HOME = join(TEST_ENV_ROOT, "vibe");
const TEST_AGENT_VIBE_HOME = join(TEST_ENV_ROOT, "agent-vibe");
mkdirSync(TEST_HOME, { recursive: true });
mkdirSync(TEST_VIBE_HOME, { recursive: true });
mkdirSync(TEST_AGENT_VIBE_HOME, { recursive: true });
process.on("exit", () => rmSync(TEST_ENV_ROOT, { recursive: true, force: true }));
function cleanEnv(overrides = {}) {
	const env = Object.assign({}, process.env, overrides);
	for (const name of ["AGENT_STATE_HOSTS", "AGENT_VIBE_HOME", "VIBE_HOME", "AGENT_CLAUDE_HOME", "AGENT_OMP_HOME", "PI_CODING_AGENT_DIR", "PI_STATE_DIR"]) {
		if (!Object.hasOwn(overrides, name)) delete env[name];
	}
	if (!Object.hasOwn(overrides, "HOME")) env.HOME = TEST_HOME;
	if (!Object.hasOwn(overrides, "VIBE_HOME")) env.VIBE_HOME = TEST_VIBE_HOME;
	if (!Object.hasOwn(overrides, "AGENT_VIBE_HOME")) env.AGENT_VIBE_HOME = TEST_AGENT_VIBE_HOME;
	return env;
}

test("cleanEnv scrubs the selector and defaults the Vibe render home under the temporary root", () => {
	const previousSelector = process.env.AGENT_STATE_HOSTS;
	process.env.AGENT_STATE_HOSTS = "vibe";
	try {
		const env = cleanEnv();
		assert.equal(env.HOME, TEST_HOME);
		assert.equal(env.VIBE_HOME, TEST_VIBE_HOME);
		assert.equal(env.AGENT_VIBE_HOME, TEST_AGENT_VIBE_HOME);
		assert.ok(env.AGENT_VIBE_HOME.startsWith(`${TEST_ENV_ROOT}/`));
		assert.ok(!Object.hasOwn(env, "AGENT_STATE_HOSTS"));
		const override = join(TEST_ENV_ROOT, "override-agent-vibe");
		assert.equal(cleanEnv({ AGENT_VIBE_HOME: override }).AGENT_VIBE_HOME, override);
	} finally {
		if (previousSelector === undefined) delete process.env.AGENT_STATE_HOSTS;
		else process.env.AGENT_STATE_HOSTS = previousSelector;
	}
});

function isLiteralMetaValue(node) {
	if (!node) return false;
	if (ts.isStringLiteral(node) || ts.isNumericLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return true;
	if ([ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword, ts.SyntaxKind.NullKeyword].includes(node.kind)) return true;
	if (ts.isPrefixUnaryExpression(node) && [ts.SyntaxKind.MinusToken, ts.SyntaxKind.PlusToken].includes(node.operator)) {
		return ts.isNumericLiteral(node.operand);
	}
	if (ts.isArrayLiteralExpression(node)) {
		for (const element of node.elements) {
			if (!isLiteralMetaValue(element)) return false;
		}
		return true;
	}
	if (ts.isObjectLiteralExpression(node)) {
		return node.properties.every(
			(property) =>
				ts.isPropertyAssignment(property) &&
				!ts.isComputedPropertyName(property.name) &&
				isLiteralMetaValue(property.initializer),
		);
	}
	return false;
}

function workflowStructureProblems(name, text) {
	const source = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
	const problems = [];
	let metaCount = 0;
	const visit = (node) => {
		if (ts.isImportDeclaration(node) || node.kind === ts.SyntaxKind.ImportEqualsDeclaration) {
			problems.push("static import");
		}
		if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
			problems.push("dynamic import");
		}
		if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression)) {
			const target = node.expression.text;
			if ((target === "Date" && node.name.text === "now") || (target === "Math" && node.name.text === "random")) {
				problems.push("forbidden global");
			}
		}
		if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && ["fetch", "require"].includes(node.expression.text)) {
			problems.push("forbidden global");
		}
		if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === "meta") {
			metaCount += 1;
			const declarationList = node.parent;
			const statement = declarationList.parent;
			if (!(declarationList.flags & ts.NodeFlags.Const)) problems.push("meta must be const");
			if (!ts.isVariableStatement(statement) || !statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)) {
				problems.push("meta must be exported");
			}
			if (!node.initializer || !ts.isObjectLiteralExpression(node.initializer) || !isLiteralMetaValue(node.initializer)) {
				problems.push("meta must be an object literal containing only literals");
			}
		}
		ts.forEachChild(node, visit);
	};
	visit(source);
	if (metaCount !== 1) problems.push(`expected one meta declaration, found ${metaCount}`);
	return problems;
}

function fixture(files) {
	const root = mkdtempSync(join(tmpdir(), "rig-workflows-"));
	for (const [path, text] of Object.entries(files)) {
		const target = join(root, path);
		mkdirSync(join(target, ".."), { recursive: true });
		writeFileSync(target, text);
	}
	// sync resolves the clone root through `git rev-parse --show-toplevel`;
	// includes must be tracked files, so stage the fixture files too.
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
	const source = read(`pi/workflows/${name}`).replace(/^export const meta\b/m, "const meta");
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
		context: "Repository context for the plan.",
		areas: [{ id: "A1", question: "Where does the render live?", paths: ["tools/state.py"] }],
		units: [{ id: "W", files: ["tools/state.py"], waits: [], focus: "runtime" }],
		lenses: ["product"],
		...overrides,
	};
}

function buildArgs(overrides = {}) {
	return {
		task: "TASK-73",
		plan: "# Plan\n\nDo the thing.",
		waves: [
			[
				{
					id: "A",
					files: ["src/a.js"],
					check: "node --test tests/a.test.mjs",
					reviewers: ["spec-reviewer"],
					brief: "Implement unit A.",
				},
			],
		],
		...overrides,
	};
}

const PLAN_SWARM_STUB = (prompt, options) => {
	if (options.agentType === "scout") {
		return { area: "A1", facts: [], risks: [], open: [] };
	}
	if (options.agentType === "planner" && options.schema?.properties?.plan_markdown) {
		return {
			plan_markdown: "# Plan",
			card: { goal: "g", scope: "s", units: ["W"], risks: [] },
			open_decisions: [],
		};
	}
	if (options.agentType === "planner") {
		return { unit: "W", steps: [], files: [], checks: [], risks: [], decisions: [] };
	}
	if (options.agentType === "plan-critic") {
		return { lens: "product", must_fix: [], minor: [] };
	}
	return null;
};

const REVIEW_REPORT = {
	verdict: "clean",
	provisional: false,
	must_fix: [],
	minor: [],
	user_decisions: [],
	good: [],
	coverage: { checked: ["src/a.js"], unverified: [] },
};

const ROLE_FINDING = {
	path: "src/a.js",
	line: 12,
	check: "node --test tests/a.test.mjs",
	defect: "The example check is not covered.",
	evidence: "The check output shows the failure.",
	fix: "Add the missing regression check.",
	role: "S1",
};

const CONSOLIDATED = {
	duplicates_removed: 0,
	conflicts: [],
	must_fix: [],
	minor: [],
	user_decisions: [],
	coverage: { files: ["src/a.js"], uncovered: [] },
};

function buildStub({
	checkExit = 0,
	checkResult = undefined,
	implement = undefined,
	review = REVIEW_REPORT,
	reviews = null,
	consolidated = CONSOLIDATED,
} = {}) {
	return (prompt, options) => {
		if (options.agentType === "implementer") {
			if (implement !== undefined) {
				return typeof implement === "function" ? implement(prompt, options) : implement;
			}
			return {
				unit: "A",
				summary: "done",
				files_changed: ["src/a.js"],
				first_failing_test: { command: "node --test", output: "fail" },
				check: {
					command: "node --test",
					exit: checkExit,
					result: checkResult === undefined ? (checkExit === 0 ? "ok" : "failed") : checkResult,
				},
				criteria_met: [],
				risks: [],
			};
		}
		if (options.agentType === "review-coordinator") {
			return typeof consolidated === "function"
				? consolidated(prompt, options)
				: consolidated;
		}
		if (reviews !== null) {
			return typeof reviews === "function" ? reviews(prompt, options) : reviews;
		}
		if (options.agentType.endsWith("-reviewer")) return review;
		return null;
	};
}

function coordinatorSerializedReport(prompt, role) {
	const prefix = `Report from ${role}:\n`;
	const start = prompt.indexOf(prefix);
	assert.notEqual(start, -1, `missing report block for ${role}`);
	const end = prompt.indexOf("\n\n", start);
	return prompt.substring(start + prefix.length, end === -1 ? prompt.length : end);
}

test("subagents.json enables workflows with the skill exposure", () => {
	const subagents = JSON.parse(read("pi/subagents.json"));
	assert.equal(subagents.workflowsEnabled, true);
	assert.equal(subagents.workflowToolExposure, "skill");
	assert.equal(subagents.maxConcurrent, 8);
	assert.equal(subagents.defaultMaxTurns, 40);
});

test("the saved workflows have structural literal meta and no imports or forbidden globals", () => {
	for (const name of ["plan-swarm.js", "build-review.js"]) {
		const problems = workflowStructureProblems(name, read(`pi/workflows/${name}`));
		assert.deepEqual(problems, [], `${name}: ${problems.join(", ")}`);
	}
	const formatted = 'export\nconst meta={name:"demo",phases:[{title:"One",detail:"literal"}],enabled:true}';
	assert.deepEqual(workflowStructureProblems("formatted.js", formatted), []);
	for (const [label, text] of [
		["static import", 'import value from "x";\nexport const meta = {};'],
		["dynamic import", 'export const meta = {}; async function f() { return import("x"); }'],
		["non-literal meta", "export const meta = { name: value };"],
		["mutable meta", "export let meta = { name: 'demo' };"],
	]) {
		assert.ok(workflowStructureProblems(`${label}.js`, text).length > 0, label);
	}
});

test("state.py expands includes and renders pi/workflows into the home", () => {
	const root = fixture({
		"tools/state.py": read("tools/state.py"),
		"pi/AGENTS.md": "# Contract\n\n{{include: .rig/rules.md}}\n\nHome: {{AGENT_STATE}}/x\n",
		"pi/agents/worker.md": "---\ndescription: worker\n---\n\n{{include: .rig/rules.md}}\n",
		"pi/workflows/demo.js": "export const meta = { name: 'demo', description: 'demo' }\n// {{AGENT_STATE}}\n",
		".rig/rules.md": "Rule: read the brief first.\n",
	});
	const home = mkdtempSync(join(tmpdir(), "rig-workflows-home-"));
	try {
		const result = sync(root, home);
		assert.equal(result.status, 0, result.stderr);
		const contract = readFileSync(join(home, "AGENTS.md"), "utf8");
		assert.ok(contract.includes("Rule: read the brief first."), "contract did not expand the include");
		assert.ok(!contract.includes("{{include"), "contract left an include unexpanded");
		assert.ok(contract.includes(`${root}/x`), "contract did not rewrite AGENT_STATE");
		const card = readFileSync(join(home, "agents", "worker.md"), "utf8");
		assert.ok(card.includes("Rule: read the brief first."), "agent card did not expand the include");
		const workflow = join(home, "workflows", "demo.js");
		assert.ok(existsSync(workflow), "pi/workflows was not rendered into the home");
		assert.ok(readFileSync(workflow, "utf8").includes(`${root}`), "workflow did not rewrite AGENT_STATE");
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(home, { recursive: true, force: true });
	}
});

test("include expansion refuses traversal, .git, host-only, untracked, absolute, missing files, symlinks, and cycles", () => {
	for (const [label, include, pattern] of [
		["traversal", "{{include: ../outside.md}}", /clone-relative path without '\.\.'/],
		["traversal inside clone", "{{include: .rig/../.rig/rules.md}}", /clone-relative path without '\.\.'/],
		["dot git", "{{include: .git/config}}", /\.git/],
		["absolute", "{{include: /etc/hostname}}", /absolute/],
		["missing", "{{include: .rig/nope.md}}", /missing/],
		["cycle", "{{include: .rig/a.md}}", /cycle/],
	]) {
		const files = {
			"tools/state.py": read("tools/state.py"),
			"pi/AGENTS.md": `# Contract\n\n${include}\n`,
			"pi/agents/worker.md": "worker\n",
			"pi/workflows/demo.js": "export const meta = { name: 'demo', description: 'd' }\n",
			".rig/rules.md": "Rule\n",
			".rig/a.md": "A\n{{include: .rig/b.md}}\n",
			".rig/b.md": "B\n{{include: .rig/a.md}}\n",
		};
		const root = fixture(files);
		const home = mkdtempSync(join(tmpdir(), "rig-workflows-home-"));
		try {
			const result = sync(root, home);
			assert.notEqual(result.status, 0, `${label} include was accepted`);
			assert.match(result.stderr, pattern, `${label} include gave the wrong error: ${result.stderr}`);
			assert.ok(!existsSync(join(home, "AGENTS.md")), `${label} include wrote a contract`);
		} finally {
			rmSync(root, { recursive: true, force: true });
			rmSync(home, { recursive: true, force: true });
		}
	}
	for (const [label, target, include, pattern] of [
		["untracked env", ".env", "{{include: .env}}", /host-only/],
		["untracked regular", ".rig/untracked.md", "{{include: .rig/untracked.md}}", /not tracked/],
	]) {
		const root = fixture({
			"tools/state.py": read("tools/state.py"),
			"pi/AGENTS.md": `# Contract\n\n${include}\n`,
			"pi/agents/worker.md": "worker\n",
			"pi/workflows/demo.js": "export const meta = { name: 'demo', description: 'd' }\n",
		});
		const home = mkdtempSync(join(tmpdir(), "rig-workflows-home-"));
		try {
			mkdirSync(join(root, target, ".."), { recursive: true });
			writeFileSync(join(root, target), "SECRET=1\n");
			const result = sync(root, home);
			assert.notEqual(result.status, 0, `${label} include was accepted`);
			assert.match(result.stderr, pattern, `${label} include gave the wrong error: ${result.stderr}`);
			assert.ok(!existsSync(join(home, "AGENTS.md")), `${label} include wrote a contract`);
		} finally {
			rmSync(root, { recursive: true, force: true });
			rmSync(home, { recursive: true, force: true });
		}
	}
	const outside = mkdtempSync(join(tmpdir(), "rig-include-outside-"));
	const outsideFile = join(outside, "rules.md");
	writeFileSync(outsideFile, "Outside rules.\n");
	const root = fixture({
		"tools/state.py": read("tools/state.py"),
		"pi/AGENTS.md": "# Contract\n\n{{include: .rig/link.md}}\n",
		"pi/agents/worker.md": "worker\n",
		"pi/workflows/demo.js": "export const meta = { name: 'demo', description: 'd' }\n",
	});
	const home = mkdtempSync(join(tmpdir(), "rig-workflows-home-"));
	try {
		mkdirSync(join(root, ".rig"), { recursive: true });
		symlinkSync(outsideFile, join(root, ".rig", "link.md"));
		const result = sync(root, home);
		assert.notEqual(result.status, 0, "symlink include was accepted");
		assert.match(result.stderr, /symlink/);
		assert.ok(!existsSync(join(home, "AGENTS.md")), "symlink include wrote a contract");
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(home, { recursive: true, force: true });
		rmSync(outside, { recursive: true, force: true });
	}
});

test("include expansion resolves nested includes and AGENT_STATE in agent cards and workflows", () => {
	const root = fixture({
		"tools/state.py": read("tools/state.py"),
		"pi/AGENTS.md": "# Contract\n",
		"pi/agents/worker.md": "---\ndescription: worker\n---\n\n{{include: .rig/outer.md}}\n",
		"pi/workflows/demo.js": "export const meta = { name: 'demo', description: 'demo' }\n// {{include: .rig/outer.md}}\n// root={{AGENT_STATE}}\n",
		".rig/outer.md": "Outer anchor {{AGENT_STATE}}/anchor\n\n{{include: .rig/inner.md}}\n",
		".rig/inner.md": "Inner leaf {{AGENT_STATE}}/leaf\n",
	});
	const home = mkdtempSync(join(tmpdir(), "rig-workflows-home-"));
	try {
		const result = sync(root, home);
		assert.equal(result.status, 0, result.stderr);
		const card = readFileSync(join(home, "agents", "worker.md"), "utf8");
		const workflow = readFileSync(join(home, "workflows", "demo.js"), "utf8");
		for (const [label, text] of [["agent card", card], ["workflow", workflow]]) {
			assert.ok(text.includes("Outer anchor " + root + "/anchor"), `${label} did not rewrite outer AGENT_STATE`);
			assert.ok(text.includes("Inner leaf " + root + "/leaf"), `${label} did not expand nested include and rewrite its token`);
			assert.ok(!text.includes("{{include"), `${label} left an include token`);
			assert.ok(!text.includes("{{AGENT_STATE}}"), `${label} left an AGENT_STATE token`);
		}
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(home, { recursive: true, force: true });
	}
});

test("plan-swarm rejects malformed args before spawning any child", async () => {
	const cases = [
		["null args", null, /args/],
		["array args", [], /args/],
		["top-level unknown field", planArgs({ surprise: true }), /args\.surprise.*unknown field/],
		["top-level turns", planArgs({ turns: 4 }), /args\.turns.*unknown field/],
		["task type", planArgs({ task: 73 }), /args\.task/],
		["task malformed", planArgs({ task: "73" }), /args\.task/],
		["context type", planArgs({ context: ["x"] }), /args\.context/],
		["context oversized", planArgs({ context: "x".repeat(8001) }), /args\.context.*8000/],
		["areas type", planArgs({ areas: {} }), /args\.areas/],
		[
			"areas oversized",
			planArgs({
				areas: Array.from({ length: 5 }, (_, i) => ({ id: `A${i}`, question: "q", paths: [] })),
			}),
			/args\.areas.*between 0 and 4/,
		],
		["area id type", planArgs({ areas: [{ id: 1, question: "q", paths: [] }] }), /args\.areas\[0\]\.id/],
		["area question type", planArgs({ areas: [{ id: "A1", question: 1, paths: [] }] }), /areas\[0\]\.question/],
		[
			"area unknown field",
			planArgs({ areas: [{ id: "A1", question: "q", paths: [], surprise: true }] }),
			/args\.areas\[0\]\.surprise.*unknown field/,
		],
		[
			"area absolute path",
			planArgs({ areas: [{ id: "A1", question: "q", paths: ["/etc/passwd"] }] }),
			/areas\[0\]\.paths\[0\].*leading/,
		],
		[
			"area traversal path",
			planArgs({ areas: [{ id: "A1", question: "q", paths: ["a/../b"] }] }),
			/areas\[0\]\.paths\[0\].*\.\./,
		],
		["units type", planArgs({ units: "none" }), /args\.units/],
		[
			"unit unknown field",
			planArgs({ units: [{ id: "W", files: ["a"], waits: [], focus: "f", surprise: true }] }),
			/args\.units\[0\]\.surprise.*unknown field/,
		],
		[
			"unit turns",
			planArgs({ units: [{ id: "W", files: ["a"], waits: [], focus: "f", turns: 4 }] }),
			/args\.units\[0\]\.turns.*unknown field/,
		],
		[
			"unit files absolute",
			planArgs({ units: [{ id: "W", files: ["/tmp/a"], waits: [], focus: "f" }] }),
			/units\[0\]\.files\[0\]/,
		],
		[
			"unit files traversal",
			planArgs({ units: [{ id: "W", files: ["../a"], waits: [], focus: "f" }] }),
			/units\[0\]\.files\[0\]/,
		],
		["lenses type", planArgs({ lenses: "product" }), /args\.lenses/],
		[
			"lenses oversized",
			planArgs({ lenses: ["a", "b", "c", "d", "e"] }),
			/args\.lenses.*between 0 and 4/,
		],
		["lens malformed", planArgs({ lenses: ["../x"] }), /args\.lenses\[0\]/],
		[
			"area id malformed",
			planArgs({ areas: [{ id: "../A1", question: "q", paths: [] }] }),
			/args\.areas\[0\]\.id/,
		],
		[
			"duplicate area id",
			planArgs({
				areas: [
					{ id: "A1", question: "q", paths: [] },
					{ id: "A1", question: "q2", paths: [] },
				],
			}),
			/args\.areas\[1\]\.id.*duplicates/,
		],
		[
			"unit id malformed",
			planArgs({ units: [{ id: "../W", files: ["a"], waits: [], focus: "f" }] }),
			/args\.units\[0\]\.id/,
		],
		[
			"duplicate unit id",
			planArgs({
				units: [
					{ id: "W", files: ["a"], waits: [], focus: "f" },
					{ id: "W", files: ["b"], waits: [], focus: "g" },
				],
			}),
			/args\.units\[1\]\.id.*duplicates/,
		],
		[
			"unit files empty",
			planArgs({ units: [{ id: "W", files: [], waits: [], focus: "f" }] }),
			/args\.units\[0\]\.files.*between 1 and 64/,
		],
		[
			"unit wait unknown unit",
			planArgs({ units: [{ id: "W", files: ["a"], waits: ["NOPE"], focus: "f" }] }),
			/args\.units\[0\]\.waits\[0\].*names no unit/,
		],
		[
			"unit wait malformed id",
			planArgs({ units: [{ id: "W", files: ["a"], waits: ["../bad"], focus: "f" }] }),
			/args\.units\[0\]\.waits\[0\]/,
		],
		[
			"unit waits oversized",
			planArgs({
				units: [
					{
						id: "W",
						files: ["a"],
						waits: Array.from({ length: 17 }, (_, i) => `U${i}`),
						focus: "f",
					},
				],
			}),
			/args\.units\[0\]\.waits.*between 0 and 16/,
		],
		["context whitespace", planArgs({ context: "   " }), /args\.context.*non-empty/],
		[
			"area question whitespace",
			planArgs({ areas: [{ id: "A1", question: "   ", paths: [] }] }),
			/args\.areas\[0\]\.question.*non-empty/,
		],
		[
			"unit focus whitespace",
			planArgs({ units: [{ id: "W", files: ["a"], waits: [], focus: "   " }] }),
			/args\.units\[0\]\.focus.*non-empty/,
		],
		[
			"path NUL",
			planArgs({ areas: [{ id: "A1", question: "q", paths: ["a\0b"] }] }),
			/args\.areas\[0\]\.paths\[0\].*NUL/,
		],
		[
			"path backslash",
			planArgs({ areas: [{ id: "A1", question: "q", paths: ["a\\b"] }] }),
			/args\.areas\[0\]\.paths\[0\].*separators/,
		],
		[
			"path drive letter",
			planArgs({ areas: [{ id: "A1", question: "q", paths: ["C:\\x"] }] }),
			/args\.areas\[0\]\.paths\[0\].*absolute/,
		],
	];
	for (const [label, args, pattern] of cases) {
		const script = loadScript("plan-swarm.js", args, PLAN_SWARM_STUB);
		await assert.rejects(script.promise, pattern, label);
		assert.equal(script.calls.length, 0, `${label} spawned a child`);
		assert.equal(script.parallelCalls.length, 0, `${label} ran parallel`);
	}
});

test("build-review rejects malformed args before spawning any child", async () => {
	const unit = buildArgs().waves[0][0];
	const withUnit = (fields) => ({ waves: [[{ ...unit, ...fields }]] });
	const cases = [
		["null args", null, /args/],
		["array args", [], /args/],
		["top-level unknown field", buildArgs({ surprise: true }), /args\.surprise.*unknown field/],
		["top-level turns", buildArgs({ turns: 4 }), /args\.turns.*unknown field/],
		["task type", buildArgs({ task: 73 }), /args\.task/],
		["task malformed", buildArgs({ task: "73" }), /args\.task/],
		["plan type", buildArgs({ plan: null }), /args\.plan/],
		["plan oversized", buildArgs({ plan: "x".repeat(100001) }), /args\.plan.*100000/],
		["waves type", buildArgs({ waves: {} }), /args\.waves/],
		[
			"waves oversized",
			buildArgs({ waves: Array.from({ length: 9 }, () => []) }),
			/args\.waves.*between 0 and 8/,
		],
		["wave type", buildArgs({ waves: ["A"] }), /args\.waves\[0\]/],
		[
			"wave units oversized",
			buildArgs({
				waves: [Array.from({ length: 9 }, (_, i) => ({ ...unit, id: `U${i}` }))],
			}),
			/args\.waves\[0\].*between 0 and 8/,
		],
		["unit id type", buildArgs(withUnit({ id: 7 })), /waves\[0\]\[0\]\.id/],
		[
			"unit unknown field",
			buildArgs(withUnit({ surprise: true })),
			/args\.waves\[0\]\[0\]\.surprise.*unknown field/,
		],
		[
			"unit turns",
			buildArgs(withUnit({ turns: 4 })),
			/args\.waves\[0\]\[0\]\.turns.*unknown field/,
		],
		[
			"duplicate unit id",
			buildArgs({ waves: [[unit, { ...unit }]] }),
			/waves\[0\]\[1\]\.id.*duplicates/,
		],
		["files type", buildArgs(withUnit({ files: "src/a.js" })), /waves\[0\]\[0\]\.files/],
		["files empty", buildArgs(withUnit({ files: [] })), /waves\[0\]\[0\]\.files.*between 1 and 64/],
		[
			"files oversized",
			buildArgs(withUnit({ files: Array.from({ length: 65 }, (_, i) => `src/f${i}.js`) })),
			/waves\[0\]\[0\]\.files.*between 1 and 64/,
		],
		["files absolute", buildArgs(withUnit({ files: ["/etc/passwd"] })), /waves\[0\]\[0\]\.files\[0\]/],
		["files traversal", buildArgs(withUnit({ files: ["../a.js"] })), /waves\[0\]\[0\]\.files\[0\]/],
		["files backslash", buildArgs(withUnit({ files: ["a\\b.js"] })), /waves\[0\]\[0\]\.files\[0\].*separators/],
		["files drive letter", buildArgs(withUnit({ files: ["C:\\x.js"] })), /waves\[0\]\[0\]\.files\[0\].*absolute/],
		["files NUL", buildArgs(withUnit({ files: ["a\0b.js"] })), /waves\[0\]\[0\]\.files\[0\].*NUL/],
		[
			"files path oversized",
			buildArgs(withUnit({ files: ["a".repeat(501)] })),
			/waves\[0\]\[0\]\.files\[0\].*500/,
		],
		["check type", buildArgs(withUnit({ check: 1 })), /waves\[0\]\[0\]\.check/],
		["check oversized", buildArgs(withUnit({ check: "x".repeat(2001) })), /waves\[0\]\[0\]\.check.*2000/],
		["brief oversized", buildArgs(withUnit({ brief: "x".repeat(8001) })), /waves\[0\]\[0\]\.brief.*8000/],
		[
			"reviewers type",
			buildArgs(withUnit({ reviewers: "spec-reviewer" })),
			/waves\[0\]\[0\]\.reviewers/,
		],
		[
			"reviewers empty",
			buildArgs(withUnit({ reviewers: [] })),
			/waves\[0\]\[0\]\.reviewers.*between 1 and 8/,
		],
		[
			"reviewers unknown role",
			buildArgs(withUnit({ reviewers: ["fallback-runner"] })),
			/waves\[0\]\[0\]\.reviewers\[0\].*must be one of/,
		],
		[
			"reviewers wrong type",
			buildArgs(withUnit({ reviewers: [3] })),
			/waves\[0\]\[0\]\.reviewers\[0\]/,
		],
		[
			"reviewers duplicate",
			buildArgs(withUnit({ reviewers: ["spec-reviewer", "spec-reviewer"] })),
			/waves\[0\]\[0\]\.reviewers\[1\]/,
		],
		[
			"reviewers oversized",
			buildArgs(
				withUnit({
					reviewers: [
						"implementer",
						"spec-reviewer",
						"taste-reviewer",
						"test-reviewer",
						"docs-reviewer",
						"uiux-reviewer",
						"security-reviewer",
						"performance-reviewer",
						"spec-reviewer",
					],
				}),
			),
			/waves\[0\]\[0\]\.reviewers.*between 1 and 8/,
		],
	];
	for (const [label, args, pattern] of cases) {
		const script = loadScript("build-review.js", args, buildStub());
		await assert.rejects(script.promise, pattern, label);
		assert.equal(script.calls.length, 0, `${label} spawned a child`);
		assert.equal(script.parallelCalls.length, 0, `${label} ran parallel`);
	}
});

test("plan-swarm runs one-item lists directly, wires exact schemas and prompts, and adds no approval fields", async () => {
	const args = planArgs();
	const single = loadScript("plan-swarm.js", args, PLAN_SWARM_STUB);
	const singleResult = await single.promise;
	assert.deepEqual(single.parallelCalls, [], "a one-item list must not call parallel");
	assert.equal(single.calls.length, 4, "one scout, one draft, one synthesize, one critic");
	assert.deepEqual(single.phases, ["Scout", "Draft", "Synthesize", "Critique"]);
	assert.equal(single.calls[0].options.agentType, "scout");
	assert.equal(single.calls[1].options.agentType, "planner");
	assert.equal(single.calls[2].options.label, "synthesize");
	assert.equal(single.calls[3].options.agentType, "plan-critic");

	const [scoutCall, draftCall, synthCall, criticCall] = single.calls;
	const keys = (object) => Object.keys(object).sort();

	assert.deepEqual(keys(scoutCall.options.schema.properties), ["area", "facts", "open", "risks"]);
	assert.deepEqual(scoutCall.options.schema.required, ["area", "facts", "risks", "open"]);
	assert.deepEqual(scoutCall.options.schema.properties.facts.items.required, ["ref", "fact"]);
	assert.deepEqual(keys(scoutCall.options.schema.properties.facts.items.properties), ["fact", "ref"]);

	assert.deepEqual(keys(draftCall.options.schema.properties), ["checks", "decisions", "files", "risks", "steps", "unit"]);
	assert.deepEqual(draftCall.options.schema.required, ["unit", "steps", "files", "checks", "risks", "decisions"]);

	assert.deepEqual(keys(synthCall.options.schema.properties), ["card", "open_decisions", "plan_markdown"]);
	assert.deepEqual(synthCall.options.schema.required, ["plan_markdown", "card", "open_decisions"]);

	assert.deepEqual(keys(criticCall.options.schema.properties), ["lens", "minor", "must_fix"]);
	assert.deepEqual(criticCall.options.schema.required, ["lens", "must_fix", "minor"]);
	assert.equal(criticCall.options.schema.properties.must_fix.maxItems, 5);
	assert.deepEqual(criticCall.options.schema.properties.must_fix.items.required, ["claim", "evidence", "fix"]);
	assert.deepEqual(keys(criticCall.options.schema.properties.must_fix.items.properties), ["claim", "evidence", "fix"]);

	const propertyNames = (value, found = []) => {
		if (Array.isArray(value)) {
			for (const item of value) propertyNames(item, found);
		} else if (value && typeof value === "object") {
			if (value.properties && typeof value.properties === "object") {
				for (const key of Object.keys(value.properties)) found.push(key);
			}
			for (const inner of Object.values(value)) propertyNames(inner, found);
		}
		return found;
	};
	for (const call of single.calls) {
		const names = propertyNames(call.options.schema);
		assert.ok(
			!names.some((name) => /verdict|approved/i.test(name)),
			`schema exposes an approval field: ${names.join(",")}`,
		);
	}

	const expected = {
		recon: [{ area: "A1", facts: [], risks: [], open: [] }],
		drafts: [{ unit: "W", steps: [], files: [], checks: [], risks: [], decisions: [] }],
		plan: {
			plan_markdown: "# Plan",
			card: { goal: "g", scope: "s", units: ["W"], risks: [] },
			open_decisions: [],
		},
		critics: [{ lens: "product", must_fix: [], minor: [] }],
	};
	assert.deepEqual(singleResult, expected);
	assert.deepEqual(Object.keys(singleResult).sort(), ["critics", "drafts", "plan", "recon"]);

	assert.ok(scoutCall.prompt.includes(args.areas[0].question));
	assert.ok(scoutCall.prompt.includes("tools/state.py"));
	assert.ok(draftCall.prompt.includes("tools/state.py"));
	assert.ok(draftCall.prompt.includes("Waits: none"));
	assert.ok(draftCall.prompt.includes("runtime"));
	assert.ok(draftCall.prompt.includes("unit, steps, files, checks, risks, and decisions"));
	assert.ok(synthCall.prompt.includes(args.context));
	assert.ok(synthCall.prompt.includes(JSON.stringify(singleResult.recon)));
	assert.ok(synthCall.prompt.includes(JSON.stringify(singleResult.drafts)));
	assert.ok(criticCall.prompt.includes(expected.plan.plan_markdown));
	assert.ok(criticCall.prompt.includes("product"));
	assert.ok(criticCall.prompt.includes(`Repository context:\n${args.context}`));

	const multiArgs = planArgs({
		areas: [
			{ id: "A1", question: "q1", paths: ["a"] },
			{ id: "A2", question: "q2", paths: ["b"] },
		],
		units: [
			{ id: "W", files: ["a"], waits: [], focus: "w" },
			{ id: "I", files: ["b"], waits: ["W"], focus: "i" },
		],
		lenses: ["product", "testing"],
	});
	const multi = loadScript("plan-swarm.js", multiArgs, PLAN_SWARM_STUB);
	await multi.promise;
	assert.deepEqual(multi.parallelCalls, [2, 2, 2], "each multi-item list runs one parallel call");
	assert.equal(multi.calls.length, 7);
	const draftI = multi.calls.find((call) => call.options.label === "draft:I");
	assert.ok(draftI);
	assert.ok(draftI.prompt.includes("Files: b"));
	assert.ok(draftI.prompt.includes("Waits: W"));
	assert.ok(draftI.prompt.includes("Focus:\ni"));

	const empty = loadScript(
		"plan-swarm.js",
		planArgs({ areas: [], units: [], lenses: [] }),
		PLAN_SWARM_STUB,
	);
	const emptyResult = await empty.promise;
	assert.deepEqual(empty.parallelCalls, []);
	assert.equal(empty.calls.length, 1, "only the synthesize call runs");
	assert.deepEqual(emptyResult.recon, []);
	assert.deepEqual(emptyResult.drafts, []);
	assert.deepEqual(emptyResult.critics, []);
});

test("plan-swarm schemas have semantic shapes and reject targeted mutations", async () => {
	const script = loadScript("plan-swarm.js", planArgs(), PLAN_SWARM_STUB);
	await script.promise;
	const [scoutCall, draftCall, synthCall, criticCall] = script.calls;
	const schemas = {
		recon: scoutCall.options.schema,
		draft: draftCall.options.schema,
		plan: synthCall.options.schema,
		critique: criticCall.options.schema,
	};
	const assertSemantics = (value) => {
		const { recon, draft, plan, critique } = value;
		const objectSchema = (schema, path) => assert.equal(schema?.type, "object", `${path}.type`);
		const stringSchema = (schema, path) => assert.equal(schema?.type, "string", `${path}.type`);
		const arraySchema = (schema, path, itemType) => {
			assert.equal(schema?.type, "array", `${path}.type`);
			assert.equal(schema?.items?.type, itemType, `${path}.items.type`);
		};
		for (const [schema, path] of [
			[recon, "recon"],
			[draft, "draft"],
			[plan, "plan"],
			[critique, "critique"],
		]) {
			objectSchema(schema, path);
		}

		stringSchema(recon.properties.area, "recon.area");
		arraySchema(recon.properties.facts, "recon.facts", "object");
		objectSchema(recon.properties.facts.items, "recon.facts.items");
		stringSchema(recon.properties.facts.items.properties.ref, "recon.facts.items.ref");
		stringSchema(recon.properties.facts.items.properties.fact, "recon.facts.items.fact");
		assert.deepEqual(recon.properties.facts.items.required, ["ref", "fact"], "recon.facts.items.required");
		arraySchema(recon.properties.risks, "recon.risks", "string");
		arraySchema(recon.properties.open, "recon.open", "string");

		stringSchema(draft.properties.unit, "draft.unit");
		for (const key of ["steps", "files", "checks", "risks", "decisions"]) {
			arraySchema(draft.properties[key], `draft.${key}`, "string");
		}

		stringSchema(plan.properties.plan_markdown, "plan.plan_markdown");
		const card = plan.properties.card;
		objectSchema(card, "plan.card");
		stringSchema(card.properties.goal, "plan.card.goal");
		stringSchema(card.properties.scope, "plan.card.scope");
		arraySchema(card.properties.units, "plan.card.units", "string");
		arraySchema(card.properties.risks, "plan.card.risks", "string");
		assert.deepEqual(card.required, ["goal", "scope", "units", "risks"], "plan.card.required");
		arraySchema(plan.properties.open_decisions, "plan.open_decisions", "string");

		stringSchema(critique.properties.lens, "critique.lens");
		arraySchema(critique.properties.must_fix, "critique.must_fix", "object");
		const criticItem = critique.properties.must_fix.items;
		objectSchema(criticItem, "critique.must_fix.items");
		for (const key of ["claim", "evidence", "fix"]) {
			stringSchema(criticItem.properties[key], `critique.must_fix.items.${key}`);
		}
		assert.deepEqual(criticItem.required, ["claim", "evidence", "fix"], "critique.must_fix.items.required");
		arraySchema(critique.properties.minor, "critique.minor", "string");
	};
	assertSemantics(schemas);

	const clone = () => JSON.parse(JSON.stringify(schemas));
	const mutatedRecon = clone();
	mutatedRecon.recon.type = "string";
	assert.throws(() => assertSemantics(mutatedRecon), /recon\.type/);
	const mutatedCard = clone();
	mutatedCard.plan.properties.card.required = [];
	assert.throws(() => assertSemantics(mutatedCard), /plan\.card\.required/);
});

test("plan-swarm skips Critique and returns plan null when synthesis returns null or undefined", async () => {
	for (const missing of [null, undefined]) {
		const recon = { area: "A1", facts: [], risks: [], open: [] };
		const draft = { unit: "W", steps: [], files: [], checks: [], risks: [], decisions: [] };
		const stub = (prompt, options) => {
			if (options.agentType === "scout") return recon;
			if (options.agentType === "planner" && options.schema?.properties?.plan_markdown) return missing;
			if (options.agentType === "planner") return draft;
			throw new Error(`critic should not start when synthesis returned ${String(missing)}`);
		};
		const script = loadScript(
			"plan-swarm.js",
			planArgs({ lenses: ["product", "testing"] }),
			stub,
		);
		const result = await script.promise;
		assert.deepEqual(result, { recon: [recon], drafts: [draft], plan: null, critics: [] });
		assert.strictEqual(result.recon[0], recon);
		assert.strictEqual(result.drafts[0], draft);
		assert.deepEqual(script.phases, ["Scout", "Draft", "Synthesize"]);
		assert.equal(script.calls.length, 3, "only scout, draft, and synthesize ran");
		assert.equal(
			script.calls.filter((call) => call.options.agentType === "plan-critic").length,
			0,
		);
	}
});

test("plan-swarm accepts every boundary maximum", async () => {
	const longText = "x".repeat(8000);
	const longPath = "a".repeat(500);
	const args = planArgs({
		context: longText,
		areas: Array.from({ length: 4 }, (_, i) => ({
			id: `A${i}`,
			question: longText,
			paths: [longPath],
		})),
		units: Array.from({ length: 8 }, (_, i) => ({
			id: `U${i}`,
			files: [longPath],
			waits: i === 0 ? [] : ["U0"],
			focus: longText,
		})),
		lenses: ["product", "testing", "docs", "security"],
	});
	const script = loadScript("plan-swarm.js", args, PLAN_SWARM_STUB);
	const result = await script.promise;
	assert.equal(result.recon.length, 4);
	assert.equal(result.drafts.length, 8);
	assert.equal(result.critics.length, 4);
	assert.equal(script.calls.length, 4 + 8 + 1 + 4);
	assert.deepEqual(script.parallelCalls, [4, 8, 4]);
});

test("build-review implements, reviews, and consolidates with the bounded list shapes", async () => {
	const single = loadScript("build-review.js", buildArgs(), buildStub());
	const singleResult = await single.promise;
	assert.deepEqual(single.parallelCalls, [], "a single unit with one reviewer must not call parallel");
	assert.deepEqual(singleResult.units.map((entry) => entry.id), ["A"]);
	assert.equal(singleResult.units[0].ok, true);
	assert.equal(singleResult.units[0].reviews.length, 1);
	assert.equal(singleResult.units[0].consolidated, null, "one report needs no coordinator");
	assert.equal(singleResult.units[0].error, "");
	assert.deepEqual(
		single.calls.map((call) => call.options.agentType),
		["implementer", "spec-reviewer"],
	);
	assert.deepEqual(single.phases, ["Implement", "Review"]);

	const multiUnit = buildArgs({
		waves: [
			[
				buildArgs().waves[0][0],
				{ ...buildArgs().waves[0][0], id: "B", files: ["src/b.js"] },
			],
		],
	});
	const pair = loadScript("build-review.js", multiUnit, buildStub());
	const pairResult = await pair.promise;
	assert.deepEqual(pair.parallelCalls, [2], "a two-unit wave runs one parallel call");
	assert.deepEqual(pairResult.units.map((entry) => entry.id), ["A", "B"]);
	assert.deepEqual(pair.phases, ["Implement", "Review", "Implement", "Review"]);

	const twoReports = buildArgs({
		waves: [
			[
				{
					...buildArgs().waves[0][0],
					reviewers: ["spec-reviewer", "test-reviewer"],
				},
			],
		],
	});
	const consolidated = loadScript("build-review.js", twoReports, buildStub());
	const consolidatedResult = await consolidated.promise;
	assert.deepEqual(consolidated.parallelCalls, [2], "two reviewers run one parallel call");
	const coordinatorCall = consolidated.calls.find(
		(call) => call.options.agentType === "review-coordinator",
	);
	assert.ok(coordinatorCall, "two reports did not invoke the review coordinator");
	assert.equal(
		coordinatorCall.options.schema.properties.verdict,
		undefined,
		"the coordinator schema must have no verdict field",
	);
	assert.equal(coordinatorCall.options.schema.additionalProperties, false);
	assert.deepEqual(consolidatedResult.units[0].consolidated, CONSOLIDATED);
	assert.equal(consolidatedResult.units[0].reviews.length, 2);
	assert.deepEqual(consolidated.phases, ["Implement", "Review", "Consolidate"]);

	const emptyWave = loadScript("build-review.js", buildArgs({ waves: [[]] }), buildStub());
	const emptyWaveResult = await emptyWave.promise;
	assert.deepEqual(emptyWaveResult.units, []);
	assert.equal(emptyWave.calls.length, 0, "an empty wave spawns nothing");
	assert.deepEqual(emptyWave.parallelCalls, []);

	const noWaves = loadScript("build-review.js", buildArgs({ waves: [] }), buildStub());
	assert.deepEqual((await noWaves.promise).units, []);
	assert.equal(noWaves.calls.length, 0);
});

test("build-review emits the exact unit brief at the mocked implementer boundary", async () => {
	const marker = "Security sketch: trust boundary";
	const unit = { ...buildArgs().waves[0][0], brief: marker };
	const script = loadScript(
		"build-review.js",
		buildArgs({ waves: [[unit]] }),
		buildStub(),
	);
	await script.promise;
	const implementerCall = script.calls.find((call) => call.options.agentType === "implementer");
	assert.ok(implementerCall, "build-review did not call the mocked implementer");
	assert.ok(
		implementerCall.prompt.includes(`Brief:\n${marker}`),
		"mocked implementer prompt does not contain Brief:\\n plus the exact unit brief marker",
	);
});

test("build-review runs waves sequentially and gates wave 2 behind wave 1 review completion", async () => {
	const unitA = { ...buildArgs().waves[0][0], id: "A", files: ["src/a.js"] };
	const unitB = { ...buildArgs().waves[0][0], id: "B", files: ["src/b.js"] };
	const events = [];
	let releaseReview;
	const reviewPending = new Promise((resolve) => {
		releaseReview = resolve;
	});
	const stub = async (prompt, options) => {
		if (options.agentType === "implementer") {
			events.push(`implement:${options.label.includes("A") ? "A" : "B"}`);
			return {
				unit: "A",
				summary: "done",
				files_changed: ["src/a.js"],
				first_failing_test: { command: "node --test", output: "fail" },
				check: { command: "node --test", exit: 0, result: "ok" },
				criteria_met: [],
				risks: [],
			};
		}
		if (options.agentType.endsWith("-reviewer")) {
			events.push("review:start");
			await reviewPending;
			events.push("review:end");
			return REVIEW_REPORT;
		}
		return null;
	};
	const script = loadScript("build-review.js", buildArgs({ waves: [[unitA], [unitB]] }), stub);
	// Give the event loop a chance to run wave 1; wave 2 must not begin while review is pending.
	for (let i = 0; i < 5; i += 1) await Promise.resolve();
	assert.deepEqual(events, ["implement:A", "review:start"], "wave 2 started before wave 1 review returned");
	releaseReview();
	const result = await script.promise;
	assert.deepEqual(result.units.map((entry) => entry.id), ["A", "B"]);
	assert.deepEqual(events, ["implement:A", "review:start", "review:end", "implement:B", "review:start", "review:end"]);
});

test("build-review stops a failed unit without reviewers and accepts every allowlisted role", async () => {
	const exitOne = loadScript("build-review.js", buildArgs(), buildStub({ checkExit: 1, checkResult: "ok" }));
	const exitOneResult = await exitOne.promise;
	assert.equal(exitOneResult.units[0].ok, false);
	assert.match(exitOneResult.units[0].error, /check exited 1/);
	assert.deepEqual(exitOneResult.units[0].reviews, []);
	assert.deepEqual(exitOne.calls.map((call) => call.options.agentType), ["implementer"]);
	assert.deepEqual(exitOne.phases, ["Implement"]);

	const exitZero = loadScript("build-review.js", buildArgs(), buildStub({ checkExit: 0, checkResult: "failed" }));
	const exitZeroResult = await exitZero.promise;
	assert.equal(exitZeroResult.units[0].ok, true);
	assert.equal(exitZeroResult.units[0].error, "");
	assert.deepEqual(exitZero.calls.map((call) => call.options.agentType), ["implementer", "spec-reviewer"]);
	assert.deepEqual(exitZero.phases, ["Implement", "Review"]);

	const nullImplementation = loadScript("build-review.js", buildArgs(), () => null);
	const nullResult = await nullImplementation.promise;
	assert.equal(nullResult.units[0].ok, false);
	assert.equal(nullResult.units[0].implementation, null);
	assert.match(nullResult.units[0].error, /no report/);
	assert.doesNotMatch(nullResult.units[0].error, /check exited/);
	assert.deepEqual(nullImplementation.calls.map((call) => call.options.agentType), ["implementer"]);

	const allRoles = [
		"implementer",
		"spec-reviewer",
		"taste-reviewer",
		"test-reviewer",
		"docs-reviewer",
		"uiux-reviewer",
		"security-reviewer",
		"performance-reviewer",
	];
	const args = buildArgs({
		waves: [[{ ...buildArgs().waves[0][0], reviewers: allRoles }]],
	});
	const accepted = loadScript("build-review.js", args, buildStub());
	const result = await accepted.promise;
	assert.equal(result.units[0].ok, true);
	assert.equal(result.units[0].reviews.length, allRoles.length);
	assert.deepEqual(accepted.parallelCalls, [allRoles.length]);
	assert.equal(
		accepted.calls.filter((call) => call.options.agentType === "review-coordinator").length,
		1,
	);
});

test("build-review distinguishes nullish implementer output from invalid report shapes", async () => {
	const cases = [
		["null", null, "implementer returned no report"],
		["undefined", () => undefined, "implementer returned no report"],
		["non-object report", "invalid", "implementer report missing check"],
		["missing check", {}, "implementer report missing check"],
		["non-object check", { check: null }, "implementer report missing check"],
	];
	for (const [label, implement, expectedError] of cases) {
		const script = loadScript("build-review.js", buildArgs(), buildStub({ implement }));
		const result = await script.promise;
		assert.equal(result.units[0].ok, false, label);
		assert.equal(result.units[0].error, expectedError, label);
		assert.deepEqual(result.units[0].reviews, [], label);
		assert.equal(result.units[0].consolidated, null, label);
		assert.deepEqual(script.calls.map((call) => call.options.agentType), ["implementer"], label);
		assert.deepEqual(script.phases, ["Implement"], label);
	}
});

test("build-review reports a missing reviewer and nullish coordinator output without extra calls", async () => {
	const twoReviewers = buildArgs({
		waves: [[{ ...buildArgs().waves[0][0], reviewers: ["spec-reviewer", "test-reviewer"] }]],
	});
	const oneMissing = loadScript(
		"build-review.js",
		twoReviewers,
		buildStub({
			reviews: (prompt, options) =>
				options.agentType === "spec-reviewer" ? REVIEW_REPORT : null,
		}),
	);
	const missingResult = await oneMissing.promise;
	assert.equal(missingResult.units[0].ok, false);
	assert.match(missingResult.units[0].error, /missing.*test-reviewer/);
	assert.equal(missingResult.units[0].reviews.length, 2);
	assert.equal(missingResult.units[0].consolidated, null);
	assert.equal(
		oneMissing.calls.filter((call) => call.options.agentType === "review-coordinator").length,
		0,
		"a missing report must not invoke the coordinator or report success",
	);
	assert.deepEqual(oneMissing.phases, ["Implement", "Review"]);

	for (const [label, consolidated, expected] of [
		["null", null, null],
		["undefined", () => undefined, undefined],
	]) {
		const script = loadScript(
			"build-review.js",
			twoReviewers,
			buildStub({ consolidated }),
		);
		const result = await script.promise;
		assert.equal(result.units[0].ok, false, label);
		assert.equal(result.units[0].error, "review coordinator returned no report", label);
		assert.equal(result.units[0].consolidated, expected, label);
		assert.equal(result.units[0].reviews.length, 2, label);
		assert.deepEqual(script.phases, ["Implement", "Review", "Consolidate"], label);
		assert.equal(
			script.calls.filter((call) => call.options.agentType === "review-coordinator").length,
			1,
			label,
		);
	}
});

test("build-review requires finding roles and preserves them in coordinator input", async () => {
	const review = { ...REVIEW_REPORT, must_fix: [ROLE_FINDING] };
	const twoReviewers = buildArgs({
		waves: [[{ ...buildArgs().waves[0][0], reviewers: ["spec-reviewer", "test-reviewer"] }]],
	});
	const script = loadScript("build-review.js", twoReviewers, buildStub({ reviews: () => review }));
	await script.promise;
	const reviewCall = script.calls.find((call) => call.options.agentType === "spec-reviewer");
	assert.ok(reviewCall);
	const findingSchema = reviewCall.options.schema.properties.must_fix.items;
	assert.equal(findingSchema.properties.role.type, "string");
	assert.equal(findingSchema.properties.role.maxLength, 2000);
	assert.deepEqual(findingSchema.required, ["path", "line", "check", "defect", "evidence", "fix", "role"]);
	const coordinatorCall = script.calls.find((call) => call.options.agentType === "review-coordinator");
	assert.ok(coordinatorCall);
	assert.ok(coordinatorCall.prompt.includes(JSON.stringify(ROLE_FINDING)));
	assert.ok(coordinatorCall.prompt.includes('"role":"S1"'));
});

test("build-review projects oversized reports as complete JSON findings with omission counts", async () => {
	const oversized = {
		...REVIEW_REPORT,
		must_fix: [
			ROLE_FINDING,
			{ ...ROLE_FINDING, line: 13, defect: "x".repeat(3000), role: "S2" },
		],
		minor: [{ ...ROLE_FINDING, line: 14, role: "S3" }],
		good: ["y".repeat(3000)],
	};
	const twoReviewers = buildArgs({
		waves: [[{ ...buildArgs().waves[0][0], reviewers: ["spec-reviewer", "test-reviewer"] }]],
	});
	const script = loadScript(
		"build-review.js",
		twoReviewers,
		buildStub({
			reviews: (prompt, options) => (options.agentType === "spec-reviewer" ? oversized : REVIEW_REPORT),
		}),
	);
	await script.promise;
	const coordinatorCall = script.calls.find((call) => call.options.agentType === "review-coordinator");
	assert.ok(coordinatorCall);
	const serialized = coordinatorSerializedReport(coordinatorCall.prompt, "spec-reviewer");
	const projected = JSON.parse(serialized);
	assert.ok(serialized.length <= 2500);
	assert.deepEqual(projected.must_fix[0], ROLE_FINDING);
	for (const finding of [...projected.must_fix, ...projected.minor]) {
		assert.deepEqual(Object.keys(finding).sort(), ["check", "defect", "evidence", "fix", "line", "path", "role"]);
	}
	assert.equal(projected.must_fix[0].role, "S1");
	assert.equal(projected.minor[0].role, "S3");
	assert.equal(projected.omitted.must_fix, 1);
	assert.equal(projected.omitted.minor, 0);
	assert.ok(projected.omitted.fields.includes("good"));
	assert.ok(!coordinatorCall.prompt.includes("[truncated]"));
	assert.ok(coordinatorCall.prompt.includes(`Report from test-reviewer:\n${JSON.stringify(REVIEW_REPORT)}`));
});

test("build-review counts report prefixes and omits whole reports when no projection fits", async () => {
	const roles = ["docs-reviewer", "spec-reviewer", "test-reviewer", "taste-reviewer"];
	const reportOfSize = (size) => {
		const base = { ...REVIEW_REPORT, good: [""] };
		const overhead = JSON.stringify(base).length;
		return { ...base, good: ["x".repeat(size - overhead)] };
	};
	const reports = new Map(roles.map((role, index) => [role, reportOfSize(index < 3 ? 1950 : 4000)]));
	for (const role of roles.slice(0, 3)) assert.equal(JSON.stringify(reports.get(role)).length, 1950);
	const args = buildArgs({
		waves: [[{ ...buildArgs().waves[0][0], reviewers: roles }]],
	});
	const script = loadScript(
		"build-review.js",
		args,
		buildStub({ reviews: (prompt, options) => reports.get(options.agentType) }),
	);
	await script.promise;
	const coordinatorCall = script.calls.find((call) => call.options.agentType === "review-coordinator");
	assert.ok(coordinatorCall);
	for (const role of roles.slice(0, 3)) {
		assert.ok(coordinatorCall.prompt.includes(`Report from ${role}:\n${JSON.stringify(reports.get(role))}`));
	}
	assert.ok(!coordinatorCall.prompt.includes(`Report from ${roles[3]}:\n`));
	assert.ok(coordinatorCall.prompt.includes(roles[3]));
	assert.ok(coordinatorCall.prompt.includes("omitted"));
	assert.ok(!coordinatorCall.prompt.includes("[truncated]"));
});

test("build-review schemas bound child output so prompts cannot grow without limit", async () => {
	const longText = "x".repeat(12000);
	const manyFindings = Array.from({ length: 200 }, (_, i) => ({
		path: "src/a.js",
		line: i,
		check: "node --test",
		defect: longText,
		evidence: longText,
		fix: longText,
		role: "S1",
	}));
	const bigReview = {
		...REVIEW_REPORT,
		must_fix: manyFindings,
		minor: manyFindings,
		good: Array.from({ length: 200 }, () => longText),
	};
	const bigImplement = {
		unit: "A",
		summary: "s".repeat(20000),
		files_changed: Array.from({ length: 200 }, (_, i) => `src/f${i}.js`),
		first_failing_test: { command: "node --test", output: longText },
		check: { command: "node --test", exit: 0, result: "ok" },
		criteria_met: Array.from({ length: 200 }, () => longText),
		risks: Array.from({ length: 200 }, () => longText),
	};
	const twoReviewers = buildArgs({
		waves: [[{ ...buildArgs().waves[0][0], reviewers: ["spec-reviewer", "test-reviewer"] }]],
	});
	const script = loadScript(
		"build-review.js",
		twoReviewers,
		buildStub({ implement: bigImplement, reviews: () => bigReview }),
	);
	const result = await script.promise;
	assert.equal(result.units[0].ok, true);

	const schemas = script.calls.map((call) => call.options.schema);
	const implementSchema = script.calls.find((call) => call.options.agentType === "implementer").options.schema;
	const reviewSchema = script.calls.find((call) => call.options.agentType === "spec-reviewer").options.schema;
	const consolidateSchema = script.calls.find(
		(call) => call.options.agentType === "review-coordinator",
	).options.schema;
	assert.deepEqual(reviewSchema.properties.verdict.enum, [
		"clean",
		"changes needed",
		"do not merge",
	]);
	assert.equal(implementSchema.additionalProperties, false);
	assert.equal(reviewSchema.additionalProperties, false);
	assert.equal(reviewSchema.properties.must_fix.items.additionalProperties, false);
	assert.equal(reviewSchema.properties.minor.items.additionalProperties, false);
	assert.equal(consolidateSchema.additionalProperties, false);
	assert.equal(consolidateSchema.properties.must_fix.items.additionalProperties, false);
	assert.equal(implementSchema.properties.summary.maxLength, 4000);
	assert.equal(implementSchema.properties.files_changed.maxItems, 64);
	assert.equal(implementSchema.properties.first_failing_test.properties.output.maxLength, 4000);
	assert.equal(implementSchema.properties.check.properties.result.maxLength, 4000);
	assert.equal(implementSchema.properties.criteria_met.maxItems, 50);
	assert.equal(implementSchema.properties.risks.maxItems, 50);
	assert.equal(reviewSchema.properties.must_fix.maxItems, 50);
	assert.equal(reviewSchema.properties.minor.maxItems, 50);
	assert.equal(reviewSchema.properties.user_decisions.maxItems, 50);
	assert.equal(reviewSchema.properties.good.maxItems, 50);
	assert.equal(reviewSchema.properties.must_fix.items.properties.evidence.maxLength, 4000);
	assert.equal(reviewSchema.properties.coverage.properties.checked.maxItems, 64);
	assert.equal(reviewSchema.properties.coverage.properties.unverified.maxItems, 64);
	assert.equal(consolidateSchema.properties.conflicts.maxItems, 50);
	assert.equal(consolidateSchema.properties.must_fix.maxItems, 50);
	assert.equal(consolidateSchema.properties.minor.maxItems, 50);
	assert.equal(consolidateSchema.properties.user_decisions.maxItems, 50);
	assert.equal(consolidateSchema.properties.coverage.properties.files.maxItems, 64);
	assert.equal(consolidateSchema.properties.coverage.properties.uncovered.maxItems, 64);
	assert.equal(consolidateSchema.properties.conflicts.items.properties.finding.maxLength, 4000);
	for (const schema of schemas) {
		assert.ok(schema, "a child call was missing its schema");
	}

	const reviewerCall = script.calls.find((call) => call.options.agentType === "spec-reviewer");
	const coordinatorCall = script.calls.find(
		(call) => call.options.agentType === "review-coordinator",
	);
	const planLength = twoReviewers.plan.length;
	assert.ok(
		reviewerCall.prompt.length < planLength + 8000,
		`oversized implementer output grew the reviewer prompt to ${reviewerCall.prompt.length}`,
	);
	assert.ok(
		coordinatorCall.prompt.length < planLength + 10000,
		`oversized review reports grew the coordinator prompt to ${coordinatorCall.prompt.length}`,
	);
	assert.ok(reviewerCall.prompt.includes("[truncated]"), "oversized summary was not marked truncated");
	assert.ok(reviewerCall.prompt.includes("capped"), "reviewer prompt does not state the cap");

	const normalScript = loadScript("build-review.js", twoReviewers, buildStub());
	await normalScript.promise;
	const normalReviewer = normalScript.calls.find((call) => call.options.agentType === "spec-reviewer");
	const normalCoordinator = normalScript.calls.find(
		(call) => call.options.agentType === "review-coordinator",
	);
	assert.ok(!normalReviewer.prompt.includes("[truncated]"), "normal reviewer prompt marked truncated");
	assert.ok(!normalCoordinator.prompt.includes("[truncated]"), "normal coordinator prompt marked truncated");
	assert.ok(normalReviewer.prompt.includes("done"), "normal summary did not pass through");
	assert.ok(normalCoordinator.prompt.includes(JSON.stringify(REVIEW_REPORT)), "normal report did not pass through");
	assert.ok(
		normalCoordinator.prompt.includes(`Report from spec-reviewer:\n${JSON.stringify(REVIEW_REPORT)}`),
		"fitting report was not byte-identical",
	);
});

test("riglog.py uses the six-phase chain and keeps legacy records readable", () => {
	const script = [
		"import importlib.util, json, sys",
		"spec = importlib.util.spec_from_file_location('riglog', sys.argv[1])",
		"module = importlib.util.module_from_spec(spec)",
		"spec.loader.exec_module(module)",
		"legacy = {'schema': 1, 'event': 'mark', 'ts': '2026-12-20T00:00:00Z', 'phase': 'dispatch', 'task': 'TASK-1', 'skipped': ['invariants', 'dispatch']}",
		"clean = {'schema': 1, 'event': 'mark', 'ts': '2026-12-20T00:00:00Z', 'phase': 'build', 'task': 'TASK-1', 'skipped': ['plan-review']}",
		"print(json.dumps({'phases': list(module.LINEAR_PHASES), 'problems': module.validate_record(legacy), 'clean': module.validate_record(clean)}))",
	].join("\n");
	const result = spawnSync("python3", ["-I", "-c", script, new URL("../tools/riglog.py", import.meta.url).pathname], {
		encoding: "utf8",
	});
	assert.equal(result.status, 0, result.stderr);
	const payload = JSON.parse(result.stdout);
	assert.deepEqual(payload.phases, ["plan", "plan-review", "build", "review", "verify", "commit"]);
	assert.deepEqual(payload.problems, [], "a legacy ledger record no longer validates");
	assert.deepEqual(payload.clean, [], "a current skip record does not validate");
});
