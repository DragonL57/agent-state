import assert from "node:assert/strict";
import test from "node:test";
import {
	buildSessionProjection,
	estimateTokens,
	sessionEntryToContextMessages,
} from "@earendil-works/pi-coding-agent";
import {
	activeContextEditIds,
	leadTokens,
	minimumPostSwapTokens,
	planPrecompute,
	sameActiveContextEditIds,
	shortError,
	validateHeld,
} from "../extensions/pi-compact-at/compaction-plan.ts";

const ZERO_COST = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 };

function usage(totalTokens = 0) {
	return { input: totalTokens, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens, cost: ZERO_COST };
}

function text(label) {
	return label.padEnd(40, "x");
}

function link(entries) {
	return entries.map((entry, index) => ({
		...entry,
		parentId: index === 0 ? null : entries[index - 1].id,
		timestamp: entry.timestamp ?? "2026-01-01T00:00:00.000Z",
	}));
}

function userEntry(id, content) {
	return { type: "message", id, message: { role: "user", content, timestamp: 0 } };
}

function assistantEntry(id, label, overrides = {}) {
	return {
		type: "message",
		id,
		message: {
			role: "assistant",
			content: [{ type: "text", text: label }],
			api: "openai-completions",
			provider: "test",
			model: "test-model",
			usage: usage(0),
			stopReason: "stop",
			timestamp: 0,
			...overrides,
		},
	};
}

function systemEntry(id, content, extra = {}) {
	return {
		type: "message",
		id,
		message: { role: "system", content, timestamp: 0, ...extra },
	};
}

function expectedSummaryTokens(summary) {
	return estimateTokens({ role: "compactionSummary", summary, tokensBefore: 0, timestamp: 0 });
}

function toolResultEntry(id, calls) {
	return {
		type: "message",
		id,
		message: {
			role: "toolResult",
			toolCallId: "tc-1",
			toolName: "codemode",
			content: [{ type: "text", text: "ok" }],
			isError: false,
			timestamp: 0,
			nestedCalls: { complete: true, calls },
		},
	};
}

function compactionEntry(id, options) {
	return {
		type: "compaction",
		id,
		summary: options.summary,
		firstKeptEntryId: options.firstKeptEntryId,
		tokensBefore: options.tokensBefore ?? 100,
		...(options.details !== undefined ? { details: options.details } : {}),
		...(options.fromHook !== undefined ? { fromHook: options.fromHook } : {}),
	};
}

function contextEditEntry(id, targetId, replacement) {
	return { type: "context_edit", id, targetId, replacement };
}

function labelEntry(id) {
	return { type: "label", id, targetId: "u1", label: "marker" };
}

test("lead is fixed from cycle start and bounded 8k..60k", () => {
	assert.equal(leadTokens(300_000, 0), 60_000);
	assert.equal(leadTokens(300_000, 100_000), 60_000);
	assert.equal(leadTokens(50_000, 0), 25_000);
	assert.equal(leadTokens(50_000, 30_000), 10_000);
	assert.equal(leadTokens(50_001, 30_000), 10_000);
	assert.equal(leadTokens(50_000, 34_000), 8_000);
	assert.equal(leadTokens(50_000, 45_000), 8_000);
});

test("lead clamps cycle start and guards non-finite inputs", () => {
	assert.equal(leadTokens(300_000, -50_000), 60_000);
	assert.equal(leadTokens(300_000, 500_000), 8_000);
	assert.equal(leadTokens(300_000, Number.NaN), 60_000);
	assert.equal(leadTokens(300_000, Number.POSITIVE_INFINITY), 60_000);
	assert.equal(leadTokens(Number.NaN, 100_000), 8_000);
	assert.equal(leadTokens(Number.POSITIVE_INFINITY, 100_000), 8_000);
});

test("band start stays fixed at limit minus lead", () => {
	const limit = 300_000;
	const cycleStart = 100_000;
	const lead = leadTokens(limit, cycleStart);
	const bandStart = limit - lead;
	assert.equal(lead, 60_000);
	assert.equal(bandStart, 240_000);
});

test("minimumPostSwapTokens counts system tokens, keepRecentTokens and one summary token", () => {
	const plain = link([userEntry("u1", text("u1")), assistantEntry("a1", text("a1"))]);
	assert.equal(minimumPostSwapTokens(plain, 20_000), 20_001);

	const systemText = "s".repeat(400);
	const withSystem = link([systemEntry("s1", systemText), userEntry("u1", text("u1"))]);
	const projection = buildSessionProjection(withSystem);
	assert.equal(projection.messages.length, 2);
	const systemTokens = estimateTokens({ role: "system", content: systemText, timestamp: 0 });
	assert.equal(systemTokens, 100);
	assert.equal(minimumPostSwapTokens(withSystem, 1_000), 1_101);
});

test("minimumPostSwapTokens folds system content, sections and tools across entries", () => {
	const baseTool = {
		name: "read",
		description: "Read a file",
		parameters: { type: "object", properties: { path: { type: "string" } } },
	};
	const replacementTool = {
		name: "bash",
		description: "Run a command",
		parameters: { type: "object", properties: { command: { type: "string" } } },
	};
	const branch = link([
		systemEntry("s1", "base prompt", {
			timestamp: 1_000,
			sections: { rules: "old rules", stale: "drop me" },
			toolsAdded: [baseTool],
		}),
		userEntry("u1", text("u1")),
		systemEntry("s2", "extra prompt", {
			timestamp: 2_000,
			sections: { rules: "new rules", stale: null, extra: "added section" },
			toolsRemoved: [{ name: "read" }],
			toolsAdded: [replacementTool],
		}),
	]);
	const expected = estimateTokens({
		role: "system",
		content: "base prompt\n\nextra prompt",
		sections: { rules: "new rules", extra: "added section" },
		toolsAdded: [replacementTool],
		timestamp: 1_000,
	});
	assert.equal(minimumPostSwapTokens(branch, 250), expected + 251);
});

test("plans a simple branch with previousSummary absent and usage-safe tokensBefore", () => {
	const branch = link([
		userEntry("u1", text("u1")),
		assistantEntry("a1", text("a1")),
		userEntry("u2", text("u2")),
		assistantEntry("a2", text("a2")),
	]);
	const plan = planPrecompute(branch, 15);
	assert.ok(plan);
	assert.equal(plan.compactionId, null);
	assert.equal(plan.preparation.previousSummary, undefined);
	assert.deepEqual(plan.preparation.settings, { enabled: true, reserveTokens: 0, keepRecentTokens: 15 });
	assert.equal(plan.firstKeptEntryId, "u2");
	assert.equal(plan.preparation.firstKeptEntryId, "u2");
	assert.equal(plan.preparation.isSplitTurn, false);
	assert.deepEqual(plan.preparation.messagesToSummarize, [branch[0].message, branch[1].message]);
	assert.deepEqual(plan.preparation.turnPrefixMessages, []);
	assert.deepEqual(plan.summarizedIds, ["u1", "a1"]);
	assert.equal(plan.tokensBefore, 40);
	assert.equal(plan.keptTokens, 20);
	assert.equal(plan.preparation.fileOps.read.size, 0);
	assert.equal(plan.preparation.fileOps.written.size, 0);
	assert.equal(plan.preparation.fileOps.edited.size, 0);

	const withUsage = link([
		userEntry("u1", text("u1")),
		assistantEntry("a1", text("a1"), { usage: usage(500) }),
		userEntry("u2", text("u2")),
		assistantEntry("a2", text("a2")),
	]);
	const usagePlan = planPrecompute(withUsage, 15);
	assert.ok(usagePlan);
	assert.equal(usagePlan.tokensBefore, 500 + estimateTokens(withUsage[2].message) + estimateTokens(withUsage[3].message));
});

test("keepRecentTokens boundaries choose the projected cut and split turns", () => {
	const branch = link([
		userEntry("u1", text("u1")),
		assistantEntry("a1", text("a1")),
		userEntry("u2", text("u2")),
		assistantEntry("a2", text("a2")),
	]);
	assert.equal(planPrecompute(branch, 100), undefined);
	const exact = planPrecompute(branch, 20);
	assert.ok(exact);
	assert.equal(exact.firstKeptEntryId, "u2");
	assert.equal(exact.keptTokens, 20);
	assert.deepEqual(exact.preparation.messagesToSummarize, [branch[0].message, branch[1].message]);

	const split = planPrecompute(branch, 21);
	assert.ok(split);
	assert.equal(split.preparation.isSplitTurn, true);
	assert.equal(split.firstKeptEntryId, "a1");
	assert.equal(split.keptTokens, 30);
	assert.deepEqual(split.preparation.messagesToSummarize, []);
	assert.deepEqual(split.preparation.turnPrefixMessages, [branch[0].message]);
	assert.deepEqual(split.summarizedIds, ["u1"]);

	const six = link([
		userEntry("u1", text("u1")),
		assistantEntry("a1", text("a1")),
		userEntry("u2", text("u2")),
		assistantEntry("a2", text("a2")),
		userEntry("u3", text("u3")),
		assistantEntry("a3", text("a3")),
	]);
	const splitWithHistory = planPrecompute(six, 25);
	assert.ok(splitWithHistory);
	assert.equal(splitWithHistory.preparation.isSplitTurn, true);
	assert.equal(splitWithHistory.firstKeptEntryId, "a2");
	assert.deepEqual(splitWithHistory.preparation.messagesToSummarize, [six[0].message, six[1].message]);
	assert.deepEqual(splitWithHistory.preparation.turnPrefixMessages, [six[2].message]);
	assert.deepEqual(splitWithHistory.summarizedIds, ["u1", "a1", "u2"]);
	assert.equal(splitWithHistory.keptTokens, 30);
});

test("file operations include read, write, edit tool calls and nested calls", () => {
	const branch = link([
		userEntry("u1", text("u1")),
		assistantEntry("a1", "", {
			content: [
				{ type: "toolCall", id: "t1", name: "read", arguments: { path: "/a.txt" } },
				{ type: "toolCall", id: "t2", name: "write", arguments: { path: "/b.txt" } },
				{ type: "toolCall", id: "t3", name: "edit", arguments: { path: "/c.txt" } },
			],
		}),
		toolResultEntry("tr1", [
			{ id: "n1", name: "read", arguments: { path: "/d.txt" }, status: "ok" },
			{ id: "n2", name: "edit", arguments: { path: "/e.txt" }, status: "ok" },
			{ id: "n3", name: "write", arguments: { path: "/f.txt" }, status: "ok" },
		]),
		userEntry("u2", text("u2")),
		assistantEntry("a2", text("a2")),
	]);
	const plan = planPrecompute(branch, 15);
	assert.ok(plan);
	assert.equal(plan.firstKeptEntryId, "u2");
	assert.deepEqual([...plan.preparation.fileOps.read].sort(), ["/a.txt", "/d.txt"]);
	assert.deepEqual([...plan.preparation.fileOps.written].sort(), ["/b.txt", "/f.txt"]);
	assert.deepEqual([...plan.preparation.fileOps.edited].sort(), ["/c.txt", "/e.txt"]);
});

test("previous pi-generated compaction details feed fileOps while fromHook details are ignored", () => {
	const makeBranch = (fromHook) =>
		link([
			userEntry("m1", text("m1")),
			assistantEntry("m2", text("m2")),
			userEntry("m3", text("m3")),
			assistantEntry("m4", text("m4"), {
				content: [
					{ type: "text", text: text("m4") },
					{ type: "toolCall", id: "t1", name: "read", arguments: { path: "/live-read.txt" } },
				],
			}),
			compactionEntry("comp1", {
				summary: "prev summary",
				firstKeptEntryId: "m3",
				tokensBefore: 100,
				details: { readFiles: ["/prev-read.txt"], modifiedFiles: ["/prev-mod.txt"] },
				fromHook,
			}),
			userEntry("m5", text("m5")),
			assistantEntry("m6", text("m6")),
		]);

	const branch = makeBranch(false);
	const plan = planPrecompute(branch, 15);
	assert.ok(plan);
	assert.equal(plan.compactionId, "comp1");
	assert.equal(plan.preparation.previousSummary, "prev summary");
	assert.equal(plan.preparation.isSplitTurn, false);
	assert.deepEqual(plan.preparation.messagesToSummarize, [branch[2].message, branch[3].message]);
	assert.deepEqual(plan.preparation.turnPrefixMessages, []);
	assert.equal(plan.firstKeptEntryId, "m5");
	assert.deepEqual(plan.summarizedIds, ["m3", "m4"]);
	assert.equal(plan.keptTokens, 20);
	const previousSummaryTokens = estimateTokens({
		role: "compactionSummary",
		summary: "prev summary",
		tokensBefore: 100,
		timestamp: 0,
	});
	assert.equal(
		plan.tokensBefore,
		previousSummaryTokens +
			estimateTokens(branch[2].message) +
			estimateTokens(branch[3].message) +
			estimateTokens(branch[5].message) +
			estimateTokens(branch[6].message),
	);
	assert.deepEqual([...plan.preparation.fileOps.read].sort(), ["/live-read.txt", "/prev-read.txt"]);
	assert.deepEqual([...plan.preparation.fileOps.edited].sort(), ["/prev-mod.txt"]);
	assert.equal(plan.preparation.fileOps.written.size, 0);

	const hookBranch = makeBranch(true);
	const hookPlan = planPrecompute(hookBranch, 15);
	assert.ok(hookPlan);
	assert.deepEqual(hookPlan.preparation.messagesToSummarize, [
		hookBranch[2].message,
		hookBranch[3].message,
	]);
	assert.deepEqual(hookPlan.preparation.turnPrefixMessages, []);
	assert.deepEqual([...hookPlan.preparation.fileOps.read], ["/live-read.txt"]);
	assert.equal(hookPlan.preparation.fileOps.edited.size, 0);
	assert.equal(hookPlan.preparation.fileOps.written.size, 0);
});

test("split turn on a compacted branch starts summarizer input at the newest compaction boundary", () => {
	const branch = link([
		userEntry("m1", text("m1")),
		assistantEntry("m2", text("m2")),
		userEntry("m3", text("m3")),
		assistantEntry("m4", text("m4")),
		compactionEntry("comp1", { summary: "prev summary", firstKeptEntryId: "m3" }),
		userEntry("m5", text("m5")),
		assistantEntry("m6", text("m6")),
		userEntry("m7", text("m7")),
		assistantEntry("m8", text("m8")),
	]);
	const plan = planPrecompute(branch, 25);
	assert.ok(plan);
	assert.equal(plan.compactionId, "comp1");
	assert.equal(plan.preparation.previousSummary, "prev summary");
	assert.equal(plan.preparation.isSplitTurn, true);
	assert.equal(plan.firstKeptEntryId, "m6");
	assert.deepEqual(plan.preparation.messagesToSummarize, [branch[2].message, branch[3].message]);
	assert.deepEqual(plan.preparation.turnPrefixMessages, [branch[5].message]);
	assert.deepEqual(plan.summarizedIds, ["m3", "m4", "m5"]);
});

test("planPrecompute treats a branch summary without summary text as context-invisible like pi", () => {
	const base = [
		userEntry("u1", text("u1")),
		assistantEntry("a1", text("a1")),
		userEntry("u2", text("u2")),
		assistantEntry("a2", text("a2")),
	];
	for (const summary of [undefined, null]) {
		const branch = link([...base, { type: "branch_summary", id: "bs1", fromId: "a2", summary }]);
		assert.equal(sessionEntryToContextMessages(branch[4]).length, 0);
		const plan = planPrecompute(branch, 15);
		assert.ok(plan);
		assert.equal(plan.firstKeptEntryId, "u2");
		assert.deepEqual(plan.preparation.messagesToSummarize, [branch[0].message, branch[1].message]);
		assert.deepEqual(plan.preparation.turnPrefixMessages, []);
		assert.equal(plan.keptTokens, 20);
		assert.equal(plan.tokensBefore, 40);
	}
});

test("planPrecompute rejects empty, compacted-last, and message-free branches", () => {
	assert.equal(planPrecompute([], 1_000), undefined);

	const compactedLast = link([
		userEntry("u1", text("u1")),
		assistantEntry("a1", text("a1")),
		compactionEntry("comp1", { summary: "summary", firstKeptEntryId: "u1" }),
	]);
	assert.equal(planPrecompute(compactedLast, 1_000), undefined);

	const metadataOnly = link([
		compactionEntry("comp1", { summary: "prev", firstKeptEntryId: "missing" }),
		labelEntry("lab1"),
	]);
	assert.equal(planPrecompute(metadataOnly, 1_000), undefined);

	const systemOnly = link([systemEntry("s1", "s".repeat(40))]);
	assert.equal(planPrecompute(systemOnly, 1_000), undefined);
});

test("planPrecompute accepts projected context edits and ignores edits before the newest compaction", () => {
	const simple = link([
		userEntry("u1", text("u1")),
		assistantEntry("a1", text("a1")),
		userEntry("u2", text("u2")),
		assistantEntry("a2", text("a2")),
	]);
	const omitted = link([...simple, contextEditEntry("ce1", "u1", null)]);
	const omittedPlan = planPrecompute(omitted, 15);
	assert.ok(omittedPlan);
	assert.equal(omittedPlan.firstKeptEntryId, "u2");
	assert.deepEqual(omittedPlan.activeContextEditIds, ["ce1"]);
	assert.deepEqual(omittedPlan.preparation.messagesToSummarize, [simple[1].message]);
	assert.deepEqual(activeContextEditIds(omitted), ["ce1"]);

	const replaced = link([...simple, contextEditEntry("ce1", "u1", { content: "replacement text" })]);
	const replacedPlan = planPrecompute(replaced, 15);
	assert.ok(replacedPlan);
	assert.deepEqual(replacedPlan.activeContextEditIds, ["ce1"]);
	assert.equal(replacedPlan.preparation.messagesToSummarize[0].content, "replacement text");

	const multiple = link([
		...simple,
		contextEditEntry("ce2", "u1", null),
		contextEditEntry("ce1", "a1", { content: "edited a1" }),
	]);
	const multiplePlan = planPrecompute(multiple, 15);
	assert.ok(multiplePlan);
	assert.deepEqual(multiplePlan.activeContextEditIds, ["ce2", "ce1"]);
	assert.deepEqual(multiplePlan.preparation.messagesToSummarize[0].content, [{ type: "text", text: "edited a1" }]);

	const staleEditBeforeCompaction = link([
		userEntry("m1", text("m1")),
		assistantEntry("m2", text("m2")),
		contextEditEntry("ce0", "m1", null),
		userEntry("m3", text("m3")),
		assistantEntry("m4", text("m4")),
		compactionEntry("comp1", { summary: "prev summary", firstKeptEntryId: "m3", tokensBefore: 100 }),
		userEntry("m5", text("m5")),
		assistantEntry("m6", text("m6")),
	]);
	const stalePlan = planPrecompute(staleEditBeforeCompaction, 15);
	assert.ok(stalePlan);
	assert.equal(stalePlan.compactionId, "comp1");
	assert.equal(stalePlan.firstKeptEntryId, "m5");
	assert.deepEqual(stalePlan.activeContextEditIds, []);
	assert.deepEqual(activeContextEditIds(staleEditBeforeCompaction), []);
});

test("validateHeld accepts matching active context edit ids and marks a changed edit set stale", () => {
	const simple = link([
		userEntry("u1", text("u1")),
		assistantEntry("a1", text("a1")),
		userEntry("u2", text("u2")),
		assistantEntry("a2", text("a2")),
	]);
	const branch = link([...simple, contextEditEntry("ce1", "u1", null)]);
	const plan = planPrecompute(branch, 15);
	assert.ok(plan);
	const summary = "valid active edit summary";
	const held = {
		compactionId: plan.compactionId,
		summarizedIds: plan.summarizedIds,
		activeContextEditIds: plan.activeContextEditIds,
		lead: 10_000,
		keptTokens: plan.keptTokens,
		summaryTokens: expectedSummaryTokens(summary),
		result: { summary, firstKeptEntryId: plan.firstKeptEntryId },
	};
	assert.deepEqual(validateHeld(held, { branch, limit: 1_000_000 }), {
		status: "ready",
		summaryTokens: expectedSummaryTokens(summary),
		keptTokens: plan.keptTokens,
	});
	const changed = link([...branch, contextEditEntry("ce2", "a1", null)]);
	const stale = validateHeld(held, { branch: changed, limit: 1_000_000 });
	assert.equal(stale.status, "stale");
	assert.equal(stale.reason, "context edits changed on this branch");
	const keptPlan = planPrecompute(simple, 15);
	assert.ok(keptPlan);
	const keptHeld = {
		compactionId: keptPlan.compactionId,
		summarizedIds: keptPlan.summarizedIds,
		activeContextEditIds: keptPlan.activeContextEditIds,
		lead: 10_000,
		keptTokens: keptPlan.keptTokens,
		summaryTokens: expectedSummaryTokens(summary),
		result: { summary, firstKeptEntryId: keptPlan.firstKeptEntryId },
	};
	assert.equal(validateHeld(keptHeld, { branch: simple, limit: 1_000_000 }).status, "ready");
	const keptEditedBranch = link([...simple, contextEditEntry("ce2", "u2", null)]);
	const keptStale = validateHeld(keptHeld, { branch: keptEditedBranch, limit: 1_000_000 });
	assert.equal(keptStale.status, "stale");
	assert.equal(keptStale.reason, "context edits changed on this branch");

	const ordered = link([
		...simple,
		contextEditEntry("ceA", "u1", null),
		contextEditEntry("ceB", "a1", { content: "edited a1" }),
	]);
	const orderedPlan = planPrecompute(ordered, 15);
	assert.ok(orderedPlan);
	const orderedHeld = {
		compactionId: orderedPlan.compactionId,
		summarizedIds: orderedPlan.summarizedIds,
		activeContextEditIds: orderedPlan.activeContextEditIds,
		lead: 10_000,
		keptTokens: orderedPlan.keptTokens,
		summaryTokens: expectedSummaryTokens(summary),
		result: { summary, firstKeptEntryId: orderedPlan.firstKeptEntryId },
	};
	assert.equal(validateHeld(orderedHeld, { branch: ordered, limit: 1_000_000 }).status, "ready");
	const swapped = link([
		...simple,
		contextEditEntry("ceB", "a1", { content: "edited a1" }),
		contextEditEntry("ceA", "u1", null),
	]);
	const reordered = validateHeld(orderedHeld, { branch: swapped, limit: 1_000_000 });
	assert.equal(reordered.status, "stale");
	assert.equal(reordered.reason, "context edits changed on this branch");

	const staleEditBeforeCompaction = link([
		userEntry("m1", text("m1")),
		assistantEntry("m2", text("m2")),
		contextEditEntry("ce0", "m1", null),
		userEntry("m3", text("m3")),
		assistantEntry("m4", text("m4")),
		compactionEntry("comp1", { summary: "prev summary", firstKeptEntryId: "m3", tokensBefore: 100 }),
		userEntry("m5", text("m5")),
		assistantEntry("m6", text("m6")),
	]);
	const stalePlan = planPrecompute(staleEditBeforeCompaction, 15);
	assert.ok(stalePlan);
	const staleHeld = {
		compactionId: stalePlan.compactionId,
		summarizedIds: stalePlan.summarizedIds,
		activeContextEditIds: stalePlan.activeContextEditIds,
		lead: 10_000,
		keptTokens: stalePlan.keptTokens,
		summaryTokens: expectedSummaryTokens(summary),
		result: { summary, firstKeptEntryId: stalePlan.firstKeptEntryId },
	};
	assert.equal(validateHeld(staleHeld, { branch: staleEditBeforeCompaction, limit: 1_000_000 }).status, "ready");
	assert.equal(sameActiveContextEditIds(["a", "b"], ["a", "b"]), true);
	assert.equal(sameActiveContextEditIds(["a", "b"], ["b", "a"]), false);
	assert.equal(sameActiveContextEditIds(["a"], ["a", "b"]), false);
});

test("system messages are excluded from summarized messages but counted in kept and before tokens", () => {
	const branch = link([
		systemEntry("s1", "s".repeat(40)),
		userEntry("u1", text("u1")),
		assistantEntry("a1", text("a1")),
		userEntry("u2", text("u2")),
		assistantEntry("a2", text("a2")),
	]);
	const plan = planPrecompute(branch, 15);
	assert.ok(plan);
	assert.equal(plan.firstKeptEntryId, "u2");
	assert.deepEqual(plan.preparation.messagesToSummarize.map((m) => m.role), ["user", "assistant"]);
	assert.deepEqual(plan.preparation.turnPrefixMessages, []);
	assert.deepEqual(plan.summarizedIds, ["s1", "u1", "a1"]);
	assert.equal(plan.keptTokens, 30);
	assert.equal(plan.tokensBefore, 50);
});

test("tokensBefore ignores stale pre-compaction usage and estimates projected messages", () => {
	const branch = link([
		userEntry("m1", text("m1")),
		assistantEntry("m2", text("m2")),
		userEntry("m3", text("m3")),
		assistantEntry("m4", text("m4"), { usage: usage(500) }),
		compactionEntry("comp1", { summary: "prev summary", firstKeptEntryId: "m3", tokensBefore: 100 }),
		userEntry("m5", text("m5")),
		assistantEntry("m6", text("m6")),
	]);
	const plan = planPrecompute(branch, 15);
	assert.ok(plan);
	const previousSummaryTokens = estimateTokens({
		role: "compactionSummary",
		summary: "prev summary",
		tokensBefore: 100,
		timestamp: 0,
	});
	const expected = [branch[2], branch[3], branch[5], branch[6]].reduce(
		(sum, entry) => sum + estimateTokens(entry.message),
		previousSummaryTokens,
	);
	assert.equal(plan.tokensBefore, expected);
	assert.notEqual(plan.tokensBefore, 500 + estimateTokens(branch[5].message) + estimateTokens(branch[6].message));
});

test("validateHeld accepts ready at the exact fit boundary and rejects one token over as unfit", () => {
	const branch = link([
		systemEntry("s1", "s".repeat(40)),
		userEntry("u1", text("u1")),
		assistantEntry("a1", text("a1")),
		userEntry("u2", text("u2")),
		assistantEntry("a2", text("a2")),
	]);
	const plan = planPrecompute(branch, 15);
	assert.ok(plan);
	const summary = "## Goal\nBackground precompute summary for test.";
	const summaryTokens = expectedSummaryTokens(summary);
	const lead = 10_000;
	const held = {
		compactionId: plan.compactionId,
		summarizedIds: plan.summarizedIds,
		activeContextEditIds: plan.activeContextEditIds,
		lead,
		keptTokens: plan.keptTokens,
		summaryTokens,
		result: {
			summary,
			firstKeptEntryId: plan.firstKeptEntryId,
			details: { readFiles: [], modifiedFiles: [] },
			usage: usage(12),
		},
	};
	const totalAfterSwap = summaryTokens + 30;
	const ready = validateHeld(held, { branch, limit: totalAfterSwap + lead });
	assert.deepEqual(ready, { status: "ready", summaryTokens, keptTokens: 30 });

	const unfit = validateHeld(held, { branch, limit: totalAfterSwap + lead - 1 });
	assert.deepEqual(unfit, { status: "unfit", reason: "summary no longer fits" });

	const roomy = validateHeld(held, { branch, limit: totalAfterSwap + lead + 1_000 });
	assert.deepEqual(roomy, { status: "ready", summaryTokens, keptTokens: 30 });
});

test("validateHeld recomputes kept and summary tokens from the current branch and held lead", () => {
	const branch = link([
		systemEntry("s1", "s".repeat(40)),
		userEntry("u1", text("u1")),
		assistantEntry("a1", text("a1")),
		userEntry("u2", text("u2")),
		assistantEntry("a2", text("a2")),
	]);
	const plan = planPrecompute(branch, 15);
	assert.ok(plan);
	assert.equal(plan.keptTokens, 30);
	const summary = "recomputed summary for grown branch";
	const summaryTokens = expectedSummaryTokens(summary);
	const storedSummaryTokens = 1;
	assert.ok(summaryTokens > storedSummaryTokens);
	const lead = 9_000;
	const held = {
		compactionId: plan.compactionId,
		summarizedIds: plan.summarizedIds,
		activeContextEditIds: plan.activeContextEditIds,
		lead,
		keptTokens: plan.keptTokens,
		summaryTokens: storedSummaryTokens,
		result: { summary, firstKeptEntryId: plan.firstKeptEntryId },
	};

	const exact = validateHeld(held, { branch, limit: summaryTokens + 30 + lead });
	assert.deepEqual(exact, { status: "ready", summaryTokens, keptTokens: 30 });
	const staleSummaryBoundary = validateHeld(held, { branch, limit: storedSummaryTokens + 30 + lead });
	assert.deepEqual(staleSummaryBoundary, { status: "unfit", reason: "summary no longer fits" });

	const grown = link([
		...branch,
		userEntry("u3", text("u3")),
		assistantEntry("a3", text("a3")),
	]);
	const grownReady = validateHeld(held, { branch: grown, limit: summaryTokens + 50 + lead });
	assert.deepEqual(grownReady, { status: "ready", summaryTokens, keptTokens: 50 });
	const grownUnfit = validateHeld(held, { branch: grown, limit: summaryTokens + 30 + lead });
	assert.deepEqual(grownUnfit, { status: "unfit", reason: "summary no longer fits" });
});

test("validateHeld marks stale kinds for changed edit ids, empty summary, lineage, missing ids, and first kept", () => {
	const branch = link([
		userEntry("u1", text("u1")),
		assistantEntry("a1", text("a1")),
		userEntry("u2", text("u2")),
		assistantEntry("a2", text("a2")),
	]);
	const plan = planPrecompute(branch, 15);
	assert.ok(plan);
	const summary = "valid background summary";
	const lead = 10_000;
	const makeHeld = (overrides = {}, resultOverrides = {}) => ({
		compactionId: plan.compactionId,
		summarizedIds: plan.summarizedIds,
		activeContextEditIds: plan.activeContextEditIds,
		lead,
		keptTokens: plan.keptTokens,
		summaryTokens: expectedSummaryTokens(summary),
		result: {
			summary,
			firstKeptEntryId: plan.firstKeptEntryId,
			...resultOverrides,
		},
		...overrides,
	});
	const limit = 1_000_000;

	const editedBranch = link([...branch, contextEditEntry("ce1", "u1", null)]);
	const edited = validateHeld(makeHeld(), { branch: editedBranch, limit });
	assert.equal(edited.status, "stale");
	assert.equal(edited.reason, "context edits changed on this branch");

	const empty = validateHeld(makeHeld({}, { summary: "  \n\t " }), { branch, limit });
	assert.equal(empty.status, "stale");
	assert.match(empty.reason, /empty/);

	const lineage = validateHeld(makeHeld({ compactionId: "other" }), { branch, limit });
	assert.equal(lineage.status, "stale");
	assert.match(lineage.reason, /lineage/);

	const newCompaction = link([
		...branch,
		compactionEntry("comp2", { summary: "new", firstKeptEntryId: "u2" }),
	]);
	const changedLineage = validateHeld(makeHeld(), { branch: newCompaction, limit });
	assert.equal(changedLineage.status, "stale");
	assert.match(changedLineage.reason, /lineage/);

	const missingId = validateHeld(makeHeld({ summarizedIds: [...plan.summarizedIds, "ghost"] }), {
		branch,
		limit,
	});
	assert.equal(missingId.status, "stale");
	assert.match(missingId.reason, /summarized entries are missing/);

	const missingFirstKept = validateHeld(makeHeld({}, { firstKeptEntryId: "ghost" }), { branch, limit });
	assert.equal(missingFirstKept.status, "stale");
	assert.match(missingFirstKept.reason, /first kept entry/);

	const compactedBranch = link([
		userEntry("m1", text("m1")),
		assistantEntry("m2", text("m2")),
		userEntry("m3", text("m3")),
		assistantEntry("m4", text("m4")),
		compactionEntry("comp1", { summary: "prev summary", firstKeptEntryId: "m3" }),
		userEntry("m5", text("m5")),
		assistantEntry("m6", text("m6")),
	]);
	const compactedPlan = planPrecompute(compactedBranch, 15);
	assert.ok(compactedPlan);
	const compactedHeld = {
		compactionId: compactedPlan.compactionId,
		summarizedIds: compactedPlan.summarizedIds,
		activeContextEditIds: compactedPlan.activeContextEditIds,
		lead,
		keptTokens: compactedPlan.keptTokens,
		summaryTokens: expectedSummaryTokens(summary),
		result: { summary, firstKeptEntryId: compactedPlan.firstKeptEntryId },
	};
	const compactedReady = validateHeld(compactedHeld, { branch: compactedBranch, limit });
	assert.equal(compactedReady.status, "ready");
	const beforeBoundary = validateHeld(
		{ ...compactedHeld, result: { summary, firstKeptEntryId: "comp1" } },
		{ branch: compactedBranch, limit },
	);
	assert.equal(beforeBoundary.status, "stale");
	assert.match(beforeBoundary.reason, /first kept entry/);
	const absentFromProjection = validateHeld(
		{ ...compactedHeld, result: { summary, firstKeptEntryId: "m1" } },
		{ branch: compactedBranch, limit },
	);
	assert.equal(absentFromProjection.status, "stale");
	assert.match(absentFromProjection.reason, /first kept entry/);
});

test("shortError hides literal secrets and collapses lines", () => {
	const message = shortError(new Error("Bearer abc123\napi key=supersecret token sk-live-999"), ["supersecret"]);
	assert.doesNotMatch(message, /abc123|supersecret|sk-live-999/);
	assert.doesNotMatch(message, /\n/);
});

test("shortError collapses whitespace and control characters and handles non-Errors", () => {
	assert.equal(shortError(new Error("one\n\ttwo\r\nthree\u0007four")), "one two three four");
	assert.equal(shortError("plain  message\twith\u0000control"), "plain message with control");
	assert.equal(shortError("  padded  "), "padded");
	assert.equal(shortError(42), "42");
	assert.equal(shortError(null), "null");
	assert.equal(shortError(undefined), "undefined");
});

test("shortError replaces literal non-prefixed secrets and custom header tokens", () => {
	const apiKey = "plain-api-key-12345";
	const headerToken = "custom-header-token-6789";
	const message = shortError(new Error(`auth failed using ${apiKey} and ${headerToken}`), [apiKey, headerToken, ""]);
	assert.equal(message, "auth failed using <redacted> and <redacted>");
});

test("shortError redacts bearer, sk, key/token values, and URL userinfo and query strings", () => {
	const raw = [
		"Authorization: Bearer auth-token-1",
		"Bearer bearer-token-2",
		"sk-test-123456",
		"key=key-secret-3",
		"token=token-secret-4",
		"https://user-secret:pass-secret@example.com/path?api_key=query-secret-5&x=1",
	].join("\n");
	const cleaned = shortError(raw);
	assert.doesNotMatch(
		cleaned,
		/auth-token-1|bearer-token-2|sk-test-123456|key-secret-3|token-secret-4|user-secret|pass-secret|query-secret-5/,
	);
	assert.match(cleaned, /<redacted>/);
	assert.doesNotMatch(cleaned, /[\r\n]/);
});

test("shortError redacts each rule independently", () => {
	const queryCleaned = shortError("https://example.com/path?next=query-secret-5");
	assert.equal(queryCleaned, "https://example.com/path");
	assert.doesNotMatch(queryCleaned, /query-secret-5/);

	const basicCleaned = shortError("Authorization: Basic basic-token-1");
	assert.equal(basicCleaned, "Authorization: <redacted>");
	assert.doesNotMatch(basicCleaned, /basic-token-1/);

	const metaSecret = "key.with+meta$chars";
	const metaCleaned = shortError(new Error(`failed with ${metaSecret}`), [metaSecret]);
	assert.equal(metaCleaned, "failed with <redacted>");
	assert.doesNotMatch(metaCleaned, /key\.with\+meta\$chars/);
});

test("shortError truncates to 120 characters with an ellipsis", () => {
	const exact = "a".repeat(120);
	assert.equal(shortError(exact), exact);
	const cut = shortError("b".repeat(200));
	assert.equal(cut.length, 120);
	assert.equal(cut, `${"b".repeat(117)}...`);
	assert.equal(shortError("c".repeat(121)), `${"c".repeat(117)}...`);
});
