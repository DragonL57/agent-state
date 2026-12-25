import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

// The rig ships instructions, so the text is what an agent will do.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const flat = (text) => text.replace(/\s+/g, " ");
const decisionFile = (prefix) =>
	readdirSync(new URL("../backlog/decisions/", import.meta.url)).find((name) => name.startsWith(prefix));

test("parallel.md makes fan-out the default with four moments and context-centric units", () => {
	const parallel = flat(read(".rig/playbooks/parallel.md"));
	for (const phrase of [
		"## The fan-out default",
		"Four moments carry the work:",
		"## Units",
		"## Isolation ladder",
		"## Cap and concurrency",
		"## The brief is the whole context",
		"## The pre-dispatch gate",
		"## Verify the fan-out globally",
		"## Handle the tail",
		"When a task or batch has two or more units that write disjoint files, spawn one agent per unit in one message.",
		"Read-only recon: during plan drafting (workflow step 1), when the sweep spans two or more independent areas, fan it out: spawn 2 to 4 read-only `Explore` agents in one message, each with its area, search breadth, paths, and a 25-turn budget. Read-only recon needs no isolation and no go-ahead.",
		"Plan drafts: when the work has two or more units with disjoint files, spawn one read-only `Plan` agent per unit in one message from a shared settled-facts brief, each with its unit's owned files and a 25-turn budget; the orchestrator verifies each draft and writes the merged plan, its card, and its graph.",
		"Build units: after the plan, spawn one `implementer` per ready unit in one message; budget 50 turns per unit, and narrow the unit instead of raising the budget.",
		"Review batches: after units land, launch every reviewer of a batch in one message (the review playbook owns the roles and budgets).",
		"A unit is the smallest self-contained deliverable: one behavior with its code, tests, and docs in one agent. Do not split one behavior's code and tests across two agents.",
		"One Backlog task can fan out into several units; a Backlog task per unit is not required.",
		"A unit names its owned files, check command, isolation, turn budget, and the unit it waits for.",
	]) {
		assert.ok(parallel.includes(phrase), `parallel.md is missing: ${phrase}`);
	}
	for (const stale of ["A shared-checkout stream runs alone", "default cap is five active subagents", "Raise it to up to eight only"]) {
		assert.ok(!parallel.includes(stale), `parallel.md still has: ${stale}`);
	}
});

test("parallel.md pins the isolation ladder and eight-subagent cap", () => {
	const parallel = flat(read(".rig/playbooks/parallel.md"));
	for (const phrase of [
		"Shared-checkout writers own disjoint files, spawn at most five in one checkout, run no git command, and regenerate no shared artifact: lockfile, codegen output, formatter output, snapshot, or shared test helper.",
		"Each check covers the unit's own files; a failure outside them is reported and left alone. The orchestrator commits only after the wave lands.",
		'Worktree units spawn with `Agent(isolation: "worktree")`. The tool creates a temporary worktree at `HEAD` and removes it on completion; commits land on a `pi-agent-*` branch. The temporary tree needs no user go-ahead.',
		"Use it when the unit runs git, needs an isolated check, or the checkout already holds five writers.",
		"Runtime units: a server, database, containers, or service-backed tests use a rig workspace, following `{{AGENT_STATE}}/.rig/playbooks/workspaces.md`.",
		"Before worktree units spawn, the orchestrator commits the session's foundation and verified first edit by owned path so `HEAD` is the launch base, and records the launch commit; no user approval is needed for that local commit.",
		"It commits no file the user changed and spawns no worktree unit that depends on uncommitted user changes.",
		"After a worktree unit finishes, check that `git diff --name-only <launch>..<branch>` lists only owned files and report every extra file. Apply the owned files with `git diff <launch> <branch> -- <owned files> | git apply`; merge, cherry-pick, and push stay on the user's go-ahead.",
		"Count implementers and reviewers together",
		"The cap is eight active subagents by default, matching the tracked `maxConcurrent: 8`; five is the recommended start when the split is uncertain.",
		"Launch every ready unit of a wave in one message and let the harness queue the rest.",
		"Raising the cap above eight takes a user go-ahead and a matching `maxConcurrent` change.",
		"one explicit current-turn go-ahead names every planned worktree or workspace",
		"destroy keeps its own go-ahead",
	]) {
		assert.ok(parallel.includes(phrase), `parallel.md is missing: ${phrase}`);
	}
	const parallelRaw = read(".rig/playbooks/parallel.md");
	for (const heading of ["## A stream on its own branch", "## A runtime stream gets a workspace"]) {
		assert.ok(parallelRaw.includes(heading), `parallel.md is missing section: ${heading}`);
	}
});

test("parallel.md pins the fan-out brief, baseline check, and tail handling", () => {
	const parallel = flat(read(".rig/playbooks/parallel.md"));
	for (const phrase of [
		' A reference example is labelled "example of quality, not a template to copy"; the unit learns from its quality and chooses its own form.',
		"Every unit brief also carries the owned file list, the invariants, the anti-goals and banned patterns, the check command, and the reply fields.",
		"When the unit runs in a workspace or worktree, state its path and branch, the check command, and the URL when it serves one.",
		"Put the brief on a durable path inside the repo or the workspace, and when it points at `/tmp`, repeat the essentials in the prompt.",
		"Every drafting brief names the task, the routed playbooks, the settled facts, the rejected approaches, the unit's owned files, the plan template, and the plan-readiness card fields; the draft returns only its unit's steps, and the orchestrator owns the plan, card, and graph.",
		"Resume the same agent for a must-fix or a correction check, passing only the accepted finding or the delta and the current revision; when a resume cannot run, such as a worktree unit whose temporary tree the tool removed, brief a fresh agent with the full brief and report the fallback.",
		"Before launch, the orchestrator captures the baseline: the launch commit SHA, or a sha256 manifest of each owned file plus the pre-launch `git status --porcelain` listing.",
		"The orchestrator compares the block with the owned files against that baseline and the recorded Check line before launching reviewers.",
		"Per-unit checks report counts; the orchestrator runs one global check after every shared-checkout writer in the wave settles.",
		"Compare the whole changed set with the baseline: assert every immutable region exactly, allow only the expected mutable changes, and check the flag criteria below.",
		"Flag a changed immutable region, a changed unowned file, a count or structure mismatch, a banned string, a duplicate, and a missing or extra word. Inspect every flag plus samples; a count drop in a deliberately rewritten region is a suspect to investigate.",
		"When a unit makes a judgment call, the unit reports the call and its evidence; the orchestrator verifies the call because a structural check cannot judge meaning.",
		"Launch all units of a wave in one message and do not poll while they run. When the wave settles, check the missing ids, read the full output file of any truncated notification, then wait for the notification, resume or steer the straggler, or finish its unit with a deterministic script. One straggler does not block validating the finished units. A worktree straggler is recovered from its branch and outputs with `git apply`, not by `resume`.",
		"Prefer per-file atomic edits or idempotent scripts. When a unit stops at its turn limit, apply its valid outputs instead of rerunning the batch; a resume gets a fresh turn budget. Record each agent id and its output path.",
		"When the batch is over the 400-line cap, split the diff into under-cap batches by unit and launch every batch's reviewers in the same message; mark a batch that cannot start within the active-subagent cap `Unverified` until its own round.",
		"Never approve one tree from another tree's review.",
	]) {
		assert.ok(parallel.includes(phrase), `parallel.md is missing: ${phrase}`);
	}
});

test("workflow, review, and the contract route the fan-out moments", () => {
	const workflow = flat(read(".rig/playbooks/workflow.md"));
	for (const phrase of [
		"any work that writes two or more files, or several ready Backlog tasks: `{{AGENT_STATE}}/.rig/playbooks/parallel.md`;",
		"When the sweep spans two or more independent areas, fan it out: spawn 2 to 4 read-only `Explore` agents in one message for the areas that do not decide the plan, each with its area, search breadth, paths, and a 25-turn budget, and read the files that decide it yourself.",
		"Do not run a multi-area sweep serially.",
		"When the work has two or more units with disjoint files, spawn one read-only `Plan` agent per unit in one message, each with the shared settled-facts brief, its unit's owned files, and a 25-turn budget, to return only its unit's steps in the plan's format; verify each draft against the repository and write the merged plan, its card, and its graph yourself.",
		"The drafting brief follows `{{AGENT_STATE}}/.rig/playbooks/parallel.md`; the plan's decisions stay with the orchestrator.",
		"Read-only recon runs beside plan review.",
		"A unit is the smallest self-contained deliverable: one behavior with its code, tests, and docs in one agent.",
		"One Backlog task can fan out into several units.",
		"End the plan with its `Fan-out:` line, in the form `Fan-out: F first; A, B, C after F in one message`.",
		"When no unit waits, write `Fan-out: A, B, C in one message`.",
		"When the work does not split, write `Fan-out: one unit, because <the one file or key>`.",
		"When two or more ready units run serially, the line names why in one clause.",
		"Spawn every ready unit of a task and every ready feature stream in one message, following `{{AGENT_STATE}}/.rig/playbooks/parallel.md`",
		"5. **Hand off to the implementer**",
		"A serial single implementer is the exception the plan justifies in one clause.",
		"Review each landed unit or stream while others keep running; launch every reviewer of a round in one message, and launch under-cap split batches concurrently, per",
		"For a fan-out, run the global baseline check over the whole changed set before the combined-tree check, following `{{AGENT_STATE}}/.rig/playbooks/parallel.md`.",
		"When a must-fix returns the work to step 5, resume the unit's implementer session with the accepted finding, and resume the raising reviewer's session for the correction check with only the delta and the new revision, per `{{AGENT_STATE}}/.rig/playbooks/review.md`; re-brief a fresh agent only when resume cannot run and report the fallback.",
	]) {
		assert.ok(workflow.includes(phrase), `workflow.md is missing: ${phrase}`);
	}
	assert.ok(!workflow.includes("End the plan with its `Slices:` line"), "workflow.md still ends the plan with a Slices: line");

	const review = flat(read(".rig/playbooks/review.md"));
	for (const phrase of [
		"Launch every reviewer of a round in one message.",
		"When the combined diff exceeds the 400-line cap, split the round into under-cap batches by unit or stream and launch every batch's reviewers in the same message; mark a batch that cannot start within the active-subagent cap `Unverified` until its own round.",
		"Resume the implementer session that wrote the unit for an accepted must-fix, passing the finding and the orchestrator's decision for it; re-brief a fresh implementer only when resume cannot run, and report the fallback.",
		"After a must-fix lands, identify what changed and which findings or evidence it affects, and resume the reviewers that raised it with the new revision and only that delta (on pi, `Agent(resume: <agent-id>, max_turns: <turns>, ...)`), passing the correction-check turn budget from step 3 explicitly in the call; re-brief a fresh reviewer with `Agent(max_turns: <turns>, ...)` only when resume cannot run, and report the fallback.",
	]) {
		assert.ok(review.includes(phrase), `review.md is missing: ${phrase}`);
	}

	assert.ok(
		(read(".rig/playbooks/reviewing.md").split("\n").find((line) => line.startsWith("- **A6 Send findings")) ?? "").includes(
			"- **A6 Send findings to the author; do not apply the fix yourself.** A correction check resumes your session with the new revision and only the delta; name the revision your verdict covers under A5.",
		),
		"reviewing.md A6 does not describe the resumed correction check",
	);
	const contract = flat(read("pi/AGENTS.md"));
	for (const phrase of [
		"**Fan out by default.**",
		"When a plan has two or more units with disjoint files, spawn one `implementer` per unit in one message.",
		"A feature stream is one ready Backlog task that fans out into units and runs its own check and review.",
		"When a change has no parallel unit, the main session writes it; a plan that hands a single unit to one implementer states why in one clause.",
		"Count implementers and reviewers together. The cap is eight active subagents by default; five is the start when the split is uncertain.",
		'Persistent worktrees and rig workspaces need one explicit go-ahead in the current turn naming each planned worktree or workspace; destroy keeps its own go-ahead.',
		'Isolation ladder: read-only `Explore` agents need no go-ahead; shared-checkout writers own disjoint files, run no git command, and stay at five or fewer; worktree units use `Agent(isolation: "worktree")`; runtime units use a rig workspace.',
		"Review a landed unit or stream while other units and streams run.",
		"Launch every reviewer of a round in one message.",
		"otherwise split into under-cap batches, launch every batch's reviewers in the same message, and mark a batch that cannot start within the active-subagent cap `Unverified`.",
		'Agent temporary worktrees (`isolation: "worktree"`) are created and removed by the tool and need no go-ahead; persistent `git worktree add` and `git worktree remove` keep it.',
		"Read `{{AGENT_STATE}}/.rig/playbooks/parallel.md` at plan time for any work that writes two or more files.",
	]) {
		assert.ok(contract.includes(phrase), `pi/AGENTS.md is missing: ${phrase}`);
	}
	assert.ok(!contract.includes("Delegate only a slice that can run beside another"), "pi/AGENTS.md still says slices");
});

test("implementer, README, and decision records carry unit wording and fan-out rules", () => {
	const implementer = flat(read("pi/agents/implementer.md"));
	for (const phrase of [
		"Implements a reviewed plan, one unit at a time.",
		"outside your unit's owned files",
		"report it in the reply block",
		"When the orchestrator spawns you in a worktree, work only in that copy; the orchestrator applies your owned files.",
		"When the orchestrator resumes your session for a must-fix, apply the accepted finding to your owned files, run the check, and return the same certification block.",
		"stop the unit",
	]) {
		assert.ok(implementer.includes(phrase), `implementer.md is missing: ${phrase}`);
	}
	for (const stale of ["one slice at a time", "named scope", "stop the slice"]) {
		assert.ok(!implementer.includes(stale), `implementer.md still has: ${stale}`);
	}

	const readme = flat(read("README.md"));
	for (const phrase of [
		"Spawn every ready unit and every ready feature stream (a ready Backlog task) in one message",
		'a worktree unit spawns with `Agent(isolation: "worktree")`',
		"a runtime unit gets a rig workspace after the current-turn go-ahead naming the workspace",
		"eight active subagents by default; start at five when the split is uncertain",
		"Fan the information sweep to 2 to 4 read-only `Explore` agents in one message and draft each disjoint-file unit with a `Plan` agent from a shared settled-facts brief; verify each draft and write the merged plan, card, and graph.",
		"A must-fix resumes the unit's implementer session and the raising reviewer's session with only the delta.",
	]) {
		assert.ok(readme.includes(phrase), `README.md is missing: ${phrase}`);
	}
	for (const stale of ["at most five active subagents by default", "no parallel slice", "shared-checkout stream runs alone"]) {
		assert.ok(!readme.includes(stale), `README.md still has: ${stale}`);
	}

	const decision7File = decisionFile("decision-7");
	assert.ok(decision7File, "decision-7 is missing");
	const decision7 = flat(read(`backlog/decisions/${decision7File}`));
	assert.ok(decision7.includes("pi/subagents.json` raises `defaultMaxTurns` from 20 to 40"), "decision-7 is missing the budget decision");
	const decision3File = decisionFile("decision-3");
	assert.ok(decision3File, "decision-3 is missing");
	const decision3 = flat(read(`backlog/decisions/${decision3File}`));
	assert.ok((decision3.match(/Superseded in part by decision-7/g) ?? []).length >= 2, "decision-3 does not point to decision-7");
});

test("the subagents default turn budget is forty", () => {
	const subagents = JSON.parse(read("pi/subagents.json"));
	assert.equal(subagents.defaultMaxTurns, 40);
});

test("decision-17 records the plan-drafting fan-out and resumed review handoff", () => {
	const file = decisionFile("decision-17");
	assert.ok(file, "decision-17 is missing");
	const text = flat(read(`backlog/decisions/${file}`));
	for (const phrase of [
		"## Context",
		"## Decision",
		"## Alternatives",
		"## Consequences",
		"TASK-72",
		"supersedes decision-7",
		"fans a multi-area information sweep out to 2 to 4 read-only `Explore` agents",
		"spawns one read-only `Plan` agent per unit in one message from a shared settled-facts brief",
		"resume the unit's implementer session for an accepted must-fix and the raising reviewer's session for the correction check",
		"A fresh agent with the full self-contained brief is the fallback only when resume cannot run",
		"Keep serial plan sweeping and drafting",
		"Re-brief a fresh implementer and reviewer on every must-fix",
		"Nest implementer and reviewer delegation",
		"Merge or cut workflow nodes in `tools/riglog.py` now",
		"stays UNVERIFIED",
	]) {
		assert.ok(text.includes(phrase), `decision-17 is missing: ${phrase}`);
	}
});
