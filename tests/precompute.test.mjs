import assert from "node:assert/strict";
import test from "node:test";
import {
	estimateSummaryTokens,
	minimumPostSwapTokens,
	planPrecompute,
	shortError,
} from "../extensions/pi-compact-at/compaction-plan.ts";
import { formatTokens } from "../extensions/pi-compact-at/core.ts";
import { createPrecomputer } from "../extensions/pi-compact-at/precompute.ts";

const ZERO_COST = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 };
const LIMIT = 300_000;
const CYCLE_START = 100_000;
const BAND_START = 240_000;
const KEEP = 15;
const SUMMARY = "background summary for test";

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

function systemEntry(id, content) {
	return {
		type: "message",
		id,
		message: { role: "system", content, timestamp: 0 },
	};
}

function customMessageEntry(id, label) {
	return {
		type: "custom_message",
		id,
		customType: "test-note",
		content: text(label),
		display: true,
	};
}

function compactionEntry(id, options) {
	return {
		type: "compaction",
		id,
		summary: options.summary,
		firstKeptEntryId: options.firstKeptEntryId,
		tokensBefore: options.tokensBefore ?? 100,
	};
}

function contextEditEntry(id, targetId, replacement) {
	return { type: "context_edit", id, targetId, replacement };
}

function simpleBranch() {
	return link([
		systemEntry("s1", "s".repeat(40)),
		userEntry("u1", text("u1")),
		assistantEntry("a1", text("a1"), { usage: usage(0) }),
		customMessageEntry("cm1", text("cm1")),
		userEntry("u2", text("u2")),
		assistantEntry("a2", text("a2")),
	]);
}

function editedBranch() {
	return link([...simpleBranch(), contextEditEntry("ce1", "u1", null)]);
}

function compactedBranch() {
	return link([
		...simpleBranch(),
		compactionEntry("comp1", { summary: "newer summary", firstKeptEntryId: "u2", tokensBefore: 200 }),
	]);
}

function missingSystemBranch() {
	return link([
		userEntry("u1", text("u1")),
		assistantEntry("a1", text("a1"), { usage: usage(0) }),
		customMessageEntry("cm1", text("cm1")),
		userEntry("u2", text("u2")),
		assistantEntry("a2", text("a2")),
	]);
}

function systemHeavyBranch() {
	return link([
		systemEntry("s1", "s".repeat(120_000)),
		userEntry("u1", text("u1")),
		assistantEntry("a1", text("a1"), { usage: usage(0) }),
		customMessageEntry("cm1", text("cm1")),
		userEntry("u2", text("u2")),
		assistantEntry("a2", text("a2")),
	]);
}

function noRoomBoundaryBranch() {
	return link([
		systemEntry("s1", "s".repeat(99_936)),
		userEntry("u1", text("u1")),
		assistantEntry("a1", text("a1"), { usage: usage(0) }),
		customMessageEntry("cm1", text("cm1")),
		userEntry("u2", text("u2")),
		assistantEntry("a2", text("a2")),
	]);
}

function deferred() {
	let resolve;
	let reject;
	const promise = new Promise((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

function controlledSummarizer() {
	const calls = [];
	return {
		calls,
		summarize(plan, signal) {
			const pending = deferred();
			calls.push({ plan, signal, resolve: pending.resolve, reject: pending.reject });
			return pending.promise;
		},
	};
}

async function tick() {
	for (let i = 0; i < 4; i += 1) await Promise.resolve();
}

function abortError() {
	const error = new Error("aborted");
	error.name = "AbortError";
	return error;
}

function observing(controller, branch, usedTokens, options = {}) {
	controller.observe({
		branch,
		usedTokens,
		limit: options.limit ?? LIMIT,
		keepRecentTokens: options.keepRecentTokens ?? KEEP,
	});
}

function enterBand(controller, branch = simpleBranch(), usedTokens = BAND_START) {
	observing(controller, branch, CYCLE_START);
	observing(controller, branch, usedTokens);
}

test("statusLine names the off threshold state", () => {
	const controller = createPrecomputer({ summarize: async () => { throw new Error("not used"); } });
	assert.equal(controller.statusLine({ kind: "threshold-off" }), "precompute: off (threshold off)");
});

test("statusLine renders every off block line", () => {
	const controller = createPrecomputer({ summarize: async () => { throw new Error("not used"); } });
	assert.equal(
		controller.statusLine({ kind: "threshold-unresolved" }),
		"precompute: off (threshold unresolved; use a model with a valid context window)",
	);
	assert.equal(controller.statusLine({ kind: "gave-up" }), "precompute: off (compaction stopped)");
	assert.equal(
		controller.statusLine({ kind: "compaction-disabled" }),
		"precompute: off (pi compaction is disabled in settings)",
	);
	assert.equal(
		controller.statusLine({ kind: "native-provider" }),
		"precompute: off (better-compaction handles this provider natively)",
	);
});

test("record feeds status snapshots without starting or changing precompute state", async () => {
	const summarizer = controlledSummarizer();
	const controller = createPrecomputer({ summarize: summarizer.summarize });
	const branch = simpleBranch();

	controller.record({ branch, usedTokens: 320_000, limit: LIMIT, keepRecentTokens: 300_000 });
	assert.equal(summarizer.calls.length, 0);
	assert.equal(
		controller.statusLine(null),
		"precompute: idle (at threshold; the next completed turn uses pi's normal compaction)",
	);
	controller.record({ branch: editedBranch(), usedTokens: 320_000, limit: LIMIT, keepRecentTokens: KEEP });
	assert.equal(
		controller.statusLine(null),
		"precompute: idle (at threshold; the next completed turn uses pi's normal compaction)",
	);
	controller.record({ branch, usedTokens: BAND_START, limit: LIMIT, keepRecentTokens: KEEP });
	assert.equal(summarizer.calls.length, 0);
	assert.equal(controller.statusLine(null), "precompute: idle (starts at 270k tokens)");

	enterBand(controller, branch);
	const plan = planPrecompute(branch, KEEP);
	assert.ok(plan);
	controller.record({ branch, usedTokens: BAND_START + 1_000, limit: LIMIT, keepRecentTokens: KEEP });
	assert.equal(summarizer.calls.length, 1);
	assert.equal(summarizer.calls[0].signal.aborted, false);
	assert.equal(controller.statusLine(null), "precompute: preparing (background summary)");
	summarizer.calls[0].resolve({
		summary: SUMMARY,
		firstKeptEntryId: plan.firstKeptEntryId,
		tokensBefore: plan.tokensBefore,
	});
	await tick();
	controller.record({ branch, usedTokens: BAND_START + 2_000, limit: LIMIT, keepRecentTokens: KEEP });
	assert.equal(summarizer.calls.length, 1);
	assert.equal(controller.statusLine(null), "precompute: held (summary 7 tokens, kept 30 tokens)");

	const failedSummarizer = controlledSummarizer();
	const failed = createPrecomputer({ summarize: failedSummarizer.summarize });
	enterBand(failed, branch);
	failedSummarizer.calls[0].reject(new Error("first failure"));
	await tick();
	const failedText = "precompute: failed (falls back to pi's normal compaction): first failure";
	assert.equal(failed.statusLine(null), failedText);
	failed.record({ branch, usedTokens: BAND_START + 1_000, limit: LIMIT, keepRecentTokens: KEEP });
	assert.equal(failedSummarizer.calls.length, 1);
	assert.equal(failed.statusLine(null), failedText);

	const idleSummarizer = controlledSummarizer();
	const idle = createPrecomputer({ summarize: idleSummarizer.summarize });
	observing(idle, branch, 0, { limit: 50_000 });
	idle.record({ branch, usedTokens: 26_000, limit: 50_000, keepRecentTokens: KEEP });
	assert.equal(idleSummarizer.calls.length, 0);
	assert.equal(idle.statusLine(null), "precompute: idle (waiting for the next turn)");

	const disposedSummarizer = controlledSummarizer();
	const disposed = createPrecomputer({ summarize: disposedSummarizer.summarize });
	disposed.dispose();
	disposed.record({ branch, usedTokens: BAND_START, limit: LIMIT, keepRecentTokens: KEEP });
	assert.equal(disposedSummarizer.calls.length, 0);
	assert.equal(disposed.statusLine(null), "precompute: idle (waiting for context usage)");
});

test("observe starts at the fixed band edge and ignores below, duplicates, and gradual growth", () => {
	const summarizer = controlledSummarizer();
	const controller = createPrecomputer({ summarize: summarizer.summarize });
	const branch = simpleBranch();
	assert.equal(controller.statusLine(null), "precompute: idle (waiting for context usage)");
	observing(controller, branch, CYCLE_START);
	assert.equal(controller.statusLine(null), "precompute: idle (starts at 240k tokens)");
	assert.equal(summarizer.calls.length, 0);
	for (const used of [101_000, 150_000, 200_000, 239_999]) {
		observing(controller, branch, used);
		assert.equal(controller.statusLine(null), "precompute: idle (starts at 240k tokens)");
		assert.equal(summarizer.calls.length, 0);
	}
	observing(controller, branch, BAND_START);
	assert.equal(summarizer.calls.length, 1);
	assert.equal(summarizer.calls[0].plan.firstKeptEntryId, "u2");
	assert.equal(summarizer.calls[0].signal.aborted, false);
	assert.equal(controller.statusLine(null), "precompute: preparing (background summary)");
	observing(controller, branch, BAND_START + 1_000);
	assert.equal(summarizer.calls.length, 1);
});

test("band edges use the lead formula for small limits and later cycle starts", () => {
	const summarizer = controlledSummarizer();
	const branch = simpleBranch();
	const zeroStart = createPrecomputer({ summarize: summarizer.summarize });
	observing(zeroStart, branch, 0, { limit: 50_000 });
	assert.equal(zeroStart.statusLine(null), "precompute: idle (starts at 25k tokens)");
	observing(zeroStart, branch, 24_999, { limit: 50_000 });
	assert.equal(summarizer.calls.length, 0);
	observing(zeroStart, branch, 25_000, { limit: 50_000 });
	assert.equal(summarizer.calls.length, 1);
	assert.equal(zeroStart.statusLine(null), "precompute: preparing (background summary)");

	const thirtyStart = createPrecomputer({ summarize: summarizer.summarize });
	observing(thirtyStart, branch, 30_000, { limit: 50_000 });
	assert.equal(thirtyStart.statusLine(null), "precompute: idle (starts at 40k tokens)");
	observing(thirtyStart, branch, 39_999, { limit: 50_000 });
	assert.equal(summarizer.calls.length, 1);
	observing(thirtyStart, branch, 40_000, { limit: 50_000 });
	assert.equal(summarizer.calls.length, 2);
	assert.equal(thirtyStart.statusLine(null), "precompute: preparing (background summary)");
});

test("preparing stays preparing while active edit ids match and aborts to idle when they change", async () => {
	const summarizer = controlledSummarizer();
	const edited = editedBranch();
	const controller = createPrecomputer({ summarize: summarizer.summarize });
	enterBand(controller, edited);
	assert.equal(summarizer.calls.length, 1);
	observing(controller, edited, BAND_START + 1_000);
	assert.equal(summarizer.calls.length, 1);
	assert.equal(summarizer.calls[0].signal.aborted, false);
	assert.equal(controller.statusLine(null), "precompute: preparing (background summary)");

	const changed = link([...edited, contextEditEntry("ce2", "a1", null)]);
	observing(controller, changed, BAND_START + 2_000);
	assert.equal(summarizer.calls[0].signal.aborted, true);
	assert.equal(controller.statusLine(null), "precompute: idle (waiting for the next turn)");
	summarizer.calls[0].reject(abortError());
	await tick();
	assert.equal(controller.statusLine(null), "precompute: idle (waiting for the next turn)");
	assert.equal(summarizer.calls.length, 1);
});

test("precompute starts with active projected context edits and ignores stale edits before compaction", () => {
	const summarizer = controlledSummarizer();
	const edited = editedBranch();
	const controller = createPrecomputer({ summarize: summarizer.summarize });
	enterBand(controller, edited);
	assert.equal(summarizer.calls.length, 1);
	assert.deepEqual(summarizer.calls[0].plan.activeContextEditIds, ["ce1"]);
	assert.equal(controller.statusLine(null), "precompute: preparing (background summary)");

	const replacedSummarizer = controlledSummarizer();
	const replaced = link([...simpleBranch(), contextEditEntry("ce1", "u1", { content: "replacement text" })]);
	const replacedController = createPrecomputer({ summarize: replacedSummarizer.summarize });
	enterBand(replacedController, replaced);
	assert.equal(replacedSummarizer.calls.length, 1);
	assert.deepEqual(replacedSummarizer.calls[0].plan.activeContextEditIds, ["ce1"]);
	assert.equal(replacedController.statusLine(null), "precompute: preparing (background summary)");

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
	const staleSummarizer = controlledSummarizer();
	const staleController = createPrecomputer({ summarize: staleSummarizer.summarize });
	enterBand(staleController, staleEditBeforeCompaction);
	assert.equal(staleSummarizer.calls.length, 1);
	assert.deepEqual(staleSummarizer.calls[0].plan.activeContextEditIds, []);
	assert.equal(staleController.statusLine(null), "precompute: preparing (background summary)");
});


test("failed-state retry starts with active projected context edits", async () => {
	const summarizer = controlledSummarizer();
	const controller = createPrecomputer({ summarize: summarizer.summarize });
	const edited = editedBranch();
	enterBand(controller, edited);
	assert.equal(summarizer.calls.length, 1);
	summarizer.calls[0].reject(new Error("first failure"));
	await tick();
	observing(controller, edited, BAND_START + 1_000);
	assert.equal(summarizer.calls.length, 2);
	assert.deepEqual(summarizer.calls[1].plan.activeContextEditIds, ["ce1"]);
	assert.equal(controller.statusLine(null), "precompute: preparing (background summary)");
});
test("take at the threshold aborts a preparing job when active context edits changed without observe", async () => {
	const summarizer = controlledSummarizer();
	const controller = createPrecomputer({ summarize: summarizer.summarize });
	const branch = simpleBranch();
	enterBand(controller, branch);
	assert.equal(summarizer.calls.length, 1);
	controller.record({ branch, usedTokens: LIMIT, limit: LIMIT, keepRecentTokens: KEEP });
	const changed = link([...branch, contextEditEntry("ce1", "u1", null)]);
	let resolvedBeforeSettle = false;
	let draft = "pending";
	const pending = controller.take({ branch: changed, limit: LIMIT }).then((value) => {
		resolvedBeforeSettle = true;
		draft = value;
	});
	await tick();
	const resolvedWithoutWaiting = resolvedBeforeSettle;
	summarizer.calls[0].reject(abortError());
	await pending;
	await tick();
	assert.equal(resolvedWithoutWaiting, true);
	assert.equal(draft, undefined);
	assert.equal(summarizer.calls[0].signal.aborted, true);
	assert.equal(
		controller.statusLine(null),
		"precompute: idle (at threshold; the next completed turn uses pi's normal compaction)",
	);
});

test("no room before the threshold skips starting a job", () => {
	const summarizer = controlledSummarizer();
	const controller = createPrecomputer({ summarize: summarizer.summarize });
	const branch = simpleBranch();
	observing(controller, branch, 0, { limit: 50_000, keepRecentTokens: 30_000 });
	observing(controller, branch, 25_000, { limit: 50_000, keepRecentTokens: 30_000 });
	assert.equal(summarizer.calls.length, 0);
	assert.equal(
		controller.statusLine(null),
		"precompute: idle (not enough room before threshold; pi's normal compaction will run)",
	);
	observing(controller, branch, 30_000, { limit: 50_000, keepRecentTokens: 30_000 });
	assert.equal(summarizer.calls.length, 0);
});

test("no-room boundary starts at exact fit and skips one token over", () => {
	const branch = noRoomBoundaryBranch();
	assert.equal(minimumPostSwapTokens(branch, KEEP), 25_000);
	assert.equal(minimumPostSwapTokens(branch, KEEP + 1), 25_001);

	const fits = controlledSummarizer();
	const fitsController = createPrecomputer({ summarize: fits.summarize });
	observing(fitsController, branch, 0, { limit: 50_000 });
	assert.equal(fitsController.statusLine(null), "precompute: idle (starts at 25k tokens)");
	observing(fitsController, branch, 25_000, { limit: 50_000 });
	assert.equal(fits.calls.length, 1);
	assert.equal(fitsController.statusLine(null), "precompute: preparing (background summary)");

	const blocked = controlledSummarizer();
	const blockedController = createPrecomputer({ summarize: blocked.summarize });
	observing(blockedController, branch, 0, { limit: 50_000, keepRecentTokens: KEEP + 1 });
	observing(blockedController, branch, 25_000, { limit: 50_000, keepRecentTokens: KEEP + 1 });
	assert.equal(blocked.calls.length, 0);
	assert.equal(
		blockedController.statusLine(null),
		"precompute: idle (not enough room before threshold; pi's normal compaction will run)",
	);
});

test("take on a ready held summary returns details and usage, then consumes and allows a new cycle", async () => {
	const summarizer = controlledSummarizer();
	const controller = createPrecomputer({ summarize: summarizer.summarize });
	const branch = simpleBranch();
	const plan = planPrecompute(branch, KEEP);
	assert.ok(plan);
	enterBand(controller, branch);
	summarizer.calls[0].resolve({
		summary: SUMMARY,
		firstKeptEntryId: plan.firstKeptEntryId,
		tokensBefore: plan.tokensBefore,
		details: { source: "background" },
		usage: usage(42),
	});
	await tick();
	assert.equal(
		controller.statusLine(null),
		`precompute: held (summary ${formatTokens(estimateSummaryTokens(SUMMARY))} tokens, kept ${formatTokens(30)} tokens)`,
	);
	const draft = await controller.take({ branch, limit: LIMIT });
	assert.deepEqual(draft, {
		type: "compaction",
		summary: SUMMARY,
		firstKeptEntryId: plan.firstKeptEntryId,
		details: { source: "background" },
		usage: usage(42),
	});
	assert.equal(controller.statusLine(null), "precompute: idle (waiting for context usage)");
	assert.equal(await controller.take({ branch, limit: LIMIT }), undefined);
	assert.equal(summarizer.calls.length, 1);

	observing(controller, branch, 30_000, { limit: 50_000 });
	assert.equal(summarizer.calls.length, 1);
	assert.equal(controller.statusLine(null), "precompute: idle (starts at 40k tokens)");
	observing(controller, branch, 39_999, { limit: 50_000 });
	assert.equal(summarizer.calls.length, 1);
	observing(controller, branch, 40_000, { limit: 50_000 });
	assert.equal(summarizer.calls.length, 2);
	assert.equal(controller.statusLine(null), "precompute: preparing (background summary)");
	summarizer.calls[1].resolve({
		summary: "second summary",
		firstKeptEntryId: plan.firstKeptEntryId,
		tokensBefore: plan.tokensBefore,
	});
	await tick();
	const secondDraft = await controller.take({ branch, limit: 50_000 });
	assert.deepEqual(secondDraft, {
		type: "compaction",
		summary: "second summary",
		firstKeptEntryId: plan.firstKeptEntryId,
	});
});

test("take while preparing awaits job completion and returns a draft or undefined", async () => {
	const summarizer = controlledSummarizer();
	const controller = createPrecomputer({ summarize: summarizer.summarize });
	const branch = simpleBranch();
	const plan = planPrecompute(branch, KEEP);
	assert.ok(plan);
	enterBand(controller, branch);
	let resolved = false;
	const takePromise = controller.take({ branch, limit: LIMIT }).then((draft) => {
		resolved = true;
		return draft;
	});
	await tick();
	assert.equal(resolved, false);
	assert.equal(controller.statusLine(null), "precompute: preparing (background summary)");
	assert.equal(summarizer.calls.length, 1);
	summarizer.calls[0].resolve({
		summary: SUMMARY,
		firstKeptEntryId: plan.firstKeptEntryId,
		tokensBefore: plan.tokensBefore,
	});
	const draft = await takePromise;
	assert.equal(resolved, true);
	assert.deepEqual(draft, {
		type: "compaction",
		summary: SUMMARY,
		firstKeptEntryId: plan.firstKeptEntryId,
	});
	assert.equal(controller.statusLine(null), "precompute: idle (waiting for context usage)");

	const failing = controlledSummarizer();
	const failedController = createPrecomputer({ summarize: failing.summarize });
	enterBand(failedController, branch);
	const pendingTake = failedController.take({ branch, limit: LIMIT });
	failing.calls[0].reject(new Error("provider failed"));
	assert.equal(await pendingTake, undefined);
	assert.equal(
		failedController.statusLine(null),
		"precompute: failed (falls back to pi's normal compaction): provider failed",
	);
});

test("background rejection falls back, requires changed usage for a retry, and pauses after two failures", async () => {
	const summarizer = controlledSummarizer();
	const controller = createPrecomputer({ summarize: summarizer.summarize });
	const branch = simpleBranch();
	enterBand(controller, branch);
	summarizer.calls[0].reject(new Error("first failure"));
	await tick();
	assert.equal(
		controller.statusLine(null),
		"precompute: failed (falls back to pi's normal compaction): first failure",
	);
	assert.equal(await controller.take({ branch, limit: LIMIT }), undefined);
	observing(controller, branch, BAND_START);
	assert.equal(summarizer.calls.length, 1);
	observing(controller, branch, BAND_START + 5_000);
	assert.equal(summarizer.calls.length, 2);
	assert.equal(controller.statusLine(null), "precompute: preparing (background summary)");
	summarizer.calls[1].reject(new Error("second failure"));
	await tick();
	const pausedLine =
		"precompute: failed (falls back to pi's normal compaction; retries paused until the next compaction, model change, or new session): second failure";
	assert.equal(controller.statusLine(null), pausedLine);
	observing(controller, branch, BAND_START + 10_000);
	assert.equal(summarizer.calls.length, 2);
	assert.equal(controller.statusLine(null), pausedLine);
});

test("failed-state retries honor band, threshold, invalid keep, and no-room guards", async () => {
	const summarizer = controlledSummarizer();
	const controller = createPrecomputer({ summarize: summarizer.summarize });
	const branch = simpleBranch();
	const failedLine = "precompute: failed (falls back to pi's normal compaction): first failure";
	observing(controller, branch, 0, { limit: 50_000 });
	observing(controller, branch, 25_000, { limit: 50_000 });
	assert.equal(summarizer.calls.length, 1);
	summarizer.calls[0].reject(new Error("first failure"));
	await tick();
	assert.equal(controller.statusLine(null), failedLine);

	observing(controller, branch, 24_999, { limit: 50_000 });
	assert.equal(summarizer.calls.length, 1);
	assert.equal(controller.statusLine(null), failedLine);

	observing(controller, branch, 50_000, { limit: 50_000 });
	assert.equal(summarizer.calls.length, 1);
	assert.equal(controller.statusLine(null), failedLine);

	observing(controller, systemHeavyBranch(), 26_000, { limit: 50_000 });
	assert.equal(summarizer.calls.length, 1);
	assert.equal(controller.statusLine(null), failedLine);

	observing(controller, branch, 26_100, { limit: 50_000, keepRecentTokens: 0 });
	assert.equal(summarizer.calls.length, 1);
	assert.equal(controller.statusLine(null), failedLine);

	observing(controller, branch, 26_000, { limit: 50_000 });
	assert.equal(summarizer.calls.length, 2);
	assert.equal(controller.statusLine(null), "precompute: preparing (background summary)");
	summarizer.calls[1].reject(new Error("second failure"));
	await tick();
	const pausedLine =
		"precompute: failed (falls back to pi's normal compaction; retries paused until the next compaction, model change, or new session): second failure";
	assert.equal(controller.statusLine(null), pausedLine);
	observing(controller, branch, 26_500, { limit: 50_000 });
	assert.equal(summarizer.calls.length, 2);
	assert.equal(controller.statusLine(null), pausedLine);
});

test("empty and mismatched summaries fail on completion and count toward the attempt cap", async () => {
	const summarizer = controlledSummarizer();
	const controller = createPrecomputer({ summarize: summarizer.summarize });
	const branch = simpleBranch();
	const plan = planPrecompute(branch, KEEP);
	assert.ok(plan);
	enterBand(controller, branch);
	summarizer.calls[0].resolve({
		summary: " \n\t ",
		firstKeptEntryId: plan.firstKeptEntryId,
		tokensBefore: plan.tokensBefore,
	});
	await tick();
	assert.equal(
		controller.statusLine(null),
		"precompute: failed (falls back to pi's normal compaction): summary is empty",
	);
	assert.equal(await controller.take({ branch, limit: LIMIT }), undefined);
	assert.equal(summarizer.calls.length, 1);
	observing(controller, branch, BAND_START + 1_000);
	assert.equal(summarizer.calls.length, 2);
	summarizer.calls[1].resolve({
		summary: SUMMARY,
		firstKeptEntryId: "u1",
		tokensBefore: plan.tokensBefore,
	});
	await tick();
	assert.equal(
		controller.statusLine(null),
		"precompute: failed (falls back to pi's normal compaction; retries paused until the next compaction, model change, or new session): summary first kept entry does not match the plan",
	);
	assert.equal(await controller.take({ branch, limit: LIMIT }), undefined);
	assert.equal(summarizer.calls.length, 2);
});

test("stale lineage or unfit completion fails without holding a summary", async () => {
	const summarizer = controlledSummarizer();
	const controller = createPrecomputer({ summarize: summarizer.summarize });
	const branch = simpleBranch();
	const plan = planPrecompute(branch, KEEP);
	assert.ok(plan);
	enterBand(controller, branch);
	const changed = compactedBranch();
	observing(controller, changed, BAND_START + 1_000);
	summarizer.calls[0].resolve({
		summary: SUMMARY,
		firstKeptEntryId: plan.firstKeptEntryId,
		tokensBefore: plan.tokensBefore,
	});
	await tick();
	assert.equal(
		controller.statusLine(null),
		"precompute: failed (falls back to pi's normal compaction): compaction lineage changed",
	);
	assert.equal(await controller.take({ branch: changed, limit: LIMIT }), undefined);
	assert.equal(summarizer.calls.length, 1);

	const unfitSummarizer = controlledSummarizer();
	const unfitController = createPrecomputer({ summarize: unfitSummarizer.summarize });
	enterBand(unfitController, branch);
	observing(unfitController, branch, 10_000, { limit: 50_000 });
	unfitSummarizer.calls[0].resolve({
		summary: SUMMARY,
		firstKeptEntryId: plan.firstKeptEntryId,
		tokensBefore: plan.tokensBefore,
	});
	await tick();
	assert.equal(
		unfitController.statusLine(null),
		"precompute: failed (falls back to pi's normal compaction): summary no longer fits",
	);
	assert.equal(await unfitController.take({ branch, limit: 50_000 }), undefined);
	assert.equal(unfitSummarizer.calls.length, 1);
});

test("held revalidation on observe counts attempts and starts only one fresh job", async () => {
	const summarizer = controlledSummarizer();
	const controller = createPrecomputer({ summarize: summarizer.summarize });
	const branch = simpleBranch();
	const plan = planPrecompute(branch, KEEP);
	assert.ok(plan);
	enterBand(controller, branch);
	summarizer.calls[0].reject(new Error("first failure"));
	await tick();
	observing(controller, branch, BAND_START + 1_000);
	summarizer.calls[1].resolve({
		summary: SUMMARY,
		firstKeptEntryId: plan.firstKeptEntryId,
		tokensBefore: plan.tokensBefore,
	});
	await tick();
	assert.equal(controller.statusLine(null), "precompute: held (summary 7 tokens, kept 30 tokens)");

	const changed = missingSystemBranch();
	observing(controller, changed, BAND_START + 2_000);
	assert.equal(summarizer.calls.length, 3);
	assert.equal(controller.statusLine(null), "precompute: preparing (background summary)");
	summarizer.calls[2].reject(new Error("third failure"));
	await tick();
	assert.equal(
		controller.statusLine(null),
		"precompute: failed (falls back to pi's normal compaction; retries paused until the next compaction, model change, or new session): third failure",
	);
	assert.equal(await controller.take({ branch: changed, limit: LIMIT }), undefined);
});

test("held revalidation on observe treats changed active context edit ids as stale and restarts", async () => {
	const branch = simpleBranch();
	const plan = planPrecompute(branch, KEEP);
	assert.ok(plan);
	const summarizer = controlledSummarizer();
	const controller = createPrecomputer({ summarize: summarizer.summarize });
	enterBand(controller, branch);
	summarizer.calls[0].resolve({
		summary: SUMMARY,
		firstKeptEntryId: plan.firstKeptEntryId,
		tokensBefore: plan.tokensBefore,
	});
	await tick();
	assert.equal(controller.statusLine(null), "precompute: held (summary 7 tokens, kept 30 tokens)");

	observing(controller, editedBranch(), BAND_START + 1_000);
	assert.equal(summarizer.calls.length, 2);
	assert.deepEqual(summarizer.calls[1].plan.activeContextEditIds, ["ce1"]);
	assert.equal(controller.statusLine(null), "precompute: preparing (background summary)");
});

test("held status updates kept token counts when the branch grows", async () => {
	const summarizer = controlledSummarizer();
	const controller = createPrecomputer({ summarize: summarizer.summarize });
	const branch = simpleBranch();
	const plan = planPrecompute(branch, KEEP);
	assert.ok(plan);
	enterBand(controller, branch);
	summarizer.calls[0].resolve({
		summary: SUMMARY,
		firstKeptEntryId: plan.firstKeptEntryId,
		tokensBefore: plan.tokensBefore,
	});
	await tick();
	assert.equal(controller.statusLine(null), "precompute: held (summary 7 tokens, kept 30 tokens)");
	const grown = link([...branch, userEntry("u3", text("u3"))]);
	observing(controller, grown, BAND_START + 1_000);
	assert.equal(summarizer.calls.length, 1);
	assert.equal(controller.statusLine(null), "precompute: held (summary 7 tokens, kept 40 tokens)");
});

test("held revalidation on observe honors band, threshold, and no-room guards", async () => {
	const branch = simpleBranch();
	const plan = planPrecompute(branch, KEEP);
	assert.ok(plan);
	const makeHeld = async () => {
		const summarizer = controlledSummarizer();
		const controller = createPrecomputer({ summarize: summarizer.summarize });
		observing(controller, branch, 0, { limit: 50_000 });
		observing(controller, branch, 25_000, { limit: 50_000 });
		summarizer.calls[0].resolve({
			summary: SUMMARY,
			firstKeptEntryId: plan.firstKeptEntryId,
			tokensBefore: plan.tokensBefore,
		});
		await tick();
		assert.equal(controller.statusLine(null), "precompute: held (summary 7 tokens, kept 30 tokens)");
		return { summarizer, controller };
	};
	const staleLine =
		"precompute: failed (falls back to pi's normal compaction): summarized entries are missing from the branch";

	const below = await makeHeld();
	observing(below.controller, missingSystemBranch(), 24_999, { limit: 50_000 });
	assert.equal(below.summarizer.calls.length, 1);
	assert.equal(below.controller.statusLine(null), staleLine);

	const atLimit = await makeHeld();
	observing(atLimit.controller, missingSystemBranch(), 50_000, { limit: 50_000 });
	assert.equal(atLimit.summarizer.calls.length, 1);
	assert.equal(atLimit.controller.statusLine(null), staleLine);

	const noRoom = await makeHeld();
	observing(noRoom.controller, systemHeavyBranch(), 26_000, { limit: 50_000 });
	assert.equal(noRoom.summarizer.calls.length, 1);
	assert.equal(
		noRoom.controller.statusLine(null),
		"precompute: failed (falls back to pi's normal compaction): summary no longer fits",
	);

	const retry = await makeHeld();
	observing(retry.controller, missingSystemBranch(), 26_000, { limit: 50_000 });
	assert.equal(retry.summarizer.calls.length, 2);
	assert.equal(retry.controller.statusLine(null), "precompute: preparing (background summary)");
});

test("take rejects stale or unfit held summaries without applying or starting another job", async () => {
	const branch = simpleBranch();
	const plan = planPrecompute(branch, KEEP);
	assert.ok(plan);
	const staleSummarizer = controlledSummarizer();
	const staleController = createPrecomputer({ summarize: staleSummarizer.summarize });
	enterBand(staleController, branch);
	staleSummarizer.calls[0].resolve({
		summary: SUMMARY,
		firstKeptEntryId: plan.firstKeptEntryId,
		tokensBefore: plan.tokensBefore,
	});
	await tick();
	const edited = editedBranch();
	assert.equal(await staleController.take({ branch: edited, limit: LIMIT }), undefined);
	assert.equal(
		staleController.statusLine(null),
		"precompute: failed (falls back to pi's normal compaction): context edits changed on this branch",
	);
	assert.equal(staleSummarizer.calls.length, 1);
	observing(staleController, branch, BAND_START + 1_000);
	assert.equal(staleSummarizer.calls.length, 2);
	assert.equal(staleController.statusLine(null), "precompute: preparing (background summary)");
	staleSummarizer.calls[1].reject(new Error("second failure"));
	await tick();
	const pausedLine =
		"precompute: failed (falls back to pi's normal compaction; retries paused until the next compaction, model change, or new session): second failure";
	assert.equal(staleController.statusLine(null), pausedLine);
	observing(staleController, branch, BAND_START + 2_000);

	const keptStaleSummarizer = controlledSummarizer();
	const keptStaleController = createPrecomputer({ summarize: keptStaleSummarizer.summarize });
	enterBand(keptStaleController, branch);
	keptStaleSummarizer.calls[0].resolve({
		summary: SUMMARY,
		firstKeptEntryId: plan.firstKeptEntryId,
		tokensBefore: plan.tokensBefore,
	});
	await tick();
	const keptEdited = link([...branch, contextEditEntry("ce1", "u2", null)]);
	assert.equal(await keptStaleController.take({ branch: keptEdited, limit: LIMIT }), undefined);
	assert.equal(
		keptStaleController.statusLine(null),
		"precompute: failed (falls back to pi's normal compaction): context edits changed on this branch",
	);
	assert.equal(keptStaleSummarizer.calls.length, 1);
	assert.equal(staleSummarizer.calls.length, 2);
	assert.equal(staleController.statusLine(null), pausedLine);

	const unfitSummarizer = controlledSummarizer();
	const unfitController = createPrecomputer({ summarize: unfitSummarizer.summarize });
	enterBand(unfitController, branch);
	unfitSummarizer.calls[0].resolve({
		summary: SUMMARY,
		firstKeptEntryId: plan.firstKeptEntryId,
		tokensBefore: plan.tokensBefore,
	});
	await tick();
	assert.equal(await unfitController.take({ branch, limit: 50_000 }), undefined);
	assert.equal(
		unfitController.statusLine(null),
		"precompute: failed (falls back to pi's normal compaction): summary no longer fits",
	);
	assert.equal(unfitSummarizer.calls.length, 1);
});

test("invalidate aborts an in-flight job, clears held, and keeps attempts and the baseline", async () => {
	const summarizer = controlledSummarizer();
	const controller = createPrecomputer({ summarize: summarizer.summarize });
	const branch = simpleBranch();
	enterBand(controller, branch);
	summarizer.calls[0].reject(new Error("first failure"));
	await tick();
	observing(controller, branch, BAND_START + 1_000);
	assert.equal(summarizer.calls.length, 2);
	controller.invalidate("threshold-fallback");
	assert.equal(summarizer.calls[1].signal.aborted, true);
	assert.equal(controller.statusLine(null), "precompute: idle (waiting for the next turn)");
	summarizer.calls[1].reject(abortError());
	await tick();
	assert.equal(controller.statusLine(null), "precompute: idle (waiting for the next turn)");
	observing(controller, branch, BAND_START + 3_000);
	assert.equal(summarizer.calls.length, 3);
	assert.equal(controller.statusLine(null), "precompute: preparing (background summary)");
	summarizer.calls[2].reject(new Error("third failure"));
	await tick();
	assert.equal(
		controller.statusLine(null),
		"precompute: failed (falls back to pi's normal compaction; retries paused until the next compaction, model change, or new session): third failure",
	);

	const heldSummarizer = controlledSummarizer();
	const heldController = createPrecomputer({ summarize: heldSummarizer.summarize });
	enterBand(heldController, branch);
	heldSummarizer.calls[0].resolve({
		summary: SUMMARY,
		firstKeptEntryId: "u2",
		tokensBefore: 1,
	});
	await tick();
	assert.equal(heldController.statusLine(null), "precompute: held (summary 7 tokens, kept 30 tokens)");
	heldController.invalidate("manual");
	assert.equal(await heldController.take({ branch, limit: LIMIT }), undefined);
	assert.equal(heldController.statusLine(null), "precompute: idle (waiting for the next turn)");
});

test("reset clears attempts, baseline, held state, and aborts in-flight work", async () => {
	const summarizer = controlledSummarizer();
	const controller = createPrecomputer({ summarize: summarizer.summarize });
	const branch = simpleBranch();
	enterBand(controller, branch);
	summarizer.calls[0].reject(new Error("first failure"));
	await tick();
	observing(controller, branch, BAND_START + 1_000);
	assert.equal(summarizer.calls.length, 2);
	controller.reset("model");
	assert.equal(summarizer.calls[1].signal.aborted, true);
	assert.equal(controller.statusLine(null), "precompute: idle (waiting for context usage)");
	summarizer.calls[1].reject(abortError());
	await tick();
	assert.equal(controller.statusLine(null), "precompute: idle (waiting for context usage)");
	observing(controller, branch, 200_000);
	assert.equal(controller.statusLine(null), "precompute: idle (starts at 250k tokens)");
	observing(controller, branch, BAND_START);
	assert.equal(summarizer.calls.length, 2);
	assert.equal(controller.statusLine(null), "precompute: idle (starts at 250k tokens)");
	observing(controller, branch, 250_000);
	assert.equal(summarizer.calls.length, 3);
	summarizer.calls[2].reject(new Error("after reset"));
	await tick();
	assert.equal(
		controller.statusLine(null),
		"precompute: failed (falls back to pi's normal compaction): after reset",
	);

	const heldSummarizer = controlledSummarizer();
	const heldController = createPrecomputer({ summarize: heldSummarizer.summarize });
	enterBand(heldController, branch);
	heldSummarizer.calls[0].resolve({ summary: SUMMARY, firstKeptEntryId: "u2", tokensBefore: 1 });
	await tick();
	heldController.reset("session_start");
	assert.equal(await heldController.take({ branch, limit: LIMIT }), undefined);
	assert.equal(heldController.statusLine(null), "precompute: idle (waiting for context usage)");
});

test("dispose aborts and clears in-flight work, then later calls are no-ops", async () => {
	const summarizer = controlledSummarizer();
	const controller = createPrecomputer({ summarize: summarizer.summarize });
	const branch = simpleBranch();
	enterBand(controller, branch);
	controller.dispose();
	assert.equal(summarizer.calls[0].signal.aborted, true);
	summarizer.calls[0].reject(abortError());
	await tick();
	assert.equal(controller.statusLine(null), "precompute: idle (waiting for context usage)");
	assert.equal(controller.statusLine({ kind: "gave-up" }), "precompute: off (compaction stopped)");
	enterBand(controller, branch);
	assert.equal(summarizer.calls.length, 1);
	assert.equal(await controller.take({ branch, limit: LIMIT }), undefined);
	controller.invalidate("late");
	controller.reset("late");
	controller.dispose();
	assert.equal(controller.statusLine(null), "precompute: idle (waiting for context usage)");
	assert.equal(summarizer.calls.length, 1);

	const heldSummarizer = controlledSummarizer();
	const heldController = createPrecomputer({ summarize: heldSummarizer.summarize });
	enterBand(heldController, branch);
	heldSummarizer.calls[0].resolve({ summary: SUMMARY, firstKeptEntryId: "u2", tokensBefore: 1 });
	await tick();
	heldController.dispose();
	assert.equal(await heldController.take({ branch, limit: LIMIT }), undefined);
	assert.equal(heldController.statusLine(null), "precompute: idle (waiting for context usage)");
});

test("idle at threshold and idle in-band fallback rows follow the copy contract", async () => {
	const summarizer = controlledSummarizer();
	const controller = createPrecomputer({ summarize: summarizer.summarize });
	const branch = simpleBranch();
	observing(controller, branch, LIMIT);
	assert.equal(summarizer.calls.length, 0);
	assert.equal(
		controller.statusLine(null),
		"precompute: idle (at threshold; the next completed turn uses pi's normal compaction)",
	);

	// The copy table has no idle-in-band row for invalidated or paused cycles; these labels cover both.
	const pausedSummarizer = controlledSummarizer();
	const paused = createPrecomputer({ summarize: pausedSummarizer.summarize });
	enterBand(paused, branch);
	pausedSummarizer.calls[0].reject(new Error("one"));
	await tick();
	observing(paused, branch, BAND_START + 1_000);
	pausedSummarizer.calls[1].reject(new Error("two"));
	await tick();
	paused.invalidate("threshold-fallback");
	assert.equal(
		paused.statusLine(null),
		"precompute: idle (retries paused until the next compaction, model change, or new session)",
	);
});

test("held status formats scaled token counts", async () => {
	const largeText = "a".repeat(4000);
	const branch = link([
		systemEntry("s1", "s".repeat(400)),
		userEntry("u1", largeText),
		assistantEntry("a1", largeText, { usage: usage(0) }),
		userEntry("u2", largeText),
		assistantEntry("a2", largeText),
	]);
	const plan = planPrecompute(branch, 1_500);
	assert.ok(plan);
	const summary = "s".repeat(4000);
	const summarizer = controlledSummarizer();
	const controller = createPrecomputer({ summarize: summarizer.summarize });
	observing(controller, branch, CYCLE_START, { keepRecentTokens: 1_500 });
	observing(controller, branch, BAND_START, { keepRecentTokens: 1_500 });
	summarizer.calls[0].resolve({
		summary,
		firstKeptEntryId: plan.firstKeptEntryId,
		tokensBefore: plan.tokensBefore,
	});
	await tick();
	const expected = `precompute: held (summary ${formatTokens(estimateSummaryTokens(summary))} tokens, kept ${formatTokens(plan.keptTokens)} tokens)`;
	assert.match(expected, /summary 1k tokens, kept 2\.1k tokens/);
	assert.equal(controller.statusLine(null), expected);
});

test("failed status uses a sanitized and truncated error", async () => {
	const raw = new Error(`Bearer secret-token-1\napi key=secret-2 sk-live-999 ${"x".repeat(200)}`);
	const summarizer = controlledSummarizer();
	const controller = createPrecomputer({ summarize: summarizer.summarize });
	enterBand(controller, simpleBranch());
	summarizer.calls[0].reject(raw);
	await tick();
	const line = controller.statusLine(null);
	const prefix = "precompute: failed (falls back to pi's normal compaction): ";
	assert.equal(line, `${prefix}${shortError(raw)}`);
	assert.doesNotMatch(line, /secret-token-1|secret-2|sk-live-999|\n/);
	assert.match(line, /\.\.\.$/);
	assert.equal(line.length, prefix.length + 120);
});

test("off blocks override preparing and failed precompute states", async () => {
	const summarizer = controlledSummarizer();
	const controller = createPrecomputer({ summarize: summarizer.summarize });
	enterBand(controller, simpleBranch());
	assert.equal(controller.statusLine(null), "precompute: preparing (background summary)");
	assert.equal(controller.statusLine({ kind: "threshold-off" }), "precompute: off (threshold off)");
	summarizer.calls[0].reject(new Error("provider failed"));
	await tick();
	assert.equal(
		controller.statusLine(null),
		"precompute: failed (falls back to pi's normal compaction): provider failed",
	);
	assert.equal(
		controller.statusLine({ kind: "native-provider" }),
		"precompute: off (better-compaction handles this provider natively)",
	);
});

test("failed status names an unknown error when the sanitized reason is empty", async () => {
	const summarizer = controlledSummarizer();
	const controller = createPrecomputer({ summarize: summarizer.summarize });
	enterBand(controller, simpleBranch());
	summarizer.calls[0].reject(new Error(" \n\t "));
	await tick();
	assert.equal(
		controller.statusLine(null),
		"precompute: failed (falls back to pi's normal compaction): unknown error",
	);
});
