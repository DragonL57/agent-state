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
	const contractScope = flat(section(read("shared/AGENTS.md"), "# Scope and code quality"));
	for (const bullet of [
		`Do not depart from the repo's naming, file layout, error style, or imports; keep one way to do a task.`,
		`Do not let repository convention waive a rule in this contract or a routed playbook; it decides style alone.`,
		`When a build, check, compiler, linter, typechecker, or test runner the repository documents or the change needs is missing or disabled, flag it and enable it before verification; do not skip the check.`,
	]) {
		assert.ok(contractScope.includes(bullet), `# Scope and code quality is missing: ${bullet}`);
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
	const step7Start = workflow.indexOf("7. **Verify and stop.**");
	const step7End = workflow.indexOf("8. **Hand off the session state**");
	assert.ok(step7Start !== -1 && step7End > step7Start, "workflow step 7 is missing");
	const step7 = flat(workflow.slice(step7Start, step7End));
	for (const sentence of [
		`Run the build, lint, typecheck, and test checks the repository documents or the change needs.`,
		`When one is missing or disabled, follow \`{{AGENT_STATE}}/.rig/playbooks/testing.md\`.`,
		`Report the real output, a failure included.`,
	]) {
		assert.ok(step7.includes(sentence), `workflow step 7 is missing: ${sentence}`);
	}
	assert.ok(
		!step7.includes("Run the build, lint, typecheck, and test command the repo defines, and report the real output, a failure included."),
		"workflow step 7 still has the old check sentence",
	);

	const reviewer = flat(read("shared/agents/test-reviewer.md"));
	for (const sentence of [
		`Shipping code is judged by the seven checks below.`,
		`Then judge the evidence on seven checks.`,
	]) {
		assert.ok(reviewer.includes(sentence), `test-reviewer.md is missing: ${sentence}`);
	}
	const checks = between(
		reviewer,
		"Then judge the evidence on seven checks.",
		"For each finding, the Role field names the check id",
	);
	const v7 = `- **V7** Report a required build, lint, typecheck, or test check the change leaves missing or disabled. Follow \`testing.md\`'s \`## Enable missing checks\` procedure.`;
	assert.ok(checks.includes(v7), `test-reviewer.md check list is missing: ${v7}`);
	assert.ok(
		checks.includes("Follow `testing.md`'s `## Enable missing checks` procedure."),
		"test-reviewer.md V7 does not name the testing.md procedure",
	);
});
