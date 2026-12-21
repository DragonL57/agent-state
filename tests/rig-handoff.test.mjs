import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const flat = (text) => text.replace(/\s+/g, " ");

test("the pre-dispatch gate and implementer certification block are pinned", () => {
	const parallel = flat(read(".rig/playbooks/parallel.md"));
	for (const phrase of [
		"Before spawning an implementer, the orchestrator checks the brief on three points:",
		"Atomicity: one deliverable that lands on its own, with no other active stream writing its files.",
		"Self-containment: the brief carries the goal, reviewed plan, owned files, verified first edit, check command, and acceptance criteria, so a fresh agent needs nothing outside it.",
		"Executable success criteria: each acceptance criterion maps to a command or read-back the implementer can run.",
		"Every implementer ends its reply with this block after running the check on its last edit:",
		"Diff: <files changed, each with one-line behavior change>",
		"Check: <command> -> exit <code>: <result line>",
		"Criteria: <each acceptance criterion met, or the one unmet>",
		"Risks: <unresolved risk or none>",
		"compares the block with `git status --porcelain -- <stream files>` and `git diff -- <stream files>`",
		"and the recorded Check line before launching reviewers",
		"missing field, a check run before the last edit, or a mismatch returns the work to the implementer",
	]) {
		assert.ok(parallel.includes(phrase), `parallel.md is missing: ${phrase}`);
	}

	const implementer = flat(read("shared/agents/implementer.md"));
	for (const phrase of [
		"When done, end your reply with this certification block after running the check on your last edit:",
		"Diff: <files changed, each with one-line behavior change>",
		"Check: <command> -> exit <code>: <result line>",
		"Criteria: <each acceptance criterion met, or the one unmet>",
		"Risks: <unresolved risk or none>",
	]) {
		assert.ok(implementer.includes(phrase), `implementer.md is missing: ${phrase}`);
	}
});

test("shipping behavior changes get test-reviewer and every merge gets a combined-tree check", () => {
	const review = flat(read(".rig/playbooks/review.md"));
	assert.ok(
		review.includes("`test-reviewer` for every shipping behavior change"),
		"review.md does not require test-reviewer for every shipping behavior change",
	);
	const parallel = flat(read(".rig/playbooks/parallel.md"));
	assert.ok(
		review.includes("For a change built by an implementer, confirm its certification block against the diff and recorded check"),
		"review.md does not check the implementer certification block before reviewers run",
	);
	assert.ok(
		parallel.includes("After each merge, run the combined-tree build and test before the next merge or the batch report; a failure returns to that stream's implementer."),
		"parallel.md does not require a combined-tree build and test after each merge",
	);
});
