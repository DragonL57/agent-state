import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

// The rig ships instructions, so the text is what an agent will do.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const flat = (text) => text.replace(/\s+/g, " ");
const lineStarting = (text, prefix) => text.split("\n").find((line) => line.startsWith(prefix));

const skillDescription =
	"Designs, audits, or revises an agentic system: its workflow, decision routing, roles, handoffs, context budget, autonomy boundaries, guardrails, review loop, and self-improvement loop. Use when building or changing a harness, an agent workflow, a multi-agent topology, or the rig that runs agents; when work stalls, loops, drops context, or ships unverified results; or when deciding whether a step needs fixed control flow or model judgment.";

test("the contract makes straight-through work the default", () => {
	const contract = flat(read("pi/AGENTS.md"));
	for (const phrase of [
		"Execute first, report after, once the plan is written and reviewed.",
		"Gather before asking.",
		"Stop only at a stop condition:",
		"Autonomous work is the default for a task plan, reviewed or under the single-file exemption",
		"A safe default is the plan default, or the conservative option when the plan names none.",
		"A verified change lands as one local commit at the end of the completed task without asking",
		"Local Git actions Git hygiene allows need no grant.",
		"Before changing the shape of this rig or another agentic system, load the",
	]) {
		assert.ok(contract.includes(phrase), `pi/AGENTS.md is missing: ${phrase}`);
	}
	for (const stale of [
		"get approval before the first edit",
		"An autonomy grant below removes the plan approval",
		"plan approval",
		"checkpoint a playbook requires",
		"places where checking with the user is allowed",
		"A verified change gets an",
		"A verified change lands as one commit in this repository on the user's go-ahead, made with",
	]) {
		assert.ok(!contract.includes(stale), `pi/AGENTS.md still has: ${stale}`);
	}
});

test("workflow and README drop the approval checkpoint and route agentic-system-design", () => {
	const workflowText = read(".rig/playbooks/workflow.md");
	const workflow = flat(workflowText);
	for (const phrase of [
		"3. **Resolve blockers and proceed.**",
		"9. **Learn and commit once.**",
		"Run the information sweep before drafting:",
		"starting from its defaults when it has 2+ steps",
		"changing this harness or another agentic system: its workflow, decision routing, agent roles, context handoff, autonomy boundaries, guardrails, review loop, or learning loop: load the `agentic-system-design` skill;",
		"Apply each plan default and each reviewer's user decision with a safe default, record the choice in the task notes, and continue.",
		"ask the whole set once in one numbered message with a recommended answer per question",
		"Land the work as one local commit without asking, made with `git commit` or `agent-state snapshot`",
	]) {
		assert.ok(workflow.includes(phrase), `workflow.md is missing: ${phrase}`);
	}
	for (const stale of [
		"Get the user's approval",
		"gets the user's approval",
		"Build nothing before the user approves the reviewed plan",
		"An autonomy grant covers this approval",
	]) {
		assert.ok(!workflow.includes(stale), `workflow.md still has: ${stale}`);
	}

	const workflowLines = workflowText.split("\n");
	const step3Line = workflowLines.findIndex((line) => line.startsWith("3. **Resolve blockers and proceed.**"));
	const step9Line = workflowLines.findIndex((line) => line.startsWith("9. **Learn and commit once.**"));
	assert.ok(step3Line < step9Line, "workflow step 3 and step 9 are out of order");

	const readme = read("README.md");
	const readmeFlat = flat(readme);
	for (const phrase of [
		"Read open observations and run a ready automatic upgrade.",
		"workflow step 9 and session startup in Resume apply safe automatic upgrades through the normal review and check gate.",
	]) {
		assert.ok(readmeFlat.includes(phrase), `README.md is missing: ${phrase}`);
	}
	const readmeLines = readme.split("\n");
	assert.ok(
		lineStarting(readme, "| 3. Resolve blockers and proceed |"),
		"README is missing the step 3 row",
	);
	assert.ok(lineStarting(readme, "| 9. Learn and commit once |"), "README is missing the step 9 row");
	assert.ok(
		!lineStarting(readme, "| 3. Get the user's approval |"),
		"README still has the approval row",
	);
	const readmeStep3Row = lineStarting(readme, "| 3. Resolve blockers and proceed |");
	const readmeStep9Row = lineStarting(readme, "| 9. Learn and commit once |");
	assert.ok(
		readmeStep3Row.includes(
			"Apply plan defaults and reviewer user decisions with a safe default; ask one numbered batch for user-only answers that have no safe default, and stop only at a stop condition in AGENTS.md.",
		),
		"README step 3 row does not carry the proceed rule",
	);
	assert.ok(
		readmeStep9Row.includes("Run the retrospective and automatic upgrade gate") &&
			readmeStep9Row.includes("make one local commit without asking") &&
			readmeStep9Row.includes("the entered or resolved observations named, or observations: none"),
		"README step 9 row does not carry the learn-and-commit rule",
	);
	const readmeStep3 = readmeLines.findIndex((line) => line.startsWith("| 3. Resolve blockers and proceed |"));
	const readmeStep9 = readmeLines.findIndex((line) => line.startsWith("| 9. Learn and commit once |"));
	assert.ok(readmeStep3 < readmeStep9, "README step 3 and step 9 rows are out of order");
	assert.ok(!readmeFlat.includes("Get the user's approval"), "README still mentions the approval gate");
	assert.ok(!readmeFlat.includes("plan ready for approval"), "README still says the plan awaits approval");
	const skillsRow = lineStarting(readme, "| Skills |");
	assert.ok(skillsRow, "README is missing the skills row");
	assert.ok(skillsRow.includes("agentic-system-design"), "README skills row does not name agentic-system-design");
});

test("review playbooks decide findings without checkpoints", () => {
	const review = flat(read(".rig/playbooks/review.md"));
	for (const phrase of [
		"double the budget once",
		"apply the plan default, or the conservative option when the plan names none",
	]) {
		assert.ok(review.includes(phrase), `review.md is missing: ${phrase}`);
	}
	for (const stale of ["Bring every such choice", "ask the user with a decision-changing question"]) {
		assert.ok(!review.includes(stale), `review.md still has: ${stale}`);
	}

	const reviewing = flat(read(".rig/playbooks/reviewing.md"));
	for (const phrase of [
		"State the options, what each one adds or costs, and your recommended default",
		"Do not keep a change with an open",
	]) {
		assert.ok(reviewing.includes(phrase), `reviewing.md is missing: ${phrase}`);
	}
	for (const stale of [
		"leave the choice to the user",
		"settles user decisions with the user",
		"Admit a change that fails",
	]) {
		assert.ok(!reviewing.includes(stale), `reviewing.md still has: ${stale}`);
	}

	const implementer = flat(read("pi/agents/implementer.md"));
	assert.ok(
		implementer.includes("follow `{{AGENT_STATE}}/.rig/playbooks/debugging.md`"),
		"implementer.md does not route to the debugging playbook",
	);
	assert.ok(!implementer.includes("approved plan"), "implementer.md still says approved plan");

	const worktreeParagraph = read(".rig/playbooks/parallel.md")
		.split(/\n\s*\n/)
		.map((paragraph) => flat(paragraph))
		.find((paragraph) => paragraph.includes("Before worktree units spawn, the orchestrator commits the session's foundation"));
	assert.ok(worktreeParagraph, "parallel.md is missing the worktree paragraph");
	assert.ok(
		worktreeParagraph.includes("no user approval is needed for that local commit"),
		"parallel.md worktree paragraph does not say the local commit needs no approval",
	);
	assert.ok(
		!worktreeParagraph.includes("needs the user's approval"),
		"parallel.md worktree paragraph still requires approval for the commit",
	);
});

test("the observation playbook and README define the learning loop", () => {
	const observationsText = read(".rig/playbooks/observations.md");
	const observations = flat(observationsText);
	const headingLines = observationsText.split("\n").map((line) => line.trim());
	for (const heading of ["## Capture at the moment", "## Drain the queue", "## Automatic upgrade"]) {
		assert.ok(headingLines.includes(heading), `observations.md is missing ${heading}`);
	}
	for (const phrase of [
		"A single unverified opinion stays open",
		"Every edited path is outside the sensitive-path list in `pi/HARNESS.md`",
		"two failed fix attempts",
		"one local commit",
		"npm run check",
		"An automatic upgrade ends after its own commit",
		'`python3 -I "$AGENT_STATE_DIR/tools/observe.py" new`',
	]) {
		assert.ok(observations.includes(phrase), `observations.md is missing: ${phrase}`);
	}
	for (const stale of ["## Work in a worktree", "On approval, merge the branch to main"]) {
		assert.ok(!observations.includes(stale), `observations.md still has: ${stale}`);
	}

	const readme = flat(read("observations/README.md"));
	for (const phrase of ["workflow step 9", "Resume", "automatic upgrade"]) {
		assert.ok(readme.includes(phrase), `observations/README.md is missing: ${phrase}`);
	}
});

test("the agentic-system-design skill has the required shape and is routed", () => {
	const skillPath = "pi/skills/agentic-system-design/SKILL.md";
	assert.ok(existsSync(new URL(`../${skillPath}`, import.meta.url)), `${skillPath} does not exist`);
	const skill = read(skillPath);
	const frontmatter = skill.match(/^---\n([\s\S]*?)\n---/);
	assert.ok(frontmatter, "SKILL.md has no frontmatter");
	const descriptionLine = frontmatter[1]
		.split("\n")
		.find((line) => line.startsWith("description:"));
	assert.ok(descriptionLine, "SKILL.md has no description");
	const rawDescription = descriptionLine.replace(/^description:\s*/, "").trim();
	const description = rawDescription.startsWith('"') ? JSON.parse(rawDescription) : rawDescription;
	assert.equal(description, skillDescription, "SKILL.md does not have the exact description");
	const headings = [
		"## Model the flow first",
		"## Write decisions as rows",
		"## Run straight through",
		"## Gather context and hand off state",
		"## Verify before calling done",
		"## Guard the irreversible",
		"## Make the system learn",
		"## Audit a harness",
		"## Failure modes",
		"## References",
	];
	const lines = skill.split("\n").map((line) => line.trim());
	let lastHeading = -1;
	for (const heading of headings) {
		const index = lines.indexOf(heading);
		assert.ok(index !== -1, `SKILL.md is missing ${heading}`);
		assert.ok(index > lastHeading, `SKILL.md has ${heading} out of order`);
		lastHeading = index;
	}
	const lineCount = skill.trimEnd().split("\n").length;
	assert.ok(lineCount < 500, `SKILL.md is ${lineCount} lines, at or above 500`);

	const patternsPath = "pi/skills/agentic-system-design/references/patterns.md";
	const sourcesPath = "pi/skills/agentic-system-design/references/sources.md";
	assert.ok(existsSync(new URL(`../${patternsPath}`, import.meta.url)), `${patternsPath} does not exist`);
	assert.ok(existsSync(new URL(`../${sourcesPath}`, import.meta.url)), `${sourcesPath} does not exist`);
	const patterns = read(patternsPath);
	assert.ok(/^##\s+Contents\b/im.test(patterns), "patterns.md has no contents list");
	const tableHeader = patterns
		.split("\n")
		.find((line) => line.trim().startsWith("|") && line.includes("moment") && line.includes("condition"));
	assert.ok(tableHeader, "patterns.md has no decision-table header");
	for (const column of ["moment", "condition", "owner", "action", "artifact", "check", "on failure"]) {
		assert.ok(tableHeader.includes(column), `patterns.md decision table is missing column: ${column}`);
	}
	const sources = read(sourcesPath);
	for (const url of [
		"https://www.anthropic.com/research/building-effective-agents",
		"https://www.anthropic.com/research/effective-context-engineering-for-ai-agents",
		"https://www.anthropic.com/research/demystifying-evals-for-ai-agents",
		"https://www.anthropic.com/research/equipping-agents-for-the-real-world-with-agent-skills",
		"https://github.com/humanlayer/12-factor-agents",
		"https://arxiv.org/abs/2510.04618",
		"https://arxiv.org/abs/2303.11366",
		"https://arxiv.org/abs/2608.03392",
		"https://arxiv.org/abs/2611.22299",
		"https://arxiv.org/abs/2612.07455",
		"https://arxiv.org/abs/2610.02616",
	]) {
		assert.ok(sources.includes(url), `sources.md is missing ${url}`);
	}
	for (const file of [
		".rig/playbooks/workflow.md",
		"pi/AGENTS.md",
		"pi/skills/instruction-craft/SKILL.md",
		"README.md",
	]) {
		assert.ok(flat(read(file)).includes("agentic-system-design"), `${file} does not name agentic-system-design`);
	}
});
