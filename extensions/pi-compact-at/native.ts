import { mkdirSync, readFileSync, rmdirSync, statSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import { errorMessage, isEnoent, writeFileAtomic } from "./config.ts";
import { isJsonObject, thresholdTokens, validWindow, type Threshold } from "./core.ts";

export interface NativeModel {
	provider: string;
	id: string;
	contextWindow: number;
}

export type NativeApplyResult =
	| { ok: true; changed: boolean; reserveTokens: number | null; warnings: string[] }
	| { ok: false; error: string };

export type NativeReserveResult =
	| { ok: true; reserveTokens: number | null }
	| { ok: false; error: string };

interface NativeModelState {
	previous: number | null;
	applied: number;
}

interface NativeState {
	models: Record<string, NativeModelState>;
}

interface RestoreOutcome {
	settingsChanged: boolean;
	stateChanged: boolean;
	warnings: string[];
}

export function nativeSettingsPath(agentDir: string = getAgentDir()): string {
	return join(agentDir, "settings.json");
}

export function nativeStatePath(agentDir: string = getAgentDir()): string {
	return join(agentDir, "pi-compact-at-native.json");
}

function modelKey(model: NativeModel): string | null {
	if (typeof model.provider !== "string" || model.provider === "") return null;
	if (typeof model.id !== "string" || model.id === "") return null;
	return `${model.provider}/${model.id}`;
}

function isNonNegativeSafeInteger(value: unknown): value is number {
	return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

/** Pi's shouldCompact checks context > window - reserve, so reserve = window - limit + 1 fires at >= limit. */
export function reserveTokensFor(threshold: Threshold | null, contextWindow: number): number | null {
	if (threshold === null || !validWindow(contextWindow)) return null;
	const limit = thresholdTokens(threshold, contextWindow);
	if (limit === null || !Number.isSafeInteger(limit)) return null;
	const reserve = Math.max(0, contextWindow - limit + 1);
	return Number.isSafeInteger(reserve) ? reserve : null;
}

function readJsonFile(path: string): { ok: true; raw: string | null; value: Record<string, unknown> } | { ok: false; error: string } {
	let raw: string;
	try {
		raw = readFileSync(path, "utf8");
	} catch (error) {
		if (isEnoent(error)) return { ok: true, raw: null, value: {} };
		return { ok: false, error: `cannot read ${path}: ${errorMessage(error)}` };
	}
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch (error) {
		return { ok: false, error: `${path} is not valid JSON: ${errorMessage(error)}` };
	}
	if (!isJsonObject(parsed)) return { ok: false, error: `${path} must be a JSON object` };
	return { ok: true, raw, value: parsed };
}

function parseState(
	value: Record<string, unknown>,
	fileExists: boolean,
): { ok: true; state: NativeState } | { ok: false; error: string } {
	if (!Object.hasOwn(value, "models")) {
		if (fileExists) return { ok: false, error: "must have a models object" };
		return { ok: true, state: { models: {} } };
	}
	if (!isJsonObject(value.models)) return { ok: false, error: "models must be an object" };
	const models: Record<string, NativeModelState> = {};
	for (const [key, entry] of Object.entries(value.models)) {
		if (!isJsonObject(entry)) return { ok: false, error: `models.${key} must be an object` };
		const previous = entry.previous;
		if (previous !== null && !isNonNegativeSafeInteger(previous)) {
			return { ok: false, error: `models.${key}.previous must be null or a non-negative integer` };
		}
		if (!isNonNegativeSafeInteger(entry.applied)) {
			return { ok: false, error: `models.${key}.applied must be a non-negative integer` };
		}
		models[key] = { previous, applied: entry.applied };
	}
	return { ok: true, state: { models } };
}

function validateSettings(settings: Record<string, unknown>): string | null {
	if (!Object.hasOwn(settings, "compaction")) return null;
	if (!isJsonObject(settings.compaction)) return "compaction must be an object";
	const compaction = settings.compaction;
	if (!Object.hasOwn(compaction, "modelOverrides")) return null;
	if (!isJsonObject(compaction.modelOverrides)) return "compaction.modelOverrides must be an object";
	for (const [key, override] of Object.entries(compaction.modelOverrides)) {
		if (!isJsonObject(override)) return `compaction.modelOverrides.${key} must be an object`;
		if (Object.hasOwn(override, "reserveTokens") && !isNonNegativeSafeInteger(override.reserveTokens)) {
			return `compaction.modelOverrides.${key}.reserveTokens must be a non-negative integer`;
		}
	}
	return null;
}

function getOverrides(settings: Record<string, unknown>): Record<string, unknown> | null {
	const compaction = settings.compaction;
	if (!isJsonObject(compaction)) return null;
	const overrides = compaction.modelOverrides;
	return isJsonObject(overrides) ? overrides : null;
}

function ensureOverride(settings: Record<string, unknown>, key: string): Record<string, unknown> {
	let compaction: Record<string, unknown>;
	if (isJsonObject(settings.compaction)) {
		compaction = settings.compaction;
	} else {
		compaction = {};
		settings.compaction = compaction;
	}
	let overrides: Record<string, unknown>;
	if (isJsonObject(compaction.modelOverrides)) {
		overrides = compaction.modelOverrides;
	} else {
		overrides = {};
		compaction.modelOverrides = overrides;
	}
	let override: Record<string, unknown>;
	if (isJsonObject(overrides[key])) {
		override = overrides[key];
	} else {
		override = {};
		overrides[key] = override;
	}
	return override;
}

function cleanupOverride(settings: Record<string, unknown>, key: string): boolean {
	const compaction = settings.compaction;
	if (!isJsonObject(compaction)) return false;
	const overrides = compaction.modelOverrides;
	if (!isJsonObject(overrides)) return false;
	const override = overrides[key];
	if (isJsonObject(override) && Object.keys(override).length === 0) {
		delete overrides[key];
	}
	if (Object.keys(overrides).length === 0) delete compaction.modelOverrides;
	if (Object.keys(compaction).length === 0) delete settings.compaction;
	return true;
}

function restoreKey(settings: Record<string, unknown>, state: NativeState, key: string): RestoreOutcome {
	const entry = state.models[key];
	if (entry === undefined) {
		return {
			settingsChanged: false,
			stateChanged: false,
			warnings: [`left ${key} unchanged because pi-compact-at has no recorded previous value for it`],
		};
	}
	const overrides = getOverrides(settings);
	const override = overrides?.[key];
	const existing = isJsonObject(override) && Object.hasOwn(override, "reserveTokens") ? override.reserveTokens : undefined;
	if (existing !== entry.applied) {
		delete state.models[key];
		return {
			settingsChanged: false,
			stateChanged: true,
			warnings: [`left ${key} reserveTokens unchanged because it no longer matches the applied value; reconcile or remove it in settings.json`],
		};
	}
	const target = override as Record<string, unknown>;
	if (entry.previous === null) {
		delete target.reserveTokens;
	} else {
		target.reserveTokens = entry.previous;
	}
	delete state.models[key];
	cleanupOverride(settings, key);
	return { settingsChanged: true, stateChanged: true, warnings: [] };
}

function fileMode(path: string): number {
	try {
		return statSync(path).mode & 0o777;
	} catch (error) {
		if (isEnoent(error)) return 0o600;
		throw error;
	}
}

function commit(
	settingsPath: string,
	statePath: string,
	settings: Record<string, unknown>,
	state: NativeState,
	settingsChanged: boolean,
	stateChanged: boolean,
	oldStateRaw: string | null,
): { ok: true; changed: boolean } | { ok: false; error: string } {
	if (!settingsChanged && !stateChanged) return { ok: true, changed: false };
	try {
		mkdirSync(dirname(settingsPath), { recursive: true });
	} catch (error) {
		return { ok: false, error: `cannot create ${dirname(settingsPath)}: ${errorMessage(error)}` };
	}
	if (stateChanged) {
		const written = writeFileAtomic(statePath, `${JSON.stringify(state, null, 2)}\n`, 0o600);
		if (!written.ok) return written;
	}
	if (settingsChanged) {
		let mode: number;
		try {
			mode = fileMode(settingsPath);
		} catch (error) {
			const rollback = rollbackState(statePath, oldStateRaw);
			const message = `cannot inspect ${settingsPath}: ${errorMessage(error)}`;
			return { ok: false, error: rollback === null ? message : `${message}; rollback failed: ${rollback}` };
		}
		const written = writeFileAtomic(settingsPath, `${JSON.stringify(settings, null, 2)}\n`, mode);
		if (!written.ok) {
			const rollback = rollbackState(statePath, oldStateRaw);
			return { ok: false, error: rollback === null ? written.error : `${written.error}; rollback failed: ${rollback}` };
		}
	}
	return { ok: true, changed: settingsChanged };
}

function rollbackState(statePath: string, oldStateRaw: string | null): string | null {
	if (oldStateRaw === null) {
		try {
			unlinkSync(statePath);
			return null;
		} catch (error) {
			if (isEnoent(error)) return null;
			return errorMessage(error);
		}
	}
	const restored = writeFileAtomic(statePath, oldStateRaw, 0o600);
	return restored.ok ? null : restored.error;
}

function sleepSync(ms: number): void {
	Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

const LOCK_STALE_MS = 10_000;

interface LockHandle {
	dir: string;
	dev: number;
	ino: number;
}

function acquireLock(settingsPath: string): { ok: true; lock: LockHandle } | { ok: false; error: string } {
	const dir = `${settingsPath}.lock`;
	try {
		mkdirSync(dirname(settingsPath), { recursive: true });
	} catch (error) {
		return { ok: false, error: `cannot lock ${settingsPath}: ${errorMessage(error)}` };
	}
	for (let attempt = 1; attempt <= 10; attempt += 1) {
		try {
			mkdirSync(dir);
			try {
				const stats = statSync(dir);
				return { ok: true, lock: { dir, dev: stats.dev, ino: stats.ino } };
			} catch (error) {
				try {
					rmdirSync(dir);
				} catch {
					// Keep the original stat error.
				}
				return { ok: false, error: `cannot inspect lock ${dir}: ${errorMessage(error)}` };
			}
		} catch (error) {
			const code = error instanceof Error && "code" in error ? String(error.code) : undefined;
			if (code !== "EEXIST") {
				return { ok: false, error: `cannot lock ${settingsPath}: ${errorMessage(error)}` };
			}
			if (attempt === 10) {
				return { ok: false, error: `cannot lock ${settingsPath}: ${errorMessage(error)}` };
			}
			let stale = false;
			try {
				const stats = statSync(dir);
				stale = stats.mtimeMs < Date.now() - LOCK_STALE_MS;
			} catch (statError) {
				if (isEnoent(statError)) continue;
				return { ok: false, error: `cannot lock ${settingsPath}: ${errorMessage(statError)}` };
			}
			if (stale) {
				try {
					rmdirSync(dir);
				} catch (removeError) {
					if (!isEnoent(removeError)) {
						return { ok: false, error: `cannot remove stale lock ${dir}: ${errorMessage(removeError)}` };
					}
				}
				continue;
			}
			sleepSync(20);
		}
	}
	return { ok: false, error: `cannot lock ${settingsPath}: lock retries exhausted` };
}

function releaseLock(lock: LockHandle): string | null {
	try {
		const stats = statSync(lock.dir);
		if (stats.dev !== lock.dev || stats.ino !== lock.ino) {
			return `left ${lock.dir} in place because another owner replaced it`;
		}
		rmdirSync(lock.dir);
		return null;
	} catch (error) {
		if (isEnoent(error)) return `lock ${lock.dir} disappeared before release`;
		return errorMessage(error);
	}
}
function applyLocked(
	settingsPath: string,
	statePath: string,
	key: string | null,
	model: NativeModel | null,
	threshold: Threshold | null,
): NativeApplyResult {
	const settingsRead = readJsonFile(settingsPath);
	if (!settingsRead.ok) return settingsRead;
	const stateRead = readJsonFile(statePath);
	if (!stateRead.ok) return stateRead;
	const shapeIssue = validateSettings(settingsRead.value);
	if (shapeIssue !== null) return { ok: false, error: `${settingsPath} ${shapeIssue}` };
	const parsedState = parseState(stateRead.value, stateRead.raw !== null);
	if (!parsedState.ok) return { ok: false, error: `${statePath} ${parsedState.error}` };
	const settings = settingsRead.value;
	const state = parsedState.state;

	if (threshold === null) {
		let settingsChanged = false;
		let stateChanged = false;
		const warnings: string[] = [];
		const owned = new Set(Object.keys(state.models));
		for (const other of owned) {
			const outcome = restoreKey(settings, state, other);
			settingsChanged = settingsChanged || outcome.settingsChanged;
			stateChanged = stateChanged || outcome.stateChanged;
			warnings.push(...outcome.warnings);
		}
		const remaining = getOverrides(settings);
		if (remaining !== null) {
			for (const [other, override] of Object.entries(remaining)) {
				if (owned.has(other) || !isJsonObject(override) || !Object.hasOwn(override, "reserveTokens")) continue;
				warnings.push(
					`left ${other} reserveTokens unchanged because pi-compact-at has no recorded previous value for it; remove it from settings.json if it is not yours`,
				);
			}
		}
		const committed = commit(settingsPath, statePath, settings, state, settingsChanged, stateChanged, stateRead.raw);
		if (!committed.ok) return committed;
		return { ok: true, changed: committed.changed, reserveTokens: null, warnings };
	}

	if (key === null || model === null) return { ok: false, error: "active model is missing" };
	const reserve = reserveTokensFor(threshold, model.contextWindow);
	if (reserve === null) {
		const error = `cannot set threshold for ${key}: invalid context window ${String(model.contextWindow)}`;
		const outcome = restoreKey(settings, state, key);
		const committed = commit(settingsPath, statePath, settings, state, outcome.settingsChanged, outcome.stateChanged, stateRead.raw);
		if (!committed.ok) return committed;
		return { ok: false, error };
	}

	const overrides = getOverrides(settings);
	const override = overrides?.[key];
	const existing = isJsonObject(override) && Object.hasOwn(override, "reserveTokens") ? override.reserveTokens : undefined;
	const current = isNonNegativeSafeInteger(existing) ? existing : null;
	const entry = state.models[key];
	const warnings: string[] = [];
	if (entry !== undefined && current !== entry.applied && current !== reserve) {
		warnings.push(
			`settings had external reserveTokens ${current ?? "none"} for ${key}; wrote ${reserve} and saved the external value as previous for off`,
		);
	}
	let previous: number | null;
	if (entry !== undefined && current === entry.applied) {
		previous = entry.previous;
	} else {
		previous = current;
	}
	const settingsChanged = current !== reserve || !isJsonObject(override) || !Object.hasOwn(override, "reserveTokens");
	if (settingsChanged) {
		const target = ensureOverride(settings, key);
		target.reserveTokens = reserve;
	}
	const stateChanged = entry === undefined || entry.previous !== previous || entry.applied !== reserve;
	if (stateChanged) state.models[key] = { previous, applied: reserve };
	const committed = commit(settingsPath, statePath, settings, state, settingsChanged, stateChanged, stateRead.raw);
	if (!committed.ok) return committed;
	return { ok: true, changed: committed.changed, reserveTokens: reserve, warnings };
}

function runLocked(
	work: (settingsPath: string, statePath: string) => NativeApplyResult,
): NativeApplyResult {
	const settingsPath = nativeSettingsPath();
	const statePath = nativeStatePath();
	const lock = acquireLock(settingsPath);
	if (!lock.ok) return lock;
	let result: NativeApplyResult;
	try {
		result = work(settingsPath, statePath);
	} catch (error) {
		result = { ok: false, error: `native threshold update failed: ${errorMessage(error)}` };
	}
	const releaseError = releaseLock(lock.lock);
	if (releaseError !== null && result.ok) result.warnings.push(`lock cleanup failed: ${releaseError}`);
	return result;
}

export function applyNativeThreshold(model: NativeModel, threshold: Threshold | null): NativeApplyResult {
	const key = modelKey(model);
	if (key === null) return { ok: false, error: "active model is missing a provider or id" };
	return runLocked((settingsPath, statePath) => applyLocked(settingsPath, statePath, key, model, threshold));
}

export function restoreNativeThreshold(): NativeApplyResult {
	return runLocked((settingsPath, statePath) => applyLocked(settingsPath, statePath, null, null, null));
}

export function readNativeReserve(model: NativeModel): NativeReserveResult {
	const key = modelKey(model);
	if (key === null) return { ok: false, error: "active model is missing a provider or id" };
	const path = nativeSettingsPath();
	const read = readJsonFile(path);
	if (!read.ok) return read;
	const shapeIssue = validateSettings(read.value);
	if (shapeIssue !== null) return { ok: false, error: `${path} ${shapeIssue}` };
	const override = getOverrides(read.value)?.[key];
	if (!isJsonObject(override) || !Object.hasOwn(override, "reserveTokens")) return { ok: true, reserveTokens: null };
	const reserve = override.reserveTokens;
	return isNonNegativeSafeInteger(reserve) ? { ok: true, reserveTokens: reserve } : { ok: false, error: `${path} reserveTokens is invalid` };
}
