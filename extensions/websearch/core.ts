import { readFileSync } from "node:fs";

export const EXA_ENDPOINT = "https://api.exa.ai/search";
export const TOOL_NAME = "websearch";
export const STATE_ENTRY = "websearch-state";
export const SEARCH_TYPES = ["auto", "fast", "instant", "deep-lite", "deep", "deep-reasoning"] as const;
export const CATEGORIES = ["company", "people", "publication", "news", "personal site", "financial report"] as const;
export const CONTENT_MODES = ["highlights", "text", "summary", "none"] as const;

export type SearchType = (typeof SEARCH_TYPES)[number];
export type Category = (typeof CATEGORIES)[number];
export type ContentMode = (typeof CONTENT_MODES)[number];

export interface SearchParams {
	query: string;
	type?: SearchType;
	numResults?: number;
	category?: Category;
	includeDomains?: string[];
	excludeDomains?: string[];
	startPublishedDate?: string;
	endPublishedDate?: string;
	moderation?: boolean;
	userLocation?: string;
	contents?: ContentMode;
	maxCharacters?: number;
	maxAgeHours?: number;
}

export interface WebsearchState {
	enabled: boolean;
}

export type ApiKeyResult = { ok: true; apiKey?: string } | { ok: false; problem: string };

const MAX_TEXT_CHARS = 6000;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

function hasCode(error: unknown, code: string): boolean {
	return error instanceof Error && "code" in error && error.code === code;
}

export function readApiKey(settingsPath: string, env: NodeJS.ProcessEnv = process.env): ApiKeyResult {
	const fromEnv = env.EXA_API_KEY;
	if (fromEnv && fromEnv.trim()) return { ok: true, apiKey: fromEnv.trim() };

	let raw: string;
	try {
		raw = readFileSync(settingsPath, "utf-8");
	} catch (error) {
		if (hasCode(error, "ENOENT")) return { ok: true };
		return { ok: false, problem: `cannot read ${settingsPath}: ${errorMessage(error)}` };
	}

	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch (error) {
		return { ok: false, problem: `${settingsPath} is not valid JSON: ${errorMessage(error)}` };
	}
	if (!isRecord(parsed)) {
		return { ok: false, problem: `${settingsPath} is not a JSON object` };
	}

	const exa = parsed.exa;
	if (exa === undefined) return { ok: true };
	if (!isRecord(exa)) {
		return { ok: false, problem: `${settingsPath}: "exa" is not a JSON object` };
	}

	const key = exa.apiKey;
	if (key === undefined) return { ok: true };
	if (typeof key !== "string") {
		return { ok: false, problem: `${settingsPath}: "exa.apiKey" is not a string` };
	}
	if (!key.trim()) return { ok: true };
	return { ok: true, apiKey: key.trim() };
}

function buildContents(params: SearchParams): Record<string, unknown> | null {
	const contents: Record<string, unknown> = {};
	switch (params.contents ?? "highlights") {
		case "highlights":
			contents.highlights = true;
			break;
		case "text":
			contents.text =
				params.maxCharacters !== undefined ? { maxCharacters: params.maxCharacters } : true;
			break;
		case "summary":
			contents.summary = true;
			break;
		case "none":
			break;
	}
	if (Object.keys(contents).length === 0) return null;
	if (typeof params.maxAgeHours === "number") contents.maxAgeHours = params.maxAgeHours;
	return contents;
}

export function buildSearchBody(params: SearchParams): Record<string, unknown> {
	const body: Record<string, unknown> = {
		query: params.query,
		type: params.type ?? "auto",
		numResults: params.numResults ?? 10,
	};
	if (params.category) body.category = params.category;
	if (params.includeDomains?.length) body.includeDomains = params.includeDomains;
	if (params.excludeDomains?.length) body.excludeDomains = params.excludeDomains;
	if (params.startPublishedDate) body.startPublishedDate = params.startPublishedDate;
	if (params.endPublishedDate) body.endPublishedDate = params.endPublishedDate;
	if (params.moderation) body.moderation = true;
	if (params.userLocation) body.userLocation = params.userLocation;

	const contents = buildContents(params);
	if (contents !== null) body.contents = contents;
	return body;
}

function responseError(data: unknown): string | null {
	if (!isRecord(data) || typeof data.error !== "string" || !data.error) return null;
	return data.error;
}

export async function exaSearch(
	params: SearchParams,
	apiKey: string,
	signal?: AbortSignal,
	fetchImpl: typeof fetch = fetch,
): Promise<unknown> {
	const res = await fetchImpl(EXA_ENDPOINT, {
		method: "POST",
		signal,
		headers: {
			"Content-Type": "application/json",
			Authorization: `Bearer ${apiKey}`,
		},
		body: JSON.stringify(buildSearchBody(params)),
	});

	let data: unknown;
	let parseFailed = false;
	try {
		data = await res.json();
	} catch {
		parseFailed = true;
	}

	if (!res.ok) {
		throw new Error(`Exa search failed (${res.status}): ${responseError(data) ?? `HTTP ${res.status}`}`);
	}
	if (parseFailed) {
		throw new Error("Exa search failed: invalid JSON response");
	}
	if (!isRecord(data)) {
		throw new Error("Exa search failed: unexpected response shape");
	}
	const error = responseError(data);
	if (error !== null) {
		throw new Error(`Exa search failed: ${error}`);
	}
	return data;
}

function stringField(record: Record<string, unknown>, key: string): string | undefined {
	const value = record[key];
	return typeof value === "string" ? value : undefined;
}

function highlightLines(value: unknown): string[] {
	if (!Array.isArray(value)) return [];
	const highlights = value.filter((highlight): highlight is string => typeof highlight === "string");
	if (highlights.length === 0) return [];
	return ["Highlights:", ...highlights.map((highlight) => `- ${highlight}`)];
}

function formatResult(value: unknown, index: number): string {
	const result = isRecord(value) ? value : {};
	const title = stringField(result, "title") ?? "(untitled)";
	const url = stringField(result, "url") ?? "";
	const lines = [`### ${index + 1}. ${title}`, `URL: ${url}`];
	const published = stringField(result, "publishedDate");
	if (published) lines.push(`Published: ${published}`);
	const author = stringField(result, "author");
	if (author) lines.push(`Author: ${author}`);
	lines.push(...highlightLines(result.highlights));
	const summary = stringField(result, "summary");
	if (summary) lines.push(`Summary: ${summary}`);
	const text = stringField(result, "text");
	if (text) {
		const shown = text.length > MAX_TEXT_CHARS ? `${text.slice(0, MAX_TEXT_CHARS)}\n…[truncated]` : text;
		lines.push(`Text:\n${shown}`);
	}
	return lines.join("\n");
}

function formatOutput(record: Record<string, unknown>): string | null {
	const output = record.output;
	if (!isRecord(output)) return null;
	return typeof output.content === "string" && output.content ? output.content : null;
}

function formatCost(record: Record<string, unknown>): string | null {
	const cost = record.costDollars;
	if (!isRecord(cost)) return null;
	const total = cost.total;
	if (typeof total !== "number" && typeof total !== "string") return null;
	return `${total}`;
}

export function formatResults(data: unknown): string {
	if (!isRecord(data)) return "No results returned.";

	const results = Array.isArray(data.results) ? data.results : [];
	if (results.length === 0) {
		const output = formatOutput(data);
		if (output !== null) return `No page results, but synthesized output:\n\n${output}`;
		return "No results found.";
	}

	const lines: string[] = [];
	results.forEach((result, index) => {
		lines.push(formatResult(result, index));
		lines.push("");
	});

	const output = formatOutput(data);
	if (output !== null) lines.push(`## Synthesized output\n${output}`);
	const cost = formatCost(data);
	if (cost !== null) lines.push(`\n(cost: $${cost})`);
	return lines.join("\n").trim();
}
