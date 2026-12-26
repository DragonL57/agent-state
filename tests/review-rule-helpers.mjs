import assert from "node:assert/strict";
import { createHash } from "node:crypto";

// Independent hashes of the complete rendered Vibe instruction bodies. Unlike
// identifier/prefix anchors, these fail when any clause is deleted, moved into
// prose or frontmatter, reordered, or weakened. Update them only with an
// intentional canonical-rule change and review that change explicitly.
export const INSTRUCTION_SHA256 = Object.freeze({
	"docs-reviewer": "e14c6fe961f6d6080cdd6cc10980ce412226936d96366d01ff01cffcc39aa6de",
	implementer: "59cde5ad0ed4ed05941e21dd5f8b2c17104e635803e9a5b267323c683c40160e",
	"performance-reviewer": "dfba6f2dc380dc203b64c3292634c5ab67c5136d7e2a8bd7f9e57bc778f16554",
	"plan-critic": "5c321f8a9a264f8bb19a4ef569bfc7865429ad54255ed0641d73741479f9e433",
	planner: "8d6c8ace5e1f3e24805758811c20ca2e22d154d355e197a72c07cd731bc56f1b",
	"review-coordinator": "c674d0f9a971dfb4b30e71eb953637bdd4ecb1d713eba855f573053c3ba25d89",
	scout: "0134fea2f3dc3d1af6d45e82908a084202b47638006f2b2d3faee24b8a4281f4",
	"security-reviewer": "306a2ec79ac7e7dca6d67df69450f2b890b88d620f10108ddef64091c461c762",
	"spec-reviewer": "82df992505a64795500b6aa9b8235c46e7d8172256b2c4ed3f438a6f573d0637",
	"taste-reviewer": "7c80f19ed173d344be0e0adb9d7d069b696fb551d0be3be6c8fb2c77f231f1e1",
	"test-reviewer": "6396c2e2825e48da0215ec095ffe3b2bcbb382935cc810687f946e61f0f6cee5",
	"uiux-reviewer": "19eab29b7b919284cc66056e18d0c5d76978211025d4a2a45a85e0b6310ce43f",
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
