import type { CompactionResult, SessionEntry } from "@earendil-works/pi-coding-agent";
import {
	activeContextEditIds,
	estimateSummaryTokens,
	leadTokens,
	minimumPostSwapTokens,
	planPrecompute,
	sameActiveContextEditIds,
	shortError,
	validateHeld,
	type HeldSummary,
	type Plan,
	type PrecomputeBlock,
	type PrecomputeDraft,
	type SummarizeFn,
} from "./compaction-plan.ts";
import { formatTokens } from "./core.ts";

export interface ObserveInput {
	branch: SessionEntry[];
	usedTokens: number;
	limit: number;
	keepRecentTokens: number;
}

export interface TakeInput {
	branch: SessionEntry[];
	limit: number;
}

export interface RecordInput {
	branch: SessionEntry[] | null;
	usedTokens: number | null;
	limit: number | null;
	keepRecentTokens: number | null;
}

export interface Precomputer {
	observe(input: ObserveInput): void;
	record(input: RecordInput): void;
	take(input: TakeInput): Promise<PrecomputeDraft | undefined>;
	invalidate(reason: string): void;
	reset(reason: string): void;
	dispose(): void;
	statusLine(block: PrecomputeBlock | null): string;
}

type State = "idle" | "preparing" | "held" | "failed";

interface Job {
	controller: AbortController;
	plan: Plan;
	settled: Promise<void>;
}

interface Band {
	lead: number;
	bandStart: number;
}

const BLOCK_LINES: Record<PrecomputeBlock["kind"], string> = {
	"threshold-off": "precompute: off (threshold off)",
	"threshold-unresolved": "precompute: off (threshold unresolved; use a model with a valid context window)",
	"gave-up": "precompute: off (compaction stopped)",
	"compaction-disabled": "precompute: off (pi compaction is disabled in settings)",
	"native-provider": "precompute: off (better-compaction handles this provider natively)",
};

export function createPrecomputer(options: { summarize: SummarizeFn }): Precomputer {
	let state: State = "idle";
	let disposed = false;
	let currentJob: Job | null = null;
	let held: HeldSummary | null = null;
	let attempts = 0;
	let cycleStart: number | null = null;
	let cycleLead: number | null = null;
	let failureReason: string | null = null;
	let lastAttemptedUsedTokens: number | null = null;
	let latestBranch: SessionEntry[] | null = null;
	let latestUsedTokens: number | null = null;
	let latestLimit: number | null = null;
	let latestKeepRecentTokens: number | null = null;

	function usageKnown(): boolean {
		return (
			latestUsedTokens !== null &&
			latestLimit !== null &&
			Number.isFinite(latestUsedTokens) &&
			Number.isFinite(latestLimit) &&
			latestUsedTokens >= 0 &&
			latestLimit > 0
		);
	}

	function validKeepRecent(keepRecentTokens: number): boolean {
		return Number.isSafeInteger(keepRecentTokens) && keepRecentTokens > 0;
	}

	function ensureBand(usedTokens: number, limit: number): Band {
		if (cycleStart === null || cycleLead === null) {
			cycleStart = Math.min(usedTokens, limit);
			cycleLead = leadTokens(limit, cycleStart);
		}
		return { lead: cycleLead, bandStart: Math.max(0, limit - cycleLead) };
	}

	function abortCurrentJob(): void {
		const job = currentJob;
		currentJob = null;
		job?.controller.abort();
	}

	function editIdsChanged(job: Job, branch: SessionEntry[]): boolean {
		return !sameActiveContextEditIds(job.plan.activeContextEditIds, activeContextEditIds(branch));
	}

	function failCurrent(job: Job, reason: unknown): void {
		if (currentJob !== job) return;
		currentJob = null;
		held = null;
		state = "failed";
		attempts += 1;
		failureReason = shortError(reason);
	}

	function settleResolved(job: Job, result: CompactionResult | null | undefined): void {
		if (currentJob !== job) return;
		if (result === null || result === undefined || typeof result.summary !== "string" || result.summary.trim().length === 0) {
			failCurrent(job, "summary is empty");
			return;
		}
		if (result.firstKeptEntryId !== job.plan.firstKeptEntryId) {
			failCurrent(job, "summary first kept entry does not match the plan");
			return;
		}
		if (latestBranch === null || latestLimit === null || cycleLead === null) {
			failCurrent(job, "no branch snapshot for validation");
			return;
		}
		const candidate: HeldSummary = {
			compactionId: job.plan.compactionId,
			summarizedIds: job.plan.summarizedIds,
			activeContextEditIds: job.plan.activeContextEditIds,
			lead: cycleLead,
			keptTokens: job.plan.keptTokens,
			summaryTokens: estimateSummaryTokens(result.summary),
			result: {
				summary: result.summary,
				firstKeptEntryId: result.firstKeptEntryId,
				...(result.details !== undefined ? { details: result.details } : {}),
				...(result.usage !== undefined ? { usage: result.usage } : {}),
			},
		};
		const validation = validateHeld(candidate, { branch: latestBranch, limit: latestLimit });
		if (validation.status !== "ready") {
			failCurrent(job, validation.reason);
			return;
		}
		currentJob = null;
		held = {
			...candidate,
			summaryTokens: validation.summaryTokens,
			keptTokens: validation.keptTokens,
		};
		state = "held";
		attempts = 0;
		failureReason = null;
	}


	function startJob(plan: Plan, usedTokens: number): void {
		const controller = new AbortController();
		let pending: Promise<CompactionResult>;
		try {
			pending = Promise.resolve(options.summarize(plan, controller.signal));
		} catch (error) {
			pending = Promise.reject(error);
		}
		const job: Job = { controller, plan, settled: Promise.resolve() };
		const settled = pending.then(
			(result) => settleResolved(job, result),
			(error: unknown) => failCurrent(job, error),
		);
		// take awaits this promise, so it must settle into a state transition instead of rejecting.
		job.settled = settled.catch((error: unknown) => {
			failCurrent(job, error);
		});
		currentJob = job;
		state = "preparing";
		held = null;
		failureReason = null;
		lastAttemptedUsedTokens = usedTokens;
	}

	function observeIdle(branch: SessionEntry[], usedTokens: number, limit: number, keepRecentTokens: number): void {
		const band = ensureBand(usedTokens, limit);
		if (!validKeepRecent(keepRecentTokens)) return;
		if (usedTokens >= limit || usedTokens < band.bandStart) return;
		if (attempts >= 2) return;
		if (minimumPostSwapTokens(branch, keepRecentTokens) > limit - band.lead) return;
		const plan = planPrecompute(branch, keepRecentTokens);
		if (plan === undefined) return;
		startJob(plan, usedTokens);
	}

	function observeFailed(branch: SessionEntry[], usedTokens: number, limit: number, keepRecentTokens: number): void {
		if (attempts >= 2) return;
		if (!validKeepRecent(keepRecentTokens)) return;
		if (lastAttemptedUsedTokens === usedTokens) return;
		const band = ensureBand(usedTokens, limit);
		if (usedTokens >= limit || usedTokens < band.bandStart) return;
		if (minimumPostSwapTokens(branch, keepRecentTokens) > limit - band.lead) return;
		const plan = planPrecompute(branch, keepRecentTokens);
		if (plan === undefined) return;
		startJob(plan, usedTokens);
	}

	function observeHeld(branch: SessionEntry[], usedTokens: number, limit: number, keepRecentTokens: number): void {
		if (held === null) {
			state = "failed";
			attempts += 1;
			failureReason = shortError("held summary metadata is missing");
			return;
		}
		const validation = validateHeld(held, { branch, limit });
		if (validation.status === "ready") {
			held = {
				...held,
				summaryTokens: validation.summaryTokens,
				keptTokens: validation.keptTokens,
			};
			return;
		}
		held = null;
		attempts += 1;
		failureReason = shortError(validation.reason);
		const band = ensureBand(usedTokens, limit);
		if (
			attempts >= 2 ||
			!validKeepRecent(keepRecentTokens) ||
			usedTokens >= limit ||
			usedTokens < band.bandStart ||
			minimumPostSwapTokens(branch, keepRecentTokens) > limit - band.lead
		) {
			state = "failed";
			return;
		}
		const plan = planPrecompute(branch, keepRecentTokens);
		if (plan === undefined) {
			state = "failed";
			return;
		}
		startJob(plan, usedTokens);
	}

	function setSnapshot(input: RecordInput): void {
		latestBranch = input.branch;
		latestUsedTokens = input.usedTokens;
		latestLimit = input.limit;
		latestKeepRecentTokens = input.keepRecentTokens;
	}

	function observe(input: ObserveInput): void {
		if (disposed) return;
		setSnapshot(input);
		if (state === "preparing") {
			const job = currentJob;
			if (job !== null && editIdsChanged(job, input.branch)) {
				invalidate("context-edits-changed");
			}
			return;
		}
		if (!usageKnown()) return;
		if (state === "idle") {
			observeIdle(input.branch, input.usedTokens, input.limit, input.keepRecentTokens);
			return;
		}
		if (state === "failed") {
			observeFailed(input.branch, input.usedTokens, input.limit, input.keepRecentTokens);
			return;
		}
		observeHeld(input.branch, input.usedTokens, input.limit, input.keepRecentTokens);
	}

	function record(input: RecordInput): void {
		if (disposed) return;
		setSnapshot(input);
	}

	async function take(input: TakeInput): Promise<PrecomputeDraft | undefined> {
		if (disposed) return undefined;
		latestBranch = input.branch;
		latestLimit = input.limit;
		if (state === "preparing") {
			const job = currentJob;
			if (job === null) return undefined;
			if (editIdsChanged(job, input.branch)) {
				invalidate("context-edits-changed");
				return undefined;
			}
			await job.settled;
			if (disposed) return undefined;
		}
		if (state !== "held" || held === null) return undefined;
		const branch = latestBranch ?? input.branch;
		const limit = latestLimit ?? input.limit;
		const validation = validateHeld(held, { branch, limit });
		if (validation.status !== "ready") {
			held = null;
			state = "failed";
			attempts += 1;
			failureReason = shortError(validation.reason);
			return undefined;
		}
		const draft: PrecomputeDraft = {
			type: "compaction",
			summary: held.result.summary,
			firstKeptEntryId: held.result.firstKeptEntryId,
			...(held.result.details !== undefined ? { details: held.result.details } : {}),
			...(held.result.usage !== undefined ? { usage: held.result.usage } : {}),
		};
		held = null;
		state = "idle";
		attempts = 0;
		cycleStart = null;
		cycleLead = null;
		failureReason = null;
		lastAttemptedUsedTokens = null;
		latestUsedTokens = null;
		latestLimit = null;
		return draft;
	}

	function clearState(): void {
		abortCurrentJob();
		held = null;
		state = "idle";
		attempts = 0;
		cycleStart = null;
		cycleLead = null;
		failureReason = null;
		lastAttemptedUsedTokens = null;
		latestBranch = null;
		latestUsedTokens = null;
		latestLimit = null;
		latestKeepRecentTokens = null;
	}

	function invalidate(_reason: string): void {
		if (disposed) return;
		abortCurrentJob();
		held = null;
		state = "idle";
		failureReason = null;
		lastAttemptedUsedTokens = null;
	}

	function reset(_reason: string): void {
		if (disposed) return;
		clearState();
	}

	function dispose(): void {
		if (disposed) return;
		clearState();
		disposed = true;
	}

	function failedLine(): string {
		const reason = failureReason && failureReason.trim().length > 0 ? failureReason : "unknown error";
		if (attempts >= 2) {
			return `precompute: failed (falls back to pi's normal compaction; retries paused until the next compaction, model change, or new session): ${reason}`;
		}
		return `precompute: failed (falls back to pi's normal compaction): ${reason}`;
	}

	function idleLine(): string {
		if (!usageKnown()) return "precompute: idle (waiting for context usage)";
		const branch = latestBranch;
		const usedTokens = latestUsedTokens;
		const limit = latestLimit;
		if (branch === null || usedTokens === null || limit === null) {
			return "precompute: idle (waiting for context usage)";
		}
		if (usedTokens >= limit) {
			return "precompute: idle (at threshold; the next completed turn uses pi's normal compaction)";
		}
		const lead = cycleLead ?? leadTokens(limit, cycleStart ?? Math.min(usedTokens, limit));
		const bandStart = Math.max(0, limit - lead);
		const keepRecentTokens = latestKeepRecentTokens;
		if (
			keepRecentTokens !== null &&
			validKeepRecent(keepRecentTokens) &&
			minimumPostSwapTokens(branch, keepRecentTokens) > limit - lead
		) {
			return "precompute: idle (not enough room before threshold; pi's normal compaction will run)";
		}
		if (usedTokens < bandStart) {
			return `precompute: idle (starts at ${formatTokens(bandStart)} tokens)`;
		}
		if (attempts >= 2) {
			return "precompute: idle (retries paused until the next compaction, model change, or new session)";
		}
		return "precompute: idle (waiting for the next turn)";
	}

	function statusLine(block: PrecomputeBlock | null): string {
		if (block !== null) return BLOCK_LINES[block.kind];
		if (state === "preparing") return "precompute: preparing (background summary)";
		if (state === "failed") return failedLine();
		if (state === "held" && held !== null) {
			return `precompute: held (summary ${formatTokens(held.summaryTokens)} tokens, kept ${formatTokens(held.keptTokens)} tokens)`;
		}
		return idleLine();
	}

	return { observe, record, take, invalidate, reset, dispose, statusLine };
}
