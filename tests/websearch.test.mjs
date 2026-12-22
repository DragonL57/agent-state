import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
	EXA_ENDPOINT,
	TOOL_NAME,
	buildSearchBody,
	exaSearch,
	formatResults,
	readApiKey,
} from "../extensions/websearch/core.ts";
import websearchExtension from "../extensions/websearch/index.ts";

async function withTempDir(fn) {
	const dir = mkdtempSync(join(tmpdir(), "websearch-test-"));
	try {
		return await fn(dir);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

function createHarness(options = {}) {
	const handlers = new Map();
	const commands = new Map();
	const tools = new Map();
	const notifications = [];
	const statuses = new Map();
	const appended = [];
	const state = {
		active: options.active ?? ["read", "bash"],
		branch: options.branch ?? [],
	};
	const pi = {
		on(event, handler) {
			handlers.set(event, handler);
		},
		registerTool(tool) {
			tools.set(tool.name, tool);
		},
		registerCommand(name, command) {
			commands.set(name, command);
		},
		appendEntry(customType, data) {
			appended.push({ customType, data });
			state.branch.push({ type: "custom", customType, data });
		},
		getActiveTools() {
			return [...state.active];
		},
		setActiveTools(names) {
			state.active = [...names];
		},
	};

	const ctx = {
		ui: {
			notify(message, type = "info") {
				notifications.push({ message, type });
			},
			setStatus(key, value) {
				statuses.set(key, value);
			},
			theme: {
				fg(_color, text) {
					return text;
				},
			},
		},
		sessionManager: {
			getBranch() {
				return state.branch;
			},
		},
	};

	websearchExtension(pi);
	return {
		state,
		handlers,
		commands,
		tools,
		notifications,
		statuses,
		appended,
		async run(args) {
			const command = commands.get("websearch");
			assert.ok(command, "websearch command registered");
			await command.handler(args, ctx);
		},
		async emit(event) {
			const handler = handlers.get(event.type);
			assert.ok(handler, `handler registered for ${event.type}`);
			await handler(event, ctx);
		},
		lastInfo() {
			const notification = notifications.filter((item) => item.type === "info").at(-1);
			assert.ok(notification, "an info notification was sent");
			return notification.message;
		},
	};
}

function assertNoKey(result) {
	assert.equal(result.ok, true);
	assert.equal(result.apiKey, undefined);
}

test("readApiKey prefers EXA_API_KEY and falls back to exa.apiKey in the pi home settings", async () => {
	await withTempDir((dir) => {
		const path = join(dir, "settings.json");
		writeFileSync(path, JSON.stringify({ exa: { apiKey: "  file-key  " } }));
		assert.deepEqual(readApiKey(path, { EXA_API_KEY: "  env-key  " }), { ok: true, apiKey: "env-key" });
		assert.deepEqual(readApiKey(path, { EXA_API_KEY: "   " }), { ok: true, apiKey: "file-key" });
		assert.deepEqual(readApiKey(path, {}), { ok: true, apiKey: "file-key" });
		writeFileSync(path, JSON.stringify({ exa: { apiKey: "   " } }));
		assertNoKey(readApiKey(path, {}));
		writeFileSync(path, JSON.stringify({}));
		assertNoKey(readApiKey(path, {}));
		assertNoKey(readApiKey(join(dir, "missing.json"), {}));
	});
});

test("readApiKey reports malformed or unreadable settings instead of treating them as no key", async () => {
	await withTempDir((dir) => {
		const path = join(dir, "settings.json");
		const checkProblem = (pattern) => {
			const result = readApiKey(path, {});
			assert.equal(result.ok, false);
			assert.ok(result.problem.includes(path), result.problem);
			assert.match(result.problem, pattern);
		};
		writeFileSync(path, "{not json");
		checkProblem(/not valid JSON/);
		writeFileSync(path, "[]");
		checkProblem(/not a JSON object/);
		writeFileSync(path, JSON.stringify({ exa: "wrong" }));
		checkProblem(/exa/);
		writeFileSync(path, JSON.stringify({ exa: { apiKey: 42 } }));
		checkProblem(/exa\.apiKey/);
		rmSync(path);
		mkdirSync(path);
		checkProblem(/cannot read/);
	});
});

test("buildSearchBody adds defaults and only the optional fields that are set", () => {
	assert.deepEqual(buildSearchBody({ query: "q" }), {
		query: "q",
		type: "auto",
		numResults: 10,
		contents: { highlights: true },
	});
	assert.deepEqual(
		buildSearchBody({
			query: "q",
			type: "deep",
			numResults: 5,
			category: "news",
			includeDomains: ["a.com"],
			excludeDomains: ["b.com"],
			startPublishedDate: "2025-01-01",
			endPublishedDate: "2025-02-01",
			moderation: true,
			userLocation: "US",
			maxAgeHours: 0,
		}),
		{
			query: "q",
			type: "deep",
			numResults: 5,
			category: "news",
			includeDomains: ["a.com"],
			excludeDomains: ["b.com"],
			startPublishedDate: "2025-01-01",
			endPublishedDate: "2025-02-01",
			moderation: true,
			userLocation: "US",
			contents: { highlights: true, maxAgeHours: 0 },
		},
	);
	assert.deepEqual(buildSearchBody({ query: "q", includeDomains: [], moderation: false, contents: "none", maxAgeHours: 2 }), {
		query: "q",
		type: "auto",
		numResults: 10,
	});
	assert.deepEqual(buildSearchBody({ query: "q", contents: "text", maxCharacters: 500 }).contents, {
		text: { maxCharacters: 500 },
	});
	assert.deepEqual(buildSearchBody({ query: "q", contents: "text" }).contents, { text: true });
	assert.deepEqual(buildSearchBody({ query: "q", contents: "summary" }).contents, { summary: true });
});

test("exaSearch posts the built request with the Exa endpoint and bearer key", async () => {
	const calls = [];
	const payload = { results: [{ title: "A" }] };
	const fakeFetch = async (url, init) => {
		calls.push({ url, init });
		return { ok: true, status: 200, json: async () => payload };
	};
	const result = await exaSearch({ query: "agent search", numResults: 3 }, "test-key", undefined, fakeFetch);
	assert.deepEqual(result, payload);
	assert.equal(calls.length, 1);
	assert.equal(EXA_ENDPOINT, "https://api.exa.ai/search");
	assert.equal(calls[0].url, "https://api.exa.ai/search");
	assert.equal(calls[0].init.method, "POST");
	assert.deepEqual(calls[0].init.headers, {
		"Content-Type": "application/json",
		Authorization: "Bearer test-key",
	});
	assert.deepEqual(JSON.parse(calls[0].init.body), {
		query: "agent search",
		type: "auto",
		numResults: 3,
		contents: { highlights: true },
	});
});

test("exaSearch forwards the caller abort signal", async () => {
	const controller = new AbortController();
	let seenSignal;
	const fakeFetch = async (_url, init) => {
		seenSignal = init.signal;
		return { ok: true, status: 200, json: async () => ({}) };
	};
	await exaSearch({ query: "q" }, "k", controller.signal, fakeFetch);
	assert.ok(seenSignal, "fetch receives an abort signal");
	const aborted = new Promise((resolve) => seenSignal.addEventListener("abort", () => resolve(true), { once: true }));
	controller.abort();
	assert.equal(await aborted, true);
});

test("exaSearch turns HTTP and malformed responses into named errors", async () => {
	const response = (status, jsonImpl) => ({ ok: status >= 200 && status < 300, status, json: jsonImpl });
	await assert.rejects(
		exaSearch({ query: "q" }, "k", undefined, async () => response(429, async () => ({ error: "rate limited" }))),
		/Exa search failed \(429\): rate limited/,
	);
	await assert.rejects(
		exaSearch({ query: "q" }, "k", undefined, async () => response(500, async () => {
			throw new SyntaxError("bad");
		})),
		/Exa search failed \(500\): HTTP 500/,
	);
	await assert.rejects(
		exaSearch({ query: "q" }, "k", undefined, async () => response(200, async () => {
			throw new SyntaxError("bad");
		})),
		/Exa search failed: invalid JSON response/,
	);
	await assert.rejects(
		exaSearch({ query: "q" }, "k", undefined, async () => response(200, async () => null)),
		/Exa search failed: unexpected response shape/,
	);
	await assert.rejects(
		exaSearch({ query: "q" }, "k", undefined, async () => response(200, async () => [])),
		/Exa search failed: unexpected response shape/,
	);
	await assert.rejects(
		exaSearch({ query: "q" }, "k", undefined, async () => response(200, async () => ({ error: "quota exceeded" }))),
		/Exa search failed: quota exceeded/,
	);
});

test("formatResults formats results, synthesized output, cost, and empty responses", () => {
	assert.equal(formatResults(null), "No results returned.");
	assert.equal(formatResults({}), "No results found.");
	assert.equal(
		formatResults({ results: [], output: { content: "answer" } }),
		"No page results, but synthesized output:\n\nanswer",
	);
	const formatted = formatResults({
		results: [
			{
				title: "Result",
				url: "https://example.com",
				publishedDate: "2025-01-01",
				author: "Ada",
				highlights: ["one", 2],
				summary: "sum",
				text: "x".repeat(6001),
			},
			{ url: "https://second.example" },
		],
		output: { content: "synth" },
		costDollars: { total: 0.12 },
	});
	assert.match(
		formatted,
		/### 1\. Result\nURL: https:\/\/example\.com\nPublished: 2025-01-01\nAuthor: Ada\nHighlights:\n- one\nSummary: sum\nText:\n/,
	);
	assert.match(formatted, /x{6000}\n…\[truncated\]/);
	assert.match(formatted, /### 2\. \(untitled\)\nURL: https:\/\/second\.example/);
	assert.match(formatted, /## Synthesized output\nsynth/);
	assert.match(formatted, /\(cost: \$0\.12\)/);
	const exactLimit = formatResults({ results: [{ text: "z".repeat(6000) }] });
	assert.ok(exactLimit.includes(`Text:\n${"z".repeat(6000)}`));
	assert.ok(!exactLimit.includes("[truncated]"));
});

test("the extension registers the websearch tool and the /websearch command", () => {
	const harness = createHarness();
	assert.ok(harness.tools.has(TOOL_NAME));
	assert.ok(harness.commands.has("websearch"));
	const completions = harness.commands.get("websearch").getArgumentCompletions("o");
	assert.deepEqual(completions.map((item) => item.value), ["on", "off"]);
});

test("/websearch status, off, on, and invalid arguments change the active tool set", async () => {
	const harness = createHarness({ active: ["read", "websearch"] });
	await harness.run("status");
	assert.equal(harness.lastInfo(), "websearch tool is on");

	await harness.run("off");
	assert.deepEqual(harness.state.active, ["read"]);
	assert.equal(harness.statuses.get("websearch"), "websearch off");
	assert.deepEqual(harness.appended.at(-1), { customType: "websearch-state", data: { enabled: false } });
	await harness.run("status");
	assert.equal(harness.lastInfo(), "websearch tool is off");
	await harness.run("on");
	assert.deepEqual(harness.state.active, ["read", "websearch"]);
	assert.equal(harness.statuses.get("websearch"), undefined);
	assert.deepEqual(harness.appended.at(-1), { customType: "websearch-state", data: { enabled: true } });

	await harness.run("on");
	assert.deepEqual(harness.state.active, ["read", "websearch"]);

	await harness.run("bogus");
	const warning = harness.notifications.at(-1);
	assert.equal(warning.type, "warning");
	assert.match(warning.message, /Usage: \/websearch on \| off \| status/);
});

test("session_start and session_tree restore the last saved choice without appending", async () => {
	const trueEntry = { type: "custom", customType: "websearch-state", data: { enabled: true } };
	const falseEntry = { type: "custom", customType: "websearch-state", data: { enabled: false } };
	const badDataEntry = { type: "custom", customType: "websearch-state", data: { enabled: "yes" } };
	const wrongTypeEntry = { type: "assistant", customType: "websearch-state", data: { enabled: true } };
	const otherCustomEntry = { type: "custom", customType: "other-state", data: { enabled: true } };

	const enabled = createHarness({ active: ["read"], branch: [falseEntry, trueEntry] });
	await enabled.emit({ type: "session_start" });
	assert.deepEqual(enabled.state.active, ["read", "websearch"]);
	assert.equal(enabled.statuses.get("websearch"), undefined);
	assert.equal(enabled.appended.length, 0);

	const disabled = createHarness({
		active: ["read", "websearch"],
		branch: [trueEntry, falseEntry, badDataEntry, wrongTypeEntry, otherCustomEntry],
	});
	await disabled.emit({ type: "session_tree" });
	assert.deepEqual(disabled.state.active, ["read"]);
	assert.equal(disabled.statuses.get("websearch"), "websearch off");
	assert.equal(disabled.appended.length, 0);

	const nothingOff = createHarness({ active: ["read"], branch: [] });
	await nothingOff.emit({ type: "session_start" });
	assert.deepEqual(nothingOff.state.active, ["read"]);
	assert.equal(nothingOff.statuses.get("websearch"), "websearch off");
	assert.equal(nothingOff.appended.length, 0);

	const nothingOn = createHarness({ active: ["read", "websearch"], branch: [] });
	await nothingOn.emit({ type: "session_tree" });
	assert.deepEqual(nothingOn.state.active, ["read", "websearch"]);
	assert.equal(nothingOn.statuses.get("websearch"), undefined);
	assert.equal(nothingOn.appended.length, 0);
});

test("the tool reads the key from the pi home settings and ignores project settings", async () => {
	await withTempDir(async (home) => {
		await withTempDir(async (project) => {
			const harness = createHarness();
			const tool = harness.tools.get(TOOL_NAME);
			assert.ok(tool, "websearch tool registered");
			const saved = {
				envKey: process.env.EXA_API_KEY,
				agentDir: process.env.PI_CODING_AGENT_DIR,
				cwd: process.cwd(),
				fetch: globalThis.fetch,
			};
			try {
				delete process.env.EXA_API_KEY;
				process.env.PI_CODING_AGENT_DIR = home;
				mkdirSync(join(project, ".pi"), { recursive: true });
				writeFileSync(join(project, ".pi", "settings.json"), JSON.stringify({ exa: { apiKey: "project-key" } }));
				process.chdir(project);
				let fetchCalls = 0;
				globalThis.fetch = async (_url, init) => {
					fetchCalls += 1;
					assert.equal(init.headers.Authorization, "Bearer home-key");
					return { ok: true, status: 200, json: async () => ({ results: [] }) };
				};
				writeFileSync(join(home, "settings.json"), JSON.stringify({ exa: { apiKey: "home-key" } }));
				const fromHome = await tool.execute("call-1", { query: "q" }, undefined, undefined, undefined);
				assert.equal(fetchCalls, 1);
				assert.equal(fromHome.content[0].text, "No results found.");
				writeFileSync(join(home, "settings.json"), JSON.stringify({}));
				const noKey = await tool.execute("call-2", { query: "q" }, undefined, undefined, undefined);
				assert.equal(fetchCalls, 1);
				assert.match(noKey.content[0].text, /No Exa API key configured/);
				writeFileSync(join(home, "settings.json"), "{not json");
				const broken = await tool.execute("call-3", { query: "q" }, undefined, undefined, undefined);
				assert.equal(fetchCalls, 1);
				assert.match(broken.content[0].text, /Cannot read the Exa API key:/);
				assert.match(broken.content[0].text, /not valid JSON/);
				writeFileSync(join(home, "settings.json"), JSON.stringify({ exa: { apiKey: "home-key" } }));
				globalThis.fetch = async () => ({ ok: false, status: 500, json: async () => ({ error: "boom" }) });
				const failed = await tool.execute("call-4", { query: "q" }, undefined, undefined, undefined);
				assert.match(failed.content[0].text, /Web search failed: Exa search failed \(500\): boom/);
			} finally {
				process.chdir(saved.cwd);
				globalThis.fetch = saved.fetch;
				if (saved.envKey === undefined) delete process.env.EXA_API_KEY;
				else process.env.EXA_API_KEY = saved.envKey;
				if (saved.agentDir === undefined) delete process.env.PI_CODING_AGENT_DIR;
				else process.env.PI_CODING_AGENT_DIR = saved.agentDir;
			}
		});
	});
});

test("the extension is wired into tsconfig, tracked pi settings, and docs, and the manifest stays private", () => {
	const root = new URL("..", import.meta.url);
	const read = (path) => readFileSync(new URL(path, root), "utf8");
	const manifest = JSON.parse(read("package.json"));
	assert.equal(manifest.private, true);
	assert.equal(manifest.files, undefined);
	assert.equal(manifest.pi, undefined);
	assert.equal(manifest.peerDependencies, undefined);
	assert.equal(manifest.peerDependenciesMeta, undefined);
	assert.ok(!manifest.keywords.includes("pi-package"));
	assert.ok(!manifest.keywords.includes("pi-extension"));
	const tsconfig = JSON.parse(read("tsconfig.json"));
	assert.ok(tsconfig.include.includes("extensions/websearch/**/*.ts"));
	const settings = JSON.parse(read("pi/settings.json"));
	assert.ok(settings.extensions.includes("{{AGENT_STATE}}/extensions/websearch/index.ts"));
	assert.match(read("README.md"), /extensions\/websearch\//);
	assert.match(read("README.md"), /\/websearch on\|off\|status/);
	const changelog = read("CHANGELOG.md");
	const unreleased = changelog.split("## [Unreleased]")[1]?.split("\n## ")[0] ?? "";
	assert.match(unreleased, /TASK-49/);
});
