import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const flat = (text) => text.replace(/\s+/g, " ");

const step = (workflow, heading, nextHeading) => {
	const start = workflow.indexOf(heading);
	assert.ok(start !== -1, `workflow.md is missing ${heading}`);
	const end = nextHeading === null ? workflow.length : workflow.indexOf(nextHeading, start + heading.length);
	assert.ok(end !== -1, `workflow.md is missing ${nextHeading}`);
	return flat(workflow.slice(start, end));
};

test("the workflow marks the Backlog task in progress, finalizes it, and closes it", () => {
	const workflow = read(".rig/playbooks/workflow.md");
	const step1 = step(workflow, "1. **Write the plan.**", "2. **Review the plan.**");
	assert.ok(
		step1.includes(
			'then start it with `backlog task edit <id> -s "In Progress" -a @thelong`, record the plan with `backlog task edit <id> --plan "<steps>"`, and record the acceptance criteria with `--ac`.',
		),
		"workflow step 1 does not start and assign the Backlog task before recording the plan",
	);
	assert.ok(
		step1.includes("Where the repository has `backlog/`,"),
		"workflow step 1 does not scope the Backlog commands to repositories with backlog/",
	);
	const step6 = step(workflow, "6. **Hand off and commit once.**", null);
	const finalization =
		'Where the repository has `backlog/`, check each met criterion with `backlog task edit <id> --check-ac <n>`, append the verification evidence with `--append-notes`, and write the final summary with `--final-summary`.';
	assert.ok(
		step6.includes(finalization),
		"workflow step 6 does not scope the full finalization sentence to repositories with backlog/",
	);
	for (const phrase of [
		"check each met criterion with `backlog task edit <id> --check-ac <n>`",
		"append the verification evidence with `--append-notes`",
		"write the final summary with `--final-summary`",
	]) {
		assert.ok(step6.includes(phrase), `workflow step 6 is missing: ${phrase}`);
	}
	const done = 'Where the repository has `backlog/`, mark the task done with `backlog task edit <id> -s "Done"`.';
	const commit = "made with `git commit` or `agent-state snapshot`";
	assert.ok(step6.includes(done), "workflow step 6 does not mark the Backlog task done");
	assert.ok(
		step6.indexOf(done) < step6.indexOf(commit),
		"workflow step 6 marks the task done after the commit instruction",
	);
});

test("workflow run graph records the stop obstacle, options, and next action before mark stop", () => {
	const workflow = read(".rig/playbooks/workflow.md");
	const graphStart = workflow.indexOf("## The run graph");
	const graphEnd = workflow.indexOf("## Roles", graphStart);
	assert.ok(graphStart !== -1 && graphEnd > graphStart, "workflow run graph is missing");
	const graph = flat(workflow.slice(graphStart, graphEnd));
	const note =
		'Where the repository has `backlog/`, at a stop condition in `AGENTS.md`, record the obstacle, options, and next action in the task notes with `backlog task edit <id> --append-notes "Stopped: <obstacle>; options: <choices>; next: <action>"` before `mark stop --task <TASK-id>`.';
	assert.ok(graph.includes(note), "workflow run graph does not record the stop state in the task notes");
	const command = 'python3 -I "$AGENT_STATE_DIR/tools/riglog.py" mark <phase> --task <TASK-id>';
	const commandIndex = graph.indexOf(command);
	assert.ok(commandIndex !== -1, "workflow run graph does not state the general ledger mark command");
	assert.ok(
		graph.includes("`commit` for step 6, and `stop` at a stop condition."),
		"workflow run graph does not attach the stop phase to the general ledger mark command",
	);
	assert.ok(
		graph.indexOf(note) < commandIndex,
		"workflow run graph records the stop note after the general ledger mark command",
	);
});

test("docs.md supersedes an accepted decision instead of rewriting it", () => {
	const docs = flat(read(".rig/playbooks/docs.md"));
	for (const phrase of [
		"Record the task code in the decision's Context.",
		"When a later decision changes an accepted decision, create a new decision naming the one it supersedes and mark the old record with `backlog decision edit <id> -s superseded`.",
		"After a decision is recorded, do not rewrite its Decision section.",
	]) {
		assert.ok(docs.includes(phrase), `docs.md is missing: ${phrase}`);
	}
});

test("the loop trail lives under loops and backlog decisions stays the only decisions home", () => {
	const loop = flat(read(".rig/playbooks/loop.md"));
	assert.ok(loop.includes("`{{AGENT_STATE}}/loops/<slug>.tsv`"), "loop.md does not name the loops/ trail path");
	assert.ok(!loop.includes("{{AGENT_STATE}}/decisions/"), "loop.md still names a decisions/ trail path");
	const ignore = read(".gitignore")
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter((line) => line !== "" && !line.startsWith("#"));
	assert.ok(ignore.includes("/loops/"), ".gitignore does not ignore /loops/");
	for (const entry of ignore) {
		assert.ok(
			entry.replace(/^\/+|\/+$/g, "") !== "decisions",
			`.gitignore still ignores a decisions entry: ${entry}`,
		);
	}
});
