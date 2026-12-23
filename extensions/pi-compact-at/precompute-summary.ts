import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compact, getAgentDir } from "@earendil-works/pi-coding-agent";
import type { CompactionResult, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { shortError } from "./compaction-plan.ts";
import type { Plan, SummarizeFn } from "./compaction-plan.ts";

type SummarizerModel = NonNullable<ExtensionContext["model"]>;
type ThinkingLevel = NonNullable<ExtensionContext["thinkingLevel"]>;

const THINKING_LEVELS: readonly ThinkingLevel[] = ["off", "minimal", "low", "medium", "high", "xhigh", "max"];
const RESPONSES_COMPACT_CAPABLE_APIS = ["openai-responses", "openai-codex-responses"] as const;
const ANTHROPIC_MESSAGES_API = "anthropic-messages";
const NATIVE_PROVIDER_DETAIL = "better-compaction handles this provider natively";

export interface PrecomputeSummarizer {
	availability(
		ctx: ExtensionContext | undefined,
	): { ok: true } | { ok: false; reason: "native-provider"; detail: string };
	summarize(plan: Plan, signal: AbortSignal): Promise<CompactionResult>;
}

export interface SummarizerOptions {
	getCtx: () => ExtensionContext | undefined;
	configPath?: string;
	compactFn?: typeof compact;
}

interface SummarizerConfig {
	enabled: boolean;
	compactionModel?: string;
	compactionThinkingLevel: ThinkingLevel;
	responsesCompactApis: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function defaultConfig(): SummarizerConfig {
	return {
		enabled: true,
		compactionThinkingLevel: "off",
		responsesCompactApis: [...RESPONSES_COMPACT_CAPABLE_APIS],
	};
}

function readRawConfig(configPath: string): Record<string, unknown> | undefined {
	let text: string;
	try {
		text = readFileSync(configPath, "utf8");
	} catch {
		return undefined;
	}
	let parsed: unknown;
	try {
		parsed = JSON.parse(text);
	} catch {
		return undefined;
	}
	return isRecord(parsed) ? parsed : undefined;
}

function parseModelSpec(value: unknown): string | undefined {
	if (value === null || typeof value !== "string") return undefined;
	const trimmed = value.trim();
	return trimmed.length > 0 ? trimmed : undefined;
}

function parseThinkingLevel(value: unknown): ThinkingLevel | undefined {
	if (typeof value !== "string") return undefined;
	return (THINKING_LEVELS as readonly string[]).includes(value) ? (value as ThinkingLevel) : undefined;
}

function parseResponsesCompactApis(value: unknown): string[] | undefined {
	if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) return undefined;
	const capable = new Set<string>(RESPONSES_COMPACT_CAPABLE_APIS);
	const accepted: string[] = [];
	for (const item of new Set(value.map((entry) => entry.trim()).filter(Boolean))) {
		if (capable.has(item)) accepted.push(item);
	}
	return accepted;
}

// Mirrors the read-only config parsing of @lll9p/pi-better-compaction 0.7.4
// src/config.ts and src/types.ts for the keys that choose the precompute route.
// Re-pin and retest this mirror when better-compaction updates.
function loadConfig(configPath: string): SummarizerConfig {
	const config = defaultConfig();
	const raw = readRawConfig(configPath);
	if (!raw) return config;
	if (typeof raw.enabled === "boolean") config.enabled = raw.enabled;
	config.compactionModel = parseModelSpec(raw.compactionModel);
	config.compactionThinkingLevel = parseThinkingLevel(raw.compactionThinkingLevel) ?? config.compactionThinkingLevel;
	config.responsesCompactApis = parseResponsesCompactApis(raw.responsesCompactApis) ?? config.responsesCompactApis;
	return config;
}

function isNativeProvider(config: SummarizerConfig, ctx: ExtensionContext | undefined): boolean {
	if (!config.enabled || !ctx?.model) return false;
	if (ctx.model.api === ANTHROPIC_MESSAGES_API) return true;
	return config.responsesCompactApis.includes(ctx.model.api);
}

function nativeProviderResult(): { ok: false; reason: "native-provider"; detail: string } {
	return { ok: false, reason: "native-provider", detail: NATIVE_PROVIDER_DETAIL };
}

function parseTargetSpec(spec: string): { provider: string; modelId: string } | undefined {
	const separatorIndex = spec.indexOf("/");
	if (separatorIndex <= 0 || separatorIndex >= spec.length - 1) return undefined;
	const provider = spec.slice(0, separatorIndex).trim();
	const modelId = spec.slice(separatorIndex + 1).trim();
	if (!provider || !modelId) return undefined;
	return { provider, modelId };
}

function sameModel(a: SummarizerModel, b: SummarizerModel | undefined): boolean {
	return b !== undefined && a.provider === b.provider && a.id === b.id;
}

function resolveTarget(
	ctx: ExtensionContext,
	config: SummarizerConfig,
): { model: SummarizerModel; thinkingLevel: ThinkingLevel } | undefined {
	const spec = config.enabled ? config.compactionModel : undefined;
	const configured = spec ? parseTargetSpec(spec) : undefined;
	if (configured) {
		const candidate = ctx.modelRegistry.find(configured.provider, configured.modelId);
		if (candidate && !sameModel(candidate, ctx.model)) {
			return { model: candidate, thinkingLevel: config.compactionThinkingLevel };
		}
	}
	if (!ctx.model) return undefined;
	return { model: ctx.model, thinkingLevel: ctx.thinkingLevel ?? "off" };
}

function filterHeaders(headers: Record<string, string | null> | undefined): Record<string, string> | undefined {
	if (!headers) return undefined;
	const filtered: Record<string, string> = {};
	for (const [key, value] of Object.entries(headers)) {
		if (typeof value === "string") filtered[key] = value;
	}
	return Object.keys(filtered).length > 0 ? filtered : undefined;
}

export function createDefaultSummarizer(options: SummarizerOptions): PrecomputeSummarizer {
	const configPath = options.configPath ?? join(getAgentDir(), "extensions/pi-better-compaction/config.json");
	const compactFn = options.compactFn ?? compact;

	const availability: PrecomputeSummarizer["availability"] = (ctx) => {
		const config = loadConfig(configPath);
		return isNativeProvider(config, ctx) ? nativeProviderResult() : { ok: true };
	};

	const summarize: SummarizeFn = async (plan, signal) => {
		const ctx = options.getCtx();
		if (!ctx) throw new Error(shortError("summary context is unavailable"));
		if (signal.aborted) throw new Error(shortError("summary job aborted"));

		const config = loadConfig(configPath);
		const target = resolveTarget(ctx, config);
		if (!target) throw new Error(shortError("no model available for summarization"));

		const secrets: string[] = [];
		try {
			const auth = await ctx.modelRegistry.getApiKeyAndHeaders(target.model);
			if (!auth.ok) throw new Error(auth.error || "no credentials for the summarization model");
			const headers = filterHeaders(auth.headers);
			if (auth.apiKey) secrets.push(auth.apiKey);
			if (headers) {
				for (const value of Object.values(headers)) {
					if (value.length > 0) secrets.push(value);
				}
			}
			const requestModel = auth.baseUrl ? { ...target.model, baseUrl: auth.baseUrl } : target.model;
			const result = await compactFn(
				plan.preparation,
				requestModel,
				auth.apiKey,
				headers,
				undefined,
				signal,
				target.thinkingLevel,
				undefined,
				auth.env,
				undefined,
				undefined,
				ctx.sessionManager?.getSessionId?.(),
			);
			if (signal.aborted) throw new Error("summary job aborted");
			if (result.summary.trim().length === 0) throw new Error("summarizer returned an empty summary");
			return result;
		} catch (error) {
			throw new Error(shortError(error, secrets));
		}
	};

	return { availability, summarize };
}

