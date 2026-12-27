export type Threshold =
	| { kind: "percent"; percent: number }
	| { kind: "tokens"; tokens: number };

export type Choice =
	| { kind: "default" }
	| { kind: "off" }
	| { kind: "threshold"; threshold: Threshold };

export const CHOICE_CUSTOM_TYPE = "pi-compact-at:choice";
export const DEFAULT_THRESHOLD: Threshold = { kind: "percent", percent: 30 };
export const MIN_THRESHOLD_TOKENS = 50_000;
export const MAX_THRESHOLD_TOKENS = 10_000_000;
export const FUTILE_LIMIT = 2;

const MIN_PERCENT = 1;
const MAX_PERCENT = 99;

export type ParseThresholdResult =
	| { ok: true; threshold: Threshold | null }
	| { ok: false; error: string };

function percentIssue(value: number): string | null {
	if (!Number.isFinite(value) || value < MIN_PERCENT || value > MAX_PERCENT) {
		return `percent must be from ${MIN_PERCENT} to ${MAX_PERCENT}`;
	}
	return null;
}

function tokenIssue(value: number): string | null {
	if (!Number.isSafeInteger(value)) return "token count must be a whole number";
	if (value < MIN_THRESHOLD_TOKENS || value > MAX_THRESHOLD_TOKENS) {
		return `token count must be from ${formatTokens(MIN_THRESHOLD_TOKENS)} to ${formatTokens(MAX_THRESHOLD_TOKENS)}; use ${formatThreshold(DEFAULT_THRESHOLD)} for a percent`;
	}
	return null;
}

/** Parse a command or config value: a percent, a token count, or "off". */
export function parseThreshold(input: unknown): ParseThresholdResult {
	if (typeof input !== "string") return { ok: false, error: "expected a threshold string" };
	if (input === "off") return { ok: true, threshold: null };

	const percent = input.match(/^(\d+(?:\.\d+)?)%$/);
	if (percent) {
		const value = Number(percent[1]);
		const issue = percentIssue(value);
		if (issue !== null) return { ok: false, error: issue };
		return { ok: true, threshold: { kind: "percent", percent: value } };
	}

	const suffix = input.match(/^(\d+(?:\.\d+)?)([km])$/i);
	if (suffix) {
		const multiplier = suffix[2].toLowerCase() === "k" ? 1_000 : 1_000_000;
		return validateTokens(Number(suffix[1]) * multiplier);
	}

	if (/^\d+$/.test(input)) return validateTokens(Number(input));

	return { ok: false, error: `use ${formatThreshold(DEFAULT_THRESHOLD)}, 250k, 1.5m, or off` };
}

function validateTokens(value: number): ParseThresholdResult {
	const issue = tokenIssue(value);
	if (issue !== null) return { ok: false, error: issue };
	return { ok: true, threshold: { kind: "tokens", tokens: value } };
}

/** True for a positive safe-integer context window. */
export function validWindow(contextWindow: number): boolean {
	return Number.isSafeInteger(contextWindow) && contextWindow > 0;
}

/** Resolve a threshold to tokens for the active context window, flooring percents at 50,000. */
export function thresholdTokens(threshold: Threshold | null, contextWindow: number): number | null {
	if (threshold === null) return null;
	if (threshold.kind === "tokens") return threshold.tokens;
	if (!validWindow(contextWindow)) return null;
	return Math.max(MIN_THRESHOLD_TOKENS, Math.floor((contextWindow * threshold.percent) / 100 + 1e-9));
}

function scaled(value: number): string {
	return String(Number(value.toFixed(2)));
}

export function formatTokens(tokens: number): string {
	if (tokens >= 1_000_000) return `${scaled(tokens / 1_000_000)}M`;
	if (tokens >= 1_000) return `${scaled(tokens / 1_000)}k`;
	return String(tokens);
}

export function formatThreshold(threshold: Threshold | null): string {
	if (threshold === null) return "off";
	if (threshold.kind === "percent") return `${threshold.percent}%`;
	return formatTokens(threshold.tokens);
}

export function isJsonObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Validate the persisted data of a session choice; corrupt data returns null. */
export function parseChoice(data: unknown): Choice | null {
	if (!isJsonObject(data)) return null;
	if (data.kind === "default") return { kind: "default" };
	if (data.kind === "off") return { kind: "off" };
	if (data.kind !== "threshold") return null;

	const threshold = parseStoredThreshold(data.threshold);
	return threshold ? { kind: "threshold", threshold } : null;
}

function parseStoredThreshold(value: unknown): Threshold | null {
	if (!isJsonObject(value)) return null;
	if (value.kind === "percent") {
		const percent = value.percent;
		if (typeof percent !== "number" || percentIssue(percent) !== null) return null;
		return { kind: "percent", percent };
	}
	if (value.kind === "tokens") {
		const tokens = value.tokens;
		if (typeof tokens !== "number" || tokenIssue(tokens) !== null) return null;
		return { kind: "tokens", tokens };
	}
	return null;
}

export type Decision =
	| { action: "compact"; thresholdTokens: number; usedTokens: number }
	| { action: "giveUp" };

export interface DecisionSituation {
	limit: number;
	usedTokens: number;
	futile: number;
}

export function decide(situation: DecisionSituation): Decision {
	if (situation.futile >= FUTILE_LIMIT) return { action: "giveUp" };
	return { action: "compact", thresholdTokens: situation.limit, usedTokens: situation.usedTokens };
}
