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
	const step8 = step(workflow, "8. **Hand off the session state**", "9. **Learn and commit once.**");
	for (const phrase of [
		"check each met criterion with `backlog task edit <id> --check-ac <n>`",
		"append the verification evidence with `--append-notes`",
		"write the final summary with `--final-summary`",
	]) {
		assert.ok(step8.includes(phrase), `workflow step 8 is missing: ${phrase}`);
	}
	assert.ok(
		step8.includes("Where the repository has `backlog/`,"),
		"workflow step 8 does not scope the Backlog commands to repositories with backlog/",
	);
	const step9 = step(workflow, "9. **Learn and commit once.**", null);
	assert.ok(
		step9.includes("Where the repository has `backlog/`,"),
		"workflow step 9 does not scope the Backlog commands to repositories with backlog/",
	);
	const done = 'Where the repository has `backlog/`, mark the task done with `backlog task edit <id> -s "Done"`.';
	const commit = "made with `git commit` or `agent-state snapshot`";
	assert.ok(step9.includes(done), "workflow step 9 does not mark the Backlog task done");
	assert.ok(
		step9.indexOf(done) < step9.indexOf(commit),
		"workflow step 9 marks the task done after the commit instruction",
	);
});

test("workflow step 3 records the stop obstacle, options, and next action before mark stop", () => {
	const workflow = read(".rig/playbooks/workflow.md");
	const step3 = step(workflow, "3. **Resolve blockers and proceed.**", "4. **Write the invariants as failing tests**");
	const note =
		'Where the repository has `backlog/`, record the obstacle, options, and next action in the task notes with `backlog task edit <id> --append-notes "Stopped: <obstacle>; options: <choices>; next: <action>"` before `mark stop`.';
	assert.ok(step3.includes(note), "workflow step 3 does not record the stop state in the task notes");
	assert.ok(
		step3.includes("mark stop --task <TASK-id>`"),
		"workflow step 3 no longer contains the mark stop command",
	);
	assert.ok(
		step3.indexOf(note) < step3.indexOf("mark stop --task"),
		"workflow step 3 records the stop note after the mark stop command",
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
