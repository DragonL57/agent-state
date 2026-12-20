import { join } from "node:path";
import { defineTool, getAgentDir, type ExtensionAPI, type ExtensionContext } from "@earendil-works/pi-coding-agent";
import {
	CATEGORIES,
	CONTENT_MODES,
	SEARCH_TYPES,
	STATE_ENTRY,
	TOOL_NAME,
	exaSearch,
	formatResults,
	readApiKey,
	type WebsearchState,
} from "./core.ts";

function literalOptions<T extends string>(values: readonly T[]) {
	return values.map((value) => ({ type: "string" as const, const: value }));
}

const parameters = {
	type: "object" as const,
	required: ["query"] as const,
	properties: {
		query: { type: "string" as const, description: "Natural language search query. Supports long, semantically rich descriptions." },
		type: {
			anyOf: literalOptions(SEARCH_TYPES),
			description: "Search method. Default: auto.",
		},
		numResults: { type: "integer" as const, minimum: 1, maximum: 100, description: "Number of results (default 10)." },
		category: {
			anyOf: literalOptions(CATEGORIES),
			description: "Focus on a specific content category.",
		},
		includeDomains: {
			type: "array" as const,
			items: { type: "string" as const },
			description: "Only return results from these domains (e.g. reuters.com, *.substack.com).",
		},
		excludeDomains: {
			type: "array" as const,
			items: { type: "string" as const },
			description: "Exclude results from these domains. Not supported with category 'company'/'people'.",
		},
		startPublishedDate: {
			type: "string" as const,
			description: "ISO 8601 date (e.g. 2025-01-01). Only return links published after this date.",
		},
		endPublishedDate: {
			type: "string" as const,
			description: "ISO 8601 date. Only return links published before this date.",
		},
		moderation: { type: "boolean" as const, description: "Filter unsafe content from results." },
		userLocation: {
			type: "string" as const,
			description: "Two-letter ISO country code (e.g. 'US') to localize results.",
		},
		contents: {
			anyOf: literalOptions(CONTENT_MODES),
			description: "Content mode: 'highlights' (default, excerpts), 'text' (full page, use maxCharacters), 'summary' (LLM summary), 'none' (URLs only).",
		},
		maxCharacters: {
			type: "integer" as const,
			description: "Character cap for full page text (used with contents='text').",
		},
		maxAgeHours: {
			type: "integer" as const,
			description: "Max age of cached content in hours. 0 forces live crawling (fresher, slower). -1 never live-crawls.",
		},
	},
};

const websearchTool = defineTool({
	name: TOOL_NAME,
	label: "Web Search (Exa)",
	description:
		"Search the web using the Exa search engine. Returns ranked results with titles, URLs, and content. " +
		"Supports semantic natural-language queries, domain filters, date ranges, categories (news, company, people, publication, …), " +
		"and content modes. Default content mode is 'highlights' (compact excerpts, recommended for agents). " +
		"Use contents='text' with maxCharacters for full-page reading, contents='summary' for LLM summaries, " +
		"and maxAgeHours=0 to force fresh (live-crawled) content for time-sensitive queries. " +
		"Search types: 'auto' (default, balanced), 'fast'/'instant' (low latency), 'deep-lite'/'deep'/'deep-reasoning' (multi-step synthesis, slower).",
	parameters,
	async execute(_toolCallId, params, signal, _onUpdate, _ctx) {
		const key = readApiKey(join(getAgentDir(), "settings.json"), process.env);
		if (!key.ok) {
			return {
				content: [{ type: "text", text: `Cannot read the Exa API key: ${key.problem}` }],
				details: {},
			};
		}
		if (!key.apiKey) {
			return {
				content: [{
					type: "text",
					text: "No Exa API key configured. Set the EXA_API_KEY environment variable or add `\"exa\": {\"apiKey\": \"...\"}` to settings.json (get one at https://dashboard.exa.ai/api-keys).",
				}],
				details: {},
			};
		}

		try {
			const data = await exaSearch(params, key.apiKey, signal);
			return {
				content: [{ type: "text", text: formatResults(data) }],
				details: {},
			};
		} catch (err) {
			return {
				content: [{
					type: "text",
					text: `Web search failed: ${err instanceof Error ? err.message : String(err)}`,
				}],
				details: {},
			};
		}
	},
});

function isWebsearchState(value: unknown): value is WebsearchState {
	return typeof value === "object" && value !== null && "enabled" in value && typeof value.enabled === "boolean";
}

export default function websearchExtension(pi: ExtensionAPI): void {
	const isActive = (): boolean => pi.getActiveTools().includes(TOOL_NAME);

	// Footer indicator, so a tool that is off is visible without running /websearch.
	const showIndicator = (ctx: ExtensionContext, enabled: boolean): void => {
		ctx.ui.setStatus(TOOL_NAME, enabled ? undefined : ctx.ui.theme.fg("warning", "websearch off"));
	};

	const apply = (ctx: ExtensionContext, enabled: boolean): void => {
		const active = pi.getActiveTools();
		const next = enabled
			? active.includes(TOOL_NAME)
				? active
				: [...active, TOOL_NAME]
			: active.filter((name) => name !== TOOL_NAME);
		pi.setActiveTools(next);
		showIndicator(ctx, enabled);
	};

	// Only an explicit command records the choice. Restoring it must not append
	// another entry, or every session start grows the file.
	const record = (ctx: ExtensionContext, enabled: boolean): void => {
		apply(ctx, enabled);
		pi.appendEntry<WebsearchState>(STATE_ENTRY, { enabled });
	};

	// Replay the last saved choice of the current branch, if any.
	const restore = (ctx: ExtensionContext): void => {
		let saved: boolean | undefined;
		for (const entry of ctx.sessionManager.getBranch()) {
			if (entry.type === "custom" && entry.customType === STATE_ENTRY) {
				const data = entry.data;
				if (isWebsearchState(data)) saved = data.enabled;
			}
		}
		if (saved === undefined) {
			showIndicator(ctx, isActive());
			return;
		}
		apply(ctx, saved);
	};

	pi.registerTool(websearchTool);

	pi.registerCommand("websearch", {
		description: "Turn the Exa websearch tool off or on again for this session",
		getArgumentCompletions: (prefix: string) => {
			const matches = ["on", "off", "status"].filter((value) => value.startsWith(prefix));
			return matches.length > 0 ? matches.map((value) => ({ value, label: value })) : null;
		},
		handler: async (args, ctx) => {
			const action = args.trim().toLowerCase();
			if (action === "" || action === "status") {
				ctx.ui.notify(`websearch tool is ${isActive() ? "on" : "off"}`, "info");
				return;
			}
			if (action !== "on" && action !== "off") {
				ctx.ui.notify(`Usage: /websearch on | off | status (got "${action}")`, "warning");
				return;
			}
			const enabled = action === "on";
			record(ctx, enabled);
			ctx.ui.notify(`websearch tool ${enabled ? "enabled" : "disabled"}`, "info");
		},
	});

	// Extensions load again on reload and on session switch, so the saved choice
	// has to be applied to the tool list each time.
	pi.on("session_start", async (_event, ctx) => {
		restore(ctx);
	});
	pi.on("session_tree", async (_event, ctx) => {
		restore(ctx);
	});
}
