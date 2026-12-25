import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// The rig ships instructions, so the text is what an agent will do.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const flat = (text) => text.replace(/\s+/g, " ");
const lineStarting = (text, prefix) => text.split("\n").find((line) => line.startsWith(prefix));

test("the product rules gate scope and AI features", () => {
	const product = flat(read(".rig/playbooks/product.md"));
	assert.ok(
		product.includes(
			"An unchosen default that breaks a rule here is a `must-fix`; a deliberate project choice that differs is a `user decision` with its options and costs, recorded in the project knowledge file.",
		),
		"the severity model is missing",
	);
	assert.ok(product.includes("## Sketch before code"), "the sketch section is missing");
	for (const field of [
		"the user and the job they already do",
		"what they do now instead",
		"the smallest end-to-end outcome this change delivers",
		"the non-goals",
		"the success signal: what the user does differently and how it is observed",
		"the failure path: what the user sees or does when the feature cannot deliver",
	]) {
		assert.ok(product.includes(field), `the sketch field is missing: ${field}`);
	}
	for (const flag of [
		"**Wrapper product**: a chat box over a general model with no domain data, workflow, or durable state. Name what users still get when the model provider ships the feature natively.",
		"**Feature theater**: a live-looking surface, dashboard, or claim over a capability that does not exist yet. Label it unfinished or remove it until the capability works.",
		"**Feature bloat**: an adjacent feature added because it is cheap, with no named user, job, or success signal. Leave it out.",
		"**AI on autopilot**: an AI step where a form, rule, or computed answer does the job faster, or a chat box as the default interface. Add AI only when it beats the simpler alternative on a named job, and name its model, failure mode, cost, and what the user does when it is wrong.",
		"**Onboarding as data collection**: a tour, profile, preferences, or integration gate before the first useful result. Ask only for the input that result needs and defer the rest.",
		"**Unmeasured success**: a KPI tile or dashboard with no decision it supports. Cut it until a user makes a decision from it.",
		"**Roleless sharing**: a team, sharing, or account feature with no roles, ownership, removal path, or data export. Define who sees and does what, who owns the data, how access ends, and how the user takes their data with them.",
	]) {
		assert.ok(product.includes(flag), `the red flag is missing: ${flag}`);
	}

	const workflow = read(".rig/playbooks/workflow.md");
	const planStart = workflow.indexOf("1. **Write the plan.**");
	const planEnd = workflow.indexOf("2. **Review the plan.**");
	assert.ok(planStart !== -1 && planEnd > planStart, "workflow step 1 is missing");
	const planStep = workflow.slice(planStart, planEnd);
	assert.ok(
		planStep.includes(
			"product scope, a user flow, or a new or changed AI feature: `{{AGENT_STATE}}/.rig/playbooks/product.md`;",
		),
		"step 1 does not route the product sketch with its exact condition",
	);
	assert.ok(
		planStep.includes(
			"a new or changed module, service, dependency, persistent store, cross-module contract, or LLM feature: `{{AGENT_STATE}}/.rig/playbooks/architecture.md`;",
		),
		"step 1 does not route the architecture sketch with its exact condition",
	);
	const reviewStep = lineStarting(workflow, "2. **Review the plan.**");
	assert.ok(
		reviewStep.includes(
			"Send it to `taste-reviewer` when the plan carries an architecture sketch or a code-shape choice the user will see.",
		),
		"step 2 does not send an architecture sketch or a code-shape choice to taste-reviewer",
	);
	assert.ok(
		reviewStep.includes(
			"Send the plan to `spec-reviewer` before any code exists, except for a single-file change under the exemption.",
		),
		"step 2 does not send the plan to spec-reviewer above the single-file exemption",
	);
	const readmeReviewRow = lineStarting(read("README.md"), "| 2. Plan-review gate |");
	assert.ok(readmeReviewRow, "README row 2 is missing");
	for (const fragment of [
		"spec-reviewer",
		"above the single-file exemption",
		"architecture sketch",
		"user-visible code-shape choice",
		"taste-reviewer",
		"uiux-reviewer",
		"the user sees or operates",
	]) {
		assert.ok(readmeReviewRow.includes(fragment), `README step 2 is missing: ${fragment}`);
	}

	const specReviewer = read("pi/agents/spec-reviewer.md");
	assert.ok(specReviewer.includes("{{include: .rig/playbooks/product.md}}"), "spec-reviewer does not compile the product checklist");
	assert.ok(flat(specReviewer).includes("Then judge the diff, or the plan on a plan review, on the six checks in scope."), "the check count is not six");
	const s6 = lineStarting(specReviewer, "- **S6**");
	assert.ok(s6, "S6 is missing");
	assert.ok(s6.includes("missing product gate from the product rules below"), "S6 does not name the product gate");
	const s6Flat = flat(s6);
	for (const field of [
		"the named user and job",
		"current workaround",
		"smallest end-to-end outcome",
		"non-goals",
		"success signal",
		"failure path",
	]) {
		assert.ok(s6Flat.includes(field), `S6 does not name the product gate field: ${field}`);
	}
	for (const flag of [
		"wrapper product",
		"feature theater",
		"feature bloat",
		"AI on autopilot",
		"onboarding as data collection",
		"unmeasured success",
		"roleless sharing",
	]) {
		assert.ok(s6Flat.includes(flag), `S6 does not name the product red flag: ${flag}`);
	}
	assert.ok(s6Flat.includes("Follow the product severity model below."), "S6 does not follow the product severity model");

	const implementer = read("pi/agents/implementer.md");
	for (const include of [
		"{{include: .rig/playbooks/core-rules.md}}",
		"{{include: .rig/playbooks/design.md}}",
		"{{include: .rig/playbooks/architecture.md}}",
		"{{include: .rig/playbooks/testing.md}}",
		"{{include: .rig/playbooks/debugging.md}}",
	]) {
		assert.ok(implementer.includes(include), `implementer does not compile ${include}`);
	}
	assert.ok(implementer.includes("the reviewed plan, the routed sketches, and your owned files"), "implementer brief does not carry routed sketches");
});

test("the implementer defers comment wording to the contract", () => {
	const implementer = flat(read("pi/agents/implementer.md"));
	assert.ok(
		implementer.includes("In comments, state the reason the code and tests cannot carry, as the core rules say"),
		"the implementer does not defer comment wording to the core rules",
	);
	assert.ok(
		implementer.includes("in docs, commit messages, and identifiers, say what each thing is and does"),
		"the implementer drops the docs, commit message, and identifier rule",
	);
	assert.ok(
		!implementer.includes(
			"In comments, docs, commit messages, and identifiers, say what each thing is and does.",
		),
		"the old comment sentence is still present",
	);
});
