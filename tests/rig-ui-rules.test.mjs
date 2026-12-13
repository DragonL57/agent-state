import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// The rig ships instructions, so the text is what an agent will do.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const flat = (text) => text.replace(/\s+/g, " ");
const lineStarting = (text, prefix) => text.split("\n").find((line) => line.startsWith(prefix));
const frontmatter = (text) => {
	const parts = text.split("---");
	assert.ok(parts.length >= 3, "the file has no frontmatter block");
	return parts[1];
};

test("the kit ships the general interface rules", () => {
	const rules = flat(read("rig/.rig/playbooks/ui.md"));
	const steps = [
		"1. The project's recorded decisions",
		"2. The HIG, on an Apple-platform surface",
		"3. These rules as the floor everywhere, including an Apple-platform surface",
	];
	const positions = steps.map((step) => rules.indexOf(step));
	assert.ok(positions.every((at) => at !== -1), "a resolution step is missing");
	assert.deepEqual(positions, [...positions].sort((a, b) => a - b), "the resolution steps are out of order");
	for (const heading of [
		"Where a rule comes from",
		"The gates",
		"Colour and surfaces",
		"Typography",
		"Spacing and layout",
		"Components, radius, elevation",
		"States",
		"Copy",
		"Icons and imagery",
		"Motion",
		"Accessibility",
		"Design-system discipline",
		"Delivery gate",
	]) {
		assert.ok(rules.includes(`## ${heading}`), `the ${heading} section is missing`);
	}
	assert.match(rules, /prefers-reduced-motion/);
	assert.match(rules, /390px and 1440px/);
	assert.match(rules, /A raw value belongs in the token file that defines it; in a component it is still a finding/);
	assert.match(rules, /No raw hex value in a component; use a token/);
	assert.match(rules, /Muted or grey text stays at 4\.5:1 or better/);
});

test("both interface reviewer copies name the rulebook and order it under the HIG", () => {
	const copies = [
		{ body: read("rig/agents/uiux-reviewer.md"), path: "`.rig/playbooks/ui.md`" },
		{ body: read("shared/agents/uiux-reviewer.md"), path: "`{{AGENT_STATE}}/rig/.rig/playbooks/ui.md`" },
	];
	for (const { body, path } of copies) {
		assert.ok(lineStarting(body, "Read ").includes(path), `the read line does not name ${path}`);
		assert.match(
			flat(frontmatter(body)),
			/the HIG on an Apple-platform surface, and the general interface rules as the floor everywhere/,
			"the description drops the floor",
		);
		const start = body.indexOf("The order after the repository");
		assert.ok(start !== -1, "the order sentence is missing");
		const order = flat(body.slice(start, body.indexOf("\n\n", start)));
		const hig = order.indexOf("the HIG on an Apple-platform surface");
		const general = order.indexOf("then the general rules");
		assert.ok(hig !== -1 && general !== -1 && hig < general, "the HIG is not stated before the general rules");
		assert.ok(order.includes("as the floor everywhere"), "the order sentence drops the floor");
		assert.doesNotMatch(body, /HIG is the authority for what good looks like/);
	}
});

test("both implementer copies read the interface rules", () => {
	const copies = [
		{ body: read("rig/agents/implementer.md"), path: "`.rig/playbooks/ui.md`" },
		{ body: read("shared/agents/implementer.md"), path: "`{{AGENT_STATE}}/rig/.rig/playbooks/ui.md`" },
	];
	for (const { body, path } of copies) {
		assert.ok(lineStarting(body, "1. Read ").includes(path), `the read line does not name ${path}`);
	}
});
