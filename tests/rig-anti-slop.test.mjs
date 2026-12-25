import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// The rig ships instructions, so the text is what an agent will do.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const flat = (text) => text.replace(/\s+/g, " ");
const quoted = (text, startMarker) => {
	const start = text.indexOf(startMarker);
	assert.ok(start !== -1, `the ${startMarker} marker is missing`);
	const end = text.indexOf(")", start);
	assert.ok(end !== -1, `the closing ) marker is missing after ${startMarker}`);
	return [...text.slice(start, end).matchAll(/"([^"]+)"/g)].map((match) => match[1]);
};

test("the writing playbook bans AI writing tells and the contract bans code slop", () => {
	const contract = flat(read("pi/AGENTS.md"));
	const core = flat(read(".rig/playbooks/core-rules.md"));
	const writing = flat(read(".rig/playbooks/writing.md"));
	assert.ok(contract.includes("{{include: .rig/playbooks/core-rules.md}}"), "the contract does not include the core rules");
	for (const bullet of [
		`Do not write "X, not Y", "not A, but B", "not just X, it's Y", "not only X but also Y", "no guessing", or "no wasted motion"; state the affirmative fact.`,
		`Cut fake-candid pauses and signposting`,
		`"it's worth noting", "here's the thing", "at its core", "the truth is", "let's dive in", "let's unpack", "without further ado", "when it comes to", "at the end of the day", "you might be wondering"`,
		`Cut rhetorical filler: self-answered questions ("Why does it matter? Because..."), teaser reveals ("The result? ..."), anaphora or fragment drumbeats ("It's faster. It's cheaper. It's simpler."), trailing -ing verdicts ("..., highlighting the value"), outcome tails ("raising questions about"), false ranges ("from startups to enterprises"), and synonym cycling for one thing`,
		`Name the actor; avoid actorless passive and human verbs on inanimate systems ("the data decides")`,
		`Add no fact that was not said. Never invent a number, name, quote, date, source, or example; name the real source or omit the claim, and cut vague attribution ("experts agree", "studies show")`,
		`Take a position; no reflexive both-sides concession ("while X has merits") with no named exception`,
		`No mic-drop line ("X is the language of Y"), generic positive send-off ("the future looks bright", "despite challenges..."), or step-free advice as an ending`,
		`When prose carries one or two facts, use prose: no colon-label chains ("Speed: fast. Price: low."), no table for two facts, and no one-line paragraph stacks for drama`,
		`Keep typography plain: no all-caps emphasis, no decorative quotation marks, no mixed curly and straight quotes, and no Unicode bold or script fonts`,
		`No social-template filler: "I'm thrilled to announce", "Read that again", "Agree?", "That's it. That's the post", hashtag walls, or engagement-bait closers`,
		`Prefer the plain verb over a weak verb plus nominalization ("conduct an analysis of", "provide assistance with")`,
		`throat-clearing openers ("Great question!", "I'd be happy to help") and chatbot artifacts ("Certainly!", "Absolutely!", "I hope this helps.", "Let me know if...", "Here is a polished version:", "[Your Name]" placeholders, and knowledge-cutoff disclaimers)`,
	]) {
		assert.ok(writing.includes(bullet), `the writing playbook is missing: ${bullet}`);
	}

	const fillers = quoted(writing, "Delete filler (");
	const hype = quoted(writing, "Cut hype and inflated significance (");
	assert.deepEqual(fillers, [
		"it's important to note",
		"in order to",
		"delve",
		"leverage",
		"utilize",
		"robust",
		"seamless",
		"streamline",
		"unlock",
		"elevate",
		"holistic",
		"comprehensive",
		"synergy",
		"additionally",
		"crucial",
		"enhance",
		"foster",
		"intricate",
		"pivotal",
		"showcase",
		"underscore",
	]);
	assert.deepEqual(hype, [
		"empower",
		"unleash",
		"next-level",
		"revolutionary",
		"transformative",
		"world-class",
		"industry-leading",
		"best-in-class",
		"enterprise-grade",
		"cutting-edge",
		"testament",
		"journey",
		"landscape",
		"tapestry",
		"vibrant",
		"meticulous",
		"myriad",
		"plethora",
		"unprecedented",
		"effortless",
		"in today's fast-paced world",
		"a new era",
		"the future of X",
	]);
	for (const term of hype) {
		assert.ok(!fillers.includes(term), `the hype list repeats filler term ${term}`);
	}
	assert.ok(
		!writing.includes(
			`Do not use negative parallelism or tailing negations ("not just X, it's Y", "not only X but also Y", "no guessing", "no wasted motion").`,
		),
		"the duplicate Step 3 negative parallelism sentence is still present",
	);

	for (const rule of [
		`Read environment-specific URLs and IDs from configuration or the environment; do not hard-code them in production code`,
		`Do not turn a failure or missing input into an empty or default value that the next step treats as success; a fallback runs only where the contract defines it`,
		`Do not catch an error only to rethrow it unchanged; add context, clean up, or recover`,
		`Do not swallow errors: no broad try/catch, no silent early return, and no log-and-continue that drops the original error; surface or propagate per repo patterns`,
		`Do not add a dependency for a problem the standard library or an existing dependency solves`,
		`Do not leave dead code, unused files, exports, imports, dependencies, styles, or debug output behind`,
		`Do not wrap a typed value in \`String()\`, \`Number()\`, or \`Boolean()\` to dodge a type error; fix the type`,
		`Write a comment only for the reason the code and tests cannot carry: an outside constraint (dependency, platform, protocol), linked when possible; an ordering or invariant; an accepted scale limit; a deliberate design choice; or a license`,
		`State the reason about the code as it is now in one or two lines, present tense; write no comment that restates a line or signature, narrates steps, labels a section, draws a banner, uses caps or emoji, or leaves a vague TODO or a TODO with no tracked task code. Delete a comment the change makes false`,
	]) {
		assert.ok(core.includes(rule), `the core rules are missing: ${rule}`);
	}

	assert.doesNotMatch(
		core,
		/Write a comment only for a constraint imposed by something outside our control/,
		"the old comment allowlist sentence is still present",
	);
});

test("the contract owns the comment rule wording through the core rules", () => {
	const contract = flat(read("pi/AGENTS.md"));
	const core = flat(read(".rig/playbooks/core-rules.md"));
	assert.ok(contract.includes("{{include: .rig/playbooks/core-rules.md}}"), "the contract does not include the core rules");
	for (const fragment of [
		"restates",
		"narrates steps",
		"banner",
		"vague TODO",
		"Delete a comment the change makes false",
	]) {
		assert.ok(core.includes(fragment), `core-rules.md is missing ${fragment}`);
	}
});

test("the contract routes response style to the writing playbook", () => {
	const text = read("pi/AGENTS.md");
	const start = text.indexOf("# Response style");
	assert.notEqual(start, -1, "the contract has no Response style section");
	const end = text.indexOf("\n# ", start + 1);
	const section = flat(text.slice(start, end === -1 ? text.length : end));
	assert.ok(
		section.includes("`{{AGENT_STATE}}/.rig/playbooks/writing.md`"),
		"the Response style section does not point to the writing playbook",
	);
	for (const heading of ["### The five steps", "### Output rules", "### Self-check before sending", "### More output rules"]) {
		assert.ok(!text.includes(heading), `the moved heading is still loaded in the contract: ${heading}`);
	}
	assert.ok(!text.includes("Cut fake-candid pauses"), "the response-style procedure is still loaded in the contract");
});

test("the contract routes trimmed procedures to the workflow and loop playbooks", () => {
	const contract = flat(read("pi/AGENTS.md"));
	const workflow = flat(read(".rig/playbooks/workflow.md"));
	const loop = flat(read(".rig/playbooks/loop.md"));
	assert.ok(contract.includes("`{{AGENT_STATE}}/.rig/playbooks/testing.md`"), "the contract lost the testing playbook route");
	for (const phrase of [
		"finish the playbook reads that Delegation requires first",
		"Enforce the budget outside the agent.",
		"Do not ask a question a command can answer.",
		"use `backlog <command> --help` for an unfamiliar command",
		"Group related files or guesses into one child; every child spends tokens.",
	]) {
		assert.ok(workflow.includes(phrase), `workflow.md is missing: ${phrase}`);
	}
	for (const phrase of [
		"where the slug is the branch name or the task code",
		"The first row creates the directory and writes the header.",
		"column names the approach, which is how a plateau is counted.",
		"The trail records each branch the run commits on.",
	]) {
		assert.ok(loop.includes(phrase), `loop.md is missing: ${phrase}`);
	}
});
