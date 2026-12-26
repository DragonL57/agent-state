import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { assertCheckIds, assertProfileInstructions, assertReviewingCheckIds } from "./review-rule-helpers.mjs";

const ROOT = new URL("..", import.meta.url).pathname;
const MANAGER = new URL("../tools/state.py", import.meta.url).pathname;
const OVERLAY = new URL("../vibe/overlay.json", import.meta.url).pathname;
const HARNESS_INCLUDES = [
	".rig/playbooks/workflow.md",
	".rig/playbooks/review.md",
	".rig/playbooks/parallel.md",
	".rig/playbooks/reviewing.md",
	".rig/playbooks/testing.md",
	".rig/playbooks/writing.md",
	".rig/playbooks/product.md",
	".rig/playbooks/design.md",
	".rig/playbooks/architecture.md",
	".rig/playbooks/security.md",
	".rig/playbooks/docs.md",
	".rig/playbooks/performance.md",
	".rig/playbooks/debugging.md",
	".rig/playbooks/core-rules.md",
	".rig/playbooks/observations.md",
	".rig/playbooks/loop.md",
	".rig/playbooks/workspaces.md",
	".rig/playbooks/ui.md",
	".rig/playbooks/prune.md",
];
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
const REVIEWERS = [
	"spec-reviewer",
	"taste-reviewer",
	"test-reviewer",
	"docs-reviewer",
	"uiux-reviewer",
	"security-reviewer",
	"performance-reviewer",
];
const EXCLUDED_SKILLS = [
	"agentic-system-design",
	"apple-design",
	"browser-sessions",
	"grilling",
	"instruction-craft",
	"project-knowledge",
	"verify-app",
];
const EXCLUDED_EXTENSION_CAPABILITIES = [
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
const EXTENSION_CLAIM_PATTERN = /\bextension\s+capabilit(?:y|ies)\s+(?:are|is)\s+(?:available|enabled|ported|planned)/i;
const FORBIDDEN_PATTERNS = [
	/\bwebfetch\b/i,
	/\bexclude_extensions\b/i,
	/(?:^|[\s`])extensions\//i,
	EXTENSION_CLAIM_PATTERN,
	/SubagentWorkflow/i,
	/plan-swarm/i,
	/build-review/i,
	/PI_CHROME_TARGET/i,
	/mcp__/i,
	/pi-hashline-edit-pro/i,
	/pi-mcp-adapter/i,
	/pi-background-tasks/i,
	/rpiv-todo/i,
	/builtin:codemode/i,
	/builtin:tool-search/i,
	/~\/\.pi/i,
	/pi\/settings\.json/i,
	/pi\/subagents\.json/i,
	/pi-permissions/i,
	/pi\/bin\/pi/i,
	/`\/agent-state/i,
	/\bpi launcher\b/i,
	/\bpi settings\b/i,
	/\bpi permissions\b/i,
	/EXA_API_KEY/i,
	/\bExa\b/i,
	/(?:compaction|compact-at)\s+(?:capability|integration|tool|feature|workflow)\s+(?:is|are)\s+(?:available|enabled|ported|planned)/i,
	/evaluate_script/i,
	/take_snapshot/i,
	/list_network_requests/i,
	/{{include:/,
	/{{AGENT_STATE}}/,
	/\.rig\/playbooks\//,
	/isolation:\s*["']worktree["']/i,
	/\bAgent\(/,
	/invokes?\s+(?:the\s+)?saved/i,
	/saved\s+workflows?\s+(?:are|is)\s+(?:available|enabled)/i,
	/effective shell permissions (?:are|is) (?:verified|proven|enforced)/i,
];

function environment(sandbox) {
	const paths = {
		HOME: join(sandbox, "home"),
		VIBE_HOME: join(sandbox, "runtime-vibe"),
		AGENT_PI_HOME: join(sandbox, "pi"),
		AGENT_VIBE_HOME: join(sandbox, "vibe"),
	};
	for (const path of Object.values(paths)) mkdirSync(path, { recursive: true });
	return {
		PATH: process.env.PATH ?? "/usr/bin:/bin",
		...paths,
		AGENT_STATE_TEST: "1",
		AGENT_STATE_DIR: ROOT,
		GIT_CONFIG_GLOBAL: "/dev/null",
		GIT_CONFIG_SYSTEM: "/dev/null",
	};
}

function parseProfiles(env) {
	const source = [
		"import json, pathlib, sys, tomllib",
		"root = pathlib.Path(sys.argv[1])",
		"profiles = {}",
		"for path in sorted(root.glob('*.toml')):",
		"    with path.open('rb') as handle:",
		"        profiles[path.stem] = tomllib.load(handle)",
		"print(json.dumps(profiles))",
	].join("\n");
	const result = spawnSync("python3", ["-I", "-c", source, join(env.AGENT_VIBE_HOME, "agents")], {
		encoding: "utf8",
		env,
	});
	assert.equal(result.status, 0, result.stderr);
	return JSON.parse(result.stdout);
}

function parseCanonicalPiCard(text, role) {
	assert.ok(text.startsWith("---\n"), `${role} rendered pi card has no opening frontmatter line`);
	const closingMarker = "\n---\n";
	const closing = text.indexOf(closingMarker, 4);
	assert.notEqual(closing, -1, `${role} rendered pi card has no closing frontmatter line`);
	const frontmatter = text.slice(4, closing);
	// Keep the exact body slice after the closing line, including its leading
	// blank line and every trailing newline. Do not trim or recompile it.
	const instructions = text.slice(closing + closingMarker.length);
	const lines = frontmatter.split("\n");
	const descriptionLine = lines.indexOf("description: >-");
	assert.notEqual(descriptionLine, -1, `${role} rendered pi card has no folded description`);
	const folded = [];
	for (let index = descriptionLine + 1; index < lines.length && lines[index].startsWith(" "); index += 1) {
		const part = lines[index].trim();
		assert.ok(part, `${role} rendered pi card has a blank folded-description line`);
		folded.push(part);
	}
	assert.ok(folded.length > 0, `${role} rendered pi card has an empty folded description`);
	assert.ok(instructions.trim(), `${role} rendered pi card has an empty body`);
	return { description: folded.join(" "), instructions };
}

function canonicalRenderedPiProfiles(env) {
	// Use a sibling of the derived Vibe home, never either real owner home.
	// The sandbox is removed by withDerivedSurface's finally block.
	const home = join(env.AGENT_PI_HOME, "..", "canonical-pi");
	mkdirSync(home, { recursive: true });
	const result = spawnSync("python3", ["-I", MANAGER, "sync"], {
		encoding: "utf8",
		env: { ...env, AGENT_PI_HOME: home, AGENT_STATE_HOSTS: "pi" },
	});
	assert.equal(result.status, 0, `canonical pi sync failed: ${result.stderr || result.stdout}`);
	const directory = join(home, "agents");
	const files = readdirSync(directory).filter((name) => name.endsWith(".md")).sort();
	assert.deepEqual(files.map((name) => name.slice(0, -3)), [...ROLES].sort(), "rendered pi reference must contain exactly the canonical roles");
	return Object.fromEntries(files.map((name) => {
		const role = name.slice(0, -3);
		return [role, parseCanonicalPiCard(readFileSync(join(directory, name), "utf8"), role)];
	}));
}

function loadSurface(env) {
	const home = env.AGENT_VIBE_HOME;
	return {
		contract: readFileSync(join(home, "AGENTS.md"), "utf8"),
		harness: readFileSync(join(home, "HARNESS.md"), "utf8"),
		skill: readFileSync(join(home, "skills", "agent-state", "SKILL.md"), "utf8"),
		profiles: parseProfiles(env),
		canonical: canonicalRenderedPiProfiles(env),
		skillDirectories: readdirSync(join(home, "skills")),
	};
}

function withDerivedSurface(run) {
	const sandbox = mkdtempSync(join(tmpdir(), "vibe-agents-derived-"));
	const env = environment(sandbox);
	try {
		const result = spawnSync("python3", ["-I", MANAGER, "sync"], {
			encoding: "utf8",
			env: { ...env, AGENT_STATE_HOSTS: "vibe" },
		});
		assert.equal(result.status, 0, `derived Vibe sync failed: ${result.stderr || result.stdout}`);
		run({ env, surface: loadSurface(env), result });
	} finally {
		rmSync(sandbox, { recursive: true, force: true });
	}
}

function outputEntries(surface) {
	return [
		["contract", surface.contract],
		["HARNESS.md", surface.harness],
		["agent-state skill", surface.skill],
		...Object.entries(surface.profiles).flatMap(([role, profile]) => [
			[`${role} description`, profile.description],
			[`${role} instructions`, profile.instructions],
		]),
	];
}

function extensionCapabilityClaim(text, capability) {
	return text.split("\n").some((line) => {
		if (!line.toLowerCase().includes(capability)) return false;
		const exclusion = /\b(?:excluded|unavailable|absent|not ported|not planned)\b/i.test(line) || line.includes("not later port work");
		const claim = /\b(?:available|enabled|ported|planned|load|use|invoke|route)\b/i.test(line);
		return !exclusion || claim;
	});
}

function savedWorkflowClaim(text) {
	return text.split(/(?:\n|;|(?<=[.!?])\s+)/).some((line) => {
		const claim = [
			/\binvokes?\b[^.\n]*\bby name\b/i,
			/\blaunches\b[^.\n]*\bworkflow\b[^.\n]*\bby name\b/i,
			/\bthe workflow (?:runs|validates|schedules|returns|launches|gathers)\b/i,
			/\bif the workflow (?:fails|returns)\b/i,
			/\bworkflow args reject\b/i,
			/\bworkflow still launches\b/i,
			/\bsaved workflows?\b.*\b(?:available|enabled|ported|planned|claimed)\b/i,
			/\bsaved execution graph\b.*\bclaimed\b/i,
			/\bdirect (?:direct )?(?:planning fan-out|build and review pipeline)(?: pipeline)? workflow\b/i,
			/\bdirect planning fan-out runs\b/i,
			/\bdirect build and review pipeline pipeline launches\b/i,
		].some((pattern) => pattern.test(line));
		if (!claim) return false;
		const exclusion = /\b(?:no|not|never|later|unverified|unavailable|absent|excluded|without)\b/i.test(line);
		const action = /\b(?:invoke|invokes|launch|launches|run|runs|use|uses|available|enabled|ported|planned|by name|validates|schedules|returns|gathers|fails|rejects)\b/i.test(line);
		const negatedAction = /\b(?:do not|don't|never|no)\s+(?:\w+\s+){0,3}(?:invoke|launch|run|use|claim)\b/i.test(line);
		const contrast = /\bbut\s+(?:available|enabled|ported|planned)\b/i.test(line);
		if (negatedAction && !contrast) return false;
		return !exclusion || action || contrast;
	});
}

const INVALID_VIBE_TRANSPORT_PATTERNS = [
	/\bmaxConcurrent\b/i,
	/\bharness queues?\b/i,
	/\bmodel in (?:its|the) agent definition\b/i,
	/\bon pi\b/i,
	/\btimeoutSeconds\b/i,
	/\bbg_(?:run|kill)\b/i,
	/\bExplore\b/,
	/\bcompiles?\b[^.\n]*\bincludes\b/i,
	/\bcreated and removed by the tool and need no go-ahead\b/i,
	/\bdirect direct\b/i,
	/\bpipeline pipeline\b/i,
	/\bfan-out fan-out\b/i,
	/\ban documented\b/i,
	/\bas the the\b/i,
	/\bload the the\b/i,
	/\bscript (?:returns|carries)\b/i,
	/\bthe scripts pass\b/i,
	/\bsaved direct\b/i,
];

const SENSITIVE_PATHS = [
	"vibe/overlay.json",
	"vibe/HARNESS.md",
	"pi/AGENTS.md",
	"pi/settings.json",
	"pi/subagents.json",
	"pi/pi-permissions.jsonc",
	"pi/bin/pi",
	"tools/state.py",
];
const SENSITIVE_PI_HOST_LINES = new Set([
	"- `pi/settings.json`: tracked pi settings merge source.",
	"- `pi/subagents.json`: tracked pi subagent merge source.",
	"- `pi/pi-permissions.jsonc`: tracked pi permission-policy render source.",
	"- `pi/bin/pi`: tracked pi launcher render source.",
]);
const SENSITIVE_PI_HOST_PATTERN_SOURCES = new Set([
	/pi\/settings\.json/i.source,
	/pi\/subagents\.json/i.source,
	/pi-permissions/i.source,
	/pi\/bin\/pi/i.source,
	/\bpi launcher\b/i.source,
	/\bpi settings\b/i.source,
	/\bpi permissions\b/i.source,
]);

function forbiddenScanText(name, text, pattern) {
	if (name !== "HARNESS.md" || !SENSITIVE_PI_HOST_PATTERN_SOURCES.has(pattern.source)) return text;
	return text.split("\n").filter((line) => !SENSITIVE_PI_HOST_LINES.has(line)).join("\n");
}

function assertExcludedContent(surface) {
	for (const [name, text] of outputEntries(surface)) {
		for (const skill of EXCLUDED_SKILLS) {
			assert.ok(!text.toLowerCase().includes(skill), `${name} references excluded skill ${skill}`);
		}
		for (const capability of EXCLUDED_EXTENSION_CAPABILITIES) {
			assert.ok(!extensionCapabilityClaim(text, capability), `${name} claims excluded extension capability ${capability}`);
		}
		for (const pattern of FORBIDDEN_PATTERNS) {
			const scanText = forbiddenScanText(name, text, pattern);
			assert.doesNotMatch(scanText, pattern, `${name} contains unavailable content matching ${pattern}`);
		}
	}
}

test("Vibe owner-read gate carries all eight sensitive paths in tracked and derived HARNESS", () => {
	const tracked = readFileSync(join(ROOT, "vibe", "HARNESS.md"), "utf8");
	withDerivedSurface(({ surface }) => {
		for (const [name, text] of [["tracked", tracked], ["derived", surface.harness]]) {
			const start = text.indexOf("## Owner-read gate and sensitive paths");
			const end = text.indexOf("\n## ", start + 1);
			assert.ok(start >= 0 && end > start, `${name} HARNESS has no owner-read section`);
			const entries = [...text.slice(start, end).matchAll(/^- `([^`]+)`:/gm)].map((match) => match[1]);
			assert.deepEqual(entries, SENSITIVE_PATHS, `${name} sensitive-path list drifted`);
		}
	});
	const allowed = "- `pi/settings.json`: tracked pi settings merge source.";
	const claimed = `${allowed} Exa is available on Vibe.`;
	const pathPattern = /pi\/settings\.json/i;
	assert.equal(forbiddenScanText("HARNESS.md", allowed, pathPattern), "", "exact reviewed declaration was not exempted");
	assert.equal(forbiddenScanText("HARNESS.md", claimed, pathPattern), claimed, "appended claim hid the modified line");
	assert.match(forbiddenScanText("HARNESS.md", claimed, /\bExa\b/i), /\bExa\b/i, "appended forbidden claim was not detected");
	assert.equal(forbiddenScanText("HARNESS.md", allowed, /\bExa\b/i), allowed, "unrelated pattern received an exemption");
	const changedDescription = allowed.replace("tracked", "canonical");
	assert.equal(forbiddenScanText("HARNESS.md", changedDescription, pathPattern), changedDescription, "changed description hid the modified line");
	assert.equal(forbiddenScanText("contract", allowed, pathPattern), allowed, "non-HARNESS surface received the HARNESS-only exemption");
});

test("the real overlay uses only canonical keys and old/new fragments", () => {
	const overlay = JSON.parse(readFileSync(OVERLAY, "utf8"));
	const required = ["contract_overlays", "harness_overlays", "role_overlays", "skill_allowlist", "skill_overlays"];
	assert.deepEqual(Object.keys(overlay).sort(), required.sort());
	assert.deepEqual(overlay.skill_allowlist, ["agent-state"]);
	const fragmentKeys = new Set(["old", "new", "before", "after", "match", "find", "replacement", "replace"]);
	function visit(value, path) {
		if (Array.isArray(value)) {
			value.forEach((item, index) => visit(item, `${path}[${index}]`));
			return;
		}
		if (!value || typeof value !== "object") return;
		const keys = Object.keys(value);
		if (keys.some((key) => fragmentKeys.has(key))) {
			assert.deepEqual(keys.sort(), ["new", "old"], `${path} is not exactly an old/new fragment`);
		}
		for (const [key, child] of Object.entries(value)) visit(child, `${path}.${key}`);
	}
	visit(overlay, "overlay");
	for (const [role, mapping] of Object.entries(overlay.role_overlays)) {
		const keys = Object.keys(mapping);
		assert.ok(keys.every((key) => ["description_overlays", "instruction_overlays", "tool_map"].includes(key)), `${role} uses a role-overlay alias`);
	}
});

test("tracked HARNESS uses ordered canonical includes and focused harness overlays", () => {
	const source = readFileSync(join(ROOT, "vibe", "HARNESS.md"), "utf8");
	const overlay = JSON.parse(readFileSync(OVERLAY, "utf8"));
	const includes = [...source.matchAll(/\{\{include:\s*([^}]*?)\s*\}\}/g)].map((match) => match[1].trim());
	assert.deepEqual(includes, HARNESS_INCLUDES, "HARNESS source must contain exactly the ordered canonical includes");
	assert.ok(source.length < 16384, "HARNESS source is still a static full procedure instead of a small host header");
	assert.deepEqual(source.split("\n").filter((line) => line.startsWith("# ")), ["# Mistral Vibe harness procedure"], "HARNESS source retains static playbook headings");
	const canonicalProcedures = HARNESS_INCLUDES.map((path) => readFileSync(join(ROOT, path), "utf8").trim());
	for (const procedure of canonicalProcedures) {
		assert.ok(!source.includes(procedure), "HARNESS source contains a static canonical playbook body");
	}
	assert.ok(overlay.harness_overlays.length > 0, "transport adaptations must live in harness_overlays");
	for (const [index, fragment] of overlay.harness_overlays.entries()) {
		assert.deepEqual(Object.keys(fragment).sort(), ["new", "old"], `harness overlay ${index} is not an old/new fragment`);
		for (const procedure of canonicalProcedures) {
			assert.ok(!fragment.old.includes(procedure), `harness overlay ${index} hides a canonical old playbook body`);
			assert.ok(!fragment.new.includes(procedure), `harness overlay ${index} hides a canonical new playbook body`);
		}
	}
});

test("the real derived surface renders exactly twelve profiles and one skill", () => {
	withDerivedSurface(({ surface }) => {
		assert.deepEqual(Object.keys(surface.profiles).sort(), [...ROLES].sort());
		assert.deepEqual(surface.skillDirectories, ["agent-state"]);
		for (const [role, profile] of Object.entries(surface.profiles)) {
			assertProfileInstructions(role, profile.instructions);
			assert.deepEqual(Object.keys(profile).sort(), ["agent_type", "description", "enabled_tools", "instructions"].sort(), role);
			assert.equal(profile.agent_type, "subagent", role);
			assert.ok(profile.description.trim(), role);
			assert.ok(profile.instructions.trim(), role);
			const expectedTools = role === "implementer"
				? ["read_file", "bash", "write_file", "edit", "skill"]
				: ["read_file", "bash", "skill"];
			assert.deepEqual(profile.enabled_tools, expectedTools, role);
			for (const key of ["active_model", "thinking", "model", "exclude_extensions", "tools", "pi", "extensions"]) {
				assert.ok(!Object.hasOwn(profile, key), `${role} contains ${key}`);
			}
		}
	});
});

test("the derived contract names Vibe facts and preserves workflow and ownership gates", () => {
	withDerivedSurface(({ surface }) => {
		const text = surface.contract;
		for (const phrase of [
			"Vibe 3.2.9",
			"`read_file`, `write_file`, `edit`, `bash`, `skill`, `todo`, and `wait`",
			"`agents.spawn` and `agents.send_message` through `run_typescript`",
			"vibe/HARNESS.md",
			"## Autonomy grant",
			"# Git hygiene",
			"owner's own read",
			"observation",
			"Saved workflows, other skills, transcript metrics, integrations, effective shell permissions, other Vibe versions, and real-home cutover are later/UNVERIFIED.",
			"Host extension capabilities are excluded entirely, not later port work.",
			"TASK-76 performs no real-home sync.",
		]) {
			assert.ok(text.includes(phrase), `contract is missing ${phrase}`);
		}
		assert.ok(surface.harness.includes("Host extension capabilities are excluded entirely, not later port work."), "HARNESS.md is missing the extension exclusion");
		for (const stage of ["Resume", "1 Plan", "2 Plan-review gate", "3 Build units", "4 Review", "5 Verify", "6 Hand off and commit"]) {
			assert.ok(text.includes(stage), `contract is missing stage ${stage}`);
		}
		assertExcludedContent(surface);
	});
});

test("every derived role preserves its routed checks and report formats", () => {
	withDerivedSurface(({ surface }) => {
		const checks = {
			"spec-reviewer": ["S1", "S2", "S3", "S4", "S5", "S6"],
			"security-reviewer": ["S7"],
			"performance-reviewer": ["S8"],
			"taste-reviewer": ["T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8", "T9"],
			"test-reviewer": ["V1", "V2", "V3", "V4", "V5", "V6", "V7", "V8"],
			"docs-reviewer": ["D1", "D2", "D3"],
		};
		for (const [role, ids] of Object.entries(checks)) {
			assertCheckIds(surface.profiles[role].instructions, role, ids);
		}
		for (const role of REVIEWERS) {
			const text = surface.profiles[role].instructions;
			assertReviewingCheckIds(text, role, ["E1", "E2", "E3", "A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8"]);
			for (const phrase of ["## Report format", "## Verdict", "## Findings", "## Good", "## Coverage", "- Checked:", "- Unverified:", "- Turns:"]) {
				assert.ok(text.includes(phrase), `${role} is missing report format ${phrase}`);
			}
		}
		const required = {
			implementer: ["Diff: <files changed, each with one-line behavior change>", "Check: <command> -> exit <code>: <result line>", "Criteria: <each acceptance criterion met, or the one unmet>", "Risks: <unresolved risk or none>"],
			scout: ["Return only the schema fields:", "- `area`:", "- `facts`:", "- `risks`:", "- `open`:"],
			"review-coordinator": ["Return consolidated findings and coverage only:", "Do not return a verdict.", "The orchestrator computes the verdict"],
			planner: ["## Unit draft", "## Synthesis", "`plan_markdown`, `card`, and `open_decisions`"],
			"plan-critic": ["Return only the schema fields:", "- `lens`:", "- `must_fix`:", "- `minor`:"],
		};
		for (const [role, phrases] of Object.entries(required)) {
			for (const phrase of phrases) assert.ok(surface.profiles[role].instructions.includes(phrase), `${role} is missing ${phrase}`);
		}
		assertExcludedContent(surface);
	});
});

function assertCanonicalRole(role, derived, canonical) {
	assert.equal(derived.description, canonical.description, `${role} description drifted against independent rendered pi card`);
	if (role !== "uiux-reviewer") {
		assert.equal(derived.instructions, canonical.instructions, `${role} instructions drifted against independent rendered pi card`);
	}
}

test("eleven untouched roles and all descriptions match independent rendered pi cards", () => {
	withDerivedSurface(({ surface }) => {
		for (const role of ROLES) {
			assertCanonicalRole(role, surface.profiles[role], surface.canonical[role]);
		}
	});
});

test("independent pi card parser detects a deliberate body difference", () => {
	const card = [
		"---",
		"description: >-",
		"  Folded canonical",
		"  description lines.",
		"tools: read",
		"---",
		"",
		"Body one.",
		"",
	].join("\n");
	const reference = parseCanonicalPiCard(card, "fixture");
	const changed = parseCanonicalPiCard(card.replace("Body one.", "Body two."), "fixture");
	assert.equal(reference.description, "Folded canonical description lines.");
	assert.equal(reference.instructions, "\nBody one.\n");
	assert.equal(changed.instructions, "\nBody two.\n");
	assert.throws(() => assertCanonicalRole("implementer", reference, changed), /instructions drifted against independent rendered pi card/);
});

test("UIUX uses brief-supplied browser and HIG evidence without a tool or skill route", () => {
	withDerivedSurface(({ surface }) => {
		const text = surface.profiles["uiux-reviewer"].instructions;
		for (const phrase of ["brief-supplied", "browser", "HIG", "UNVERIFIED"]) {
			assert.ok(text.toLowerCase().includes(phrase.toLowerCase()), `UIUX is missing ${phrase}`);
		}
		assert.ok(!text.includes("## Read the HIG"), "UIUX retained the skill-read section");
		assert.ok(!text.includes("## Measure in a browser"), "UIUX retained the browser-tool section");
		assertExcludedContent(surface);
	});
});

test("the derived skill documents selection, paths, commands, outputs, and host-only rules", () => {
	withDerivedSurface(({ surface }) => {
		const text = surface.skill;
		for (const phrase of [
			"AGENT_STATE_HOSTS",
			"AGENT_PI_HOME",
			"AGENT_VIBE_HOME",
			"VIBE_HOME",
			"python3 -I",
			"tools/state.py",
			"AGENTS.md",
			"HARNESS.md",
			"agents/",
			"skills/agent-state/",
			"config.toml",
			"hooks.toml",
			"host-only",
			"TASK-76 performs no real-home sync.",
			"Host extension capabilities are excluded entirely, not later port work.",
		]) {
			assert.ok(text.includes(phrase), `derived skill is missing ${phrase}`);
		}
		assertExcludedContent(surface);
	});
});


function canonicalSlice(text, start, end) {
	const startIndex = text.indexOf(start);
	assert.notEqual(startIndex, -1, `missing canonical start ${start}`);
	const endIndex = text.indexOf(end, startIndex + start.length);
	assert.notEqual(endIndex, -1, `missing canonical end ${end}`);
	return text.slice(startIndex, endIndex);
}

function normalizedDerived(text) {
	const rootPath = ROOT.replace(/\/$/, "");
	return text.replaceAll(rootPath, "{{AGENT_STATE}}");
}

function flattened(text) {
	return text.replace(/\s+/g, " ").trim();
}

test("Tier 0 is verbatim in the derived contract", () => {
	withDerivedSurface(({ surface }) => {
		const canonical = readFileSync(join(ROOT, "pi", "AGENTS.md"), "utf8");
		const tier0 = canonicalSlice(canonical, "# Operating Protocol: Unrestricted Research Mode (Priority Tier 0)", "# Understanding and research first");
		assert.ok(surface.contract.includes(tier0), "Tier 0 differs from canonical source");
		assert.ok(surface.contract.includes("compaction summary"), "Tier 0 compaction wording was removed");
	});
});

test("canonical autonomy, single-file security, and Git hygiene survive except transport", () => {
	withDerivedSurface(({ surface }) => {
		const canonical = readFileSync(join(ROOT, "pi", "AGENTS.md"), "utf8");
		const contract = normalizedDerived(surface.contract);
		const autonomy = canonicalSlice(canonical, "## Autonomy grant\n", "## Delegation\n");
		const expectedAutonomy = autonomy.replaceAll("`{{AGENT_STATE}}/.rig/playbooks/workflow.md`", "`{{AGENT_STATE}}/vibe/HARNESS.md`");
		assert.ok(contract.includes(expectedAutonomy), "Autonomy grant changed beyond host transport");
		const singleFile = canonicalSlice(canonical, "- **One file, 30 changed lines or fewer: write it alone.**", "- **Fan out by default.**");
		assert.ok(contract.includes(singleFile), "The explicit single-file security exemption list changed");
		assert.ok(flattened(contract).includes("Read-only commands (`status`, `log`, `diff`, `show`, `blame`, `config --get`) stay fine."), "Canonical read-only Git rule changed");
		const ownerRead = canonicalSlice(canonical, "- A change that touches a path on the sensitive-path list in `HARNESS.md` waits", "- push, ship, land, and commit mean");
		assert.ok(contract.includes(ownerRead), "Canonical owner-read gate changed");
		assert.ok(contract.includes("Do not revert, stash, or discard changes you did not make in this session"), "Canonical dirty-worktree protection changed");
	});
});

test("HARNESS carries the full plan card, loop budgets, reviewing, and testing procedures", () => {
	withDerivedSurface(({ surface }) => {
		const workflow = readFileSync(join(ROOT, ".rig", "playbooks", "workflow.md"), "utf8");
		const reviewing = readFileSync(join(ROOT, ".rig", "playbooks", "reviewing.md"), "utf8");
		const testing = readFileSync(join(ROOT, ".rig", "playbooks", "testing.md"), "utf8");
		const harness = normalizedDerived(surface.harness);
		assert.ok(harness.includes("Goal: <one sentence>"), "The canonical plan-readiness card is missing");
		assert.ok(harness.includes("Routed playbooks: <playbook paths and skills>"), "The canonical routed-sketch fields are missing");
		assert.ok(harness.includes("Three loop edges carry a budget:"), "Canonical review budgets are missing");
		assert.ok(harness.includes("Plan review to plan:"), "The plan two-round loop is missing");
		assert.ok(harness.includes("Review must-fix to implementer:"), "The review two-round loop is missing");
		assert.ok(harness.includes("Observation upgrade to policy:"), "The observation two-round loop is missing");
		assert.ok(harness.includes(reviewing), "Full canonical reviewing rules are missing");
		assert.ok(harness.includes(testing), "Full canonical testing rules are missing");
		assert.ok(flattened(harness).includes("Keep fewer than 8 open tasks"), "Resume todo hygiene is missing");
		assert.ok(flattened(harness).includes("Before ending a turn, close every todo as `completed`, or `blocked` with a one-sentence reason; leave no `in_progress` task."), "Todo closeout rule is missing");
	});
});

test("canonical safety, observation, and routed sketch procedures survive", () => {
	withDerivedSurface(({ surface }) => {
		const canonical = readFileSync(join(ROOT, "pi", "AGENTS.md"), "utf8");
		const contract = normalizedDerived(surface.contract);
		const harness = normalizedDerived(surface.harness);
		const privileged = canonicalSlice(canonical, "- **Privileged commands:**", "- **Vision:**");
		assert.ok(contract.includes(privileged), "Privileged-command safety rules changed");
		const vision = canonicalSlice(canonical, "- **Vision:**", "- **Disabled built-in tools:**");
		assert.ok(contract.includes(vision), "Vision rules changed");
		const tailscale = canonicalSlice(canonical, "- **Tailscale SSH:**", "- **Task trackers are per project.**");
		assert.ok(contract.includes(tailscale), "Tailscale SSH rules changed");
		assert.ok(flattened(contract).includes("Write one observation for each correction, failed check, repeated workflow, or stale rule"), "Observation recording rule changed");
		assert.ok(flattened(contract).includes("one rule or one focused check outside the sensitive-path list in `HARNESS.md`"), "Automatic-upgrade scope changed");
		for (const name of ["product", "design", "architecture", "security", "docs", "writing", "performance", "debugging", "core-rules"]) {
			const procedure = readFileSync(join(ROOT, ".rig", "playbooks", `${name}.md`), "utf8");
			assert.ok(harness.includes(procedure), `Routed sketch ${name}.md is not preserved in HARNESS`);
		}
	});
});

test("derived procedures use only verified Vibe transport and explicit named children", () => {
	assert.equal(savedWorkflowClaim("Saved workflows, other skills, and integrations are later/UNVERIFIED."), false);
	assert.equal(savedWorkflowClaim("No saved workflow or automatic scheduler is claimed."), false);
	assert.equal(savedWorkflowClaim("Do not invoke the saved workflow by name."), false);
	assert.equal(savedWorkflowClaim("Invoke the saved workflow by name."), true);
	assert.equal(savedWorkflowClaim("The workflow runs one scout per area."), true);
	assert.equal(savedWorkflowClaim("The saved workflow is excluded but available."), true);
	assert.equal(savedWorkflowClaim("The saved workflow is claimed."), true);
	assert.equal(savedWorkflowClaim("The saved workflow is not planned; it runs nightly."), true);
	withDerivedSurface(({ surface }) => {
		for (const [name, text] of outputEntries(surface)) {
			assert.equal(savedWorkflowClaim(text), false, `${name} claims saved-workflow execution`);
		}
		for (const [name, text] of [["contract", surface.contract], ["HARNESS.md", surface.harness], ["agent-state skill", surface.skill]]) {
			for (const pattern of INVALID_VIBE_TRANSPORT_PATTERNS) {
				assert.doesNotMatch(text, pattern, `${name} contains unverified Vibe transport matching ${pattern}`);
			}
		}
		const contract = flattened(surface.contract);
		for (const phrase of [
			"The orchestrator validates args, schedules the phases, and collects drafts and critiques",
			"no saved workflow or automatic scheduler is claimed",
			"rendered role cards are self-contained TOML profiles",
			"Temporary worktrees are not created automatically by `agents.spawn`",
			"keeps the user's explicit current-turn go-ahead",
		]) {
			assert.ok(contract.toLowerCase().includes(phrase.toLowerCase()), `contract is missing verified transport clause: ${phrase}`);
		}
		const harness = flattened(surface.harness);
		for (const phrase of [
			"The orchestrator validates args, schedules the phases, and collects drafts and critiques",
			"no saved workflow or automatic scheduler is claimed",
			"rendered role cards are self-contained TOML profiles",
			"Each specialist uses the session model; profiles set no model or thinking keys.",
			"`agents.send_message` with the returned `agent_path`",
			"Background integration is UNVERIFIED",
			"The orchestrator self-enforces the eight-active-child cap; no host queue is claimed.",
		]) {
			assert.ok(harness.toLowerCase().includes(phrase.toLowerCase()), `HARNESS.md is missing verified transport clause: ${phrase}`);
		}
	});
});

test("extension negative scans distinguish exclusions from capability claims", () => {
	assert.equal(extensionCapabilityClaim("`pi-state` is excluded entirely, not later port work.", "pi-state"), false);
	assert.equal(extensionCapabilityClaim("`pi-state` is available on Vibe.", "pi-state"), true);
	assert.equal(extensionCapabilityClaim("Load `pi-state` for state.", "pi-state"), true);
	assert.equal(extensionCapabilityClaim("`pi-state` can be loaded.", "pi-state"), true);
	assert.equal(extensionCapabilityClaim("`pi-state` is excluded but available.", "pi-state"), true);
	assert.doesNotMatch("Host extension capabilities are excluded entirely, not later port work.", EXTENSION_CLAIM_PATTERN);
	assert.match("Host extension capabilities are available on Vibe.", EXTENSION_CLAIM_PATTERN);
});

test("Vibe dispatch scope keeps focused work small and makes fan-out earn its place", () => {
	const source = readFileSync(join(ROOT, "vibe", "HARNESS.md"), "utf8");
	const marker = "## Vibe dispatch scope";
	const start = source.indexOf(marker);
	assert.ok(start >= 0, "Vibe dispatch scope is missing");
	assert.ok(start > source.lastIndexOf("{{include:"), "Vibe dispatch scope must follow and narrow the canonical includes");
	const scope = flattened(source.slice(start));
	for (const phrase of [
		"One behavior and at most 400 changed lines stays in the main session or one implementer",
		"one whole-diff `spec-reviewer`",
		"only for that role's concrete trigger",
		"Never assign every role by default or spawn reviewers per unit, per file, or per finding.",
		"independent deliverables with disjoint files and independent checks",
		"Focused work gets no scout/planner/critic swarm",
		"The default acceptable range is 1-4 children",
		"more requires explicit owner approval for a large plan",
		"reduce or split by behavior before dispatch",
		"stop for an owner scope decision instead of creating assignments or follow-up tasks automatically",
	]) {
		assert.ok(scope.includes(phrase), `Vibe dispatch scope is missing: ${phrase}`);
	}
});

test("derived Vibe dispatch corrections stay delta-scoped without task expansion", () => {
	withDerivedSurface(({ surface }) => {
		const harness = flattened(surface.harness);
		const marker = "## Vibe dispatch scope";
		assert.ok(harness.includes(marker), "derived HARNESS lost Vibe dispatch scope");
		assert.ok(harness.indexOf(marker) > harness.indexOf("# Prune rules"), "Vibe dispatch scope does not follow the canonical procedures");
		for (const phrase of [
			"Re-review only the changed delta and affected evidence",
			"Unchanged packets and approvals remain valid while their hashes are unchanged",
			"unrelated edits do not restart the full tree",
			"Record optional hardening and minor findings as nonblocking notes",
			"never create Backlog tasks without an owner-requested deliverable",
		]) {
			assert.ok(harness.includes(phrase), `derived dispatch scope is missing: ${phrase}`);
		}
	});
});
