import { DEFAULT_COMPACTION_SETTINGS } from "@earendil-works/pi-coding-agent";
import type {
	ContextUsage,
	ExtensionAPI,
	ExtensionCommandContext,
	ExtensionContext,
} from "@earendil-works/pi-coding-agent";
import type { PrecomputeBlock } from "./compaction-plan.ts";
import { configPath, errorMessage, readDefault, writeDefault } from "./config.ts";
import {
	applyNativeThreshold,
	readNativeReserve,
	reserveTokensFor,
	restoreNativeThreshold,
	type NativeApplyResult,
} from "./native.ts";
import {
	CHOICE_CUSTOM_TYPE,
	DEFAULT_THRESHOLD,
	FUTILE_LIMIT,
	decide,
	formatThreshold,
	formatTokens,
	parseChoice,
	parseThreshold,
	thresholdTokens,
	validWindow,
	type Choice,
	type Threshold,
} from "./core.ts";
import { createPrecomputer } from "./precompute.ts";
import { createDefaultSummarizer, type PrecomputeSummarizer } from "./precompute-summary.ts";

type ThresholdSource = "session" | "config" | "default";

let nativePendingReload = false;

interface EffectiveThreshold {
	threshold: Threshold | null;
	source: ThresholdSource;
}

interface ThresholdSnapshot {
	effective: EffectiveThreshold;
	limit: number | null;
	usedTokens: number | null;
	contextWindow: number;
	settings: { enabled: boolean; keepRecentTokens: number };
}

interface ConfigDefault {
	named: boolean;
	threshold: Threshold | null;
}

interface ConfigObservation extends ConfigDefault {
	problem: string | null;
}

function wasAborted(event: { aborted?: boolean }): boolean {
	return event.aborted === true;
}

function completedTurn(event: { outcome?: string; message?: unknown }): boolean {
	if (event.outcome !== "completed") return false;
	const message = event.message;
	if (typeof message !== "object" || message === null || !("stopReason" in message)) return true;
	const stopReason = message.stopReason;
	return stopReason !== "error" && stopReason !== "aborted";
}


interface NativeContextModel {
	provider: string;
	id: string;
	contextWindow: number;
}


function nativeModel(ctx: ExtensionContext): NativeContextModel | null {
	const model = ctx.model;
	if (!model || typeof model.provider !== "string" || typeof model.id !== "string") return null;
	if (typeof model.contextWindow !== "number") return null;
	return { provider: model.provider, id: model.id, contextWindow: model.contextWindow };
}

function reportNativeResult(ctx: ExtensionContext, result: NativeApplyResult): NativeApplyResult {
	if (!result.ok) {
		ctx.ui.notify(
			`pi-compact-at: could not update native compaction threshold: ${result.error}. Fix or delete the broken file, then re-run /compact-at.`,
			"warning",
		);
		return result;
	}
	for (const warning of result.warnings) {
		ctx.ui.notify(`pi-compact-at: ${warning}`, "warning");
	}
	return result;
}

function syncNative(ctx: ExtensionContext, model: NativeContextModel, threshold: Threshold | null): NativeApplyResult {
	return reportNativeResult(ctx, applyNativeThreshold(model, threshold));
}

function pendingNativeMessage(
	model: NativeContextModel,
	threshold: Threshold | null,
	reserveTokens: number | null,
): string {
	const key = `${model.provider}/${model.id}`;
	if (threshold === null) {
		return `restored native compaction settings for ${key}; run /reload to disable mid-run compaction. Mid-run compaction at the previous threshold stays active until /reload.`;
	}
	return `wrote native compaction threshold for ${key}: reserve ${reserveTokens ?? "unknown"} for ${formatThreshold(threshold)}; run /reload to activate mid-run compaction. The previously loaded native threshold stays active until /reload.`;
}

function notifyPendingReload(ctx: ExtensionContext, threshold: Threshold | null): void {
	const model = nativeModel(ctx);
	if (model === null) return;
	const result = syncNative(ctx, model, threshold);
	if (result.ok && result.changed) {
		nativePendingReload = true;
		ctx.ui.notify(`pi-compact-at: ${pendingNativeMessage(model, threshold, result.reserveTokens)}`, "info");
	}
}

function nativeStatusLine(ctx: ExtensionContext, threshold: Threshold | null): string {
	const model = nativeModel(ctx);
	if (model === null) return "native: unavailable (no active model)";
	const key = `${model.provider}/${model.id}`;
	const current = readNativeReserve(model);
	if (!current.ok) return `native: unknown (${current.error}; fix or delete the settings file, then run /reload)`;
	const needed = reserveTokensFor(threshold, model.contextWindow);
	if (threshold !== null && needed === null) {
		return `native: unavailable (invalid context window for ${key}; use a model with a valid context window)`;
	}
	if (current.reserveTokens === needed) {
		if (nativePendingReload) {
			if (needed === null) {
				return `native: pending /reload (no override for ${key}; run /reload when idle to disable mid-run compaction)`;
			}
			return `native: pending /reload (file has ${current.reserveTokens} for ${key}; run /reload when idle to activate mid-run compaction)`;
		}
		return needed === null ? `native: off (no override for ${key})` : `native: applied (reserve ${needed} for ${key})`;
	}
	const remedy = needed === null
		? "remove it from settings.json, then run /reload"
		: `run /compact-at ${formatThreshold(threshold)} to resync`;
	return `native: pending /reload (file has ${current.reserveTokens ?? "none"}, needs ${needed ?? "none"} for ${key}; ${remedy})`;
}

function reloadSuffix(
	ctx: ExtensionCommandContext,
	threshold: Threshold | null,
): { suffix: string; reload: boolean } {
	const action = threshold === null ? "disable mid-run compaction" : "apply mid-run compaction";
	if (!ctx.isIdle()) {
		const previous = threshold === null
			? "Mid-run compaction at the previous threshold stays active until then."
			: "The previously loaded threshold stays active until then.";
		return {
			suffix: ` Run /reload after the current run or compaction finishes to ${action}. ${previous}`,
			reload: false,
		};
	}
	return { suffix: ` Reloading pi to ${action}.`, reload: true };
}

async function nativeChangeSuffix(
	ctx: ExtensionCommandContext,
	threshold: Threshold | null,
): Promise<{ suffix: string; reload: boolean }> {
	const model = nativeModel(ctx);
	if (model === null) {
		if (threshold !== null) return { suffix: " Applies at the next settled run.", reload: false };
		const result = reportNativeResult(ctx, restoreNativeThreshold());
		if (!result.ok) {
			return { suffix: " Native threshold not restored; fix the settings or state file, then run /compact-at status.", reload: false };
		}
		if (result.changed) {
			nativePendingReload = true;
			return reloadSuffix(ctx, threshold);
		}
		return { suffix: " Native threshold already clear.", reload: false };
	}
	const result = syncNative(ctx, model, threshold);
	if (!result.ok) {
		if (threshold === null) {
			return { suffix: " Native threshold not restored; fix the settings or state file, then run /compact-at status.", reload: false };
		}
		const fallback = thresholdTokens(threshold, model.contextWindow) !== null;
		return {
			suffix: fallback
				? " Native threshold not updated; applies at the next settled run."
				: " Native threshold not updated; fix the context window or settings file, then run /compact-at status.",
			reload: false,
		};
	}
	if (result.changed) {
		nativePendingReload = true;
		return reloadSuffix(ctx, threshold);
	}
	if (nativePendingReload) return reloadSuffix(ctx, threshold);
	return {
		suffix: threshold === null ? " Native threshold already clear." : " Applies at the next checkpoint.",
		reload: false,
	};
}

async function notifyAndReload(ctx: ExtensionCommandContext, message: string, reload: boolean): Promise<void> {
	ctx.ui.notify(message, "info");
	if (!reload) return;
	try {
		await ctx.reload();
	} catch (error) {
		ctx.ui.notify(
			`pi-compact-at: reload failed: ${errorMessage(error)}. Run /reload after the current run or compaction finishes.`,
			"warning",
		);
	}
}

function thresholdKey(threshold: Threshold | null): string {
	if (threshold === null) return "off";
	return threshold.kind === "percent" ? `percent:${threshold.percent}` : `tokens:${threshold.tokens}`;
}


function describeResolved(threshold: Threshold | null, contextWindow: number): string {
	if (threshold === null) return "off";
	const limit = thresholdTokens(threshold, contextWindow);
	if (limit === null) return "unknown";
	if (!validWindow(contextWindow)) return `${formatTokens(limit)} (window unknown)`;
	return `${formatTokens(limit)} on a ${formatTokens(contextWindow)} window`;
}

function formatPercent(percent: number): string {
	return String(Number(percent.toFixed(1)));
}

function usageText(usage: ContextUsage | undefined): string {
	if (usage === undefined || usage.tokens === null) return "unknown";
	let percent = usage.percent;
	if (percent === null && validWindow(usage.contextWindow)) {
		percent = (usage.tokens / usage.contextWindow) * 100;
	}
	const tokens = `${formatTokens(usage.tokens)} tokens`;
	if (percent === null) return `${tokens} (percent unknown)`;
	return `${tokens} (${formatPercent(percent)}%)`;
}

const DEFAULT_LABEL = formatThreshold(DEFAULT_THRESHOLD);
const ARGUMENT_COMPLETIONS = ["status", "default", "off", "global", DEFAULT_LABEL, "250k", "1.5m"];
const GLOBAL_VALUES = ["default", "off", DEFAULT_LABEL, "250k", "1.5m"];

function argumentCompletions(prefix: string) {
	const trimmed = prefix.trimStart();
	if (!trimmed.includes(" ")) {
		const matches = ARGUMENT_COMPLETIONS.filter((value) => value.startsWith(trimmed));
		return matches.length > 0 ? matches.map((value) => ({ value, label: value })) : null;
	}
	const parts = trimmed.split(/\s+/);
	if (parts.length !== 2 || parts[0] !== "global") return null;
	const matches = GLOBAL_VALUES.filter((value) => value.startsWith(parts[1])).map((value) => `global ${value}`);
	return matches.length > 0 ? matches.map((value) => ({ value, label: value })) : null;
}

/**
 * Early compaction for pi. It sets pi's native compaction threshold for the
 * active model so pi compacts mid-run at the threshold; @lll9p/pi-better-compaction
 * summarizes. Below the threshold it precomputes a background summary and applies
 * it at the threshold through a completed turn_end boundary draft. The settled
 * fallback and futility stop remain.
 */
export default function piCompactAt(pi: ExtensionAPI, summarizerOverride?: PrecomputeSummarizer): void {
	let choice: Choice = { kind: "default" };
	let lastGoodConfig: ConfigDefault = { named: false, threshold: DEFAULT_THRESHOLD };
	let warnedProblem: string | null = null;
	let awaitingResult = false;
	let futile = 0;
	let gaveUp = false;
	let currentThresholdKey: string | undefined;
	let activeCtx: ExtensionContext | undefined;
	let lastCompactionEnabled: boolean | undefined;
	const summarizer = summarizerOverride ?? createDefaultSummarizer({ getCtx: () => activeCtx });
	const precomputer = createPrecomputer({ summarize: (plan, signal) => summarizer.summarize(plan, signal) });

	function resetProgress(): void {
		awaitingResult = false;
		futile = 0;
		gaveUp = false;
	}

	function syncThreshold(threshold: Threshold | null): void {
		const key = thresholdKey(threshold);
		if (key === currentThresholdKey) return;
		currentThresholdKey = key;
		resetProgress();
		precomputer.reset("threshold-changed");
	}

	function readCompactionSettings(ctx: ExtensionContext): { enabled: boolean; keepRecentTokens: number } {
		const settings = typeof pi.getSettings === "function" ? pi.getSettings() : undefined;
		const compaction = settings?.compaction;
		const model = ctx.model;
		const key = model ? `${model.provider}/${model.id}` : undefined;
		const overrideKeepRecent = key !== undefined ? compaction?.modelOverrides?.[key]?.keepRecentTokens : undefined;
		const candidate = overrideKeepRecent ?? compaction?.keepRecentTokens ?? DEFAULT_COMPACTION_SETTINGS.keepRecentTokens;
		const keepRecentTokens =
			typeof candidate === "number" && Number.isSafeInteger(candidate) && candidate > 0
				? candidate
				: DEFAULT_COMPACTION_SETTINGS.keepRecentTokens;
		const enabled =
			typeof compaction?.enabled === "boolean" ? compaction.enabled : DEFAULT_COMPACTION_SETTINGS.enabled;
		return { enabled, keepRecentTokens };
	}

	function observedSettings(ctx: ExtensionContext): { enabled: boolean; keepRecentTokens: number } {
		const observed = readCompactionSettings(ctx);
		if (lastCompactionEnabled !== undefined && lastCompactionEnabled !== observed.enabled) {
			precomputer.reset("compaction-enabled-changed");
		}
		lastCompactionEnabled = observed.enabled;
		return observed;
	}

	function precomputeBlock(ctx: ExtensionContext, effective: EffectiveThreshold, enabled: boolean): PrecomputeBlock | null {
		if (effective.threshold === null) return { kind: "threshold-off" };
		const contextWindow = ctx.getContextUsage()?.contextWindow ?? 0;
		if (thresholdTokens(effective.threshold, contextWindow) === null) return { kind: "threshold-unresolved" };
		if (gaveUp) return { kind: "gave-up" };
		if (!enabled) return { kind: "compaction-disabled" };
		if (summarizer.availability(ctx).ok === false) return { kind: "native-provider" };
		return null;
	}

	function snapshotThreshold(ctx: ExtensionContext): ThresholdSnapshot {
		const configState = observeConfig(ctx);
		const effective = resolveEffective(configState);
		syncThreshold(effective.threshold);
		const settings = observedSettings(ctx);
		const usage = ctx.getContextUsage();
		const usedTokens = usage?.tokens ?? null;
		const contextWindow = usage?.contextWindow ?? 0;
		const limit = thresholdTokens(effective.threshold, contextWindow);
		return { effective, limit, usedTokens, contextWindow, settings };
	}

	function observePrecompute(ctx: ExtensionContext, snapshot: ThresholdSnapshot): void {
		if (gaveUp) return;
		if (!snapshot.settings.enabled) return;
		if (snapshot.usedTokens === null || snapshot.limit === null) return;
		if (snapshot.usedTokens >= snapshot.limit) return;
		if (summarizer.availability(ctx).ok === false) return;
		precomputer.observe({
			branch: ctx.sessionManager.getBranch(),
			usedTokens: snapshot.usedTokens,
			limit: snapshot.limit,
			keepRecentTokens: snapshot.settings.keepRecentTokens,
		});
	}

	function restoreChoice(ctx: ExtensionContext): Choice {
		let restored: Choice = { kind: "default" };
		for (const entry of ctx.sessionManager.getBranch()) {
			if (entry.type !== "custom" || entry.customType !== CHOICE_CUSTOM_TYPE) continue;
			const parsed = parseChoice(entry.data);
			if (parsed !== null) restored = parsed;
		}
		return restored;
	}

	function observeConfig(ctx: ExtensionContext, forceWarn = false): ConfigObservation {
		const result = readDefault(configPath());
		if (!result.ok) {
			if (forceWarn || warnedProblem !== result.problem) {
				ctx.ui.notify(`pi-compact-at: ignoring config: ${result.problem}`, "warning");
			}
			warnedProblem = result.problem;
			return { ...lastGoodConfig, problem: result.problem };
		}
		warnedProblem = null;
		lastGoodConfig = { named: result.named, threshold: result.threshold };
		return { ...lastGoodConfig, problem: null };
	}

	function resolveEffective(configState: ConfigDefault): EffectiveThreshold {
		if (choice.kind === "threshold") return { threshold: choice.threshold, source: "session" };
		if (choice.kind === "off") return { threshold: null, source: "session" };
		if (configState.named) return { threshold: configState.threshold, source: "config" };
		return { threshold: configState.threshold, source: "default" };
	}

	function sourceText(effective: EffectiveThreshold, configState: ConfigObservation): string {
		if (configState.problem !== null && effective.source === "config") return "config, last valid";
		return effective.source;
	}

	function configProblemLine(configState: ConfigObservation): string | null {
		if (configState.problem === null) return null;
		return `config: invalid (using last valid ${formatThreshold(configState.threshold)}): ${configState.problem}`;
	}

	function stateText(): string {
		if (gaveUp) return `stopped after ${FUTILE_LIMIT} futile compactions (run /compact or change /compact-at)`;
		if (awaitingResult) return "awaiting result";
		return "ready";
	}

	function statusText(ctx: ExtensionContext, configState: ConfigObservation, effective: EffectiveThreshold): string {
		const usage = ctx.getContextUsage();
		const contextWindow = usage?.contextWindow ?? 0;
		const settings = observedSettings(ctx);
		const block = precomputeBlock(ctx, effective, settings.enabled);
		precomputer.record({
			branch: ctx.sessionManager.getBranch(),
			usedTokens: usage?.tokens ?? null,
			limit: thresholdTokens(effective.threshold, contextWindow),
			keepRecentTokens: settings.keepRecentTokens,
		});
		const lines = [
			"pi-compact-at",
			`threshold: ${formatThreshold(effective.threshold)} (source: ${sourceText(effective, configState)})`,
		];
		const problemLine = configProblemLine(configState);
		if (problemLine !== null) lines.push(problemLine);
		lines.push(
			`resolved: ${describeResolved(effective.threshold, contextWindow)}`,
			`usage: ${usageText(usage)}`,
			`state: ${stateText()}`,
			precomputer.statusLine(block),
			nativeStatusLine(ctx, effective.threshold),
		);
		return lines.join("\n");
	}

	function setChoice(next: Choice): void {
		choice = next;
		pi.appendEntry(CHOICE_CUSTOM_TYPE, next);
	}

	async function setThreshold(threshold: Threshold | null, ctx: ExtensionCommandContext): Promise<void> {
		setChoice(threshold === null ? { kind: "off" } : { kind: "threshold", threshold });
		syncThreshold(threshold);
		const contextWindow = ctx.getContextUsage()?.contextWindow ?? 0;
		const detail = threshold === null ? "" : ` (resolved ${describeResolved(threshold, contextWindow)})`;
		const next = await nativeChangeSuffix(ctx, threshold);
		await notifyAndReload(ctx, `Session threshold set to ${formatThreshold(threshold)}${detail}.${next.suffix}`, next.reload);
	}

	async function setDefaultChoice(ctx: ExtensionCommandContext): Promise<void> {
		setChoice({ kind: "default" });
		const configState = observeConfig(ctx);
		const effective = resolveEffective(configState);
		syncThreshold(effective.threshold);
		const contextWindow = ctx.getContextUsage()?.contextWindow ?? 0;
		const next = await nativeChangeSuffix(ctx, effective.threshold);
		const lines = [
			`Session threshold set to default: ${formatThreshold(effective.threshold)} (resolved ${describeResolved(effective.threshold, contextWindow)}).${next.suffix}`,
		];
		const problemLine = configProblemLine(configState);
		if (problemLine !== null) lines.push(problemLine);
		await notifyAndReload(ctx, lines.join("\n"), next.reload);
	}

	function globalSourceText(configState: ConfigObservation): string {
		if (configState.problem !== null) return `${configState.named ? "config" : "default"}, last valid`;
		return configState.named ? "config" : "default";
	}

	function globalStatusText(ctx: ExtensionContext, configState: ConfigObservation): string {
		const contextWindow = ctx.getContextUsage()?.contextWindow ?? 0;
		const lines = [
			`Global default: ${formatThreshold(configState.threshold)} (source: ${globalSourceText(configState)})`,
		];
		const problemLine = configProblemLine(configState);
		if (problemLine !== null) lines.push(problemLine);
		lines.push(`resolved: ${describeResolved(configState.threshold, contextWindow)}`);
		return lines.join("\n");
	}

	async function handleGlobal(rest: string, ctx: ExtensionCommandContext): Promise<void> {
		if (rest === "") {
			ctx.ui.notify(globalStatusText(ctx, observeConfig(ctx, true)), "info");
			return;
		}

		let threshold: Threshold | null;
		if (rest === "default") {
			threshold = DEFAULT_THRESHOLD;
		} else {
			const parsed = parseThreshold(rest);
			if (!parsed.ok) {
				ctx.ui.notify(
					`Invalid global threshold "${rest}": ${parsed.error}. Use ${DEFAULT_LABEL}, 250k, 250000, 1.5m, off, or default (${DEFAULT_LABEL}).`,
					"warning",
				);
				return;
			}
			threshold = parsed.threshold;
		}

		const path = configPath();
		const result = writeDefault(path, threshold);
		if (!result.ok) {
			ctx.ui.notify(`Could not write global default: ${result.error}`, "warning");
			return;
		}
		const configState = observeConfig(ctx);
		const effective = resolveEffective(configState);
		syncThreshold(effective.threshold);
		const contextWindow = ctx.getContextUsage()?.contextWindow ?? 0;
		const base = threshold === null
			? `Global default set to off (${path})`
			: `Global default set to ${formatThreshold(threshold)} (${path}; resolved ${describeResolved(threshold, contextWindow)})`;
		if (choice.kind !== "default") {
			ctx.ui.notify(
				`${base}. Current session keeps its session choice; default-following sessions pick up the new default on their next event or start, and /reload applies mid-run compaction.`,
				"info",
			);
			return;
		}
		const next = await nativeChangeSuffix(ctx, effective.threshold);
		await notifyAndReload(ctx, `${base}.${next.suffix}`, next.reload);
	}

	function handleGiveUp(ctx: ExtensionContext, limit: number): void {
		if (gaveUp) return;
		gaveUp = true;
		ctx.ui.notify(
			`pi-compact-at: context stayed at or above ${formatTokens(limit)} tokens after ${FUTILE_LIMIT} futile compactions; stopping until it drops below or the threshold changes. Run /compact manually or change /compact-at.`,
			"warning",
		);
	}

	function compactNow(
		ctx: ExtensionContext,
		decision: { thresholdTokens: number; usedTokens: number },
		effective: EffectiveThreshold,
	): void {
		awaitingResult = true;
		ctx.ui.notify(
			`pi-compact-at: compacting at ${formatTokens(decision.thresholdTokens)} tokens (${formatThreshold(effective.threshold)}).`,
			"info",
		);
		ctx.compact({
			onComplete: () => {
				ctx.ui.notify("pi-compact-at: compaction completed.", "info");
			},
			onError: (error) => {
				awaitingResult = false;
				ctx.ui.notify(`pi-compact-at: compaction failed: ${error.message}. Run /compact to retry or /compact-at status to check the state.`, "warning");
			},
		});
	}

	function measureThreshold(ctx: ExtensionContext): { effective: EffectiveThreshold; limit: number; usedTokens: number } | null {
		const snapshot = snapshotThreshold(ctx);
		if (snapshot.usedTokens === null || snapshot.limit === null) return null;
		if (snapshot.usedTokens < snapshot.limit) {
			resetProgress();
			return null;
		}
		return { effective: snapshot.effective, limit: snapshot.limit, usedTokens: snapshot.usedTokens };
	}

	function evaluate(ctx: ExtensionContext, aborted: boolean): void {
		if (aborted || !ctx.isIdle() || ctx.hasPendingMessages()) return;
		const progress = measureThreshold(ctx);
		if (progress === null) return;
		if (awaitingResult) {
			awaitingResult = false;
			futile += 1;
		}
		const decision = decide({ limit: progress.limit, usedTokens: progress.usedTokens, futile });
		if (decision.action === "giveUp") {
			handleGiveUp(ctx, progress.limit);
			return;
		}
		compactNow(ctx, decision, progress.effective);
	}

	pi.on("session_start", (event, ctx) => {
		activeCtx = ctx;
		if (event.reason === "startup" || event.reason === "reload") nativePendingReload = false;
		choice = restoreChoice(ctx);
		resetProgress();
		precomputer.reset("session-start");
		currentThresholdKey = undefined;
		const configState = observeConfig(ctx);
		const effective = resolveEffective(configState);
		currentThresholdKey = thresholdKey(effective.threshold);
		observedSettings(ctx);
		notifyPendingReload(ctx, effective.threshold);
		observePrecompute(ctx, snapshotThreshold(ctx));
	});

	pi.on("model_select", (_event, ctx) => {
		activeCtx = ctx;
		const configState = observeConfig(ctx);
		const effective = resolveEffective(configState);
		syncThreshold(effective.threshold);
		currentThresholdKey = thresholdKey(effective.threshold);
		resetProgress();
		notifyPendingReload(ctx, effective.threshold);
		precomputer.reset("model-select");
		observedSettings(ctx);
		observePrecompute(ctx, snapshotThreshold(ctx));
	});

	pi.on("session_before_compact", (event, ctx) => {
		activeCtx = ctx;
		if (event.reason === "manual" || event.reason === "overflow") precomputer.reset("manual-or-overflow");
		else if (event.reason === "threshold") precomputer.invalidate("threshold-fallback");
		if (event.reason !== "threshold") return;
		const configState = observeConfig(ctx);
		const effective = resolveEffective(configState);
		syncThreshold(effective.threshold);
		if (effective.threshold === null) return;
		if (gaveUp) return { cancel: true };
		awaitingResult = true;
		return;
	});

	pi.on("session_compact_failed", (event, ctx) => {
		activeCtx = ctx;
		precomputer.reset("compact-failed");
		if (event.reason !== "threshold") return;
		awaitingResult = false;
		if (event.aborted) return;
		ctx.ui.notify(`pi-compact-at: compaction failed: ${event.errorMessage ?? "unknown error"}. Run /compact to retry or /compact-at status to check the state.`, "warning");
	});

	pi.on("turn_end", async (event, ctx) => {
		activeCtx = ctx;
		const snapshot = snapshotThreshold(ctx);
		if (snapshot.usedTokens === null || snapshot.limit === null) return;
		if (snapshot.usedTokens < snapshot.limit) {
			resetProgress();
			if (completedTurn(event)) observePrecompute(ctx, snapshot);
			return;
		}
		if (awaitingResult) {
			awaitingResult = false;
			futile += 1;
			if (futile >= FUTILE_LIMIT) handleGiveUp(ctx, snapshot.limit);
		}
		if (!completedTurn(event)) return;
		if (gaveUp) return;
		if (!snapshot.settings.enabled) return;
		if (summarizer.availability(ctx).ok === false) return;
		const branch = ctx.sessionManager.getBranch();
		if (branch.some((entry) => entry.type === "context_edit")) return;
		const draft = await precomputer.take({ branch, limit: snapshot.limit });
		if (draft === undefined) return;
		ctx.ui.notify(`pi-compact-at: compacted at ${formatTokens(snapshot.usedTokens)} tokens with the background summary.`, "info");
		return { entries: [...(event.entries ?? []), draft] };
	});

	pi.on("agent_settled", (event, ctx) => {
		activeCtx = ctx;
		const aborted = wasAborted(event);
		evaluate(ctx, aborted);
		if (aborted) return;
		observePrecompute(ctx, snapshotThreshold(ctx));
	});

	pi.on("session_compact", (_event, ctx) => {
		activeCtx = ctx;
		precomputer.reset("compacted");
	});

	pi.on("session_before_switch", (_event, ctx) => {
		activeCtx = ctx;
		precomputer.reset("session-before-switch");
	});

	pi.on("session_before_fork", (_event, ctx) => {
		activeCtx = ctx;
		precomputer.reset("session-before-fork");
	});

	pi.on("session_tree", (_event, ctx) => {
		activeCtx = ctx;
		precomputer.reset("session-tree");
	});

	pi.on("session_shutdown", (_event, ctx) => {
		activeCtx = ctx;
		precomputer.reset("session-shutdown");
		precomputer.dispose();
	});

	pi.registerCommand("compact-at", {
		description: `Early compaction threshold: status, ${DEFAULT_LABEL}, 250k, off, default, or global <value|off|default>`,
		getArgumentCompletions: argumentCompletions,
		handler: async (args, ctx) => {
			activeCtx = ctx;
			const trimmed = args.trim();
			if (trimmed === "" || trimmed === "status") {
				const configState = observeConfig(ctx);
				const effective = resolveEffective(configState);
				syncThreshold(effective.threshold);
				ctx.ui.notify(statusText(ctx, configState, effective), "info");
				return;
			}
			if (trimmed === "default") {
				await setDefaultChoice(ctx);
				return;
			}
			if (trimmed === "off") {
				await setThreshold(null, ctx);
				return;
			}
			if (trimmed === "global" || trimmed.startsWith("global ")) {
				await handleGlobal(trimmed.slice("global".length).trim(), ctx);
				return;
			}
			const parsed = parseThreshold(trimmed);
			if (!parsed.ok) {
				ctx.ui.notify(
					`Invalid /compact-at argument "${trimmed}": ${parsed.error}. Use status, ${DEFAULT_LABEL}, 250k, 250000, off, default, or global <value|off|default>; global default writes ${DEFAULT_LABEL}.`,
					"warning",
				);
				return;
			}
			await setThreshold(parsed.threshold, ctx);
		},
	});
}
