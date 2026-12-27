import { randomUUID } from "node:crypto";
import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import {
	DEFAULT_THRESHOLD,
	formatThreshold,
	isJsonObject,
	parseThreshold,
	type Threshold,
} from "./core.ts";

export type ReadDefaultResult =
	| { ok: true; named: boolean; threshold: Threshold | null }
	| { ok: false; problem: string };

export type WriteDefaultResult = { ok: true } | { ok: false; error: string };

export function configPath(agentDir: string = getAgentDir()): string {
	return join(agentDir, "pi-compact-at.json");
}

export function isEnoent(error: unknown): boolean {
	return error instanceof Error && "code" in error && error.code === "ENOENT";
}

export function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

function invalidProblem(path: string, detail: string): string {
	return `${path} ${detail}. Edit or delete it: the file takes one key, "default", set to ${formatThreshold(DEFAULT_THRESHOLD)}, 250k, 1.5m, or off.`;
}

/** Read the one-key config file; a missing file or {} yields the built-in default. */
export function readDefault(path: string): ReadDefaultResult {
	let raw: string;
	try {
		raw = readFileSync(path, "utf8");
	} catch (error) {
		if (isEnoent(error)) return { ok: true, named: false, threshold: DEFAULT_THRESHOLD };
		return { ok: false, problem: `cannot read ${path}: ${errorMessage(error)}. Check permissions or delete the file.` };
	}

	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch (error) {
		return { ok: false, problem: invalidProblem(path, `is not valid JSON: ${errorMessage(error)}`) };
	}
	if (!isJsonObject(parsed)) return { ok: false, problem: invalidProblem(path, "must be a JSON object") };

	const unknownKeys = Object.keys(parsed).filter((key) => key !== "default");
	if (unknownKeys.length > 0) {
		return { ok: false, problem: invalidProblem(path, `has unknown keys: ${unknownKeys.join(", ")}`) };
	}
	if (!Object.hasOwn(parsed, "default")) {
		return { ok: true, named: false, threshold: DEFAULT_THRESHOLD };
	}

	const threshold = parseThreshold(parsed.default);
	if (!threshold.ok) {
		return { ok: false, problem: invalidProblem(path, `has an invalid "default": ${threshold.error}`) };
	}
	return { ok: true, named: true, threshold: threshold.threshold };
}

function serializeThreshold(threshold: Threshold | null): string {
	if (threshold === null) return "off";
	if (threshold.kind === "percent") return `${threshold.percent}%`;
	const compact = formatThreshold(threshold);
	const parsed = parseThreshold(compact);
	if (parsed.ok && parsed.threshold?.kind === "tokens" && parsed.threshold.tokens === threshold.tokens) {
		return compact;
	}
	return String(threshold.tokens);
}

/** Write a file atomically at the given mode, cleaning the temp file on failure. */
export function writeFileAtomic(path: string, content: string, mode = 0o600): WriteDefaultResult {
	const temp = `${path}.${process.pid}.${randomUUID()}.tmp`;
	try {
		writeFileSync(temp, content, { encoding: "utf8", mode, flag: "wx" });
		renameSync(temp, path);
		return { ok: true };
	} catch (error) {
		const failure = `cannot write ${path}: ${errorMessage(error)}`;
		try {
			rmSync(temp, { force: true });
		} catch (cleanupError) {
			return { ok: false, error: `${failure}; cleanup failed: ${errorMessage(cleanupError)}` };
		}
		return { ok: false, error: failure };
	}
}

/** Write the config default atomically at mode 0600; refuse to overwrite an invalid file. */
export function writeDefault(path: string, threshold: Threshold | null): WriteDefaultResult {
	const existing = readDefault(path);
	if (!existing.ok) return { ok: false, error: `refusing to overwrite invalid config: ${existing.problem}` };

	const content = `${JSON.stringify({ default: serializeThreshold(threshold) }, null, 2)}\n`;
	return writeFileAtomic(path, content, 0o600);
}
