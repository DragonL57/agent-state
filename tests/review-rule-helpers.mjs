import assert from "node:assert/strict";
import { createHash } from "node:crypto";

// Independent hashes of the complete rendered Vibe instruction bodies. Unlike
// identifier/prefix anchors, these fail when any clause is deleted, moved into
// prose or frontmatter, reordered, or weakened. Update them only with an
// intentional canonical-rule change and review that change explicitly.
export const INSTRUCTION_SHA256 = Object.freeze({
	"docs-reviewer": "9f9659ae6e637322ec4a947d16fa79c4aea2dbdf84c349bfd60fdc534f923ef6",
	implementer: "1e84263a9b77d98e4d8681f785eca5d5b0e391ae3c2810de00d4b23cebafa3b0",
	"performance-reviewer": "b61f7c2390a6aa6a2f56ea15a8789a9f190297de683866dbbe84545a34e9e7c9",
	"plan-critic": "cf144bd5f73b9133067d90bf9f3cbcd84a39255948dd8e720c153b28be9dd216",
	planner: "5cb5e116a431a7275ad44bc173792f261dacad92b7310abf1e22bbae00403823",
	"review-coordinator": "c23255c4647f6b85b01867392302ef660d8d790a33b8e782f0ca6f1673e7967f",
	scout: "e8cae6367eb7b929d07d2dc1f646170bf99bcb67a7fa1add65aaba6c84311ac4",
	"security-reviewer": "1f1e4c88a2b87a38bc39d40e60614f79293c5b6643ea7748a08d6693f6c50a40",
	"spec-reviewer": "96ca70f56289ceb2ec8c4c08fbf972d4ecd7c58c8e133e9cb685226a8de821a4",
	"taste-reviewer": "8472d598db251e9341e80bf995bbf84bea3aac3b683f65fe07839d2b4febace5",
	"test-reviewer": "92b6ffb6a3afd5b3da7b2c83d2df77e6703a50d8503d373f96fc6ee62ac58562",
	"uiux-reviewer": "11b31f528a39d77224796a03634189489c07e321b65c4b1a12564400f6ad62d6",
});

export function assertProfileInstructions(role, instructions) {
	assert.ok(Object.hasOwn(INSTRUCTION_SHA256, role), `${role}: no independent instruction-body hash is registered`);
	assert.equal(typeof instructions, "string", `${role}: parsed instructions are not a string`);
	const actual = createHash("sha256").update(instructions, "utf8").digest("hex");
	assert.equal(actual, INSTRUCTION_SHA256[role], `${role}: compiled instruction-body SHA-256 changed; review the complete body delta explicitly`);
}

function escaped(id) {
	return id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function checkIdPattern(id) {
	const name = escaped(id);
	// Role cards use **V1** while reviewing.md uses **E1 rule text**. Anchor
	// both forms to a bullet at the start of a line (table rows remain
	// supported); prose mentions, prefixes, and unclosed identifiers fail.
	return new RegExp(`^(?:[ \\t]*[-*+] \\*\\*${name}(?:\\*\\*|(?=[ \\t]+[^\\n]*?\\*\\*))|[ \\t]*\\| ${name} \\|)`, "m");
}

export function reviewingIdPattern(id) {
	const name = escaped(id);
	// Preserve the canonical reviewing.md form: a dash bullet with non-empty
	// rule text inside the bold span, or a table row. Bare IDs and other
	// bullet markers do not satisfy this common review-gate contract.
	return new RegExp(`^[ \\t]*- \\*\\*${name}[ \\t]+[^ \\t\\n][^\\n]*?\\*\\*(?=[ \\t]|$)|^[ \\t]*\\| ${name} \\|`, "m");
}

export function assertCheckIds(text, role, ids) {
	for (const id of ids) {
		assert.ok(checkIdPattern(id).test(text), `${role} is missing closed, line-anchored identifier ${id}`);
	}
}

export function assertReviewingCheckIds(text, role, ids) {
	for (const id of ids) {
		assert.ok(reviewingIdPattern(id).test(text), `${role} is missing reviewing rule ${id} with non-empty bold rule text`);
	}
}
