import {
	buildSessionProjection,
	estimateTokens,
	sessionEntryToContextMessages,
} from "@earendil-works/pi-coding-agent";
import type {
	compact,
	CompactionResult,
	FileOperations,
	ProjectedSessionEntry,
	SessionEntry,
	SessionProjection,
} from "@earendil-works/pi-coding-agent";

export type CompactionPreparation = Parameters<typeof compact>[0];
export type SummarizeFn = (plan: Plan, signal: AbortSignal) => Promise<CompactionResult>;

// keptTokens counts the kept non-system tail from firstKeptEntryId onward plus the current
// replayed system prompt, so the projected post-swap total is summaryTokens + keptTokens.
export interface Plan {
	preparation: CompactionPreparation;
	compactionId: string | null;
	summarizedIds: string[];
	activeContextEditIds: string[];
	firstKeptEntryId: string;
	keptTokens: number;
	tokensBefore: number;
}

export interface HeldSummary {
	compactionId: string | null;
	summarizedIds: string[];
	activeContextEditIds: string[];
	lead: number;
	keptTokens: number;
	summaryTokens: number;
	result: Pick<CompactionResult, "summary" | "firstKeptEntryId" | "details" | "usage">;
}

export interface PrecomputeDraft {
	type: "compaction";
	summary: string;
	firstKeptEntryId: string;
	details?: unknown;
	usage?: CompactionResult["usage"];
}

export type PrecomputeBlock =
	| { kind: "threshold-off" }
	| { kind: "threshold-unresolved" }
	| { kind: "gave-up" }
	| { kind: "compaction-disabled" }
	| { kind: "native-provider" };

type AgentMessage = Parameters<typeof estimateTokens>[0];
type SystemMessage = Extract<AgentMessage, { role: "system" }>;
type AssistantMessage = Extract<AgentMessage, { role: "assistant" }>;
type AssistantUsage = AssistantMessage["usage"];
type ToolDefinition = NonNullable<SystemMessage["toolsAdded"]>[number];
type CompactionSummaryMessage = Extract<AgentMessage, { role: "compactionSummary" }>;
type CompactionSettings = CompactionPreparation["settings"];

// Mirrors @earendil-works/pi-coding-agent 1.11.0
// dist/core/compaction/compaction.js and utils.js internals (prepareCompaction,
// findProjectedCutPoint, getMessagesFromProjectedEntryForCompaction,
// estimateProjectedContextTokens, extractFileOperations) because they are not
// exported from the package root. Re-pin this mirror when pi updates.

interface CutPointResult {
	firstKeptEntryIndex: number;
	turnStartIndex: number;
	isSplitTurn: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function createFileOps(): FileOperations {
	return { read: new Set<string>(), written: new Set<string>(), edited: new Set<string>() };
}

function pathArgument(args: unknown): string | undefined {
	if (typeof args !== "object" || args === null || !("path" in args)) return undefined;
	const path = args.path;
	return typeof path === "string" && path.length > 0 ? path : undefined;
}

function addFileOp(toolName: string, args: unknown, fileOps: FileOperations): void {
	const path = pathArgument(args);
	if (!path) return;
	switch (toolName) {
		case "read":
			fileOps.read.add(path);
			break;
		case "write":
			fileOps.written.add(path);
			break;
		case "edit":
			fileOps.edited.add(path);
			break;
	}
}

function extractFileOpsFromMessage(message: AgentMessage, fileOps: FileOperations): void {
	if (message.role === "toolResult") {
		for (const call of message.nestedCalls?.calls ?? []) {
			addFileOp(call.name, call.arguments, fileOps);
		}
		return;
	}
	if (message.role !== "assistant") return;
	if (!("content" in message) || !Array.isArray(message.content)) return;
	for (const block of message.content) {
		if (typeof block !== "object" || block === null) continue;
		if (!("type" in block) || block.type !== "toolCall") continue;
		if (!("arguments" in block) || !("name" in block)) continue;
		addFileOp(block.name, block.arguments, fileOps);
	}
}

function extractFileOperations(
	messages: AgentMessage[],
	entries: SessionEntry[],
	prevCompactionIndex: number,
): FileOperations {
	const fileOps = createFileOps();
	if (prevCompactionIndex >= 0) {
		const prevCompaction = entries[prevCompactionIndex];
		if (prevCompaction?.type === "compaction" && !prevCompaction.fromHook && prevCompaction.details) {
			const details = prevCompaction.details;
			if (isRecord(details)) {
				if (Array.isArray(details.readFiles)) {
					for (const file of details.readFiles) {
						if (typeof file === "string") fileOps.read.add(file);
					}
				}
				if (Array.isArray(details.modifiedFiles)) {
					for (const file of details.modifiedFiles) {
						if (typeof file === "string") fileOps.edited.add(file);
					}
				}
			}
		}
	}
	for (const message of messages) {
		extractFileOpsFromMessage(message, fileOps);
	}
	return fileOps;
}

function getMessagesFromProjectedEntryForCompaction(entry: ProjectedSessionEntry): AgentMessage[] {
	if (entry.sourceEntry.type === "compaction") return [];
	return entry.messages.filter((message) => message.role !== "system");
}

function isCutPointMessage(message: AgentMessage): boolean {
	switch (message.role) {
		case "user":
		case "assistant":
		case "bashExecution":
		case "custom":
		case "branchSummary":
		case "compactionSummary":
			return true;
		case "toolResult":
			return false;
	}
	return false;
}

function isTurnStartMessage(message: AgentMessage): boolean {
	switch (message.role) {
		case "user":
		case "bashExecution":
		case "custom":
		case "branchSummary":
		case "compactionSummary":
			return true;
		case "assistant":
		case "toolResult":
			return false;
	}
	return false;
}

function sourceProducesContextMessages(entry: SessionEntry): boolean {
	return sessionEntryToContextMessages(entry).length > 0;
}

function isProjectedTurnStart(entry: ProjectedSessionEntry): boolean {
	if (entry.sourceEntry.type === "compaction") return false;
	return entry.messages.some(isTurnStartMessage);
}

function findProjectedTurnStartIndex(entries: ProjectedSessionEntry[], entryIndex: number, startIndex: number): number {
	for (let i = entryIndex; i >= startIndex; i--) {
		if (isProjectedTurnStart(entries[i])) return i;
	}
	return -1;
}

function findProjectedCutPoint(
	entries: ProjectedSessionEntry[],
	startIndex: number,
	endIndex: number,
	keepRecentTokens: number,
): CutPointResult {
	const cutPoints: number[] = [];
	for (let i = startIndex; i < endIndex; i++) {
		const entry = entries[i];
		if (entry.sourceEntry.type !== "compaction" && entry.messages.some(isCutPointMessage)) {
			cutPoints.push(i);
		}
	}
	if (cutPoints.length === 0) {
		return { firstKeptEntryIndex: startIndex, turnStartIndex: -1, isSplitTurn: false };
	}
	let accumulatedTokens = 0;
	let exceededBudget = false;
	let cutIndex = cutPoints[0];
	for (let i = endIndex - 1; i >= startIndex; i--) {
		const messageTokens = entries[i].messages.reduce((sum, message) => sum + estimateTokens(message), 0);
		if (messageTokens === 0) continue;
		accumulatedTokens += messageTokens;
		if (accumulatedTokens >= keepRecentTokens) {
			exceededBudget = true;
			cutIndex = cutPoints.find((candidate) => candidate >= i) ?? cutPoints[cutPoints.length - 1];
			break;
		}
	}
	// A recovery attempt and its omission edits are context-invisible after the last
	// visible input. Advance only for a closed suffix containing an omitted assistant
	// attempt; arbitrary metadata must not move the cut past unsent input.
	const suffix = entries.slice(cutIndex + 1, endIndex);
	const isIntrinsicallyVisible = (entry: ProjectedSessionEntry): boolean =>
		entry.sourceEntry.type !== "context_edit" && sourceProducesContextMessages(entry.sourceEntry);
	const isOmitted = (entry: ProjectedSessionEntry): boolean => isIntrinsicallyVisible(entry) && entry.messages.length === 0;
	const omittedSuffixIds = new Set(suffix.filter(isOmitted).map((entry) => entry.sourceEntry.id));
	const hasExternalReplacement = suffix.some(
		(entry) =>
			entry.sourceEntry.type === "context_edit" &&
			entry.sourceEntry.replacement !== null &&
			!omittedSuffixIds.has(entry.sourceEntry.targetId),
	);
	const isRecoveryOmissionSuffix =
		exceededBudget &&
		!hasExternalReplacement &&
		suffix.some(
			(entry) =>
				entry.sourceEntry.type === "message" &&
				entry.sourceEntry.message.role === "assistant" &&
				isOmitted(entry),
		) &&
		suffix.every((entry) => entry.sourceEntry.type !== "compaction" && (!isIntrinsicallyVisible(entry) || isOmitted(entry)));
	if (isRecoveryOmissionSuffix) cutIndex++;
	while (cutIndex > startIndex) {
		const previous = entries[cutIndex - 1];
		if (previous.sourceEntry.type === "compaction" || previous.messages.length > 0) break;
		cutIndex--;
	}
	const startsTurn = isProjectedTurnStart(entries[cutIndex]);
	const turnStartIndex = startsTurn ? -1 : findProjectedTurnStartIndex(entries, cutIndex, startIndex);
	return {
		firstKeptEntryIndex: cutIndex,
		turnStartIndex,
		isSplitTurn: !startsTurn && turnStartIndex !== -1,
	};
}

function systemMessageText(content: SystemMessage["content"]): string {
	if (typeof content === "string") return content;
	return content
		.filter((block) => block.type === "text")
		.map((block) => block.text)
		.join("\n");
}

function getCurrentSystemMessage(messages: AgentMessage[]): SystemMessage | undefined {
	const content: string[] = [];
	const sections = new Map<string, string>();
	let timestamp: number | undefined;
	for (const message of messages) {
		if (message.role !== "system") continue;
		timestamp ??= message.timestamp;
		const text = systemMessageText(message.content);
		if (text.length > 0) content.push(text);
		for (const [name, value] of Object.entries(message.sections ?? {})) {
			if (value === null) sections.delete(name);
			else sections.set(name, value);
		}
	}
	const tools = new Map<string, ToolDefinition>();
	for (const message of messages) {
		if (message.role !== "system") continue;
		for (const tool of message.toolsRemoved ?? []) tools.delete(tool.name);
		for (const tool of message.toolsAdded ?? []) tools.set(tool.name, tool);
	}
	if (timestamp === undefined && tools.size === 0) return undefined;
	return {
		role: "system",
		content: content.join("\n\n"),
		...(sections.size > 0 ? { sections: Object.fromEntries(sections) } : {}),
		...(tools.size > 0 ? { toolsAdded: [...tools.values()] } : {}),
		timestamp: timestamp ?? 0,
	};
}

function systemTokens(messages: AgentMessage[]): number {
	const currentSystem = getCurrentSystemMessage(messages);
	return currentSystem ? estimateTokens(currentSystem) : 0;
}

function calculateContextTokens(usage: AssistantUsage): number {
	return usage.totalTokens || usage.input + usage.output + usage.cacheRead + usage.cacheWrite;
}

function getAssistantUsage(message: AgentMessage): AssistantUsage | undefined {
	if (message.role !== "assistant") return undefined;
	if (message.stopReason === "aborted" || message.stopReason === "error") return undefined;
	const usage = message.usage;
	if (!usage || calculateContextTokens(usage) <= 0) return undefined;
	return usage;
}

function getLastAssistantUsageInfo(messages: AgentMessage[]): { usage: AssistantUsage; index: number } | undefined {
	for (let i = messages.length - 1; i >= 0; i--) {
		const usage = getAssistantUsage(messages[i]);
		if (usage) return { usage, index: i };
	}
	return undefined;
}

interface ContextEstimate {
	tokens: number;
	usageTokens: number;
	trailingTokens: number;
	lastUsageIndex: number | null;
}

function estimateContextTokens(messages: AgentMessage[]): ContextEstimate {
	const usageInfo = getLastAssistantUsageInfo(messages);
	if (!usageInfo) {
		let estimated = 0;
		for (const message of messages) estimated += estimateTokens(message);
		return { tokens: estimated, usageTokens: 0, trailingTokens: estimated, lastUsageIndex: null };
	}
	const usageTokens = calculateContextTokens(usageInfo.usage);
	let trailingTokens = 0;
	for (let i = usageInfo.index + 1; i < messages.length; i++) {
		trailingTokens += estimateTokens(messages[i]);
	}
	return { tokens: usageTokens + trailingTokens, usageTokens, trailingTokens, lastUsageIndex: usageInfo.index };
}

function estimateProjectedContextTokens(projection: SessionProjection, branchEntries: SessionEntry[]): ContextEstimate {
	const estimate = estimateContextTokens(projection.messages);
	if (estimate.lastUsageIndex !== null) {
		let projectedMessageIndex = 0;
		let usageEntryId: string | undefined;
		for (const entry of projection.entries) {
			const nextMessageIndex = projectedMessageIndex + entry.messages.length;
			if (estimate.lastUsageIndex < nextMessageIndex) {
				usageEntryId = entry.sourceEntry.id;
				break;
			}
			projectedMessageIndex = nextMessageIndex;
		}
		const usageEntryIndex = usageEntryId ? branchEntries.findIndex((entry) => entry.id === usageEntryId) : -1;
		let latestInvalidatingEntryIndex = -1;
		for (let i = branchEntries.length - 1; i >= 0; i--) {
			const entry = branchEntries[i];
			if (entry.type === "context_edit" || entry.type === "compaction") {
				latestInvalidatingEntryIndex = i;
				break;
			}
		}
		if (usageEntryIndex > latestInvalidatingEntryIndex) return estimate;
	}
	const currentSystem = getCurrentSystemMessage(projection.messages);
	let tokens = currentSystem ? estimateTokens(currentSystem) : 0;
	for (const message of projection.messages) {
		if (message.role !== "system") tokens += estimateTokens(message);
	}
	return { tokens, usageTokens: 0, trailingTokens: tokens, lastUsageIndex: null };
}

/** Fixed lead band from cycle start, bounded to 8k..60k tokens. */
export function leadTokens(limit: number, cycleStart: number): number {
	const safeLimit = Number.isFinite(limit) ? Math.max(0, limit) : 0;
	const start = Number.isFinite(cycleStart) ? Math.min(safeLimit, Math.max(0, cycleStart)) : 0;
	return Math.min(60_000, Math.max(8_000, Math.floor((safeLimit - start) / 2)));
}

/** Smallest possible post-swap context: system prompt plus kept tail plus a one-token summary. */
export function minimumPostSwapTokens(branch: SessionEntry[], keepRecentTokens: number): number {
	const projection = buildSessionProjection(branch);
	return systemTokens(projection.messages) + keepRecentTokens + 1;
}

function projectedContextEditIds(entries: ProjectedSessionEntry[]): string[] {
	return entries
		.filter((entry) => entry.sourceEntry.type === "context_edit")
		.map((entry) => entry.sourceEntry.id);
}

export function activeContextEditIds(branch: SessionEntry[]): string[] {
	return projectedContextEditIds(buildSessionProjection(branch).entries);
}

export function sameActiveContextEditIds(a: string[], b: string[]): boolean {
	return a.length === b.length && a.every((id, index) => id === b[index]);
}

export function planPrecompute(branch: SessionEntry[], keepRecentTokens: number): Plan | undefined {
	if (branch.length === 0) return undefined;
	if (branch[branch.length - 1].type === "compaction") return undefined;

	const projection = buildSessionProjection(branch);
	const projectedEntries = projection.entries;
	const sourceEntries = projectedEntries.map((entry) => entry.sourceEntry);
	// The newest compaction is projected first. Older compaction entries can still
	// occur in its retained raw range, but their projected contribution is empty.
	const prevCompactionIndex = projectedEntries.findIndex(
		(entry) => entry.sourceEntry.type === "compaction" && entry.messages.length > 0,
	);
	const compactionId = prevCompactionIndex >= 0 ? sourceEntries[prevCompactionIndex].id : null;
	let previousSummary: string | undefined;
	let boundaryStart = 0;
	if (prevCompactionIndex >= 0) {
		const prevSource = projectedEntries[prevCompactionIndex].sourceEntry;
		if (prevSource.type === "compaction") previousSummary = prevSource.summary;
		boundaryStart = prevCompactionIndex + 1;
	}
	const boundaryEnd = projectedEntries.length;
	const tokensBefore = estimateProjectedContextTokens(projection, branch).tokens;
	const settings: CompactionSettings = { enabled: true, reserveTokens: 0, keepRecentTokens };
	const cutPoint = findProjectedCutPoint(projectedEntries, boundaryStart, boundaryEnd, keepRecentTokens);
	const firstKeptEntry = projectedEntries[cutPoint.firstKeptEntryIndex]?.sourceEntry;
	if (!firstKeptEntry?.id) return undefined;
	const firstKeptEntryId = firstKeptEntry.id;
	const historyEnd = cutPoint.isSplitTurn ? cutPoint.turnStartIndex : cutPoint.firstKeptEntryIndex;
	const messagesToSummarize = projectedEntries
		.slice(boundaryStart, historyEnd)
		.flatMap(getMessagesFromProjectedEntryForCompaction);
	const turnPrefixMessages = cutPoint.isSplitTurn
		? projectedEntries
				.slice(cutPoint.turnStartIndex, cutPoint.firstKeptEntryIndex)
				.flatMap(getMessagesFromProjectedEntryForCompaction)
		: [];
	if (messagesToSummarize.length === 0 && turnPrefixMessages.length === 0) return undefined;

	const fileOps = extractFileOperations(messagesToSummarize, sourceEntries, prevCompactionIndex);
	if (cutPoint.isSplitTurn) {
		for (const message of turnPrefixMessages) extractFileOpsFromMessage(message, fileOps);
	}
	const summarizedIds = projectedEntries
		.slice(boundaryStart, cutPoint.firstKeptEntryIndex)
		.filter((entry) => entry.sourceEntry.type !== "compaction")
		.map((entry) => entry.sourceEntry.id);
	const keptMessages = projectedEntries
		.slice(cutPoint.firstKeptEntryIndex)
		.flatMap(getMessagesFromProjectedEntryForCompaction);
	const keptTokens = systemTokens(projection.messages) + keptMessages.reduce((sum, message) => sum + estimateTokens(message), 0);
	const preparation: CompactionPreparation = {
		firstKeptEntryId,
		messagesToSummarize,
		turnPrefixMessages,
		isSplitTurn: cutPoint.isSplitTurn,
		tokensBefore,
		previousSummary,
		fileOps,
		settings,
	};
	return {
		preparation,
		compactionId,
		summarizedIds,
		activeContextEditIds: projectedContextEditIds(projectedEntries),
		firstKeptEntryId,
		keptTokens,
		tokensBefore,
	};
}

export function estimateSummaryTokens(summary: string): number {
	const message: CompactionSummaryMessage = {
		role: "compactionSummary",
		summary,
		tokensBefore: 0,
		timestamp: 0,
	};
	return estimateTokens(message);
}

function stale(reason: string): { status: "stale"; reason: string } {
	return { status: "stale", reason };
}

export function validateHeld(
	held: HeldSummary,
	input: { branch: SessionEntry[]; limit: number },
):
	| { status: "ready"; summaryTokens: number; keptTokens: number }
	| { status: "stale" | "unfit"; reason: string } {
	const { branch, limit } = input;
	const projection = buildSessionProjection(branch);
	const projectedEntries = projection.entries;
	if (held.result.summary.trim().length === 0) return stale("summary is empty");
	if (!sameActiveContextEditIds(held.activeContextEditIds, projectedContextEditIds(projectedEntries))) {
		return stale("context edits changed on this branch");
	}
	const prevCompactionIndex = projectedEntries.findIndex(
		(entry) => entry.sourceEntry.type === "compaction" && entry.messages.length > 0,
	);
	const latestCompactionId = prevCompactionIndex >= 0 ? projectedEntries[prevCompactionIndex].sourceEntry.id : null;
	if (latestCompactionId !== held.compactionId) return stale("compaction lineage changed");
	const rawIds = new Set(branch.map((entry) => entry.id));
	if (held.summarizedIds.some((id) => !rawIds.has(id))) {
		return stale("summarized entries are missing from the branch");
	}
	const boundaryStart = prevCompactionIndex >= 0 ? prevCompactionIndex + 1 : 0;
	const firstKeptIndex = projectedEntries.findIndex(
		(entry, index) => index >= boundaryStart && entry.sourceEntry.id === held.result.firstKeptEntryId,
	);
	if (firstKeptIndex < 0) return stale("first kept entry is missing or before the compaction boundary");
	const keptMessages = projectedEntries
		.slice(firstKeptIndex)
		.flatMap(getMessagesFromProjectedEntryForCompaction);
	const keptTokens = systemTokens(projection.messages) + keptMessages.reduce((sum, message) => sum + estimateTokens(message), 0);
	const summaryTokens = estimateSummaryTokens(held.result.summary);
	if (summaryTokens + keptTokens > limit - held.lead) return { status: "unfit", reason: "summary no longer fits" };
	return { status: "ready", summaryTokens, keptTokens };
}

const MAX_ERROR_LENGTH = 120;

function errorMessage(error: unknown): string {
	if (error instanceof Error) return error.message;
	if (typeof error === "string") return error;
	return String(error);
}

/** One-line sanitized error text: literal secrets first, then common token shapes, capped at 120 chars. */
export function shortError(error: unknown, secrets: string[] = []): string {
	let text = errorMessage(error);
	for (const secret of secrets) {
		if (secret.length > 0) text = text.split(secret).join("<redacted>");
	}
	text = text.replace(/[\s\p{Cc}]+/gu, " ");
	text = text.replace(/([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi, "$1");
	text = text.replace(/([a-z][a-z0-9+.-]*:\/\/[^\s?#]*)\?[^\s#]*/gi, "$1");
	text = text.replace(/\b((?:proxy-)?authorization\s*[:=]\s*)(?:(?:bearer|basic|token)\s+)?[^\s,;]+/gi, "$1<redacted>");
	text = text.replace(/\bbearer\s+[^\s,;]+/gi, "Bearer <redacted>");
	text = text.replace(/\bsk-[a-z0-9._-]+/gi, "<redacted>");
	text = text.replace(
		/\b((?:api[ _-]?key|access[ _-]?token|refresh[ _-]?token|token|key|secret|password)\s*[=:]\s*)[^\s&,;]+/gi,
		"$1<redacted>",
	);
	text = text.trim();
	if (text.length <= MAX_ERROR_LENGTH) return text;
	return `${text.slice(0, MAX_ERROR_LENGTH - 3)}...`;
}
