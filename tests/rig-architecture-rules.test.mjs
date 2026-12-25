import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// The rig ships instructions, so the text is what an agent will do.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const flat = (text) => text.replace(/\s+/g, " ");
const lineStarting = (text, prefix) => text.split("\n").find((line) => line.startsWith(prefix));

test("the architecture playbook bans system-shape slop", () => {
	const architecture = flat(read(".rig/playbooks/architecture.md"));
	assert.ok(
		architecture.includes(
			"An unchosen default that breaks a rule here is a `must-fix`; a deliberate project choice that differs is a `user decision` with its options and costs, recorded in the project knowledge file.",
		),
		"the severity model is missing",
	);
	assert.ok(architecture.includes("## Sketch before code"), "the sketch section is missing");
	for (const field of [
		"each new component, its owner, and its public surface",
		"the dependency direction and what must not cross each boundary",
		"the data flow from input to output, and each stored fact's owner",
		"for a new store, service, dependency, or LLM call, the rejected simpler option and its cost",
	]) {
		assert.ok(architecture.includes(field), `the sketch field is missing: ${field}`);
	}
	assert.ok(architecture.includes("## Red flags"), "the red flag section is missing");
	for (const flag of [
		"**Premature distribution**: a queue, cache, search cluster, microservice, or second datastore before a measured limit calls for it. Start with one deployable process and one database; record the constraint that forces a split.",
		"**Shared database split**: two services that read or write the same tables or share one transaction are one service. Split only when data ownership is separable.",
		"**Dependency cycle or layer inversion**: domain rules import a framework, transport, or UI type, or two modules import each other. Move the fact to one owner or merge the modules; do not hide the cycle behind a local import or callback.",
		"**Reaching past the owner**: one service reads another service's database or files, or a client reaches into another module's storage. Export a public contract and call that.",
		"**Dual service ownership**: two services keep copies of one persisted fact in separate stores or define one permission rule twice. Give each persisted fact and permission rule one owning service; other services call its contract.",
		"**Orphan state**: a new table, bucket, queue, cache, or file collection with no owner, retention rule, backup or rebuild path, or deletion path. Give it an owner, retention rule, backup or rebuild path, and deletion path.",
		"**Unversioned contract change**: a schema, API, or event change with no version, migration, backfill, or rollback path. Ship the reversible migration with the change.",
		"**UI-only permission**: a permission checked in the interface but not where the data is read or written. Enforce it at the owning boundary on the server.",
		"**Unrecorded architecture**: a new framework, datastore, service, dependency, or cross-module contract with no recorded decision naming the constraint, the chosen shape, the simpler option rejected, and the cost. Record the decision before the change lands.",
	]) {
		assert.ok(architecture.includes(flag), `the red flag is missing: ${flag}`);
	}
	assert.ok(architecture.includes("## LLM features"), "the LLM features section is missing");
	for (const rule of [
		"**Unbounded model call**: a model call whose model, output limit, timeout, retry limit, and spend or iteration cap are not set in one place.",
		"**No contract around the model**: a call with no system instruction or task context, or parsed prose with no schema validation. Require structured output the code validates before use.",
		"**Unversioned prompt**: a prompt or model configuration edited in place with no version and no check covering a representative success and failure. Version them, and add that check.",
		"**Trusted model output**: model output passed to a query, shell, file path, HTML, or tool action without validation. Treat it as untrusted input, and limit tool permissions to the task.",
		"**No failure path**: a timeout, refusal, empty output, malformed output, or unavailable provider with no defined fallback or clear error. Define the fallback or clear error for each case.",
	]) {
		assert.ok(architecture.includes(rule), `the LLM feature rule is missing: ${rule}`);
	}
});

test("the design and taste reviewer name code slop", () => {
	const design = flat(read(".rig/playbooks/design.md"));
	for (const flag of [
		'**Stub or placeholder implementation**: an empty body, dummy return, or "not implemented" throw left in shipping code. Finish it or remove it; a tracked task code goes in a TODO only when the task exists',
		"**Placeholder names**: helper_1, data2, temp1 name the placeholder, not the role. Name the thing",
		"**Duplicate declaration**: one module imported more than once or one type declared twice. Keep one declaration",
		"**Speculative generality**: parameters nothing passes, hooks nothing uses, configuration nobody asked for, extension points with no caller. Delete them",
	]) {
		assert.ok(design.includes(flag), `the design rule is missing: ${flag}`);
	}

	const reviewer = read("pi/agents/taste-reviewer.md");
	const reviewerFlat = flat(reviewer);
	for (const include of [
		"{{include: .rig/playbooks/core-rules.md}}",
		"{{include: .rig/playbooks/reviewing.md}}",
		"{{include: .rig/playbooks/design.md}}",
		"{{include: .rig/playbooks/architecture.md}}",
	]) {
		assert.ok(reviewer.includes(include), `the taste reviewer does not compile ${include}`);
	}
	assert.ok(reviewerFlat.includes("Then judge the code on nine checks."), "the check count is not nine");
	assert.ok(
		reviewerFlat.includes(
			"For each finding, the Role field names the core rule, the design or architecture red flag, or the check id and what it breaks",
		),
		"the Role sentence does not name the design or architecture red flag",
	);

	const t6 = lineStarting(reviewer, "- **T6**");
	assert.ok(t6, "T6 is missing");
	assert.ok(t6.includes("comment rule in the core rules"), "T6 does not defer to the core comment rule");
	assert.ok(
		t6.includes("workaround or a lint or type-check suppression"),
		"T6 does not report workaround or suppression comments against the code",
	);
	assert.ok(
		t6.includes("as a finding against the code it excuses"),
		"T6 does not report the workaround comment against the code it excuses",
	);
	for (const phrase of [
		"restates a line or signature",
		"narrates steps",
		"labels a section",
		"draws a banner",
		"vague TODO",
		"tracked task code",
	]) {
		assert.ok(!t6.includes(phrase), `T6 repeats a comment-rule fragment: ${phrase}`);
	}

	const t7 = lineStarting(reviewer, "- **T7**");
	assert.ok(t7, "T7 is missing");
	assert.ok(t7.includes("hidden fallbacks"), "T7 does not name hidden fallbacks");
	assert.ok(
		reviewerFlat.includes("Report the design red flag for a stub or placeholder implementation."),
		"the separate stub or placeholder sentence is missing",
	);

	const t9 = lineStarting(reviewer, "- **T9**");
	assert.ok(t9, "T9 is missing");
	assert.ok(
		t9.includes("design red flag the earlier checks do not cover (placeholder names, duplicate declaration)"),
		"T9 does not cover the new design red flags",
	);
	assert.ok(t9.includes("architecture red flag or LLM rule"), "T9 does not cover architecture");
	assert.ok(
		t9.includes("quoting the code, boundary, dependency, writer, or call it rests on"),
		"T9 does not require the quoted instance",
	);
	assert.ok(
		t9.includes(
			"A new framework, datastore, service, dependency, or cross-module contract with no recorded decision is one instance.",
		),
		"T9 does not name the unrecorded-architecture instance",
	);
	assert.ok(t9.includes("Follow the architecture severity model."), "T9 does not follow the architecture severity model");
});
