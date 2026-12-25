import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

// The rig ships instructions, so the text is what an agent will do.
const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const read = (path) => readFileSync(join(repoRoot, path), "utf8");
const flat = (text) => text.replace(/\s+/g, " ");

function filesUnder(entry) {
	const full = join(repoRoot, entry);
	return readdirSync(full, { withFileTypes: true }).flatMap((item) => {
		const next = join(entry, item.name);
		return item.isDirectory() ? filesUnder(next) : [next];
	});
}

const instructionFiles = [
	"pi/AGENTS.md",
	...filesUnder(".rig/playbooks"),
	...filesUnder("pi/agents"),
	...filesUnder("pi/skills"),
	...filesUnder("pi/prompts"),
];

const playbookNames = readdirSync(join(repoRoot, ".rig/playbooks"))
	.filter((name) => name.endsWith(".md"))
	.map((name) => name.slice(0, -3))
	.sort();

function section(text, heading) {
	const lines = text.split("\n");
	const start = lines.findIndex((line) => line === heading);
	assert.ok(start !== -1, `${heading} is missing`);
	const level = heading.match(/^#+/)[0].length;
	let end = lines.length;
	for (let index = start + 1; index < lines.length; index += 1) {
		const match = lines[index].match(/^(#+)\s/);
		if (match && match[1].length <= level) {
			end = index;
			break;
		}
	}
	return lines.slice(start, end).join("\n");
}

test("playbook references use the token, resolve to files, and the read-in-place rule is stated", () => {
	for (const file of instructionFiles) {
		const text = read(file);
		for (const match of text.matchAll(/\{\{AGENT_STATE\}\}\/\.rig\/playbooks\/([A-Za-z0-9][A-Za-z0-9._-]*)/g)) {
			const name = match[1];
			assert.ok(
				existsSync(join(repoRoot, ".rig/playbooks", name)),
				`${file} references missing playbook ${name}`,
			);
		}
		for (const match of text.matchAll(/\{\{include:\s*\.rig\/playbooks\/([A-Za-z0-9][A-Za-z0-9._-]*)\s*\}\}/g)) {
			const name = match[1];
			assert.ok(
				existsSync(join(repoRoot, ".rig/playbooks", name)),
				`${file} includes missing playbook ${name}`,
			);
		}
		const withoutTokens = text
			.replaceAll("{{AGENT_STATE}}/.rig/playbooks/", "")
			.replace(/\{\{include:\s*\.rig\/playbooks\/[^}]*\}\}/g, "");
		assert.ok(
			!withoutTokens.includes(".rig/playbooks/"),
			`${file} has a relative .rig/playbooks/ reference`,
		);
	}
	assert.ok(
		read(".rig/playbooks/workflow.md").includes("Paths written as `{{AGENT_STATE}}/...`"),
		"workflow.md does not define the token path form",
	);
	const rendering = read("docs/rendering.md");
	assert.ok(
		rendering.includes("`{{AGENT_STATE}}` in them names the clone root"),
		"docs/rendering.md does not define the playbook token",
	);
	assert.ok(
		rendering.includes("Playbooks under `.rig/playbooks/` are not rendered as home files; tracked sources can compile their text in through includes"),
		"docs/rendering.md does not state that playbooks are read in place",
	);
	assert.ok(
		flat(read("pi/AGENTS.md")).includes("Playbook files are read in place from the clone, not rendered;"),
		"pi/AGENTS.md does not state that playbook files are read in place",
	);
});

test("every clone path pi/HARNESS.md and docs/rendering.md name exists in the tracked tree", () => {
	for (const file of ["pi/HARNESS.md", "docs/rendering.md"]) {
		const text = read(file);
		const paths = [...text.matchAll(/\{\{AGENT_STATE\}\}\/([^`\s]+)/g)].map((match) =>
			match[1].replace(/[.,;:]+$/, ""),
		);
		assert.ok(
			text.includes("`{{AGENT_STATE}}/backlog/decisions/`"),
			`${file} does not name the backlog decisions path`,
		);
		assert.ok(paths.length > 0, `${file} names no clone path`);
		for (const path of paths) {
			const listed = spawnSync("git", ["-C", repoRoot, "ls-files", "--", path], { encoding: "utf8" });
			assert.equal(listed.status, 0, `git ls-files failed for ${file} path ${path}: ${listed.stderr}`);
			assert.ok(listed.stdout.trim() !== "", `${file} names a missing tracked path: ${path}`);
		}
	}
	const sensitive = section(read("pi/HARNESS.md"), "## Sensitive paths");
	for (const path of [
		"pi/AGENTS.md",
		"pi/settings.json",
		"pi/subagents.json",
		"pi/pi-permissions.jsonc",
		"pi/bin/pi",
		"tools/state.py",
	]) {
		assert.ok(sensitive.includes(`\`${path}\``), `pi/HARNESS.md sensitive paths omit ${path}`);
		const listed = spawnSync("git", ["-C", repoRoot, "ls-files", "--", path], { encoding: "utf8" });
		assert.equal(listed.status, 0, `git ls-files failed for sensitive path ${path}: ${listed.stderr}`);
		assert.ok(listed.stdout.trim() !== "", `pi/HARNESS.md names a missing sensitive path: ${path}`);
	}
});

test("workflow and reviewing use only token paths, and bare short names follow a read line", () => {
	const shortName = new RegExp("`(" + playbookNames.join("|") + ")\\.md`", "g");
	const bareName = new RegExp("(?<![/\\w])(" + playbookNames.join("|") + ")\\.md\\b", "g");
	for (const file of [".rig/playbooks/workflow.md", ".rig/playbooks/reviewing.md"]) {
		const text = read(file);
		for (const match of text.matchAll(shortName)) {
			assert.fail(`${file} has a bare short playbook name: ${match[0]}`);
		}
		for (const match of text.matchAll(bareName)) {
			assert.fail(`${file} has a bare playbook reference: ${match[0]}`);
		}
	}

	for (const file of instructionFiles) {
		if (file === ".rig/playbooks/workflow.md" || file === ".rig/playbooks/reviewing.md") continue;
		// The apple-design reference cards share basenames with playbooks (writing.md).
		if (file.startsWith("pi/skills/apple-design/")) continue;
		const text = read(file);
		for (const match of text.matchAll(bareName)) {
			const name = match[1];
			const token = `{{AGENT_STATE}}/.rig/playbooks/${name}.md`;
			const before = text.slice(0, match.index);
			const paragraphStart = before.lastIndexOf("\n\n") + 1;
			const rest = text.slice(match.index);
			const paragraphEnd = rest.indexOf("\n\n");
			const paragraph = text.slice(
				paragraphStart,
				paragraphEnd === -1 ? text.length : match.index + paragraphEnd,
			);
			const readLine = before
				.split("\n")
				.some((line) => /\bread\b/i.test(line) && line.includes(token));
			assert.ok(
				paragraph.includes(token) || readLine,
				`${file} uses bare ${match[0]} without its token path ${token} in the paragraph or an earlier read line`,
			);
		}
	}
});

test("every playbook, agent, skill, and prompt is reachable and no orphans remain", () => {
	const readme = read("README.md");
	const sources = instructionFiles.map((file) => ({ file, text: read(file) }));
	const isNamed = (name, ownPrefixes) =>
		readme.includes(name) ||
		sources.some(
			({ file, text }) => !ownPrefixes.some((prefix) => file.startsWith(prefix)) && text.includes(name),
		);

	for (const name of playbookNames) {
		assert.ok(isNamed(`${name}.md`, [`.rig/playbooks/${name}.md`]), `playbook ${name}.md is orphaned`);
	}
	const agents = readdirSync(join(repoRoot, "pi/agents"))
		.filter((name) => name.endsWith(".md"))
		.map((name) => name.slice(0, -3));
	for (const name of agents) {
		assert.ok(isNamed(name, [`pi/agents/${name}.md`]), `agent ${name} is orphaned`);
	}
	const skills = readdirSync(join(repoRoot, "pi/skills"), { withFileTypes: true })
		.filter((item) => item.isDirectory())
		.map((item) => item.name);
	for (const name of skills) {
		assert.ok(isNamed(name, [`pi/skills/${name}/`]), `skill ${name} is orphaned`);
	}
	const prompts = readdirSync(join(repoRoot, "pi/prompts"))
		.filter((name) => name.endsWith(".md"))
		.map((name) => name.slice(0, -3));
	for (const name of prompts) {
		assert.ok(isNamed(name, [`pi/prompts/${name}.md`]), `prompt ${name} is orphaned`);
	}

	const workflow = read(".rig/playbooks/workflow.md");
	const review = read(".rig/playbooks/review.md");
	const planStep = workflow.slice(
		workflow.indexOf("1. **Write the plan.**"),
		workflow.indexOf("2. **Review the plan.**"),
	);
	assert.ok(planStep.includes("verify-app"), "workflow.md does not name verify-app");
	assert.ok(review.includes("verify-app"), "review.md does not name verify-app");
	for (const name of ["debugging", "docs", "writing"]) {
		assert.ok(
			workflow.includes(`{{AGENT_STATE}}/.rig/playbooks/${name}.md`),
			`workflow.md does not route ${name}.md`,
		);
	}
	assert.ok(planStep.includes("instruction-craft"), "workflow.md step 1 does not name instruction-craft");
	assert.ok(
		planStep.includes("agentic-system-design"),
		"workflow.md step 1 does not name agentic-system-design",
	);
	assert.ok(
		read("pi/AGENTS.md").includes("{{AGENT_STATE}}/.rig/playbooks/prune.md"),
		"pi/AGENTS.md does not name prune.md",
	);
	assert.ok(read(".rig/playbooks/ui.md").includes("apple-design"), "ui.md does not name apple-design");
	const toolRouting = section(read("pi/AGENTS.md"), "# Tool routing");
	assert.ok(toolRouting.includes("browser-sessions"), "the tool table does not name browser-sessions");
	assert.ok(toolRouting.includes("agent-state"), "the tool table does not name agent-state");
	assert.ok(planStep.includes("grilling"), "workflow.md step 1 does not name grilling");
	assert.ok(planStep.includes("project-knowledge"), "workflow.md step 1 does not name project-knowledge");
});

test("the workflow plan routes each condition and the tool table keeps only two rows", () => {
	const workflow = read(".rig/playbooks/workflow.md");
	const start = workflow.indexOf("1. **Write the plan.**");
	const end = workflow.indexOf("2. **Review the plan.**");
	assert.ok(start !== -1 && end > start, "workflow step 1 is missing");
	const plan = workflow.slice(start, end);

	const routes = [
		["product scope, a user flow, or a new or changed AI feature", "product.md"],
		["new modules, public interfaces, or types that cross a module boundary", "design.md"],
		[
			"a new or changed module, service, dependency, persistent store, cross-module contract, or LLM feature",
			"architecture.md",
		],
		["a screen, component, layout, style, interface copy, or flow", "ui.md"],
		["documented behavior, a recorded choice, or a falsified hypothesis", "docs.md"],
		["any document, playbook, prompt, or multi-line commit message", "writing.md"],
		["a bug fix or a failure whose cause is unknown", "debugging.md"],
		["shipping code or tests", "testing.md"],
		["a unit that runs a server, database, or other stack, or a task that changes workspaces", "workspaces.md"],
		[
			"a change that touches authentication, authorization, secrets, untrusted input, network exposure, crypto, personal data, or a new dependency, hardens or exposes a host, or is a security fix",
			"security.md",
		],
	];
	for (const [condition, playbook] of routes) {
		assert.ok(
			flat(plan).includes(`${condition}: \`{{AGENT_STATE}}/.rig/playbooks/${playbook}\``),
			`workflow plan route for "${condition}" does not name ${playbook}`,
		);
	}
	const instructionLine = flat(plan).includes(
		"editing any instruction file: load the `instruction-craft` skill before drafting the wording",
	);
	assert.ok(instructionLine, "workflow plan does not route instruction-craft");
	const verifyLine = flat(plan).includes(
		"the user asks whether something works in the running app, or the change touches a feature in the target app's feature map: load the `verify-app` skill",
	);
	assert.ok(verifyLine, "workflow plan does not route verify-app");
	const step3 = workflow.slice(
		workflow.indexOf("3. **Build units with tests first.**"),
		workflow.indexOf("4. **Review.**"),
	);
	assert.ok(
		step3.includes("{{AGENT_STATE}}/.rig/playbooks/debugging.md"),
		"workflow step 3 does not route debugging.md",
	);
	assert.ok(
		step3.includes("{{AGENT_STATE}}/.rig/playbooks/workspaces.md"),
		"workflow step 3 does not route workspaces.md",
	);
	const step5 = workflow.slice(
		workflow.indexOf("5. **Verify and stop.**"),
		workflow.indexOf("6. **Hand off and commit once.**"),
	);
	assert.ok(step5.includes("verify-app"), "workflow step 5 does not name verify-app");
	assert.ok(
		step5.includes("{{AGENT_STATE}}/.rig/playbooks/debugging.md"),
		"workflow step 5 does not route debugging.md",
	);

	const review = read(".rig/playbooks/review.md");
	assert.ok(review.includes("verify-app"), "review.md does not route verify-app");
	assert.ok(
		review.includes("verify/features.tsv") && review.includes("verify/drive.py"),
		"review.md does not name the feature map and driver",
	);
	assert.ok(
		flat(review).includes("put its result under `Existing evidence:`"),
		"review.md does not route verify-app results to Existing evidence",
	);

	const reviewing = read(".rig/playbooks/reviewing.md");
	assert.ok(
		flat(reviewing).includes(
			"Before reviewing, read any `AGENTS.md` in the repository root when present, and the brief. The rules in this card bind your review.",
		),
		"reviewing.md does not own the repository-root read",
	);
	assert.ok(
		!flat(reviewing).includes("Read the contract in `AGENTS.md` at the harness home"),
		"reviewing.md still tells a reviewer to read the harness contract",
	);

	const toolRouting = section(read("pi/AGENTS.md"), "# Tool routing");
	assert.ok(
		flat(toolRouting).includes("ones that fire outside a workflow step"),
		"the tool table intro does not scope tools outside a workflow step",
	);
	const tableLines = toolRouting.split("\n").filter((line) => line.trim().startsWith("|"));
	const rows = tableLines
		.slice(2)
		.map((line) =>
			line
				.trim()
				.split("|")
				.slice(1, -1)
				.map((cell) => cell.trim()),
		);
	assert.equal(rows.length, 2, "the tool routing table must have exactly two rows");
	assert.deepEqual(
		rows.map((row) => row[0].replaceAll("`", "")),
		["browser-sessions", "agent-state"],
		"the tool routing table rows are not browser-sessions and agent-state",
	);
	for (const row of rows) {
		assert.equal(row.length, 3, "a tool routing row does not have three cells");
		assert.notEqual(row[2], "Never", "a never-when cell still has the literal value Never");
		for (const cell of row) {
			assert.ok(!cell.includes("instruction-craft"), "instruction-craft must not be in the tool table");
			assert.ok(!cell.includes("verify-app"), "verify-app must not be in the tool table");
		}
	}
});

test("removed stale text, the Backlog block, grilling emoji, and old product routing are gone", () => {
	const files = [...instructionFiles, "README.md", ...filesUnder("docs")];
	for (const file of files) {
		const text = flat(read(file));
		assert.ok(!text.includes("edit the kit first"), `${file} still has the kit rule`);
		assert.ok(
			!text.includes("BACKLOG.MD GUIDELINES START"),
			`${file} still has the embedded Backlog block`,
		);
		assert.ok(
			!text.includes("a product choice the user will see or the plan carries an architecture sketch"),
			`${file} still has the old product-to-taste phrase`,
		);
		assert.ok(
			!text.includes(
				"send a product choice or a plan carrying an architecture sketch to `taste-reviewer`",
			),
			`${file} still has the old README product-to-taste phrase`,
		);
	}
	const grilling = read("pi/skills/grilling/SKILL.md");
	assert.ok(!grilling.includes("\u2753"), "grilling still has the question emoji");
	assert.ok(!grilling.includes("\u27A1"), "grilling still has the arrow emoji");
	assert.ok(grilling.includes("Q1 - **<question title>**"), "grilling format line is missing");
	assert.ok(
		grilling.includes("Recommendation: <your recommended answer>"),
		"grilling recommendation line is missing",
	);
});

test("workflow headings and README workflow rows share the same order", () => {
	const workflowLines = read(".rig/playbooks/workflow.md").split("\n");
	const readmeLines = read("README.md").split("\n");
	const mapping = [
		["## Resume", "Resume"],
		["1. **Write the plan.**", "1. Plan"],
		["2. **Review the plan.**", "2. Plan-review gate"],
		["3. **Build units with tests first.**", "3. Build"],
		["4. **Review.**", "4. Review"],
		["5. **Verify and stop.**", "5. Verify"],
		["6. **Hand off and commit once.**", "6. Hand off and commit once"],
	];
	let lastWorkflow = -1;
	let lastReadme = -1;
	for (const [workflowHeading, readmeCell] of mapping) {
		const workflowIndex = workflowLines.findIndex((line) => line.startsWith(workflowHeading));
		assert.ok(workflowIndex !== -1, `workflow is missing ${workflowHeading}`);
		assert.ok(workflowIndex > lastWorkflow, `workflow heading out of order: ${workflowHeading}`);
		lastWorkflow = workflowIndex;
		const readmeIndex = readmeLines.findIndex((line) => line.startsWith(`| ${readmeCell} |`));
		assert.ok(readmeIndex !== -1, `README workflow row is missing: ${readmeCell}`);
		assert.ok(readmeIndex > lastReadme, `README workflow row out of order: ${readmeCell}`);
		lastReadme = readmeIndex;
	}
});

test("each docs file owns its facts and README and design link instead of repeating", () => {
	const design = read("docs/design.md");
	for (const heading of [
		"## Rendering guarantees",
		"## Drift and check behavior",
		"## Snapshot and push rules",
	]) {
		assert.ok(!design.includes(heading), `docs/design.md still has ${heading}`);
	}
	assert.ok(design.includes("docs/rendering.md"), "docs/design.md does not link to docs/rendering.md");
	assert.ok(design.includes("docs/security.md"), "docs/design.md does not link to docs/security.md");

	const rendering = read("docs/rendering.md");
	assert.ok(
		flat(rendering).includes(
			"owns the render map, token rewrite, settings and adapter merge, drift coverage, clone guard, hermetic tests, and troubleshooting",
		),
		"docs/rendering.md does not name its owned facts",
	);
	assert.ok(
		rendering.includes("docs/design.md") && rendering.includes("docs/security.md"),
		"docs/rendering.md does not point to the design and security docs",
	);
	const security = read("docs/security.md");
	assert.ok(
		flat(security).includes(
			"owns host-only paths, literal-secret checks, and the task-code check",
		),
		"docs/security.md does not name its owned facts",
	);
	assert.ok(security.includes("docs/design.md"), "docs/security.md does not point to docs/design.md");
	assert.ok(
		rendering.includes(
			"The manager requires the clone root to be a Git worktree containing `tools/state.py` or `pi/`",
		),
		"docs/rendering.md lost the clone validation rule",
	);
	assert.ok(
		security.includes("Tracked host-only files: ...") &&
			security.includes("Nothing to commit.") &&
			security.includes("chore: update agent state"),
		"docs/security.md lost snapshot output details",
	);

	const readme = read("README.md");
	const renderSection = section(readme, "### What sync renders");
	const commandsSection = section(readme, "### Commands");
	for (const [name, text] of [
		["What sync renders", renderSection],
		["Commands", commandsSection],
	]) {
		assert.ok(
			!text.split("\n").some((line) => line.trim().startsWith("|")),
			`README ${name} still has a table`,
		);
	}
	assert.ok(
		!readme.includes("| Verb | What it does |"),
		"README still has the command table header",
	);
	assert.ok(
		renderSection.includes("docs/rendering.md"),
		"README What sync renders does not link to docs/rendering.md",
	);
	assert.ok(
		commandsSection.includes("docs/design.md") && commandsSection.includes("docs/security.md"),
		"README Commands does not link to the design and security docs",
	);

	const secrets = section(readme, "## Secrets");
	assert.ok(secrets.includes("docs/security.md"), "README Secrets does not link to docs/security.md");
	for (const hostOnly of [
		"auth.json",
		"trust.json",
		"models-store.json",
		".env.keys",
		"sessions",
		"caches",
	]) {
		assert.ok(!secrets.includes(hostOnly), `README Secrets still lists host-only name ${hostOnly}`);
	}
	for (const literalRule of [
		"$VAR",
		"!command",
		"refuses a literal",
		"never literals",
		"Keep `.env` host-only",
	]) {
		assert.ok(
			!secrets.includes(literalRule),
			`README Secrets still states the literal-secret rule: ${literalRule}`,
		);
	}
});

test("workspace routing, token links, and adapter files are present", () => {
	const token = "{{AGENT_STATE}}/.rig/playbooks/workspaces.md";
	assert.ok(
		read(".rig/playbooks/parallel.md").includes(token),
		"parallel.md does not route workspaces.md",
	);
	assert.ok(
		read("docs/design.md").includes(token),
		"docs/design.md does not link workspaces.md",
	);
	assert.ok(
		read(".rig/playbooks/workflow.md").includes(token),
		"workflow.md does not route workspaces.md",
	);
	const implementer = read("pi/agents/implementer.md");
	assert.ok(
		implementer.includes("When the brief names a workspace, edit and run commands only inside that path"),
		"implementer.md does not carry the workspace boundary rule",
	);
	assert.ok(
		!implementer.includes("{{AGENT_STATE}}/.rig/playbooks/workspaces.md"),
		"implementer.md still reads workspaces.md at run time",
	);
	assert.ok(
		read("README.md").includes(".rig/playbooks/workspaces.md"),
		"README.md does not name .rig/playbooks/workspaces.md",
	);
	const workspaces = read(".rig/playbooks/workspaces.md");
	assert.ok(workspaces.includes(".rig-env.sh"), "workspaces.md does not name .rig-env.sh");
	assert.ok(workspaces.includes(".rig-env.json"), "workspaces.md does not name .rig-env.json");
});
