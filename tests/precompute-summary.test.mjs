import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createDefaultSummarizer } from "../extensions/pi-compact-at/precompute-summary.ts";

const SESSION_MODEL = {
	provider: "session-provider",
	id: "session-model",
	api: "openai-completions",
	baseUrl: "https://session.example/v1",
	contextWindow: 200_000,
};
const CONFIGURED_MODEL = {
	provider: "cfg",
	id: "compact-model",
	api: "openai-completions",
	baseUrl: "https://configured.example/v1",
	contextWindow: 200_000,
};
const ANTHROPIC_MODEL = { provider: "anthropic", id: "claude", api: "anthropic-messages", contextWindow: 200_000 };
const RESPONSES_MODEL = { provider: "openai", id: "gpt", api: "openai-responses", contextWindow: 200_000 };
const CODEX_MODEL = { provider: "openai-codex", id: "codex", api: "openai-codex-responses", contextWindow: 200_000 };

const PLAN = {
	preparation: {
		firstKeptEntryId: "entry-2",
		messagesToSummarize: [],
		turnPrefixMessages: [],
		isSplitTurn: false,
		tokensBefore: 1000,
		settings: { enabled: true, reserveTokens: 0, keepRecentTokens: 100 },
		fileOps: { read: new Set(), written: new Set(), edited: new Set() },
	},
	compactionId: null,
	summarizedIds: [],
	firstKeptEntryId: "entry-2",
	keptTokens: 50,
	tokensBefore: 1000,
};

function compactResult(summary = "summary text") {
	return {
		summary,
		firstKeptEntryId: "entry-2",
		tokensBefore: 1000,
		usage: {
			input: 10,
			output: 5,
			cacheRead: 0,
			cacheWrite: 0,
			totalTokens: 15,
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
		},
	};
}

function tempConfig(t, content) {
	const dir = mkdtempSync(join(tmpdir(), "task61-summary-"));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	const path = join(dir, "config.json");
	if (content !== undefined) writeFileSync(path, typeof content === "string" ? content : JSON.stringify(content));
	return { dir, path };
}

function makeCtx(options = {}) {
	const calls = { find: [], auth: [] };
	const models = options.models ?? [];
	const auth = options.auth ?? { ok: true, apiKey: "session-api-key", headers: {}, env: {} };
	const ctx = {
		model: options.model,
		thinkingLevel: options.thinkingLevel,
		modelRegistry: {
			find(provider, modelId) {
				calls.find.push([provider, modelId]);
				return models.find((model) => model.provider === provider && model.id === modelId);
			},
			async getApiKeyAndHeaders(model) {
				calls.auth.push(model);
				return typeof auth === "function" ? auth(model) : auth;
			},
		},
		sessionManager:
			options.sessionManager !== undefined ? options.sessionManager : { getSessionId: () => "session-id-1" },
	};
	return { ctx, calls };
}

function compactRecorder(resultOrFn) {
	const calls = [];
	const compactFn = async (...args) => {
		calls.push(args);
		return typeof resultOrFn === "function" ? resultOrFn(...args) : resultOrFn;
	};
	return { compactFn, calls };
}

async function rejection(promise) {
	try {
		await promise;
	} catch (error) {
		return error;
	}
	assert.fail("expected summarize to reject");
}

test("native provider routes are skipped by availability", (t) => {
	const { path } = tempConfig(t);
	const summarizer = createDefaultSummarizer({
		getCtx: () => undefined,
		configPath: path,
	});
	const availability = summarizer.availability({ model: { provider: "anthropic", id: "m", api: "anthropic-messages", contextWindow: 200_000 } });
	assert.equal(availability.ok, false);
	if (!availability.ok) assert.equal(availability.reason, "native-provider");
});

test("missing config yields owner defaults for availability", (t) => {
	const { path } = tempConfig(t);
	const summarizer = createDefaultSummarizer({ getCtx: () => undefined, configPath: path });
	assert.deepEqual(summarizer.availability({ model: ANTHROPIC_MODEL }), {
		ok: false,
		reason: "native-provider",
		detail: "better-compaction handles this provider natively",
	});
	assert.deepEqual(summarizer.availability({ model: RESPONSES_MODEL }), {
		ok: false,
		reason: "native-provider",
		detail: "better-compaction handles this provider natively",
	});
	assert.deepEqual(summarizer.availability({ model: CODEX_MODEL }), {
		ok: false,
		reason: "native-provider",
		detail: "better-compaction handles this provider natively",
	});
	assert.deepEqual(summarizer.availability({ model: SESSION_MODEL }), { ok: true });
	assert.deepEqual(summarizer.availability(undefined), { ok: true });
	assert.deepEqual(summarizer.availability({ model: undefined }), { ok: true });
});

test("malformed or unreadable config yields owner defaults", (t) => {
	const { dir, path } = tempConfig(t, "{not json");
	const summarizer = createDefaultSummarizer({ getCtx: () => undefined, configPath: path });
	assert.equal(summarizer.availability({ model: ANTHROPIC_MODEL }).ok, false);

	writeFileSync(path, "[1, 2]");
	assert.equal(summarizer.availability({ model: RESPONSES_MODEL }).ok, false);

	const directoryPath = join(dir, "as-directory");
	mkdirSync(directoryPath);
	const unreadable = createDefaultSummarizer({ getCtx: () => undefined, configPath: directoryPath });
	assert.equal(unreadable.availability({ model: ANTHROPIC_MODEL }).ok, false);
	assert.deepEqual(unreadable.availability({ model: SESSION_MODEL }), { ok: true });
});

test("config is read fresh on each call", (t) => {
	const { path } = tempConfig(t, { enabled: true });
	const summarizer = createDefaultSummarizer({ getCtx: () => undefined, configPath: path });
	assert.equal(summarizer.availability({ model: RESPONSES_MODEL }).ok, false);

	writeFileSync(path, JSON.stringify({ enabled: false }));
	assert.equal(summarizer.availability({ model: RESPONSES_MODEL }).ok, true);
});

test("default config path reads config from PI_CODING_AGENT_DIR", async (t) => {
	const agentDir = mkdtempSync(join(tmpdir(), "task61-agent-dir-"));
	const priorAgentDir = process.env.PI_CODING_AGENT_DIR;
	process.env.PI_CODING_AGENT_DIR = agentDir;
	t.after(() => {
		if (priorAgentDir === undefined) delete process.env.PI_CODING_AGENT_DIR;
		else process.env.PI_CODING_AGENT_DIR = priorAgentDir;
		rmSync(agentDir, { recursive: true, force: true });
	});
	const configDir = join(agentDir, "extensions", "pi-better-compaction");
	mkdirSync(configDir, { recursive: true });
	writeFileSync(
		join(configDir, "config.json"),
		JSON.stringify({
			enabled: true,
			responsesCompactApis: [],
			compactionModel: "cfg/compact-model",
			compactionThinkingLevel: "high",
		}),
	);

	const { ctx, calls: registryCalls } = makeCtx({
		model: SESSION_MODEL,
		thinkingLevel: "low",
		models: [SESSION_MODEL, CONFIGURED_MODEL],
		auth: { ok: true, apiKey: "key", headers: {}, env: {} },
	});
	const { compactFn, calls } = compactRecorder(compactResult());
	const summarizer = createDefaultSummarizer({ getCtx: () => ctx, compactFn });

	assert.deepEqual(summarizer.availability({ model: RESPONSES_MODEL }), { ok: true });
	assert.equal(summarizer.availability({ model: ANTHROPIC_MODEL }).ok, false);
	await summarizer.summarize(PLAN, new AbortController().signal);
	assert.deepEqual(registryCalls.find, [["cfg", "compact-model"]]);
	assert.strictEqual(calls[0][1], CONFIGURED_MODEL);
	assert.equal(calls[0][6], "high");
});

test("enabled false turns off native-provider skip and configured model preference", async (t) => {
	const { path } = tempConfig(t, {
		enabled: false,
		compactionModel: "cfg/compact-model",
		compactionThinkingLevel: "high",
	});
	const { ctx, calls } = makeCtx({
		model: SESSION_MODEL,
		thinkingLevel: "low",
		models: [SESSION_MODEL, CONFIGURED_MODEL],
		auth: { ok: true, apiKey: "key", headers: {}, env: {} },
	});
	const { compactFn, calls: compactCalls } = compactRecorder(compactResult());
	const summarizer = createDefaultSummarizer({ getCtx: () => ctx, configPath: path, compactFn });
	assert.deepEqual(summarizer.availability({ model: ANTHROPIC_MODEL }), { ok: true });
	assert.deepEqual(summarizer.availability({ model: RESPONSES_MODEL }), { ok: true });
	await summarizer.summarize(PLAN, new AbortController().signal);
	assert.equal(calls.find.length, 0);
	assert.strictEqual(compactCalls[0][1], SESSION_MODEL);
	assert.equal(compactCalls[0][6], "low");
});

test("compactionModel null, invalid, unknown, and same as session fall back to session model", async (t) => {
	const variants = [
		["null", { compactionModel: null }],
		["empty", { compactionModel: "  " }],
		["invalid", { compactionModel: "no-slash", compactionThinkingLevel: "high" }],
		["non-string", { compactionModel: 42 }],
		["unknown", { compactionModel: "cfg/missing-model", compactionThinkingLevel: "high" }],
		["same", { compactionModel: "session-provider/session-model", compactionThinkingLevel: "high" }],
	];
	for (const [name, config] of variants) {
		await t.test(name, async (t2) => {
			const { path } = tempConfig(t2, config);
			const { ctx } = makeCtx({
				model: SESSION_MODEL,
				thinkingLevel: "low",
				models: [SESSION_MODEL, CONFIGURED_MODEL],
				auth: { ok: true, apiKey: "key", headers: {}, env: {} },
			});
			const { compactFn, calls } = compactRecorder(compactResult());
			const summarizer = createDefaultSummarizer({ getCtx: () => ctx, configPath: path, compactFn });
			await summarizer.summarize(PLAN, new AbortController().signal);
			assert.strictEqual(calls[0][1], SESSION_MODEL);
			assert.equal(calls[0][6], "low");
		});
	}
});

test("configured model matching requires both provider and id to equal the session model", async (t) => {
	const sameProviderOtherId = {
		provider: "session-provider",
		id: "other-model",
		api: "openai-completions",
		baseUrl: "https://configured.example/v1",
		contextWindow: 200_000,
	};
	const otherProviderSameId = {
		provider: "other-provider",
		id: "session-model",
		api: "openai-completions",
		baseUrl: "https://configured.example/v1",
		contextWindow: 200_000,
	};
	const sameFieldsDistinctObject = { ...SESSION_MODEL };
	const cases = [
		{
			name: "same provider different id uses configured model and thinking",
			model: sameProviderOtherId,
			spec: "session-provider/other-model",
			expectedModel: sameProviderOtherId,
			expectedThinking: "high",
		},
		{
			name: "different provider same id uses configured model and thinking",
			model: otherProviderSameId,
			spec: "other-provider/session-model",
			expectedModel: otherProviderSameId,
			expectedThinking: "high",
		},
		{
			name: "same provider and id in a distinct object falls back to session model and thinking",
			model: sameFieldsDistinctObject,
			spec: "session-provider/session-model",
			expectedModel: SESSION_MODEL,
			expectedThinking: "low",
		},
	];
	for (const entry of cases) {
		await t.test(entry.name, async (t2) => {
			const { path } = tempConfig(t2, { compactionModel: entry.spec, compactionThinkingLevel: "high" });
			const { ctx, calls: registryCalls } = makeCtx({
				model: SESSION_MODEL,
				thinkingLevel: "low",
				models: [SESSION_MODEL, entry.model],
				auth: { ok: true, apiKey: "key", headers: {}, env: {} },
			});
			const { compactFn, calls } = compactRecorder(compactResult());
			const summarizer = createDefaultSummarizer({ getCtx: () => ctx, configPath: path, compactFn });
			await summarizer.summarize(PLAN, new AbortController().signal);
			assert.deepEqual(registryCalls.find, [entry.spec.split("/")]);
			assert.strictEqual(calls[0][1], entry.expectedModel);
			assert.equal(calls[0][6], entry.expectedThinking);
		});
	}
});

test("configured different model uses configured thinking and passes auth, headers, env, signal, and session", async (t) => {
	const modelWithSlash = {
		provider: "cfg",
		id: "models/compact-model",
		api: "openai-completions",
		baseUrl: "https://configured.example/v1",
		contextWindow: 200_000,
	};
	const { path } = tempConfig(t, {
		compactionModel: "  cfg/models/compact-model  ",
		compactionThinkingLevel: "high",
	});
	const controller = new AbortController();
	const { ctx, calls: authCalls } = makeCtx({
		model: SESSION_MODEL,
		thinkingLevel: "low",
		models: [SESSION_MODEL, modelWithSlash],
		auth: {
			ok: true,
			apiKey: "sk-test-key",
			headers: { "X-Keep": "keep-value", "X-Remove": null },
			baseUrl: "https://override.example/v1",
			env: { EXTRA_ENV: "yes" },
		},
		sessionManager: { getSessionId: () => "session-42" },
	});
	const expected = compactResult("custom summary");
	const { compactFn, calls } = compactRecorder(expected);
	const summarizer = createDefaultSummarizer({ getCtx: () => ctx, configPath: path, compactFn });
	const returned = await summarizer.summarize(PLAN, controller.signal);

	assert.deepEqual(authCalls.find, [["cfg", "models/compact-model"]]);
	assert.strictEqual(authCalls.auth[0], modelWithSlash);
	assert.strictEqual(returned, expected);
	assert.deepEqual(returned.usage, expected.usage);

	const [preparation, requestModel, apiKey, headers, customInstructions, signal, thinking, streamFn, env, retry, callbacks, sessionId] =
		calls[0];
	assert.strictEqual(preparation, PLAN.preparation);
	assert.notStrictEqual(requestModel, modelWithSlash);
	assert.equal(requestModel.provider, "cfg");
	assert.equal(requestModel.id, "models/compact-model");
	assert.equal(requestModel.baseUrl, "https://override.example/v1");
	assert.equal(modelWithSlash.baseUrl, "https://configured.example/v1");
	assert.equal(apiKey, "sk-test-key");
	assert.deepEqual(headers, { "X-Keep": "keep-value" });
	assert.equal(customInstructions, undefined);
	assert.strictEqual(signal, controller.signal);
	assert.equal(thinking, "high");
	assert.equal(streamFn, undefined);
	assert.deepEqual(env, { EXTRA_ENV: "yes" });
	assert.equal(retry, undefined);
	assert.equal(callbacks, undefined);
	assert.equal(sessionId, "session-42");
});

test("configured model works when the session has no model", async (t) => {
	const { path } = tempConfig(t, { compactionModel: "cfg/compact-model" });
	const { ctx } = makeCtx({
		model: undefined,
		models: [CONFIGURED_MODEL],
		auth: { ok: true, apiKey: "key", headers: {}, env: {} },
	});
	const { compactFn, calls } = compactRecorder(compactResult());
	const summarizer = createDefaultSummarizer({ getCtx: () => ctx, configPath: path, compactFn });
	await summarizer.summarize(PLAN, new AbortController().signal);
	assert.strictEqual(calls[0][1], CONFIGURED_MODEL);
	assert.equal(calls[0][6], "off");
});

test("compactionThinkingLevel accepts pi thinking levels and ignores invalid values", async (t) => {
	const base = { compactionModel: "cfg/compact-model" };
	const levels = ["off", "minimal", "low", "medium", "high", "xhigh", "max"];
	for (const level of levels) {
		await t.test(level, async (t2) => {
			const { path } = tempConfig(t2, { ...base, compactionThinkingLevel: level });
			const { ctx } = makeCtx({
				model: SESSION_MODEL,
				thinkingLevel: "low",
				models: [SESSION_MODEL, CONFIGURED_MODEL],
				auth: { ok: true, apiKey: "key", headers: {}, env: {} },
			});
			const { compactFn, calls } = compactRecorder(compactResult());
			const summarizer = createDefaultSummarizer({ getCtx: () => ctx, configPath: path, compactFn });
			await summarizer.summarize(PLAN, new AbortController().signal);
			assert.equal(calls[0][6], level);
		});
	}
	await t.test("invalid ignored", async (t2) => {
		const { path } = tempConfig(t2, { ...base, compactionThinkingLevel: "turbo" });
		const { ctx } = makeCtx({
			model: SESSION_MODEL,
			models: [SESSION_MODEL, CONFIGURED_MODEL],
			auth: { ok: true, apiKey: "key", headers: {}, env: {} },
		});
		const { compactFn, calls } = compactRecorder(compactResult());
		const summarizer = createDefaultSummarizer({ getCtx: () => ctx, configPath: path, compactFn });
		await summarizer.summarize(PLAN, new AbortController().signal);
		assert.equal(calls[0][6], "off");
	});
});

test("responsesCompactApis defaults, overrides, and better-compaction whole-field fallback", async (t) => {
	const cases = [
		{
			name: "missing default",
			config: undefined,
			native: [RESPONSES_MODEL, CODEX_MODEL],
			ok: [SESSION_MODEL],
		},
		{
			name: "empty array",
			config: { responsesCompactApis: [] },
			native: [],
			ok: [RESPONSES_MODEL, CODEX_MODEL],
		},
		{
			name: "custom subset",
			config: { responsesCompactApis: ["openai-responses"] },
			native: [RESPONSES_MODEL],
			ok: [CODEX_MODEL],
		},
		{
			name: "trims and filters unsupported entries",
			config: { responsesCompactApis: [" openai-responses ", "not-capable", "openai-codex-responses"] },
			native: [RESPONSES_MODEL, CODEX_MODEL],
			ok: [SESSION_MODEL],
		},
		{
			name: "non-array value triggers better-compaction fallback to defaults",
			config: { responsesCompactApis: "openai-responses" },
			native: [RESPONSES_MODEL, CODEX_MODEL],
			ok: [SESSION_MODEL],
		},
		{
			name: "non-string entry triggers better-compaction whole-field fallback to defaults",
			config: { responsesCompactApis: ["openai-responses", 5] },
			native: [RESPONSES_MODEL, CODEX_MODEL],
			ok: [SESSION_MODEL],
		},
	];
	for (const entry of cases) {
		await t.test(entry.name, (t2) => {
			const { path } = tempConfig(t2, entry.config);
			const summarizer = createDefaultSummarizer({ getCtx: () => undefined, configPath: path });
			for (const model of entry.native) {
				const availability = summarizer.availability({ model });
				assert.equal(availability.ok, false);
				if (!availability.ok) assert.equal(availability.reason, "native-provider");
			}
			for (const model of entry.ok) {
				assert.deepEqual(summarizer.availability({ model }), { ok: true });
			}
		});
	}
});

test("unknown config keys are ignored", async (t) => {
	const { path } = tempConfig(t, {
		unknown: { nested: true },
		another: [1, 2, 3],
		compactionModel: "cfg/compact-model",
	});
	const { ctx } = makeCtx({
		model: SESSION_MODEL,
		thinkingLevel: "low",
		models: [SESSION_MODEL, CONFIGURED_MODEL],
		auth: { ok: true, apiKey: "key", headers: {}, env: {} },
	});
	const { compactFn, calls } = compactRecorder(compactResult());
	const summarizer = createDefaultSummarizer({ getCtx: () => ctx, configPath: path, compactFn });
	assert.deepEqual(summarizer.availability({ model: SESSION_MODEL }), { ok: true });
	await summarizer.summarize(PLAN, new AbortController().signal);
	assert.strictEqual(calls[0][1], CONFIGURED_MODEL);
});

test("session model and thinking fallback passes original model, undefined headers, and missing session id", async (t) => {
	const { path } = tempConfig(t);
	const { ctx } = makeCtx({
		model: SESSION_MODEL,
		thinkingLevel: undefined,
		auth: { ok: true, apiKey: "key", headers: { "X-Remove": null }, env: {} },
		sessionManager: null,
	});
	const expected = compactResult();
	const { compactFn, calls } = compactRecorder(expected);
	const summarizer = createDefaultSummarizer({ getCtx: () => ctx, configPath: path, compactFn });
	const returned = await summarizer.summarize(PLAN, new AbortController().signal);
	assert.strictEqual(returned, expected);
	const [preparation, requestModel, apiKey, headers, , , thinking, , , , , sessionId] = calls[0];
	assert.strictEqual(preparation, PLAN.preparation);
	assert.strictEqual(requestModel, SESSION_MODEL);
	assert.equal(apiKey, "key");
	assert.equal(headers, undefined);
	assert.equal(thinking, "off");
	assert.equal(sessionId, undefined);
});

test("summary generation does not write the config file or its directory", async (t) => {
	const config = { enabled: false, compactionModel: null };
	const { dir, path } = tempConfig(t, config);
	const before = readFileSync(path, "utf8");
	const { ctx } = makeCtx({
		model: SESSION_MODEL,
		thinkingLevel: "low",
		auth: { ok: true, apiKey: "key", headers: {}, env: {} },
	});
	const { compactFn } = compactRecorder(compactResult());
	const summarizer = createDefaultSummarizer({ getCtx: () => ctx, configPath: path, compactFn });
	assert.equal(summarizer.availability({ model: SESSION_MODEL }).ok, true);
	await summarizer.summarize(PLAN, new AbortController().signal);
	assert.equal(readFileSync(path, "utf8"), before);
	assert.deepEqual(readdirSync(dir), ["config.json"]);
});

test("missing context and missing model reject with sanitized errors", async (t) => {
	const { path } = tempConfig(t);
	const noContextCompact = compactRecorder(compactResult());
	const noContext = createDefaultSummarizer({
		getCtx: () => undefined,
		configPath: path,
		compactFn: noContextCompact.compactFn,
	});
	const missingContextError = await rejection(noContext.summarize(PLAN, new AbortController().signal));
	assert.ok(missingContextError instanceof Error);
	assert.equal(missingContextError.message, "summary context is unavailable");
	assert.equal(noContextCompact.calls.length, 0);

	const { ctx: noModelCtx, calls: noModelCalls } = makeCtx({ model: undefined, models: [] });
	const noModelCompact = compactRecorder(compactResult());
	const noModel = createDefaultSummarizer({
		getCtx: () => noModelCtx,
		configPath: path,
		compactFn: noModelCompact.compactFn,
	});
	const missingModelError = await rejection(noModel.summarize(PLAN, new AbortController().signal));
	assert.ok(missingModelError instanceof Error);
	assert.equal(missingModelError.message, "no model available for summarization");
	assert.equal(noModelCalls.auth.length, 0);
	assert.equal(noModelCompact.calls.length, 0);

	const { path: unknownConfigPath } = tempConfig(t, { compactionModel: "cfg/unknown" });
	const { ctx: unknownCtx, calls: unknownCalls } = makeCtx({ model: undefined, models: [CONFIGURED_MODEL] });
	const unknownCompact = compactRecorder(compactResult());
	const unknownConfigured = createDefaultSummarizer({
		getCtx: () => unknownCtx,
		configPath: unknownConfigPath,
		compactFn: unknownCompact.compactFn,
	});
	const missingConfiguredError = await rejection(unknownConfigured.summarize(PLAN, new AbortController().signal));
	assert.ok(missingConfiguredError instanceof Error);
	assert.equal(missingConfiguredError.message, "no model available for summarization");
	assert.equal(unknownCalls.auth.length, 0);
	assert.equal(unknownCompact.calls.length, 0);
});

test("missing auth rejects with a sanitized error", async (t) => {
	const { path } = tempConfig(t);
	const { ctx } = makeCtx({
		model: SESSION_MODEL,
		auth: { ok: false, error: "no credentials for team sk-auth-secret" },
	});
	const { compactFn, calls } = compactRecorder(compactResult());
	const summarizer = createDefaultSummarizer({ getCtx: () => ctx, configPath: path, compactFn });
	const error = await rejection(summarizer.summarize(PLAN, new AbortController().signal));
	assert.ok(error instanceof Error);
	assert.equal(error.message.includes("sk-auth-secret"), false);
	assert.equal(error.message.includes("<redacted>"), true);
	assert.equal(calls.length, 0);
});

test("thrown auth errors reject with a sanitized error", async (t) => {
	const { path } = tempConfig(t);
	const { ctx } = makeCtx({
		model: SESSION_MODEL,
		auth: () => {
			throw new Error("credential lookup failed at https://user:pw@auth.example/v1?token=secret");
		},
	});
	const summarizer = createDefaultSummarizer({
		getCtx: () => ctx,
		configPath: path,
		compactFn: compactRecorder(compactResult()).compactFn,
	});
	const error = await rejection(summarizer.summarize(PLAN, new AbortController().signal));
	assert.ok(error instanceof Error);
	assert.equal(error.message.includes("pw"), false);
	assert.equal(error.message.includes("token=secret"), false);
});

test("empty summary rejects with a sanitized error", async (t) => {
	const { path } = tempConfig(t);
	const { ctx } = makeCtx({ model: SESSION_MODEL });
	const { compactFn } = compactRecorder(compactResult("   \n\t  "));
	const summarizer = createDefaultSummarizer({ getCtx: () => ctx, configPath: path, compactFn });
	const error = await rejection(summarizer.summarize(PLAN, new AbortController().signal));
	assert.ok(error instanceof Error);
	assert.ok(error.message.trim().length > 0);
	assert.equal(/\p{Cc}/u.test(error.message), false);
});

test("aborted signal rejects before work and when compaction returns after abort", async (t) => {
	const { path } = tempConfig(t);
	const { ctx, calls: authCalls } = makeCtx({ model: SESSION_MODEL });
	const { compactFn, calls } = compactRecorder(compactResult());
	const summarizer = createDefaultSummarizer({ getCtx: () => ctx, configPath: path, compactFn });

	const preAborted = new AbortController();
	preAborted.abort();
	const preError = await rejection(summarizer.summarize(PLAN, preAborted.signal));
	assert.ok(preError instanceof Error);
	assert.equal(authCalls.auth.length, 0);
	assert.equal(calls.length, 0);

	const controller = new AbortController();
	const midAbortCompact = compactRecorder(() => {
		controller.abort();
		return compactResult();
	});
	const midSummarizer = createDefaultSummarizer({ getCtx: () => ctx, configPath: path, compactFn: midAbortCompact.compactFn });
	const midError = await rejection(midSummarizer.summarize(PLAN, controller.signal));
	assert.ok(midError instanceof Error);
	assert.ok(midError.message.length > 0);
});

test("provider errors redact api key, headers, patterns, and URL secrets without leaking a cause", async (t) => {
	const { path } = tempConfig(t, { enabled: false });
	const apiKey = "literal-api-key-value-123";
	const headerToken = "custom-header-token-456";
	const metaToken = "key.with+meta$chars";
	const rawMessage = [
		`request failed for key ${apiKey} and header ${headerToken} with ${metaToken}`,
		"Authorization: Bearer bearer-token-789",
		"Authorization: Basic basic-token-1",
		"upstream returned sk-pattern-secret-abc",
		"https://user:url-password-secret@api.example.com/v1/chat?api_key=url-query-secret&x=1",
		"https://api.example.com/v1/chat?next=query-secret-5&y=1",
		"second line\nthird\tline with control \u0007 char",
	].join("\n");
	const { ctx } = makeCtx({
		model: SESSION_MODEL,
		auth: {
			ok: true,
			apiKey,
			headers: { "X-Team-Token": headerToken, "X-Meta-Token": metaToken, "X-Remove": null },
			env: {},
		},
	});
	const { compactFn } = compactRecorder(() => {
		throw new Error(rawMessage);
	});
	const summarizer = createDefaultSummarizer({ getCtx: () => ctx, configPath: path, compactFn });
	const error = await rejection(summarizer.summarize(PLAN, new AbortController().signal));
	assert.ok(error instanceof Error);
	for (const secret of [
		apiKey,
		headerToken,
		metaToken,
		"basic-token-1",
		"bearer-token-789",
		"sk-pattern-secret-abc",
		"url-password-secret",
		"url-query-secret",
		"query-secret-5",
	]) {
		assert.equal(error.message.includes(secret), false, `leaked ${secret}`);
	}
	assert.equal(error.message.includes("\n"), false);
	assert.equal(/\p{Cc}/u.test(error.message), false);
	assert.equal(error.message.includes("<redacted>"), true);
	assert.ok(error.message.length <= 120);
	assert.equal(error.message.endsWith("..."), true);
	assert.equal(error.cause, undefined);
});

test("redaction catches independent values without shadowing by other rules", async (t) => {
	const cases = [
		{
			name: "URL query without a secret keyword",
			message: "request failed at https://api.example.com/v1/chat?next=query-secret-5&x=1",
			secret: "query-secret-5",
			expected: "request failed at https://api.example.com/v1/chat",
		},
		{
			name: "Basic authorization scheme",
			message: "Authorization: Basic basic-token-1",
			secret: "basic-token-1",
			expected: "Authorization: <redacted>",
		},
		{
			name: "literal secret with regex metacharacters",
			message: "request failed for key key.with+meta$chars",
			secret: "key.with+meta$chars",
			apiKey: "key.with+meta$chars",
			expected: "request failed for key <redacted>",
		},
	];
	for (const entry of cases) {
		await t.test(entry.name, async (t2) => {
			const { path } = tempConfig(t2, { enabled: false });
			const { ctx } = makeCtx({
				model: SESSION_MODEL,
				auth: { ok: true, apiKey: entry.apiKey ?? "unused-api-key", headers: {}, env: {} },
			});
			const { compactFn } = compactRecorder(() => {
				throw new Error(entry.message);
			});
			const summarizer = createDefaultSummarizer({ getCtx: () => ctx, configPath: path, compactFn });
			const error = await rejection(summarizer.summarize(PLAN, new AbortController().signal));
			assert.ok(error instanceof Error);
			assert.equal(error.message.includes(entry.secret), false, `leaked ${entry.secret}`);
			assert.equal(error.message, entry.expected);
		});
	}
});

test("long provider errors are truncated to 120 characters", async (t) => {
	const { path } = tempConfig(t, { enabled: false });
	const { ctx } = makeCtx({
		model: SESSION_MODEL,
		auth: { ok: true, apiKey: "key", headers: {}, env: {} },
	});
	const { compactFn } = compactRecorder(() => {
		throw new Error("failure " + "x".repeat(200));
	});
	const summarizer = createDefaultSummarizer({ getCtx: () => ctx, configPath: path, compactFn });
	const error = await rejection(summarizer.summarize(PLAN, new AbortController().signal));
	assert.ok(error instanceof Error);
	assert.equal(error.message.length, 120);
	assert.equal(error.message.endsWith("..."), true);
});
