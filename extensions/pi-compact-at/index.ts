import type {
	ContextUsage,
	ExtensionAPI,
	ExtensionCommandContext,
	ExtensionContext,
} from "@earendil-works/pi-coding-agent";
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

type ThresholdSource = "session" | "config" | "default";

let nativePendingReload = false;

interface EffectiveThreshold {
	threshold: Threshold | null;
	source: ThresholdSource;
}

interface ConfigDefault {
	named: boolean;
	threshold: Threshold | null;
}

interface ConfigObservation extends ConfigDefault {
	problem: string | null;
}

// Pi 1.10 adds `aborted` to agent_settled; the 0.80 types in devDependencies omit it.
interface SettledEvent {
	type: "agent_settled";
	aborted?: boolean;
}

function wasAborted(event: SettledEvent): boolean {
	return event.aborted === true;
}


interface NativeContextModel {
	provider: string;
	id: string;
	contextWindow: number;
}


// Pi 1.10 emits session_compact_failed; the 0.80 types in devDependencies omit it.
interface CompactFailedEvent {
	type: "session_compact_failed";
	reason: string;
	errorMessage?: string;
	aborted: boolean;
}

function onCompactFailed(
	pi: ExtensionAPI,
	handler: (event: CompactFailedEvent, ctx: ExtensionContext) => void,
): void {
	const register: unknown = pi.on;
	if (typeof register !== "function") return;
	Reflect.apply(register, pi, ["session_compact_failed", handler]);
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
 * summarizes. The settled fallback and futility stop remain.
 */
export default function piCompactAt(pi: ExtensionAPI): void {
	let choice: Choice = { kind: "default" };
	let lastGoodConfig: ConfigDefault = { named: false, threshold: DEFAULT_THRESHOLD };
	let warnedProblem: string | null = null;
	let awaitingResult = false;
	let futile = 0;
	let gaveUp = false;
	let currentThresholdKey: string | undefined;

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
		const configState = observeConfig(ctx);
		const effective = resolveEffective(configState);
		syncThreshold(effective.threshold);
		const usage = ctx.getContextUsage();
		const usedTokens = usage?.tokens ?? null;
		if (usedTokens === null) return null;
		const contextWindow = usage?.contextWindow ?? 0;
		const limit = thresholdTokens(effective.threshold, contextWindow);
		if (limit === null) return null;
		if (usedTokens < limit) {
			resetProgress();
			return null;
		}
		return { effective, limit, usedTokens };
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
		if (event.reason === "startup" || event.reason === "reload") nativePendingReload = false;
		choice = restoreChoice(ctx);
		resetProgress();
		currentThresholdKey = undefined;
		const configState = observeConfig(ctx);
		const effective = resolveEffective(configState);
		currentThresholdKey = thresholdKey(effective.threshold);
		notifyPendingReload(ctx, effective.threshold);
	});

	pi.on("model_select", (_event, ctx) => {
		const configState = observeConfig(ctx);
		const effective = resolveEffective(configState);
		syncThreshold(effective.threshold);
		currentThresholdKey = thresholdKey(effective.threshold);
		resetProgress();
		notifyPendingReload(ctx, effective.threshold);
	});

	pi.on("session_before_compact", (event, ctx) => {
		if (event.reason !== "threshold") return;
		const configState = observeConfig(ctx);
		const effective = resolveEffective(configState);
		syncThreshold(effective.threshold);
		if (effective.threshold === null) return;
		if (gaveUp) return { cancel: true };
		awaitingResult = true;
		return;
	});

	onCompactFailed(pi, (event, ctx) => {
		if (event.reason !== "threshold") return;
		awaitingResult = false;
		if (event.aborted) return;
		ctx.ui.notify(`pi-compact-at: compaction failed: ${event.errorMessage ?? "unknown error"}. Run /compact to retry or /compact-at status to check the state.`, "warning");
	});

	pi.on("turn_end", (_event, ctx) => {
		const progress = measureThreshold(ctx);
		if (progress === null || !awaitingResult) return;
		awaitingResult = false;
		futile += 1;
		if (futile >= FUTILE_LIMIT) handleGiveUp(ctx, progress.limit);
	});

	pi.on("agent_settled", (event, ctx) => {
		evaluate(ctx, wasAborted(event));
	});

	pi.registerCommand("compact-at", {
		description: `Early compaction threshold: status, ${DEFAULT_LABEL}, 250k, off, default, or global <value|off|default>`,
		getArgumentCompletions: argumentCompletions,
		handler: async (args, ctx) => {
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
