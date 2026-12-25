import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// The rig ships instructions, so the text is what an agent will do.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const flat = (text) => text.replace(/\s+/g, " ");

const section = (text, heading) => {
	const marker = `\n${heading}\n`;
	const start = text.indexOf(marker);
	assert.ok(start !== -1, `missing section: ${heading}`);
	const bodyStart = start + marker.length;
	const end = text.indexOf("\n# ", bodyStart);
	return text.slice(bodyStart, end === -1 ? undefined : end);
};

const subsection = (text, heading) => {
	const marker = `\n${heading}\n`;
	const start = text.indexOf(marker);
	assert.ok(start !== -1, `missing subsection: ${heading}`);
	const bodyStart = start + marker.length;
	const end = text.indexOf("\n## ", bodyStart);
	return text.slice(bodyStart, end === -1 ? undefined : end);
};

const between = (text, startMarker, endMarker) => {
	const start = text.indexOf(startMarker);
	assert.ok(start !== -1, `missing start marker: ${startMarker}`);
	const end = text.indexOf(endMarker, start + startMarker.length);
	assert.ok(end !== -1, `missing end marker: ${endMarker}`);
	return text.slice(start, end);
};

test("the verification rules require missing project checks and tooling to be enabled", () => {
	assert.ok(
		read("pi/AGENTS.md").includes("{{include: .rig/playbooks/core-rules.md}}"),
		"pi/AGENTS.md does not include the core rules",
	);
	const contractScope = flat(section(read(".rig/playbooks/core-rules.md"), "## Scope and code quality"));
	for (const bullet of [
		`Do not depart from the repo's naming, file layout, error style, or imports; keep one way to do a task.`,
		`Do not let repository convention waive a rule in this contract or a routed rule; it decides style alone.`,
		`When a build, check, compiler, linter, typechecker, or test runner the repository documents or the change needs is missing or disabled, flag it and enable it before verification; do not skip the check.`,
	]) {
		assert.ok(contractScope.includes(bullet), `## Scope and code quality is missing: ${bullet}`);
	}

	const testingText = read(".rig/playbooks/testing.md");
	assert.ok(testingText.includes("## Enable missing checks"), "testing.md is missing ## Enable missing checks");
	const testingChecks = flat(subsection(testingText, "## Enable missing checks"));
	for (const step of [
		`1. **Inspect the repository's tooling.** Read the manifest, config, CI, and project scripts for the build, lint, typecheck, and test checks the change needs.`,
		`2. **Flag and enable a missing or disabled check.** When a check the repository documents or the change needs is missing or disabled, name the gap in the plan and add installing or enabling it to the plan's steps and the \`Done when\` command before implementation.`,
		`3. **Stop on an unusable environment.** When the environment cannot install or enable the check, report the missing check and the reason; never record a skipped or unavailable required check as passed.`,
	]) {
		assert.ok(testingChecks.includes(step), `## Enable missing checks is missing the step: ${step}`);
	}

	const workflow = read(".rig/playbooks/workflow.md");
	const step5Start = workflow.indexOf("5. **Verify and stop.**");
	const step5End = workflow.indexOf("6. **Hand off and commit once.**");
	assert.ok(step5Start !== -1 && step5End > step5Start, "workflow step 5 is missing");
	const step5 = flat(workflow.slice(step5Start, step5End));
	for (const sentence of [
		`Run the build, lint, typecheck, and test checks the repository documents or the change needs.`,
		`When one is missing or disabled, follow \`{{AGENT_STATE}}/.rig/playbooks/testing.md\`.`,
		`Report the real output, a failure included.`,
	]) {
		assert.ok(step5.includes(sentence), `workflow step 5 is missing: ${sentence}`);
	}
	assert.ok(
		!step5.includes("Run the build, lint, typecheck, and test command the repo defines, and report the real output, a failure included."),
		"workflow step 5 still has the old check sentence",
	);

	const reviewer = flat(read("pi/agents/test-reviewer.md"));
	for (const sentence of [
		`Shipping code is judged by the eight checks below.`,
		`Then judge the evidence on eight checks.`,
	]) {
		assert.ok(reviewer.includes(sentence), `test-reviewer.md is missing: ${sentence}`);
	}
	const checks = between(
		reviewer,
		"Then judge the evidence on eight checks.",
		"For each finding, the Role field names the check id",
	);
	assert.ok(
		read("pi/agents/test-reviewer.md").includes("{{include: .rig/playbooks/testing.md}}"),
		"test-reviewer.md does not compile the testing rules",
	);
	const v7 = `- **V7** Report a required build, lint, typecheck, or test check the change leaves missing or disabled. Follow the \`## Enable missing checks\` procedure below.`;
	assert.ok(checks.includes(v7), `test-reviewer.md check list is missing: ${v7}`);
	assert.ok(
		checks.includes("Follow the `## Enable missing checks` procedure below."),
		"test-reviewer.md V7 does not name the missing-checks procedure",
	);
});
