import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

// The rig ships instructions, so the text is what an agent will do.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const flat = (text) => text.replace(/\s+/g, " ");

const section = (text, heading) => {
	const lines = text.split("\n");
	const start = lines.findIndex((line) => line.trim() === heading);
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
};

const mermaidBlocks = (text) => [...text.matchAll(/```mermaid\n([\s\S]*?)\n```/g)].map((match) => match[1]);

const nodeRef = String.raw`([A-Z][A-Z0-9]*)(?:\["[^"]*"\]|\{"[^"]*"\})?`;
const edgePattern = new RegExp(String.raw`^${nodeRef}\s+-->(?:\|"([^"]+)"\|)?\s+${nodeRef}$`);
const declarationPattern = /^([A-Z][A-Z0-9]*)(?:\["[^"]*"\]|\{"[^"]*"\})$/;

const assertMermaidBlock = (block) => {
	const lines = block.trim().split("\n").map((line) => line.trim()).filter(Boolean);
	assert.ok(lines.length >= 2, "a mermaid block has no flowchart statement lines");
	assert.match(lines[0], /^flowchart (TD|LR)$/, "a mermaid block does not start with flowchart");
	const edges = [];
	for (const line of lines.slice(1)) {
		assert.equal((line.match(/"/g) ?? []).length % 2, 0, `unbalanced quotes: ${line}`);
		const unquoted = line.replace(/"[^"]*"/g, "");
		const stack = [];
		const closing = { ")": "(", "]": "[", "}": "{" };
		for (const char of unquoted) {
			if ("([{".includes(char)) stack.push(char);
			if (")]}".includes(char)) {
				assert.equal(stack.pop(), closing[char], `unbalanced bracket in mermaid line: ${line}`);
			}
		}
		assert.equal(stack.length, 0, `unbalanced bracket in mermaid line: ${line}`);
		const edge = line.match(edgePattern);
		if (edge) {
			const [, from, label, to] = edge;
			edges.push({
				from: from.match(/^[A-Z][A-Z0-9]*/)[0],
				to: to.match(/^[A-Z][A-Z0-9]*/)[0],
				label: label ?? null,
			});
			continue;
		}
		assert.match(line, declarationPattern, `invalid mermaid statement: ${line}`);
	}
	return { direction: lines[0].split(" ")[1], edges, text: lines.join("\n") };
};

const edgeFor = (edges, from, to) => {
	const found = edges.filter((edge) => edge.from === from && edge.to === to);
	assert.equal(found.length, 1, `missing required edge ${from}->${to}`);
	return found[0];
};

const edgeTuples = (edges) =>
	edges
		.map(({ from, to, label }) => `${from}->${to} (${label ?? "no label"})`)
		.sort();

const hasToken = (text, token) =>
	new RegExp(`(?:^|[^A-Za-z0-9_-])${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:$|[^A-Za-z0-9_-])`).test(text);

const assertDecision = (id) => {
	const decisions = readdirSync(new URL("../backlog/decisions/", import.meta.url));
	const file = decisions.find((name) => name.startsWith(id));
	assert.ok(file, `${id} is missing`);
	const text = read(`backlog/decisions/${file}`);
	const frontmatter = text.match(/^---\n([\s\S]*?)\n---/);
	assert.ok(frontmatter, `${id} has no frontmatter`);
	assert.ok(frontmatter[1].includes(`id: ${id}`), `${id} frontmatter lost its id`);
	for (const heading of ["## Context", "## Decision", "## Alternatives", "## Consequences"]) {
		assert.ok(text.includes(`\n${heading}\n`), `${id} is missing ${heading}`);
	}
	return { frontmatter, text, flatText: flat(text) };
};

const changelogEntry = (taskId) => {
	const unreleased = section(read("CHANGELOG.md"), "## [Unreleased]");
	assert.ok(unreleased.includes(`### ${taskId}`), `the [Unreleased] section has no ### ${taskId} entry`);
	const lines = unreleased.split("\n");
	const heading = lines.findIndex((line) => line.startsWith(`### ${taskId}`));
	const end = lines.findIndex((line, index) => index > heading && /^#{2,3}\s/.test(line));
	return lines.slice(heading + 1, end === -1 ? lines.length : end).join("\n");
};

test("assertMermaidBlock rejects malformed Mermaid statements", () => {
	for (const block of [
		"flowchart TD\nA -> B",
		"flowchart TD\nA --- B",
		"flowchart TD\nA -->|pass| B",
		"flowchart TD\nA -->",
		'flowchart TD\nA["unbalanced --> B',
		'flowchart TD\nA{"unbalanced" --> B',
		'flowchart TD\nA{"x" --> B["y"]',
	]) {
		assert.throws(() => assertMermaidBlock(block), "a malformed Mermaid block passed validation");
	}
});

test("README defines the graph concept and draws the run and policy graphs", () => {
	const readme = read("README.md");
	const how = readme.indexOf("\n## How the rig is put together\n");
	const graph = readme.indexOf("\n## The rig as a graph\n");
	const workflow = readme.indexOf("\n## The rig workflow\n");
	assert.ok(how !== -1 && graph !== -1 && workflow !== -1, "README is missing a graph or workflow heading");
	assert.ok(how < graph && graph < workflow, "README graph section is not between the setup and workflow sections");

	const graphSectionRaw = section(readme, "## The rig as a graph");
	const graphSection = flat(graphSectionRaw);
	for (const phrase of [
		"The rig is an agentic computation graph",
		"Both drawings below are Mermaid.",
		"**Node:** one workflow step or one planned unit.",
		"**Edge:** the handoff from one node to the next.",
		"**Gate:** a command or read-back whose output picks the edge.",
		"**Scheduler:** the orchestrator session that runs `tools/riglog.py next` to pick the next node from the ledger and records each mark.",
		"**Loop:** a rework edge that re-enters an earlier node, with a fixed two-round budget on the plan-review and review must-fix edges; the review must-fix edge resumes the unit's implementer and the raising reviewer's sessions.",
		"`.rig/playbooks/workflow.md` owns the binding procedure",
		"`tools/riglog.py` records one mark per node in the host-local ledger",
		"The run graph starts at Resume and ends at one local commit or a stop condition, over six phases: `plan` -> `plan-review` -> `build` -> `review` -> `verify` -> `commit`.",
		"`tools/riglog.py mark` enforces the run graph transitions, records a `--skip` only with a non-empty `--note`, and `tools/riglog.py next` reads a trailing `stop` through to the resume node.",
		"`tools/riglog.py mark` enforces the successor table, the owning-node fail returns, the first-mark note rule, the two `--skip` cases with a non-empty `--note`, and the recovery ban that rejects skips while a fail return is unresolved; `tools/riglog.py next` reads a trailing `stop` through to the resume mark, keeps a cap-reached stop with its cap reason, and lists the owning-node marks after a failed verify.",
		"Handoff records the phase chain as `Phases: <phase> -> ...` in the task notes, and when the ledger has no marks for the task Resume falls back to that chain: it records the phase after the last phase with `--note <chain>`, reads through a trailing `stop` to take the successor of the phase before it, and treats a chain ending at `commit` as done with no mark. On a task with no marks on this host, the first mark is `plan`, or `stop`; any other phase in the chain, including `commit`, needs a non-empty `--note` naming that chain.",
		"The policy graph shows where policy edits come from.",
		"A gate that allows one cluster of observations with the same target updates one existing playbook, agent, skill, doc, or focused check; a contract change stays at the stop condition.",
		"two failed fix attempts",
	]) {
		assert.ok(graphSection.includes(phrase), `README graph section is missing: ${phrase}`);
	}
	assert.ok(
		graphSection.includes("the review must-fix loop re-enters step 3 and resumes the unit's implementer and the raising reviewer's sessions for at most two rounds, and a failed verify returns to `plan` or `build` before the run reaches `review` again."),
		"README graph paragraph does not describe the resumed review handoff",
	);
	const definitions = graphSectionRaw
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => /^- \*\*(Node|Edge|Gate|Scheduler|Loop):\*\* /.test(line));
	assert.equal(definitions.length, 5, "README graph section does not carry exactly five node, edge, gate, scheduler, and loop definitions");

	const blocks = mermaidBlocks(graphSectionRaw);
	assert.ok(blocks.length >= 2, "README graph section needs at least two mermaid blocks");
	const parsed = blocks.map((block) => assertMermaidBlock(block));
	const runBlock = blocks.find((block) => block.startsWith("flowchart TD"));
	const policyBlock = blocks.find((block) => block.startsWith("flowchart LR"));
	assert.ok(runBlock, "the run graph is not a flowchart TD");
	assert.ok(policyBlock, "the policy graph is not a flowchart LR");
	const run = parsed.find((block) => block.direction === "TD");
	const policy = parsed.find((block) => block.direction === "LR");

	for (const phrase of [
		'"Resume: no mark"',
		'"1 Plan with plan-swarm"',
		'"check-plan gate"',
		'"3 Build units with build-review"',
		'"implementer-check gate"',
		'"6 Hand off and commit"',
		'STOP["Stop to user"]',
		'max 2 rounds',
	]) {
		assert.ok(runBlock.includes(phrase), `the run graph is missing: ${phrase}`);
	}

	assert.equal(edgeFor(run.edges, "R", "S1").label, null);
	assert.equal(edgeFor(run.edges, "S1", "G1").label, null);
	assert.equal(edgeFor(run.edges, "G1", "S2").label, "pass: mark plan");
	assert.equal(edgeFor(run.edges, "G1", "S1").label, "fail: return to plan");
	assert.equal(edgeFor(run.edges, "S2", "G2").label, null);
	const planReviewBack = edgeFor(run.edges, "G2", "S1").label;
	assert.ok(planReviewBack.includes("max 2 rounds"), `plan review back edge has no budget: ${planReviewBack}`);
	assert.equal(edgeFor(run.edges, "G2", "S3").label, "clean: mark plan-review");
	assert.equal(edgeFor(run.edges, "S3", "G3").label, null);
	assert.equal(edgeFor(run.edges, "G3", "S3").label, "fail: rework unit");
	assert.equal(edgeFor(run.edges, "G3", "S4").label, "pass: mark build");
	assert.equal(edgeFor(run.edges, "S4", "G4").label, null);
	const reviewBack = edgeFor(run.edges, "G4", "S3").label;
	assert.ok(reviewBack.includes("max 2 rounds"), `review back edge has no budget: ${reviewBack}`);
	assert.notEqual(planReviewBack, reviewBack, "the two loop edge budget labels are identical");
	assert.equal(edgeFor(run.edges, "G4", "S5").label, "clean: mark review");
	assert.equal(edgeFor(run.edges, "S5", "G5").label, null);
	assert.equal(edgeFor(run.edges, "G5", "S1").label, "fail: plan defect");
	assert.equal(edgeFor(run.edges, "G5", "S3").label, "fail: build defect");
	assert.equal(edgeFor(run.edges, "G5", "S6").label, "pass: mark verify");
	assert.equal(edgeFor(run.edges, "S6", "DONE").label, "mark commit");
	assert.equal(edgeFor(run.edges, "S1", "STOP").label, "stop condition: mark stop");
	assert.equal(edgeFor(run.edges, "S3", "STOP").label, "stop condition: mark stop");
	assert.equal(edgeFor(run.edges, "STOP", "USER").label, null);

	for (const phrase of [
		'"Host-local ledger events.jsonl"',
		'"Automatic upgrade gate"',
		'"Policy: playbooks, agents, skills, docs, checks"',
		'"Run graph: Resume to commit"',
		'"allowed: one cluster',
		'two failed fix attempts',
	]) {
		assert.ok(policyBlock.includes(phrase), `the policy graph is missing: ${phrase}`);
	}
	assert.equal(edgeFor(policy.edges, "LEDGER", "REPORT").label, null);
	assert.equal(edgeFor(policy.edges, "OBS", "OBSBRIEF").label, null);
	assert.equal(edgeFor(policy.edges, "REPORT", "GATE").label, null);
	assert.equal(edgeFor(policy.edges, "OBSBRIEF", "GATE").label, null);
	const allowed = edgeFor(policy.edges, "GATE", "POLICY").label;
	assert.ok(allowed.includes("allowed: one cluster"), `the allowed edge is not one cluster: ${allowed}`);
	const blocked = edgeFor(policy.edges, "GATE", "OBS").label;
	assert.ok(blocked.includes("blocked"), `the gate has no blocked edge: ${blocked}`);
	assert.ok(blocked.includes("two failed fix attempts"), `the blocked edge has no fix-attempt budget: ${blocked}`);
	assert.ok(blocked.includes("contract change"), `the blocked edge does not name the contract-change stop: ${blocked}`);
	assert.equal(edgeFor(policy.edges, "POLICY", "RUN").label, "read on Resume");
	assert.equal(edgeFor(policy.edges, "RUN", "LEDGER").label, "each node writes a mark");

	assert.deepEqual(
		edgeTuples(run.edges),
		[
			"R->S1 (no label)",
			"S1->G1 (no label)",
			"G1->S2 (pass: mark plan)",
			"G1->S1 (fail: return to plan)",
			"S2->G2 (no label)",
			"G2->S1 (must-fix: back to plan, max 2 rounds)",
			"G2->S3 (clean: mark plan-review)",
			"S3->G3 (no label)",
			"G3->S3 (fail: rework unit)",
			"G3->S4 (pass: mark build)",
			"S4->G4 (no label)",
			"G4->S3 (must-fix: back to build, resume implementer, max 2 rounds)",
			"G4->S5 (clean: mark review)",
			"S5->G5 (no label)",
			"G5->S1 (fail: plan defect)",
			"G5->S3 (fail: build defect)",
			"G5->S6 (pass: mark verify)",
			"S6->DONE (mark commit)",
			"S1->STOP (stop condition: mark stop)",
			"S3->STOP (stop condition: mark stop)",
			"STOP->USER (no label)",
		].sort(),
		"the run graph edge set changed",
	);
	assert.deepEqual(
		edgeTuples(policy.edges),
		[
			"LEDGER->REPORT (no label)",
			"OBS->OBSBRIEF (no label)",
			"REPORT->GATE (no label)",
			"OBSBRIEF->GATE (no label)",
			"GATE->POLICY (allowed: one cluster of the same target)",
			"GATE->OBS (blocked, contract change, or two failed fix attempts: leave open)",
			"POLICY->RUN (read on Resume)",
			"RUN->LEDGER (each node writes a mark)",
		].sort(),
		"the policy graph edge set changed",
	);
});

test("README Repository layout row names riglog commands, ledger directory chain, and deletion rule", () => {
	const layout = section(read("README.md"), "## Repository layout");
	const row = layout.split("\n").find((line) => line.startsWith("tools/riglog.py"));
	assert.ok(row, "the Repository layout block is missing the tools/riglog.py row");
	for (const command of ["mark", "next", "check-plan", "report", "brief", "graph", "check"]) {
		assert.ok(hasToken(row, command), `the riglog layout row does not name ${command} as a delimited token`);
	}
	assert.match(
		row,
		/ledger directory at \$RIG_LOG_DIR, else \$XDG_STATE_HOME\/rig\/ledger, else ~\/\.local\/state\/rig\/ledger, holding events\.jsonl/,
		"the riglog layout row does not name the ledger directory chain holding events.jsonl",
	);
	for (const path of [
		"$RIG_LOG_DIR",
		"$XDG_STATE_HOME/rig/ledger",
		"~/.local/state/rig/ledger",
		"events.jsonl",
	]) {
		assert.ok(row.includes(path), `the riglog layout row does not name ${path}`);
	}
	assert.ok(
		row.includes("deleting the ledger directory shown by brief resets the record"),
		"the riglog layout row does not name ledger deletion",
	);
});

test("workflow.md carries the strict run graph, loop budgets, gate, and branch routes", () => {
	const workflow = read(".rig/playbooks/workflow.md");
	assert.ok(
		workflow.indexOf("\n## The run graph\n") < workflow.indexOf("\n## Roles\n"),
		"## The run graph is not before ## Roles",
	);
	const graph = flat(section(workflow, "## The run graph"));
	for (const phrase of [
		"Resume is the entry node and writes no mark.",
		"One node is each numbered step 1 through 6, in fixed order; no node is merged or added, and a node is skipped only through one of the two skip cases in this section, including the single-file exemption in `AGENTS.md`.",
		"Each node runs once per pass and writes its artifact and its mark.",
		"A budgeted loop edge (plan review to plan, review must-fix to build) re-enters only its owning node within its two-round budget; the observation upgrade to policy stops at two failed fix attempts. A gate failure return repeats only to fix the failed check.",
		"Every gate is a command or read-back whose output is the edge: a failed check returns to the node that owns the fix.",
		"A skipped node does not run and is recorded in the `skipped` field of the mark that passes over it.",
		"`tools/riglog.py mark` enforces this graph at write time: the normal successors run `plan` -> `plan-review` -> `build` -> `review` -> `verify` -> `commit`, and `commit` has no successor.",
		"a failed `verify` returns to one of its owning nodes, `plan` or `build`, and after the fix the run reaches `review` again through `build` before `verify`.",
		"A rejected mark exits 2, appends nothing, names every allowed next phase or that the task is done at `commit`, and points at `next --task <TASK-id>`.",
		"`--status ok` and `--status fail` are accepted only on `plan-review`, `review`, and `verify`; omitting `--status` writes no `status` key.",
		"A task whose last stored mark is a legacy phase advances into the current chain: `proceed`, `invariants`, or `dispatch` to `build`, and `handoff` to `commit`, with no `--skip`.",
		"`--skip <phase,phase>` on `mark` lists the exact phases passed over between the normal next phase and the requested phase, in chain order, and requires a non-empty `--note`; the record stores them in `skipped`.",
		"The two skip cases are `plan-review` for the single-file exemption in `AGENTS.md` and `review` for the single-file exemption in `AGENTS.md`.",
		"`--skip` is rejected on a first mark, on a fail return, on `stop`, from a stopped state, and while any fail return is unresolved.",
		"A fail return is unresolved from a `fail` mark on `plan-review`, `review`, or `verify` until that same phase records without `fail`; while any fail return is unresolved, `mark` rejects `--skip` and names the unresolved phase.",
		"`mark stop` is legal after any phase except `commit` and is not legal as a second consecutive `stop`; the transition check and `next` read trailing `stop` marks through to the marks before them, so a stopped task resumes at the mark its pre-stop state reaches, and `next` prints that resume mark command or the owning-node marks after a failed verify on the stopped line.",
		"A stop after a fail cap keeps the cap stopped payload and adds the stop note, and its human line prints no mark command.",
		"On a task with no marks on this host, the first mark is `plan`, or `stop`; any other phase in the chain, including `commit`, is a first mark only with a non-empty `--note` naming the task's recorded phase chain.",
		"The branch edges are:",
		"Step 1 (plan) check-plan gate: passes to step 2, or returns to step 1.",
		"Step 2 (plan-review): a must-fix verdict returns to step 1, or proceeds to step 3.",
		"Step 3 (build) implementer-check gate through the build-review pipeline: passes to step 4, or a failed check returns to step 3.",
		"Step 4 (review): a must-fix verdict returns to step 3 and resumes the unit's implementer session, or proceeds to step 5.",
		"Step 5 (verify): a failed check returns to step 1 on a plan defect or the step 3 node on a build defect, or proceeds to step 6.",
		"Step 6 (commit): finishes the run.",
		"When the repository has `backlog/`, step 1 completes only when `python3 -I \"$AGENT_STATE_DIR/tools/riglog.py\" check-plan <TASK-id>` exits 0. Without `backlog/`, step 1 keeps the plan and its `### Graph` block in the task note and skips the gate.",
		"Three loop edges carry a budget:",
		"Plan review to plan: a must-fix verdict re-enters step 1 for at most two rounds; at the second round apply the must-fix and record `plan-review` with `--status ok` per step 2, while a second fail mark reaches the cap and stops at a stop condition in `AGENTS.md`.",
		"Review must-fix to implementer: a must-fix verdict re-enters step 3 for at most two rounds and resumes the unit's implementer session; the correction check resumes the raising reviewer's session with only the delta; reaching the cap stops at a stop condition in `AGENTS.md`.",
		"Observation upgrade to policy: the automatic upgrade pass in `{{AGENT_STATE}}/.rig/playbooks/observations.md` stops at two failed fix attempts on the same edit, as that playbook states.",
	]) {
		assert.ok(graph.includes(phrase), `workflow.md run graph is missing: ${phrase}`);
	}
	for (const phase of ["plan", "plan-review", "build", "review", "verify", "commit", "stop"]) {
		assert.ok(graph.includes(`\`${phase}\``), `workflow.md run graph does not name phase ${phase}`);
	}
	assert.ok(graph.includes("at a stop condition in `AGENTS.md`"), "workflow run graph does not name the stop condition note");
});

test("workflow.md numbers each step with its ledger marks and keeps the gate in one home", () => {
	const workflow = read(".rig/playbooks/workflow.md");
	const steps = [
		["1. **Write the plan.**", "2. **Review the plan.**", ["plan"]],
		["2. **Review the plan.**", "3. **Build units with tests first.**", ["plan-review"]],
		["3. **Build units with tests first.**", "4. **Review.**", ["build"]],
		["4. **Review.**", "5. **Verify and stop.**", ["review"]],
		["5. **Verify and stop.**", "6. **Hand off and commit once.**", ["verify"]],
		["6. **Hand off and commit once.**", null, ["commit"]],
	];
	const markRegex = /python3 -I "\$AGENT_STATE_DIR\/tools\/riglog\.py" mark ([a-z-]+) --task <TASK-id>/g;
	const allPhases = steps.flatMap(([, , phases]) => phases);
	const slices = new Map();
	for (const [startHeading, endHeading, expected] of steps) {
		const start = workflow.indexOf(startHeading);
		assert.ok(start !== -1, `workflow.md is missing ${startHeading}`);
		const end = endHeading ? workflow.indexOf(endHeading) : workflow.length;
		assert.ok(end > start, `workflow.md step order is broken before ${endHeading}`);
		const slice = flat(workflow.slice(start, end));
		slices.set(startHeading, slice);
		const phases = [...slice.matchAll(markRegex)].map((match) => match[1]);
		assert.deepEqual([...phases].sort(), [...expected].sort(), `workflow.md ${startHeading} does not carry exactly its mark phases`);
		for (const other of allPhases) {
			if (!expected.includes(other)) {
				assert.ok(!slice.includes(`mark ${other} --task <TASK-id>`), `workflow.md ${startHeading} carries another step's ${other} mark`);
			}
		}
	}
	for (const phase of allPhases) {
		const owner = steps.filter(([startHeading, , expected]) => expected.includes(phase));
		assert.equal(owner.length, 1, `phase ${phase} does not have one owning step`);
		assert.ok(owner[0][2].includes(phase), `phase ${phase} does not names its owning step`);
	}

	const stepOne = slices.get("1. **Write the plan.**");
	assert.ok(stepOne.includes("mandatory `### Graph` block"), "workflow step 1 does not require the mandatory ### Graph block");
	assert.ok(stepOne.includes("check-plan gate"), "workflow step 1 does not name the check-plan gate");
	assert.ok(
		stepOne.includes("The plan carries the mandatory `### Graph` block below, and step 1 runs the check-plan gate stated in `## The run graph`."),
		"workflow step 1 does not point at the run graph's check-plan gate",
	);
	assert.ok(!stepOne.includes("check-plan <TASK-id>"), "workflow step 1 repeats the check-plan command");
	assert.ok(!stepOne.includes("Without `backlog/`"), "workflow step 1 repeats the no-backlog branch");
	assert.ok(
		stepOne.includes("The `Fan-out:` line sits after the closing fence, outside the fenced `rig-graph` block."),
		"workflow step 1 does not put the Fan-out line outside the fenced block",
	);
	for (const phrase of [
		"End the plan with its `Fan-out:` line, in the form `Fan-out: F first; A, B, C after F in one message`.",
		"When no unit waits, write `Fan-out: A, B, C in one message`.",
		"When the work does not split, write `Fan-out: one unit, because <the one file or key>`.",
		"When two or more ready units run serially, the line names why in one clause.",
	]) {
		assert.ok(stepOne.includes(phrase), `workflow step 1 is missing pinned Fan-out text: ${phrase}`);
	}
	const stepThree = slices.get("3. **Build units with tests first.**");
	assert.ok(stepThree.includes("For shipping code, write the invariants as failing tests and watch them fail"), "workflow step 3 does not require failing tests first");
	assert.ok(stepThree.includes("compute the wait-ordered waves from the validated `### Graph` and invoke the saved `build-review` workflow by name through `SubagentWorkflow` with `{task, plan, waves}`"), "workflow step 3 does not invoke build-review with waves");
	assert.ok(stepThree.includes("Pass only shared-checkout units to the workflow; a worktree or workspace unit runs with named `Agent` calls and its isolation."), "workflow step 3 does not keep worktree and workspace units out of the pipeline");
	assert.ok(stepThree.includes("fall back to named `Agent` calls with the same briefs, and report the substitution as a defect in the run's report."), "workflow step 3 does not record the pipeline fallback");
	const stepFour = slices.get("4. **Review.**");
	assert.ok(stepFour.includes("When a must-fix verdict returns the work to step 3, add `--status fail` to the mark command."), "workflow step 4 does not name the review fail mark");
	assert.ok(stepFour.includes("review-coordinator"), "workflow step 4 does not name the review coordinator");
	const stepFive = slices.get("5. **Verify and stop.**");
	assert.ok(
		stepFive.includes(
			"After a failed verify mark, re-enter its owning node, `plan` or `build`, fix the defect (a step 1 plan defect or a step 3 build defect), and reach `review` again before recording `verify`; see `## The run graph`.",
		),
		"workflow step 5 does not name the owning-node return and review rerun",
	);
	const stepSix = slices.get("6. **Hand off and commit once.**");
	assert.ok(
		stepSix.includes(
			'Append the recorded phase chain to the task notes as `Phases: <phase> -> ...`, joining the `phase` values of the `marks` array in order from `python3 -I "$AGENT_STATE_DIR/tools/riglog.py" graph --task <TASK-id> --json`.',
		),
		"workflow step 6 does not append the recorded phase chain",
	);
});

test("spec-reviewer scopes a plan review to routed rules and the readiness card", () => {
	const spec = read("pi/agents/spec-reviewer.md");
	for (const include of [
		"{{include: .rig/playbooks/core-rules.md}}",
		"{{include: .rig/playbooks/reviewing.md}}",
		"{{include: .rig/playbooks/product.md}}",
	]) {
		assert.ok(spec.includes(include), `spec-reviewer.md does not compile ${include}`);
	}
	assert.ok(!spec.includes("{{include: .rig/playbooks/security.md}}"), "spec-reviewer.md still compiles the security checklist");
	assert.ok(!spec.includes("{{include: .rig/playbooks/performance.md}}"), "spec-reviewer.md still compiles the performance checklist");
	assert.ok(!/- \*\*S7\*\*/.test(spec), "spec-reviewer.md still owns S7");
	assert.ok(!/- \*\*S8\*\*/.test(spec), "spec-reviewer.md still owns S8");
	assert.ok(
		flat(spec).includes(
			"For a plan review, judge the supplied plan-readiness card and the plan against S1, S2, and S4 and the routed check S6 when the plan routes the product rules; there is no diff to trace.",
		),
		"spec-reviewer.md does not scope a plan review and its card input",
	);
});

test("workflow step 1 defines the plan-readiness card and step 2 briefs with it", () => {
	const workflowRaw = read(".rig/playbooks/workflow.md");
	const stepOneStart = workflowRaw.indexOf("1. **Write the plan.**");
	const stepTwoStart = workflowRaw.indexOf("2. **Review the plan.**");
	const stepThreeStart = workflowRaw.indexOf("3. **Build units with tests first.**");
	assert.ok(stepOneStart !== -1 && stepTwoStart > stepOneStart && stepThreeStart > stepTwoStart, "workflow steps 1-3 are missing");
	const stepOneRaw = workflowRaw.slice(stepOneStart, stepTwoStart);
	assert.ok(
		flat(stepOneRaw).includes("The plan carries a plan-readiness card of at most 12 lines as a fenced block at the start of its plan, one field per line:"),
		"workflow step 1 does not define the plan-readiness card template",
	);
	const cardBlock = stepOneRaw.match(/plan-readiness card of at most 12 lines[\s\S]*?```text\n([\s\S]*?)\n\s*```/);
	assert.ok(cardBlock, "workflow step 1 has no plan-readiness card fenced block");
	const cardLines = cardBlock[1].split("\n").map((line) => line.trim());
	assert.ok(cardLines.length <= 12, `the plan-readiness card has ${cardLines.length} lines, over the 12-line cap`);
	for (const line of cardLines) {
		assert.match(line, /^[A-Z][A-Za-z ]+: \S/, `malformed plan-readiness card line: ${line}`);
	}
	assert.deepEqual(
		cardLines.map((line) => line.slice(0, line.indexOf(":"))),
		["Goal", "Scope", "Requirements", "Files", "Units and waits", "Routed playbooks", "Defaults", "Out of scope", "Risks", "Checks"],
		"the plan-readiness card fields changed or left their order",
	);
	const stepTwo = flat(workflowRaw.slice(stepTwoStart, stepThreeStart));
	assert.ok(
		stepTwo.includes(
			"Send the plan-review brief through the template in `{{AGENT_STATE}}/.rig/playbooks/review.md`: it carries the plan's plan-readiness card and a `Check:` line naming the `check-plan` gate result (`gate skipped: no backlog/` when the repository has no `backlog/`), not the whole task.",
		),
		"workflow step 2 does not send the card and Check line in the plan-review brief",
	);
});

test("review.md step 2 and the Brief template carry the plan-readiness card and Check line", () => {
	const reviewRaw = read(".rig/playbooks/review.md");
	const stepTwoStart = reviewRaw.indexOf("2. **Brief each reviewer**");
	const stepThreeStart = reviewRaw.indexOf("3. **Set the budget**");
	assert.ok(stepTwoStart !== -1 && stepThreeStart > stepTwoStart, "review.md step 2 is missing");
	assert.ok(
		flat(reviewRaw.slice(stepTwoStart, stepThreeStart)).includes(
			"For a plan review, put the plan's plan-readiness card and a `Check:` line naming the `check-plan` gate result (`gate skipped: no backlog/` when the repository has no `backlog/`) in the brief, following the template below; do not paste the whole task.",
		),
		"review.md step 2 does not put the card and Check line in a plan-review brief",
	);
	const template = reviewRaw.match(/## Brief template\n\n```\n([\s\S]*?)\n```/);
	assert.ok(template, "review.md has no Brief template block");
	const templateLines = template[1].split("\n").map((line) => line.trim());
	const taskSpec = templateLines.indexOf("Task and specification: <IDs and paths>");
	const evidence = templateLines.indexOf("Existing evidence: <checks already run and their results>");
	assert.ok(taskSpec !== -1 && evidence > taskSpec, "the Brief template lost Task and specification or Existing evidence");
	assert.deepEqual(
		templateLines.slice(taskSpec + 1, evidence),
		[
			"Plan-readiness card: <the plan's card for a plan review; omitted for a diff review>",
			"Check: <command> -> exit <code>: <result line>",
		],
		"the Brief template does not carry the plan-readiness card and Check lines after Task and specification",
	);
});

test("the CHANGELOG Unreleased section carries the TASK-67 entry", () => {
	const entry = changelogEntry("TASK-67");
	for (const token of ["spec-reviewer.md", "reviewing.md", "plan-readiness card", "check-plan", "decision-16"]) {
		assert.ok(hasToken(entry, token), `the TASK-67 changelog entry does not name ${token}`);
	}
});

test("parallel.md owns the ### Graph rig-graph plan block and its rules", () => {
	const parallel = read(".rig/playbooks/parallel.md");
	const plan = section(parallel, "## The plan that makes parallel work");
	const flatPlan = flat(plan);
	for (const phrase of [
		"### Graph",
		"```rig-graph",
		"fixed key order",
		"The plan keeps the three passes from workflow step 1 and carries the unit graph under a `### Graph` heading and one fenced `rig-graph` block.",
		"The `Fan-out:` line follows the closing fence, outside the fenced `rig-graph` block.",
		"a single-unit plan may use the `Fan-out: one unit, because <the one file or key>` form from workflow step 1 instead",
		"Units own disjoint files",
		"waits name only defined units or none",
		"a check value never contains ` | `",
		"isolation is one of `shared`, `worktree`, or `workspace`",
		"wait-consistent order",
		"Fan-out: F first; A, B, C after F in one message.",
	]) {
		assert.ok(flatPlan.includes(phrase), `parallel.md plan section is missing: ${phrase}`);
	}
	assert.ok(!plan.includes("F  foundation"), "parallel.md still carries the old Files/Units example");

	const template = plan.split("\n").find((line) => line.startsWith("<ID> | files="));
	assert.ok(template, "parallel.md is missing the rig-graph template line");
	for (const token of [
		"<ID>",
		"files=<comma-separated paths>",
		"waits=<none|comma-separated ids>",
		"check=<command>",
		"isolation=<shared|worktree|workspace>",
		"turns=<positive int>",
	]) {
		assert.ok(template.includes(token), `the rig-graph template line is missing ${token}`);
	}

	const fence = plan.match(/```rig-graph\n([\s\S]*?)\n```/);
	assert.ok(fence, "parallel.md has no fenced rig-graph block");
	const units = fence[1]
		.split("\n")
		.map((line) => line.trim())
		.filter(Boolean);
	assert.ok(units.length >= 2, "the rig-graph example has fewer than two units");
	const keys = ["files=", "waits=", "check=", "isolation=", "turns="];
	const byId = new Map();
	for (const line of units) {
		const parts = line.split(" | ");
		assert.equal(parts.length, 6, `a rig-graph unit line does not have six fields: ${line}`);
		assert.match(parts[0], /^[A-Z][A-Z0-9]*$/, `invalid unit ID: ${parts[0]}`);
		keys.forEach((key, index) => {
			assert.ok(parts[index + 1].startsWith(key), `unit line field ${index + 1} is not ${key}: ${line}`);
		});
		const files = parts[1].slice("files=".length);
		const waitsText = parts[2].slice("waits=".length);
		const check = parts[3].slice("check=".length);
		const isolation = parts[4].slice("isolation=".length);
		const turns = parts[5].slice("turns=".length);
		assert.ok(files.length > 0, `empty files field: ${line}`);
		const waits = waitsText === "none" ? [] : waitsText.split(",");
		assert.ok(
			waits.every((wait) => /^[A-Z][A-Z0-9]*$/.test(wait)),
			`invalid waits field: ${line}`,
		);
		assert.ok(check.length > 0, `empty check field: ${line}`);
		assert.ok(!check.includes(" | "), `check field contains the field delimiter: ${line}`);
		assert.ok(["shared", "worktree", "workspace"].includes(isolation), `invalid isolation: ${line}`);
		assert.match(turns, /^[1-9]\d*$/, `turns must be a positive integer: ${line}`);
		assert.ok(!byId.has(parts[0]), `duplicate unit ID: ${parts[0]}`);
		byId.set(parts[0], { id: parts[0], files: files.split(","), waits, check, isolation, turns });
	}

	const seenFiles = new Map();
	for (const unit of byId.values()) {
		for (const file of unit.files) {
			assert.ok(file.length > 0, `empty file path in unit ${unit.id}`);
			assert.ok(!seenFiles.has(file), `file ${file} is shared by unit ${seenFiles.get(file)} and unit ${unit.id}`);
			seenFiles.set(file, unit.id);
		}
		for (const wait of unit.waits) {
			assert.ok(byId.has(wait), `unit ${unit.id} waits on undefined unit ${wait}`);
			assert.notEqual(wait, unit.id, `unit ${unit.id} waits on itself`);
		}
	}
	const resolved = new Set();
	let progress = true;
	while (progress) {
		progress = false;
		for (const unit of byId.values()) {
			if (!resolved.has(unit.id) && unit.waits.every((wait) => resolved.has(wait))) {
				resolved.add(unit.id);
				progress = true;
			}
		}
	}
	assert.equal(resolved.size, byId.size, "the example waits contain a cycle");
	assert.deepEqual(byId.get("F").waits, [], "the example foundation unit must wait on none");
	assert.ok(byId.get("C").waits.includes("F"), "the example unit C must wait on F");

	const fanoutLine = plan.split("\n").map((line) => line.trim()).find((line) => line.startsWith("Fan-out:"));
	assert.equal(
		fanoutLine,
		"Fan-out: F first; A, B, C after F in one message.",
		"parallel.md does not carry the pinned wait-consistent Fan-out line",
	);
	const ids = [...byId.keys()];
	const idPattern = new RegExp(`(?<![A-Za-z0-9])(${ids.join("|")})(?![A-Za-z0-9])`, "g");
	const order = [];
	for (const match of fanoutLine.slice(fanoutLine.indexOf(":") + 1).matchAll(idPattern)) {
		if (!order.includes(match[1])) order.push(match[1]);
	}
	assert.equal(order.length, ids.length, `the Fan-out line does not list every unit ID: ${order.join(", ")}`);
	for (const unit of byId.values()) {
		const index = order.indexOf(unit.id);
		assert.notEqual(index, -1, `the Fan-out line omits unit ${unit.id}`);
		for (const wait of unit.waits) {
			const waitIndex = order.indexOf(wait);
			assert.ok(waitIndex < index, `the Fan-out line puts ${wait} after ${unit.id}`);
		}
	}
	assert.ok(order.indexOf("F") < order.indexOf("C"), "the Fan-out line puts C before F");
});

test("decision-9 records the graph-view decision", () => {
	const { frontmatter, flatText } = assertDecision("decision-9");
	assert.ok(frontmatter[1].includes("status: accepted"), "decision-9 frontmatter lost its accepted status");
	for (const phrase of [
		"TASK-60",
		"Resume is the entry node and writes no mark.",
		"Keep the prose workflow",
		"Track aggregate metrics in Git",
		"Add a dashboard",
		"single-unit plan may use the `Fan-out: one unit, because <the one file or key>` form from `.rig/playbooks/workflow.md` instead",
		"outside the fenced `rig-graph` block",
		"The plan-review edge to step 1 gets at most two rounds.",
		"The review must-fix edge to the implementer at step 5 gets at most two rounds.",
		"The observation upgrade edge to policy stops at two failed fix attempts on the same edit",
		"`graph --task <TASK-id>` shows only that task's marks",
		"$RIG_LOG_DIR",
		"~/.local/state/rig/ledger",
		"rig-graph",
		"dashboard",
		"deleting the ledger directory that `brief` shows resets the record",
	]) {
		assert.ok(flatText.includes(phrase), `decision-9 is missing: ${phrase}`);
	}
	for (const phase of [
		"plan",
		"plan-review",
		"proceed",
		"invariants",
		"dispatch",
		"review",
		"verify",
		"handoff",
		"commit",
		"stop",
	]) {
		assert.ok(flatText.includes(`\`${phase}\``), `decision-9 does not name phase ${phase}`);
	}
});

test("the CHANGELOG Unreleased section carries the TASK-60 entry", () => {
	const entry = changelogEntry("TASK-60");
	assert.ok(entry.includes("riglog"), "the TASK-60 changelog entry does not name riglog");
	assert.ok(entry.includes("decision-9"), "the TASK-60 changelog entry does not name decision-9");
});


test("workflow.md Resume, run graph, and must-fix steps name riglog.py next and --status fail", () => {
	const workflow = read(".rig/playbooks/workflow.md");
	const command = 'python3 -I "$AGENT_STATE_DIR/tools/riglog.py" next --task <TASK-id>';
	assert.ok(
		flat(section(workflow, "## Resume")).includes(command),
		"workflow Resume does not name the next command",
	);
	assert.ok(
		flat(section(workflow, "## Resume")).includes(
			"When the host-local ledger has no marks for the task and its notes carry a `Phases:` line, read the last phase in that chain; when it is `stop`, read through trailing stops to the phase before and take its successor; record the phase after the last phase with `--note <chain>`; treat a chain ending at `commit` as done, with no mark.",
		),
		"workflow Resume does not carry the phase-chain fallback",
	);
	assert.ok(
		flat(section(workflow, "## The run graph")).includes(
			`\`${command}\` prints the next node from the task marks and reads only; it writes no ledger line.`,
		),
		"workflow run graph does not define the next command",
	);
	const step2 = flat(
		workflow.slice(
			workflow.indexOf("2. **Review the plan.**"),
			workflow.indexOf("3. **Build units with tests first.**"),
		),
	);
	assert.ok(step2.includes("--status fail"), "workflow step 2 does not name --status fail");
	assert.ok(step2.includes("must-fix"), "workflow step 2 fail rule does not name must-fix");
	assert.ok(step2.includes("step 1"), "workflow step 2 fail rule does not name step 1");
	assert.ok(
		step2.includes(
			"at the second round, apply the reviewer's must-fix in the plan, then mark `plan-review` with `--status ok` and a note that the two-round budget forbids a third verdict round.",
		),
		"workflow step 2 does not record the second-round must-fix action and plan-review ok",
	);
	const step4 = flat(
		workflow.slice(
			workflow.indexOf("4. **Review.**"),
			workflow.indexOf("5. **Verify and stop.**"),
		),
	);
	assert.ok(step4.includes("--status fail"), "workflow step 4 does not name --status fail");
	assert.ok(step4.includes("must-fix"), "workflow step 4 fail rule does not name must-fix");
	assert.ok(step4.includes("step 3"), "workflow step 4 fail rule does not name step 3");
	const step5 = flat(
		workflow.slice(
			workflow.indexOf("5. **Verify and stop.**"),
			workflow.indexOf("6. **Hand off and commit once.**"),
		),
	);
	assert.ok(step5.includes("--status fail"), "workflow step 5 does not name --status fail");
	assert.ok(step5.includes("verify check fails"), "workflow step 5 fail rule does not name a failed verify check");
	assert.ok(step5.includes("owning node"), "workflow step 5 fail rule does not name the owning node");
	const readme = read("README.md");
	const resumeRow = readme.split("\n").find((line) => line.startsWith("| Resume |"));
	assert.ok(resumeRow, "README workflow table has no Resume row");
	assert.ok(
		flat(resumeRow).includes("riglog.py next --task <TASK-id>"),
		"README Resume row does not name riglog.py next --task <TASK-id>",
	);
	assert.ok(
		!flat(resumeRow).includes(command),
		"README Resume row restates the full python3 -I riglog.py next command",
	);
});

test("decision-13 records the next-node and plan-readiness decision", () => {
	const { frontmatter, text } = assertDecision("decision-13");
	assert.ok(frontmatter[1].includes("status: superseded"), "decision-13 frontmatter lost its superseded status");
	const context = flat(section(text, "## Context"));
	assert.ok(context.includes("TASK-65"), "decision-13 Context does not name TASK-65");
	const decision = flat(section(text, "## Decision"));
	assert.ok(decision.includes("riglog.py next"), "decision-13 Decision does not name riglog.py next");
	assert.ok(decision.includes("Done when:"), "decision-13 Decision does not name Done when:");
	assert.ok(decision.includes("placeholder"), "decision-13 Decision does not name the placeholder rule");
	const alternatives = flat(section(text, "## Alternatives"));
	assert.ok(alternatives.includes("Rejected"), "decision-13 Alternatives does not name a Rejected option");
	const consequences = flat(section(text, "## Consequences"));
	assert.ok(consequences.includes("CHANGELOG.md"), "decision-13 Consequences does not name CHANGELOG.md");
});

test("the CHANGELOG Unreleased section carries the TASK-65 entry", () => {
	const entry = changelogEntry("TASK-65");
	assert.ok(hasToken(entry, "next"), "the TASK-65 changelog entry body does not name the delimited next token");
	assert.ok(hasToken(entry, "decision-13"), "the TASK-65 changelog entry body does not name decision-13");
});

test("decision-14 records the enforced run-graph decision", () => {
	const { frontmatter, flatText } = assertDecision("decision-14");
	assert.ok(frontmatter[1].includes("status: accepted"), "decision-14 frontmatter lost its accepted status");
	for (const phrase of [
		"TASK-66",
		"decision-13",
		"superseded",
		"including `commit`",
		"Leave marks order-free and rely on prose.",
		"Lint historical mark order inside `riglog.py check`.",
		"Keep the ledger in Git or sync it between hosts.",
		"Allow permissive skips without a note or during fail recovery.",
		"Add a verify-fail round cap in `riglog.py`.",
		"Rewrite historical ledger lines or keep `--unit` writes.",
		"Rejected",
		"`--skip <phase,phase>`",
		"skipped",
		"recovery ban",
		"review runs again before verify",
		"stop after a fail cap",
		"`Phases: <phase> -> ...`",
		"`--note <chain>`",
		"`marks` array",
	]) {
		assert.ok(flatText.includes(phrase), `decision-14 is missing: ${phrase}`);
	}
});

test("the CHANGELOG Unreleased section carries the TASK-66 entry", () => {
	const entry = changelogEntry("TASK-66");
	for (const token of [
		"--skip",
		"skipped",
		"decision-14",
		"decision-13",
		"workflow.md",
		"README.md",
		"review runs again before verify",
		"Resume fallback",
	]) {
		assert.ok(hasToken(entry, token), `the TASK-66 changelog entry does not name ${token}`);
	}
});

test("the CHANGELOG Unreleased section carries the TASK-72 entry", () => {
	const entry = changelogEntry("TASK-72");
	for (const token of ["parallel.md", "review.md", "decision-17"]) {
		assert.ok(hasToken(entry, token), `the TASK-72 changelog entry does not name ${token}`);
	}
});

test("the CHANGELOG Unreleased section carries the TASK-73 entry", () => {
	const entry = changelogEntry("TASK-73");
	for (const token of [
		"core-rules.md",
		"plan-swarm",
		"build-review",
		"review-coordinator",
		"security-reviewer",
		"performance-reviewer",
		"fallback-runner",
		"decision-18",
	]) {
		assert.ok(hasToken(entry, token), `the TASK-73 changelog entry does not name ${token}`);
	}
});
