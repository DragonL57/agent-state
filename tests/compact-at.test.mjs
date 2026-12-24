import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
	DEFAULT_THRESHOLD,
	MAX_THRESHOLD_TOKENS,
	MIN_THRESHOLD_TOKENS,
	decide,
	formatThreshold,
	formatTokens,
	parseChoice,
	parseThreshold,
	thresholdTokens,
} from "../extensions/pi-compact-at/core.ts";
import { configPath, readDefault, writeDefault } from "../extensions/pi-compact-at/config.ts";
import {
	applyNativeThreshold,
	nativeSettingsPath,
	nativeStatePath,
	readNativeReserve,
	reserveTokensFor,
} from "../extensions/pi-compact-at/native.ts";
import piCompactAt from "../extensions/pi-compact-at/index.ts";
import { estimateSummaryTokens, planPrecompute } from "../extensions/pi-compact-at/compaction-plan.ts";

async function withTempDir(prefix, fn) {
	const dir = mkdtempSync(join(tmpdir(), prefix));
	try {
		return await fn(dir);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

async function withAgentDir(fn) {
	const dir = mkdtempSync(join(tmpdir(), "compact-at-agent-"));
	const previous = process.env.PI_CODING_AGENT_DIR;
	process.env.PI_CODING_AGENT_DIR = dir;
	try {
		return await fn(dir);
	} finally {
		if (previous === undefined) delete process.env.PI_CODING_AGENT_DIR;
		else process.env.PI_CODING_AGENT_DIR = previous;
		rmSync(dir, { recursive: true, force: true });
	}
}

function usage(tokens, contextWindow = 1_000_000, percent = tokens === null ? null : (tokens / contextWindow) * 100) {
	return { tokens, contextWindow, percent };
}

function createHarness(options = {}) {
	const handlers = new Map();
	const commands = new Map();
	const notifications = [];
	const appended = [];
	const compactCalls = [];
	const reloadCalls = [];
	const state = {
		branch: options.branch ?? [],
		entries: options.entries,
		usage: options.usage,
		idle: options.idle ?? true,
		pending: options.pending ?? false,
		model: options.model,
		settings: options.settings ?? {},
	};

	const pi = {
		on(event, handler) {
			handlers.set(event, handler);
		},
		registerCommand(name, commandOptions) {
			commands.set(name, commandOptions);
		},
		appendEntry(customType, data) {
			appended.push({ customType, data });
			state.branch.push({ type: "custom", customType, data, id: `entry-${state.branch.length}`, parentId: null, timestamp: "" });
		},
		getSettings() {
			return state.settings;
		},
	};

	function buildContext(hasReload) {
		const context = {
			get model() {
				return state.model;
			},
			ui: {
				notify(message, type = "info") {
					notifications.push({ message, type });
				},
			},
			sessionManager: {
				getBranch() {
					return state.branch;
				},
				getEntries() {
					if (state.entries === undefined) throw new Error("getEntries must not be used");
					return state.entries;
				},
			},
			isIdle() {
				return state.idle;
			},
			hasPendingMessages() {
				return state.pending;
			},
			getContextUsage() {
				return state.usage;
			},
			compact(compactOptions) {
				compactCalls.push(compactOptions);
			},
			modelRegistry: {
				find() {
					return undefined;
				},
				async getApiKeyAndHeaders() {
					return { ok: true };
				},
			},
		};
		if (hasReload) {
			context.reload = async () => {
				reloadCalls.push(reloadCalls.length + 1);
				if (options.reloadThrows) throw new Error("reload refused");
				if (options.reloadSkipsSessionStart) return;
				const handler = handlers.get("session_start");
				if (handler) await handler({ type: "session_start", reason: "reload" }, eventCtx);
			};
		}
		return context;
	}
	const eventCtx = buildContext(false);
	const commandCtx = buildContext(true);

	piCompactAt(pi, options.summarizer);

	return {
		pi,
		ctx: eventCtx,
		eventCtx,
		commandCtx,
		state,
		handlers,
		commands,
		notifications,
		appended,
		compactCalls,
		reloadCalls,
		async emit(event) {
			const handler = handlers.get(event.type);
			assert.ok(handler, `handler registered for ${event.type}`);
			const normalized = event.type === "session_start" && event.reason === undefined
				? { ...event, reason: "startup" }
				: event;
			return await handler(normalized, eventCtx);
		},
		async run(args) {
			const command = commands.get("compact-at");
			assert.ok(command, "compact-at command registered");
			await command.handler(args, commandCtx);
		},
	};
}

function lastNotification(harness) {
	const notification = harness.notifications.at(-1);
	assert.ok(notification, "a notification was sent");
	return notification;
}

function lastInfo(harness) {
	const notification = harness.notifications.filter((item) => item.type === "info").at(-1);
	assert.ok(notification, "an info notification was sent");
	return notification.message;
}

function warnings(harness) {
	return harness.notifications.filter((item) => item.type === "warning");
}

test("parseThreshold accepts percents from 1 to 99 with decimals and rejects edges", () => {
	assert.deepEqual(parseThreshold("1%"), { ok: true, threshold: { kind: "percent", percent: 1 } });
	assert.deepEqual(parseThreshold("20%"), { ok: true, threshold: { kind: "percent", percent: 20 } });
	assert.deepEqual(parseThreshold("20.5%"), { ok: true, threshold: { kind: "percent", percent: 20.5 } });
	assert.deepEqual(parseThreshold("99%"), { ok: true, threshold: { kind: "percent", percent: 99 } });
	const rangeError = parseThreshold("20");
	assert.equal(rangeError.ok, false);
	if (!rangeError.ok) {
		assert.match(rangeError.error, /50k/);
		assert.match(rangeError.error, /10M/);
		assert.match(rangeError.error, /30%/);
	}
	for (const input of ["0%", "0.5%", "100%", "99.9%", "-5%", "abc%", ""]) {
		assert.equal(parseThreshold(input).ok, false, input);
	}
});

test("parseThreshold accepts token counts from 50k to 10m inclusive and off", () => {
	assert.deepEqual(parseThreshold("off"), { ok: true, threshold: null });
	assert.deepEqual(parseThreshold("50k"), { ok: true, threshold: { kind: "tokens", tokens: MIN_THRESHOLD_TOKENS } });
	assert.deepEqual(parseThreshold("250k"), { ok: true, threshold: { kind: "tokens", tokens: 250_000 } });
	assert.deepEqual(parseThreshold("50.5k"), { ok: true, threshold: { kind: "tokens", tokens: 50_500 } });
	assert.deepEqual(parseThreshold("50000"), { ok: true, threshold: { kind: "tokens", tokens: 50_000 } });
	assert.deepEqual(parseThreshold("1.5m"), { ok: true, threshold: { kind: "tokens", tokens: 1_500_000 } });
	assert.deepEqual(parseThreshold("10m"), { ok: true, threshold: { kind: "tokens", tokens: MAX_THRESHOLD_TOKENS } });
	assert.deepEqual(parseThreshold("10000000"), { ok: true, threshold: { kind: "tokens", tokens: MAX_THRESHOLD_TOKENS } });
	for (const input of ["49999", "49k", "10.1m", "10000001", "1.5", "50000.5", "250x", "1,500"]) {
		assert.equal(parseThreshold(input).ok, false, input);
	}
	for (const input of [250_000, null, undefined, {}, [], true]) {
		assert.equal(parseThreshold(input).ok, false, String(input));
	}
});

test("thresholdTokens resolves percents against the window with a 50,000 floor", () => {
	assert.equal(thresholdTokens({ kind: "percent", percent: 20 }, 1_000_000), 200_000);
	assert.equal(thresholdTokens(DEFAULT_THRESHOLD, 1_000_000), 300_000);
	assert.equal(thresholdTokens({ kind: "percent", percent: 20.5 }, 1_000_000), 205_000);
	assert.equal(thresholdTokens({ kind: "percent", percent: 64.1 }, 100_000), 64_100);
	assert.equal(thresholdTokens({ kind: "percent", percent: 20 }, 100_000), 50_000);
	assert.equal(thresholdTokens({ kind: "percent", percent: 1 }, 1_000_000), 50_000);
	assert.equal(thresholdTokens({ kind: "percent", percent: 20 }, 250_000), 50_000);
	assert.equal(thresholdTokens({ kind: "tokens", tokens: 250_000 }, 1_000_000), 250_000);
	assert.equal(thresholdTokens({ kind: "tokens", tokens: 250_000 }, 0), 250_000);
	assert.equal(thresholdTokens(null, 1_000_000), null);
	for (const contextWindow of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
		assert.equal(thresholdTokens({ kind: "percent", percent: 20 }, contextWindow), null);
	}
});

test("formatTokens and formatThreshold use compact token units", () => {
	assert.equal(formatTokens(999), "999");
	assert.equal(formatTokens(50_000), "50k");
	assert.equal(formatTokens(200_000), "200k");
	assert.equal(formatTokens(1_000_000), "1M");
	assert.equal(formatTokens(1_500_000), "1.5M");
	assert.equal(formatTokens(10_000_000), "10M");
	assert.equal(formatThreshold(null), "off");
	assert.equal(formatThreshold({ kind: "percent", percent: 20 }), "20%");
	assert.equal(formatThreshold(DEFAULT_THRESHOLD), "30%");
	assert.equal(formatThreshold({ kind: "percent", percent: 20.5 }), "20.5%");
	assert.equal(formatThreshold({ kind: "tokens", tokens: 250_000 }), "250k");
	assert.equal(formatThreshold({ kind: "tokens", tokens: 1_500_000 }), "1.5M");
});

test("parseChoice accepts valid choices and ignores corrupt data", () => {
	assert.deepEqual(parseChoice({ kind: "default" }), { kind: "default" });
	assert.deepEqual(parseChoice({ kind: "off" }), { kind: "off" });
	assert.deepEqual(parseChoice({ kind: "threshold", threshold: { kind: "percent", percent: 33.5 } }), {
		kind: "threshold",
		threshold: { kind: "percent", percent: 33.5 },
	});
	assert.deepEqual(parseChoice({ kind: "threshold", threshold: { kind: "tokens", tokens: 250_000 } }), {
		kind: "threshold",
		threshold: { kind: "tokens", tokens: 250_000 },
	});
	assert.deepEqual(parseChoice({ kind: "threshold", threshold: { kind: "percent", percent: 1 } }), {
		kind: "threshold",
		threshold: { kind: "percent", percent: 1 },
	});
	assert.deepEqual(parseChoice({ kind: "threshold", threshold: { kind: "percent", percent: 99 } }), {
		kind: "threshold",
		threshold: { kind: "percent", percent: 99 },
	});
	assert.deepEqual(parseChoice({ kind: "threshold", threshold: { kind: "tokens", tokens: 50_000 } }), {
		kind: "threshold",
		threshold: { kind: "tokens", tokens: 50_000 },
	});
	assert.deepEqual(parseChoice({ kind: "threshold", threshold: { kind: "tokens", tokens: 10_000_000 } }), {
		kind: "threshold",
		threshold: { kind: "tokens", tokens: 10_000_000 },
	});
	for (const bad of [
		null,
		undefined,
		[],
		"default",
		42,
		{ kind: "other" },
		{ kind: "threshold" },
		{ kind: "threshold", threshold: null },
		{ kind: "threshold", threshold: { kind: "percent", percent: 0 } },
		{ kind: "threshold", threshold: { kind: "percent", percent: 100 } },
		{ kind: "threshold", threshold: { kind: "percent", percent: "20" } },
		{ kind: "threshold", threshold: { kind: "tokens", tokens: 49_999 } },
		{ kind: "threshold", threshold: { kind: "tokens", tokens: 10_000_001 } },
		{ kind: "threshold", threshold: { kind: "tokens", tokens: 250_000.5 } },
		{ kind: "threshold", threshold: { kind: "other", tokens: 250_000 } },
	]) {
		assert.equal(parseChoice(bad), null, JSON.stringify(bad));
	}
});

const baseDecision = {
	limit: 200_000,
	usedTokens: 200_000,
	futile: 0,
};

test("decide compacts until the futile limit stops further attempts", () => {
	assert.deepEqual(decide(baseDecision), {
		action: "compact",
		thresholdTokens: 200_000,
		usedTokens: 200_000,
	});
	assert.deepEqual(decide({ limit: 250_000, usedTokens: 250_000, futile: 1 }), {
		action: "compact",
		thresholdTokens: 250_000,
		usedTokens: 250_000,
	});
	assert.deepEqual(decide({ ...baseDecision, futile: 2 }), { action: "giveUp" });
	assert.deepEqual(decide({ ...baseDecision, futile: 5 }), { action: "giveUp" });
});

test("configPath joins an explicit or pi agent directory", async () => {
	assert.equal(configPath("/tmp/pi-agent"), join("/tmp/pi-agent", "pi-compact-at.json"));
	await withAgentDir(async (dir) => {
		assert.equal(configPath(), join(dir, "pi-compact-at.json"));
	});
});

test("readDefault treats a missing file or {} as the built-in default", async () => {
	await withTempDir("compact-at-config-", (dir) => {
		const path = join(dir, "pi-compact-at.json");
		assert.deepEqual(readDefault(path), { ok: true, named: false, threshold: DEFAULT_THRESHOLD });
		writeFileSync(path, "{}\n");
		assert.deepEqual(readDefault(path), { ok: true, named: false, threshold: DEFAULT_THRESHOLD });
	});
});

test("readDefault reads named thresholds and off", async () => {
	await withTempDir("compact-at-config-", (dir) => {
		const path = join(dir, "pi-compact-at.json");
		writeFileSync(path, '{"default":"20%"}\n');
		assert.deepEqual(readDefault(path), { ok: true, named: true, threshold: { kind: "percent", percent: 20 } });
		writeFileSync(path, '{"default":"250k"}\n');
		assert.deepEqual(readDefault(path), { ok: true, named: true, threshold: { kind: "tokens", tokens: 250_000 } });
		writeFileSync(path, '{"default":"off"}\n');
		assert.deepEqual(readDefault(path), { ok: true, named: true, threshold: null });
	});
});

test("readDefault rejects invalid JSON, non-objects, unknown keys, and bad values", async () => {
	await withTempDir("compact-at-config-", (dir) => {
		const path = join(dir, "pi-compact-at.json");
		const cases = [
			["{not json\n", /JSON/],
			["[]\n", /object/],
			["20%\n", /JSON/],
			["null\n", /object/],
			['{"defaultLimit":250000}\n', /unknown keys/],
			['{"default":"20%","extra":true}\n', /unknown keys/],
			['{"default":"0%"}\n', /invalid "default"/],
			['{"default":250000}\n', /invalid "default"/],
			['{"default":null}\n', /invalid "default"/],
		];
		for (const [content, pattern] of cases) {
			writeFileSync(path, content);
			const result = readDefault(path);
			assert.equal(result.ok, false, content);
			assert.match(result.problem, pattern, content);
		}
	});
});

test("writeDefault writes one-key JSON with a newline at mode 0600 atomically", async () => {
	await withTempDir("compact-at-config-", (dir) => {
		const path = join(dir, "pi-compact-at.json");
		assert.deepEqual(writeDefault(path, { kind: "tokens", tokens: 250_000 }), { ok: true });
		assert.equal(readFileSync(path, "utf8"), '{\n  "default": "250k"\n}\n');
		assert.equal(statSync(path).mode & 0o777, 0o600);
		assert.deepEqual(readdirSync(dir), ["pi-compact-at.json"]);
		assert.deepEqual(readDefault(path), { ok: true, named: true, threshold: { kind: "tokens", tokens: 250_000 } });

		writeFileSync(path, '{"default":"20%"}\n');
		assert.deepEqual(writeDefault(path, null), { ok: true });
		assert.equal(readFileSync(path, "utf8"), '{\n  "default": "off"\n}\n');
		assert.equal(statSync(path).mode & 0o777, 0o600);

		assert.deepEqual(writeDefault(path, DEFAULT_THRESHOLD), { ok: true });
		assert.equal(readFileSync(path, "utf8"), '{\n  "default": "30%"\n}\n');
		assert.equal(statSync(path).mode & 0o777, 0o600);
		assert.deepEqual(readdirSync(dir), ["pi-compact-at.json"]);
	});
});

test("writeDefault keeps non-round plain integer token counts lossless", async () => {
	await withTempDir("compact-at-config-", (dir) => {
		const path = join(dir, "pi-compact-at.json");
		for (const tokens of [123456, 250001, 999999, 1004999]) {
			const threshold = { kind: "tokens", tokens };
			assert.deepEqual(writeDefault(path, threshold), { ok: true });
			assert.equal(readFileSync(path, "utf8"), `{\n  "default": "${tokens}"\n}\n`);
			assert.deepEqual(readDefault(path), { ok: true, named: true, threshold });
		}
	});
});

test("readDefault reports an unreadable path as a problem", async () => {
	await withTempDir("compact-at-config-", (dir) => {
		const result = readDefault(dir);
		assert.equal(result.ok, false);
		if (!result.ok) assert.match(result.problem, /cannot read/);
	});
});
test("writeDefault refuses to overwrite an invalid config byte-for-byte", async () => {
	await withTempDir("compact-at-config-", (dir) => {
		const path = join(dir, "pi-compact-at.json");
		const broken = '{\n  "defaultLimit": 250000\n}\n';
		writeFileSync(path, broken);
		const result = writeDefault(path, DEFAULT_THRESHOLD);
		assert.equal(result.ok, false);
		assert.match(result.error, /invalid config/);
		assert.equal(readFileSync(path, "utf8"), broken);
		assert.deepEqual(readdirSync(dir), ["pi-compact-at.json"]);
	});
});

test("writeDefault reports a write failure and leaves no temp file", async () => {
	await withTempDir("compact-at-config-", (dir) => {
		const path = join(dir, "missing", "pi-compact-at.json");
		const result = writeDefault(path, DEFAULT_THRESHOLD);
		assert.equal(result.ok, false);
		assert.match(result.error, /cannot write/);
		assert.equal(existsSync(path), false);
		assert.deepEqual(readdirSync(dir), []);
	});
});

test("session_start restores the latest valid choice from the current branch only", async () => {
	await withAgentDir(async () => {
		const branch = [
			{ type: "custom", customType: "pi-compact-at:choice", data: { kind: "threshold", threshold: { kind: "percent", percent: 30 } } },
			{ type: "custom", customType: "pi-compact-at:choice", data: { kind: "bogus" } },
			{ type: "custom", customType: "pi-compact-at:choice", data: { kind: "threshold", threshold: { kind: "tokens", tokens: 250_000 } } },
			{ type: "custom", customType: "other", data: { kind: "off" } },
			{ type: "custom", customType: "pi-compact-at:choice", data: { kind: "threshold", threshold: { kind: "tokens", tokens: 1 } } },
		];
		const abandoned = [{ type: "custom", customType: "pi-compact-at:choice", data: { kind: "off" } }];
		const harness = createHarness({ branch, entries: abandoned, usage: usage(100_000, 1_000_000, 10) });
		await harness.emit({ type: "session_start" });
		await harness.run("status");
		assert.match(lastInfo(harness), /^threshold: 250k \(source: session\)$/m);
	});
});

test("session_start falls back to the default choice when entries are corrupt or missing", async () => {
	await withAgentDir(async () => {
		const harness = createHarness({
			branch: [
				{ type: "custom", customType: "pi-compact-at:choice", data: { kind: "threshold", threshold: { kind: "percent", percent: 0 } } },
				{ type: "custom", customType: "pi-compact-at:choice", data: null },
			],
			entries: [{ type: "custom", customType: "pi-compact-at:choice", data: { kind: "off" } }],
			usage: usage(100_000, 1_000_000, 10),
		});
		await harness.emit({ type: "session_start" });
		await harness.run("status");
		assert.match(lastInfo(harness), /^threshold: 30% \(source: default\)$/m);
	});
});

test("compact-at default clears a persisted session override on resume", async () => {
	await withAgentDir(async () => {
		const branch = [{ type: "custom", customType: "pi-compact-at:choice", data: { kind: "off" } }];
		const harness = createHarness({ branch, entries: [], usage: usage(100_000, 1_000_000, 10) });
		await harness.emit({ type: "session_start" });
		await harness.run("status");
		assert.match(lastInfo(harness), /^threshold: off \(source: session\)$/m);

		await harness.run("default");
		assert.deepEqual(harness.appended.at(-1), {
			customType: "pi-compact-at:choice",
			data: { kind: "default" },
		});
		await harness.run("status");
		assert.match(lastInfo(harness), /^threshold: 30% \(source: default\)$/m);

		const resumed = createHarness({ branch, entries: [], usage: usage(100_000, 1_000_000, 10) });
		await resumed.emit({ type: "session_start" });
		await resumed.run("status");
		assert.match(lastInfo(resumed), /^threshold: 30% \(source: default\)$/m);
	});
});

test("agent_settled compacts at 30% of the context window used", async () => {
	await withAgentDir(async () => {
		const harness = createHarness({ usage: usage(299_999, 1_000_000, 29.9999) });
		await harness.emit({ type: "session_start" });
		await harness.emit({ type: "agent_settled", aborted: false });
		assert.equal(harness.compactCalls.length, 0, "below 30% does not compact");

		harness.state.usage = usage(300_000, 1_000_000, 30);
		await harness.emit({ type: "agent_settled", aborted: false });
		assert.equal(harness.compactCalls.length, 1);
		assert.equal(typeof harness.compactCalls[0].onComplete, "function");
		assert.equal(typeof harness.compactCalls[0].onError, "function");
		assert.ok(harness.notifications.some((item) => item.type === "info" && /compacting at 300k tokens/.test(item.message)));
		const notificationCount = harness.notifications.length;
		harness.compactCalls[0].onComplete();
		assert.equal(harness.notifications.length, notificationCount + 1);
		assert.equal(harness.notifications.at(-1).type, "info");
	});
});

test("agent_settled compacts at a fixed session token threshold", async () => {
	await withAgentDir(async () => {
		const harness = createHarness({ usage: usage(249_999, 1_000_000, 24.9999) });
		await harness.emit({ type: "session_start" });
		await harness.run("250k");
		harness.notifications.length = 0;
		await harness.emit({ type: "agent_settled", aborted: false });
		assert.equal(harness.compactCalls.length, 0);

		harness.state.usage = usage(250_000, 1_000_000, 25);
		await harness.emit({ type: "agent_settled", aborted: false });
		assert.equal(harness.compactCalls.length, 1);
		assert.ok(harness.notifications.some((item) => item.type === "info" && /compacting at 250k tokens/.test(item.message)));
	});
});

test("a small context window floors the resolved percent threshold at 50k tokens", async () => {
	await withAgentDir(async () => {
		const harness = createHarness({ usage: usage(49_999, 100_000, 49.999) });
		await harness.emit({ type: "session_start" });
		await harness.emit({ type: "agent_settled", aborted: false });
		assert.equal(harness.compactCalls.length, 0);

		harness.state.usage = usage(50_000, 100_000, 50);
		await harness.emit({ type: "agent_settled", aborted: false });
		assert.equal(harness.compactCalls.length, 1);
		assert.ok(harness.notifications.some((item) => /compacting at 50k tokens/.test(item.message)));

		await harness.run("status");
		assert.match(lastInfo(harness), /^resolved: 50k on a 100k window$/m);
		await harness.run("20%");
		assert.match(lastInfo(harness), /resolved 50k on a 100k window/);
	});
});

test("agent_settled skips aborted, queued, and non-idle runs", async () => {
	await withAgentDir(async () => {
		const harness = createHarness({ usage: usage(300_000, 1_000_000, 30) });
		await harness.emit({ type: "session_start" });

		harness.state.idle = false;
		await harness.emit({ type: "agent_settled", aborted: false });
		harness.state.idle = true;
		harness.state.pending = true;
		await harness.emit({ type: "agent_settled", aborted: false });
		harness.state.pending = false;
		await harness.emit({ type: "agent_settled", aborted: true });
		assert.equal(harness.compactCalls.length, 0);

		await harness.emit({ type: "agent_settled" });
		assert.equal(harness.compactCalls.length, 1);
	});
});

test("null tokens leave state unchanged, and two futile compactions warn once and stop", async () => {
	await withAgentDir(async () => {
		const harness = createHarness({ usage: usage(300_000, 1_000_000, 30) });
		await harness.emit({ type: "session_start" });
		await harness.emit({ type: "agent_settled", aborted: false });
		assert.equal(harness.compactCalls.length, 1);

		harness.state.usage = { tokens: null, contextWindow: 1_000_000, percent: null };
		await harness.emit({ type: "agent_settled", aborted: false });
		assert.equal(harness.compactCalls.length, 1, "null tokens trigger nothing");
		await harness.run("status");
		assert.match(lastInfo(harness), /^state: awaiting result$/m);

		harness.state.usage = usage(300_000, 1_000_000, 30);
		await harness.emit({ type: "agent_settled", aborted: false });
		assert.equal(harness.compactCalls.length, 2, "the first futile compaction is retried");

		await harness.emit({ type: "agent_settled", aborted: false });
		assert.equal(harness.compactCalls.length, 2, "the second futile compaction stops triggering");
		assert.equal(warnings(harness).filter((item) => /after 2 futile compactions/.test(item.message)).length, 1);
		await harness.run("status");
		assert.match(lastInfo(harness), /^state: stopped after 2 futile compactions/m);

		await harness.emit({ type: "agent_settled", aborted: false });
		assert.equal(harness.compactCalls.length, 2);
		assert.equal(warnings(harness).filter((item) => /after 2 futile compactions/.test(item.message)).length, 1, "warns once");
	});
});

test("below-threshold usage resets futility and lets compaction trigger again", async () => {
	await withAgentDir(async () => {
		const harness = createHarness({ usage: usage(300_000, 1_000_000, 30) });
		await harness.emit({ type: "session_start" });
		await harness.emit({ type: "agent_settled", aborted: false });
		await harness.emit({ type: "agent_settled", aborted: false });
		await harness.emit({ type: "agent_settled", aborted: false });
		await harness.run("status");
		assert.match(lastInfo(harness), /^state: stopped after 2 futile compactions/m);

		harness.state.usage = usage(100_000, 1_000_000, 10);
		await harness.emit({ type: "agent_settled", aborted: false });
		await harness.run("status");
		assert.match(lastInfo(harness), /^state: ready$/m);

		harness.state.usage = usage(300_000, 1_000_000, 30);
		await harness.emit({ type: "agent_settled", aborted: false });
		assert.equal(harness.compactCalls.length, 3);
	});
});

test("changing the effective threshold resets futility and resumes triggering", async () => {
	await withAgentDir(async () => {
		const harness = createHarness({ usage: usage(300_000, 1_000_000, 30) });
		await harness.emit({ type: "session_start" });
		await harness.emit({ type: "agent_settled", aborted: false });
		await harness.emit({ type: "agent_settled", aborted: false });
		await harness.emit({ type: "agent_settled", aborted: false });
		await harness.run("status");
		assert.match(lastInfo(harness), /^state: stopped after 2 futile compactions/m);

		await harness.run("50%");
		await harness.run("status");
		assert.match(lastInfo(harness), /^threshold: 50% \(source: session\)$/m);
		assert.match(lastInfo(harness), /^state: ready$/m);

		harness.state.usage = usage(600_000, 1_000_000, 60);
		await harness.emit({ type: "agent_settled", aborted: false });
		assert.equal(harness.compactCalls.length, 3);
	});
});

test("a config default change resets a stopped session on the next settled run", async () => {
	await withAgentDir(async () => {
		const path = configPath();
		const harness = createHarness({ usage: usage(300_000, 1_000_000, 30) });
		await harness.emit({ type: "session_start" });
		await harness.emit({ type: "agent_settled", aborted: false });
		await harness.emit({ type: "agent_settled", aborted: false });
		await harness.emit({ type: "agent_settled", aborted: false });
		assert.equal(harness.compactCalls.length, 2);
		await harness.run("status");
		assert.match(lastInfo(harness), /^state: stopped after 2 futile compactions/m);

		writeDefault(path, { kind: "percent", percent: 25 });
		await harness.emit({ type: "agent_settled", aborted: false });
		assert.equal(harness.compactCalls.length, 3);
	});
});

test("status and settled evaluation see a changed config default without a watcher", async () => {
	await withAgentDir(async () => {
		const harness = createHarness({ usage: usage(100_000, 1_000_000, 10) });
		await harness.emit({ type: "session_start" });
		await harness.run("status");
		assert.match(lastInfo(harness), /^threshold: 30% \(source: default\)$/m);

		writeDefault(configPath(), { kind: "tokens", tokens: 250_000 });
		await harness.run("status");
		assert.match(lastInfo(harness), /^threshold: 250k \(source: config\)$/m);

		writeFileSync(configPath(), '{"default":"300k"}\n');
		await harness.emit({ type: "agent_settled", aborted: false });
		assert.equal(harness.compactCalls.length, 0);
		harness.state.usage = usage(300_000, 1_000_000, 30);
		await harness.emit({ type: "agent_settled", aborted: false });
		assert.equal(harness.compactCalls.length, 1);
	});
});

test("a compaction error clears awaiting result, warns, and does not count as futile", async () => {
	await withAgentDir(async () => {
		const harness = createHarness({ usage: usage(300_000, 1_000_000, 30) });
		await harness.emit({ type: "session_start" });
		for (let attempt = 1; attempt <= 3; attempt += 1) {
			await harness.emit({ type: "agent_settled", aborted: false });
			assert.equal(harness.compactCalls.length, attempt);
			harness.compactCalls[attempt - 1].onError(new Error("boom"));
			await harness.run("status");
			assert.match(lastInfo(harness), /^state: ready$/m);
		}
		assert.equal(warnings(harness).filter((item) => item.type === "warning" && item.message.includes("boom")).length, 3);
	});
});

test("a broken config warns once per distinct problem, stays untouched, and keeps the last good default", async () => {
	await withAgentDir(async () => {
		const path = configPath();
		const broken = '{\n  "defaultLimit": 250000\n}\n';
		writeFileSync(path, broken);
		const harness = createHarness({ usage: usage(300_000, 1_000_000, 30) });
		await harness.emit({ type: "session_start" });
		assert.equal(warnings(harness).length, 1);
		assert.match(warnings(harness)[0].message, /Edit or delete it/);
		assert.match(warnings(harness)[0].message, /one key, "default"/);
		assert.match(warnings(harness)[0].message, /set to 30%/);

		await harness.run("status");
		assert.match(lastInfo(harness), /^threshold: 30% \(source: default\)$/m);
		assert.match(lastInfo(harness), /^config: invalid \(using last valid 30%\):/m);
		assert.match(lastInfo(harness), /unknown keys: defaultLimit/);
		await harness.run("status");
		assert.equal(warnings(harness).length, 1, "the same problem warns once");

		await harness.emit({ type: "agent_settled", aborted: false });
		assert.equal(harness.compactCalls.length, 1, "the last good default of 30% still triggers at 300k");
		assert.equal(warnings(harness).length, 1);
		assert.equal(readFileSync(path, "utf8"), broken);

		writeFileSync(path, "{not json\n");
		await harness.run("status");
		assert.equal(warnings(harness).length, 2, "a distinct problem warns again");
		assert.equal(readFileSync(path, "utf8"), "{not json\n");
	});
});

test("a broken config keeps the last valid config default", async () => {
	await withAgentDir(async () => {
		const path = configPath();
		writeDefault(path, { kind: "tokens", tokens: 250_000 });
		const harness = createHarness({ usage: usage(100_000, 1_000_000, 10) });
		await harness.emit({ type: "session_start" });
		await harness.run("status");
		assert.match(lastInfo(harness), /^threshold: 250k \(source: config\)$/m);

		writeFileSync(path, "{broken\n");
		await harness.emit({ type: "agent_settled", aborted: false });
		assert.equal(warnings(harness).length, 1);
		await harness.run("status");
		assert.match(lastInfo(harness), /^threshold: 250k \(source: config, last valid\)$/m);
		assert.match(lastInfo(harness), /^config: invalid \(using last valid 250k\):/m);
		await harness.run("status");
		assert.equal(warnings(harness).length, 1);

		harness.state.usage = usage(250_000, 1_000_000, 25);
		await harness.emit({ type: "agent_settled", aborted: false });
		assert.equal(harness.compactCalls.length, 1);
	});
});

test("explicit global query reports a broken config and warns on each request", async () => {
	await withAgentDir(async () => {
		const path = configPath();
		const broken = '{\n  "defaultLimit": 250000\n}\n';
		writeFileSync(path, broken);
		const harness = createHarness({ usage: usage(100_000, 1_000_000, 10) });
		await harness.emit({ type: "session_start" });
		assert.equal(warnings(harness).length, 1);

		await harness.run("global");
		assert.equal(warnings(harness).length, 2);
		assert.match(warnings(harness).at(-1).message, /unknown keys: defaultLimit/);
		assert.match(warnings(harness).at(-1).message, /Edit or delete it/);
		const info = lastInfo(harness);
		assert.match(info, /^Global default: 30% \(source: default, last valid\)$/m);
		assert.match(info, /^config: invalid \(using last valid 30%\):/m);
		assert.equal(readFileSync(path, "utf8"), broken);
	});
});

test("compact-at commands set session choices, write config, and report status fields", async () => {
	await withAgentDir(async () => {
		const path = configPath();
		const harness = createHarness({ usage: usage(100_000, 1_000_000, 10) });
		await harness.emit({ type: "session_start" });

		await harness.run("");
		const initial = lastInfo(harness);
		assert.match(initial, /^threshold: 30% \(source: default\)$/m);
		assert.match(initial, /^resolved: 300k on a 1M window$/m);
		assert.match(initial, /^usage: 100k tokens \(10%\)$/m);
		assert.match(initial, /^state: ready$/m);
		await harness.run("status");
		assert.equal(lastInfo(harness), initial);

		await harness.run("20%");
		assert.deepEqual(harness.appended.at(-1), {
			customType: "pi-compact-at:choice",
			data: { kind: "threshold", threshold: { kind: "percent", percent: 20 } },
		});

		await harness.run("250k");
		assert.deepEqual(harness.appended.at(-1), {
			customType: "pi-compact-at:choice",
			data: { kind: "threshold", threshold: { kind: "tokens", tokens: 250_000 } },
		});
		assert.match(lastInfo(harness), /Session threshold set to 250k \(resolved 250k on a 1M window\)/);
		assert.match(lastInfo(harness), /Applies at the next settled run/);
		await harness.run("status");
		assert.match(lastInfo(harness), /^threshold: 250k \(source: session\)$/m);

		await harness.run("off");
		assert.deepEqual(harness.appended.at(-1).data, { kind: "off" });
		assert.match(lastInfo(harness), /^Session threshold set to off\. Native threshold already clear\.$/);
		await harness.run("status");
		assert.match(lastInfo(harness), /^threshold: off \(source: session\)$/m);
		assert.match(lastInfo(harness), /^resolved: off$/m);

		await harness.run("default");
		assert.deepEqual(harness.appended.at(-1).data, { kind: "default" });
		assert.match(lastInfo(harness), /^Session threshold set to default: 30% \(resolved 300k on a 1M window\)/);
		assert.match(lastInfo(harness), /Applies at the next settled run/);
		await harness.run("status");
		assert.match(lastInfo(harness), /^threshold: 30% \(source: default\)$/m);

		await harness.run("global");
		assert.match(lastInfo(harness), /^Global default: 30% \(source: default\)$/m);

		await harness.run("global 250k");
		assert.equal(readFileSync(path, "utf8"), '{\n  "default": "250k"\n}\n');
		assert.equal(statSync(path).mode & 0o777, 0o600);
		await harness.run("status");
		assert.match(lastInfo(harness), /^threshold: 250k \(source: config\)$/m);

		await harness.run("global off");
		assert.equal(readFileSync(path, "utf8"), '{\n  "default": "off"\n}\n');
		await harness.run("global");
		assert.match(lastInfo(harness), /^Global default: off \(source: config\)$/m);
		await harness.run("status");
		assert.match(lastInfo(harness), /^threshold: off \(source: config\)$/m);

		await harness.run("global default");
		assert.equal(readFileSync(path, "utf8"), '{\n  "default": "30%"\n}\n');
		await harness.run("status");
		assert.match(lastInfo(harness), /^threshold: 30% \(source: config\)$/m);
	});
});

test("status reports unknown resolved threshold and usage when context usage is unavailable", async () => {
	await withAgentDir(async () => {
		const harness = createHarness({ usage: undefined });
		await harness.emit({ type: "session_start" });
		await harness.run("status");
		const text = lastInfo(harness);
		assert.match(text, /^resolved: unknown$/m);
		assert.match(text, /^usage: unknown$/m);
	});
});

test("invalid compact-at input warns and changes nothing", async () => {
	await withAgentDir(async () => {
		const path = configPath();
		writeFileSync(path, '{"default":"250k"}\n');
		const harness = createHarness({ usage: usage(100_000, 1_000_000, 10) });
		await harness.emit({ type: "session_start" });
		const before = readFileSync(path, "utf8");
		const appendedBefore = harness.appended.length;
		for (const args of ["0%", "100%", "49k", "abc", "global nope", "status extra", "default extra"]) {
			await harness.run(args);
			assert.equal(lastNotification(harness).type, "warning", args);
		}
		await harness.run("abc");
		assert.match(lastNotification(harness).message, /status/);
		assert.match(lastNotification(harness).message, /default/);
		assert.match(lastNotification(harness).message, /use 30%/);
		assert.match(lastNotification(harness).message, /global default writes 30%/);
		assert.match(lastNotification(harness).message, /global/);
		await harness.run("20");
		assert.match(lastNotification(harness).message, /50k/);
		assert.match(lastNotification(harness).message, /10M/);
		assert.match(lastNotification(harness).message, /30%/);
		await harness.run("global nope");
		assert.match(lastNotification(harness).message, /default \(30%\)/);
		assert.equal(harness.appended.length, appendedBefore);
		assert.equal(readFileSync(path, "utf8"), before);
		await harness.run("status");
		assert.match(lastInfo(harness), /^threshold: 250k \(source: config\)$/m);
	});
});

test("global writes refuse a broken config and report write failures without claiming success", async () => {
	await withAgentDir(async (dir) => {
		const path = configPath();
		const broken = '{\n  "defaultLimit": 250000\n}\n';
		writeFileSync(path, broken);
		const harness = createHarness({ usage: usage(100_000, 1_000_000, 10) });
		await harness.emit({ type: "session_start" });
		const beforeBrokenWrite = harness.notifications.length;
		await harness.run("global 250k");
		const brokenFailure = lastNotification(harness);
		assert.equal(brokenFailure.type, "warning");
		assert.match(brokenFailure.message, /invalid config/);
		assert.match(brokenFailure.message, /Edit or delete it/);
		assert.equal(readFileSync(path, "utf8"), broken);
		assert.equal(harness.notifications.slice(beforeBrokenWrite).filter((item) => item.type === "info").length, 0);

		process.env.PI_CODING_AGENT_DIR = join(dir, "missing-agent");
		const beforeMissingWrite = harness.notifications.length;
		await harness.run("global 250k");
		const missingFailure = lastNotification(harness);
		assert.equal(missingFailure.type, "warning");
		assert.match(missingFailure.message, /pi-compact-at\.json/);
		assert.equal(harness.notifications.slice(beforeMissingWrite).filter((item) => item.type === "info").length, 0);
	});
});

test("compact-at argument completions cover subcommands and global values", async () => {
	await withAgentDir(async () => {
		const harness = createHarness();
		const command = harness.commands.get("compact-at");
		assert.ok(command);
		assert.match(command.description, /30%/);
		assert.doesNotMatch(command.description, /20%/);
		assert.equal(typeof command.getArgumentCompletions, "function");
		const values = (prefix) => command.getArgumentCompletions(prefix)?.map((item) => item.value) ?? [];
		assert.deepEqual(values("st"), ["status"]);
		assert.deepEqual(values("gl"), ["global"]);
		assert.deepEqual(values("global "), ["global default", "global off", "global 30%", "global 250k", "global 1.5m"]);
		assert.deepEqual(values("global 2"), ["global 250k"]);
		assert.deepEqual(values("global 3"), ["global 30%"]);
		assert.deepEqual(values("3"), ["30%"]);
		assert.equal(command.getArgumentCompletions("nope"), null);
	});
});

test("compact-at off disables compaction until default is restored", async () => {
	await withAgentDir(async () => {
		const harness = createHarness({ usage: usage(500_000, 1_000_000, 50) });
		await harness.emit({ type: "session_start" });
		await harness.run("off");
		await harness.emit({ type: "agent_settled", aborted: false });
		assert.equal(harness.compactCalls.length, 0);

		await harness.run("default");
		await harness.emit({ type: "agent_settled", aborted: false });
		assert.equal(harness.compactCalls.length, 1);
	});
});

test("reserveTokensFor matches pi shouldCompact at >= limit and rejects invalid windows", () => {
	assert.equal(reserveTokensFor({ kind: "percent", percent: 20 }, 1_000_000), 800_001);
	assert.equal(reserveTokensFor(DEFAULT_THRESHOLD, 1_000_000), 700_001);
	assert.equal(reserveTokensFor({ kind: "tokens", tokens: 250_000 }, 1_000_000), 750_001);
	assert.equal(reserveTokensFor({ kind: "tokens", tokens: 1_500_000 }, 1_000_000), 0);
	assert.equal(reserveTokensFor(null, 1_000_000), null);
	for (const window of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, 100_000.5, 1e20]) {
		assert.equal(reserveTokensFor({ kind: "percent", percent: 20 }, window), null, String(window));
		assert.equal(reserveTokensFor({ kind: "tokens", tokens: 250_000 }, window), null, String(window));
	}
});

test("native apply preserves unrelated settings and override fields, then off restores them", async () => {
	await withAgentDir(async () => {
		const settingsPath = nativeSettingsPath();
		const statePath = nativeStatePath();
		const original = {
			theme: "dark",
			compaction: {
				keepRecentTokens: 20_000,
				modelOverrides: {
					"other/model": { reserveTokens: 123, keepRecentTokens: 5_000 },
					"test/model": { reserveTokens: 999, keepRecentTokens: 15_000 },
				},
			},
		};
		writeFileSync(settingsPath, `${JSON.stringify(original, null, 2)}\n`);
		const model = { provider: "test", id: "model", contextWindow: 1_000_000 };

		let result = applyNativeThreshold(model, { kind: "percent", percent: 20 });
		assert.deepEqual(result, { ok: true, changed: true, reserveTokens: 800_001, warnings: [] });
		let settings = JSON.parse(readFileSync(settingsPath, "utf8"));
		assert.equal(settings.theme, "dark");
		assert.equal(settings.compaction.keepRecentTokens, 20_000);
		assert.deepEqual(settings.compaction.modelOverrides["other/model"], { reserveTokens: 123, keepRecentTokens: 5_000 });
		assert.deepEqual(settings.compaction.modelOverrides["test/model"], { reserveTokens: 800_001, keepRecentTokens: 15_000 });
		assert.deepEqual(JSON.parse(readFileSync(statePath, "utf8")), {
			models: { "test/model": { previous: 999, applied: 800_001 } },
		});
		assert.deepEqual(readNativeReserve(model), { ok: true, reserveTokens: 800_001 });
		assert.equal(existsSync(`${settingsPath}.lock`), false);

		result = applyNativeThreshold(model, { kind: "tokens", tokens: 250_000 });
		assert.deepEqual(result, { ok: true, changed: true, reserveTokens: 750_001, warnings: [] });
		settings = JSON.parse(readFileSync(settingsPath, "utf8"));
		assert.equal(settings.compaction.modelOverrides["test/model"].reserveTokens, 750_001);
		assert.deepEqual(JSON.parse(readFileSync(statePath, "utf8")), {
			models: { "test/model": { previous: 999, applied: 750_001 } },
		});

		result = applyNativeThreshold(model, null);
		assert.equal(result.ok, true);
		if (result.ok) {
			assert.equal(result.changed, true);
			assert.equal(result.reserveTokens, null);
			assert.deepEqual(result.warnings, [
				"left other/model reserveTokens unchanged because pi-compact-at has no recorded previous value for it; remove it from settings.json if it is not yours",
			]);
		}
		assert.deepEqual(JSON.parse(readFileSync(settingsPath, "utf8")), original);
		assert.deepEqual(JSON.parse(readFileSync(statePath, "utf8")), { models: {} });
	});
});

test("native apply on empty settings creates the override and off removes only our containers", async () => {
	await withAgentDir(async () => {
		const settingsPath = nativeSettingsPath();
		const statePath = nativeStatePath();
		const modelA = { provider: "a", id: "m", contextWindow: 1_000_000 };
		const modelB = { provider: "b", id: "m", contextWindow: 500_000 };

		assert.deepEqual(applyNativeThreshold(modelA, { kind: "percent", percent: 20 }), {
			ok: true,
			changed: true,
			reserveTokens: 800_001,
			warnings: [],
		});
		assert.deepEqual(applyNativeThreshold(modelB, { kind: "tokens", tokens: 250_000 }), {
			ok: true,
			changed: true,
			reserveTokens: 250_001,
			warnings: [],
		});
		let state = JSON.parse(readFileSync(statePath, "utf8"));
		assert.deepEqual(state, {
			models: {
				"a/m": { previous: null, applied: 800_001 },
				"b/m": { previous: null, applied: 250_001 },
			},
		});

		const result = applyNativeThreshold(modelA, null);
		assert.deepEqual(result, { ok: true, changed: true, reserveTokens: null, warnings: [] });
		assert.deepEqual(JSON.parse(readFileSync(settingsPath, "utf8")), {});
		state = JSON.parse(readFileSync(statePath, "utf8"));
		assert.deepEqual(state, { models: {} });
	});
});

test("native off leaves external edits untouched and warns for unowned overrides", async () => {
	await withAgentDir(async () => {
		const settingsPath = nativeSettingsPath();
		const statePath = nativeStatePath();
		const model = { provider: "test", id: "model", contextWindow: 1_000_000 };
		applyNativeThreshold(model, { kind: "percent", percent: 20 });
		const settings = JSON.parse(readFileSync(settingsPath, "utf8"));
		settings.compaction.modelOverrides["test/model"].reserveTokens = 111_111;
		writeFileSync(settingsPath, `${JSON.stringify(settings, null, 2)}\n`);

		const edited = applyNativeThreshold(model, null);
		assert.equal(edited.ok, true);
		if (edited.ok) {
			assert.equal(edited.changed, false);
			assert.match(edited.warnings.join(" "), /left test\/model reserveTokens unchanged/);
		}
		assert.equal(
			JSON.parse(readFileSync(settingsPath, "utf8")).compaction.modelOverrides["test/model"].reserveTokens,
			111_111,
		);
		assert.deepEqual(JSON.parse(readFileSync(statePath, "utf8")), { models: {} });

		writeFileSync(
			settingsPath,
			`${JSON.stringify({ compaction: { modelOverrides: { "host/only": { reserveTokens: 424_242 } } } }, null, 2)}\n`,
		);
		applyNativeThreshold(model, { kind: "percent", percent: 20 });
		const off = applyNativeThreshold(model, null);
		assert.equal(off.ok, true);
		if (off.ok) {
			assert.match(off.warnings.join(" "), /left host\/only reserveTokens unchanged/);
		}
		assert.deepEqual(JSON.parse(readFileSync(settingsPath, "utf8")), {
			compaction: { modelOverrides: { "host/only": { reserveTokens: 424_242 } } },
		});
	});
});

test("native apply treats an existing override with no sidecar entry as host previous", async () => {
	await withAgentDir(async () => {
		const settingsPath = nativeSettingsPath();
		const statePath = nativeStatePath();
		writeFileSync(
			settingsPath,
			`${JSON.stringify({ compaction: { modelOverrides: { "test/model": { reserveTokens: 555 } } } }, null, 2)}\n`,
		);
		const model = { provider: "test", id: "model", contextWindow: 1_000_000 };
		applyNativeThreshold(model, { kind: "percent", percent: 20 });
		assert.deepEqual(JSON.parse(readFileSync(statePath, "utf8")), {
			models: { "test/model": { previous: 555, applied: 800_001 } },
		});
		applyNativeThreshold(model, null);
		assert.deepEqual(JSON.parse(readFileSync(settingsPath, "utf8")), {
			compaction: { modelOverrides: { "test/model": { reserveTokens: 555 } } },
		});
	});
});

test("native apply refuses malformed settings, sidecar, and invalid windows", async () => {
	await withAgentDir(async () => {
		const settingsPath = nativeSettingsPath();
		const statePath = nativeStatePath();
		const model = { provider: "test", id: "model", contextWindow: 1_000_000 };
		const invalidWindow = { provider: "test", id: "model", contextWindow: 0 };

		const invalid = applyNativeThreshold(invalidWindow, { kind: "percent", percent: 20 });
		assert.equal(invalid.ok, false);
		if (!invalid.ok) assert.match(invalid.error, /invalid context window/);
		assert.equal(existsSync(settingsPath), false);
		assert.equal(existsSync(statePath), false);

		const brokenSettings = "{not json\n";
		writeFileSync(settingsPath, brokenSettings);
		const broken = applyNativeThreshold(model, { kind: "percent", percent: 20 });
		assert.equal(broken.ok, false);
		if (!broken.ok) assert.match(broken.error, /not valid JSON/);
		assert.equal(readFileSync(settingsPath, "utf8"), brokenSettings);
		assert.equal(existsSync(statePath), false);

		writeFileSync(settingsPath, '{"compaction":[]}\n');
		const shape = applyNativeThreshold(model, { kind: "percent", percent: 20 });
		assert.equal(shape.ok, false);
		if (!shape.ok) assert.match(shape.error, /compaction must be an object/);

		writeFileSync(settingsPath, '{"theme":"dark"}\n');
		const brokenState = "{bad\n";
		writeFileSync(statePath, brokenState);
		const sidecar = applyNativeThreshold(model, { kind: "percent", percent: 20 });
		assert.equal(sidecar.ok, false);
		if (!sidecar.ok) assert.match(sidecar.error, /not valid JSON/);
		assert.equal(readFileSync(settingsPath, "utf8"), '{"theme":"dark"}\n');
		assert.equal(readFileSync(statePath, "utf8"), brokenState);

	});
});

test("native invalid window restores a previously applied override", async () => {
	await withAgentDir(async () => {
		const settingsPath = nativeSettingsPath();
		const statePath = nativeStatePath();
		const model = { provider: "test", id: "model", contextWindow: 1_000_000 };
		applyNativeThreshold(model, { kind: "percent", percent: 20 });
		const invalid = applyNativeThreshold({ ...model, contextWindow: 0 }, { kind: "tokens", tokens: 250_000 });
		assert.equal(invalid.ok, false);
		if (!invalid.ok) assert.match(invalid.error, /invalid context window/);
		assert.deepEqual(JSON.parse(readFileSync(settingsPath, "utf8")), {});
		assert.deepEqual(JSON.parse(readFileSync(statePath, "utf8")), { models: {} });
	});
});

test("session_start syncs the native threshold, commands reload, and status reports native state", async () => {
	await withAgentDir(async () => {
		const model = { provider: "test", id: "model", contextWindow: 1_000_000 };
		const harness = createHarness({ model, usage: usage(100_000, 1_000_000, 10) });
		await harness.emit({ type: "session_start" });
		assert.deepEqual(JSON.parse(readFileSync(nativeSettingsPath(), "utf8")), {
			compaction: { modelOverrides: { "test/model": { reserveTokens: 700_001 } } },
		});
		assert.deepEqual(JSON.parse(readFileSync(nativeStatePath(), "utf8")), {
			models: { "test/model": { previous: null, applied: 700_001 } },
		});
		assert.equal(harness.reloadCalls.length, 0);
		assert.match(lastInfo(harness), /wrote native compaction threshold for test\/model/);
		assert.match(lastInfo(harness), /\/reload/);

		await harness.run("status");
		assert.match(lastInfo(harness), /^native: pending \/reload \(file has 700001 for test\/model; run \/reload when idle to activate mid-run compaction\)$/m);

		await harness.run("250k");
		assert.deepEqual(JSON.parse(readFileSync(nativeSettingsPath(), "utf8")), {
			compaction: { modelOverrides: { "test/model": { reserveTokens: 750_001 } } },
		});
		assert.deepEqual(JSON.parse(readFileSync(nativeStatePath(), "utf8")), {
			models: { "test/model": { previous: null, applied: 750_001 } },
		});
		assert.equal(harness.reloadCalls.length, 1);
		assert.match(lastInfo(harness), /Reloading pi to apply mid-run compaction/);

		await harness.run("status");
		assert.match(lastInfo(harness), /^native: applied \(reserve 750001 for test\/model\)$/m);

		await harness.run("off");
		assert.deepEqual(JSON.parse(readFileSync(nativeSettingsPath(), "utf8")), {});
		assert.deepEqual(JSON.parse(readFileSync(nativeStatePath(), "utf8")), { models: {} });
		assert.equal(harness.reloadCalls.length, 2);
		assert.match(lastInfo(harness), /^Session threshold set to off\. Reloading pi to disable mid-run compaction\.$/m);
		await harness.run("status");
		assert.match(lastInfo(harness), /^native: off \(no override for test\/model\)$/m);

		await harness.run("default");
		assert.deepEqual(JSON.parse(readFileSync(nativeSettingsPath(), "utf8")), {
			compaction: { modelOverrides: { "test/model": { reserveTokens: 700_001 } } },
		});
		assert.equal(harness.reloadCalls.length, 3);
	});
});

test("status reports pending reload when the native file differs", async () => {
	await withAgentDir(async () => {
		const model = { provider: "test", id: "model", contextWindow: 1_000_000 };
		const harness = createHarness({ model, usage: usage(100_000, 1_000_000, 10) });
		await harness.emit({ type: "session_start" });
		writeFileSync(nativeSettingsPath(), "{}\n");
		await harness.run("status");
		assert.match(lastInfo(harness), /^native: pending \/reload \(file has none, needs 700001 for test\/model; run \/compact-at 30% to resync\)$/m);
	});
});

test("model_select writes the new model's native override and off restores all models", async () => {
	await withAgentDir(async () => {
		const modelA = { provider: "test", id: "model", contextWindow: 1_000_000 };
		const harness = createHarness({ model: modelA, usage: usage(100_000, 1_000_000, 10) });
		await harness.emit({ type: "session_start" });
		harness.state.model = { provider: "test", id: "model2", contextWindow: 500_000 };
		await harness.emit({ type: "model_select" });
		assert.deepEqual(JSON.parse(readFileSync(nativeSettingsPath(), "utf8")), {
			compaction: {
				modelOverrides: {
					"test/model": { reserveTokens: 700_001 },
					"test/model2": { reserveTokens: 350_001 },
				},
			},
		});
		assert.equal(harness.reloadCalls.length, 0);
		assert.match(lastInfo(harness), /wrote native compaction threshold for test\/model2/);

		await harness.run("off");
		assert.deepEqual(JSON.parse(readFileSync(nativeSettingsPath(), "utf8")), {});
		assert.deepEqual(JSON.parse(readFileSync(nativeStatePath(), "utf8")), { models: {} });
		assert.equal(harness.reloadCalls.length, 1);
	});
});

test("agent_settled fallback still compacts when the native override was written but not reloaded", async () => {
	await withAgentDir(async () => {
		const model = { provider: "test", id: "model", contextWindow: 1_000_000 };
		const harness = createHarness({ model, usage: usage(300_000, 1_000_000, 30) });
		await harness.emit({ type: "session_start" });
		assert.equal(harness.reloadCalls.length, 0);
		await harness.emit({ type: "agent_settled", aborted: false });
		assert.equal(harness.compactCalls.length, 1);
	});
});

test("native threshold compaction tracks futility, cancels after two, and resets below threshold", async () => {
	await withAgentDir(async () => {
		const model = { provider: "test", id: "model", contextWindow: 1_000_000 };
		const harness = createHarness({ model, usage: usage(300_000, 1_000_000, 30) });
		await harness.emit({ type: "session_start" });

		assert.equal(await harness.emit({ type: "session_before_compact", reason: "threshold" }), undefined);
		await harness.run("status");
		assert.match(lastInfo(harness), /^state: awaiting result$/m);
		await harness.emit({ type: "turn_end", turnIndex: 0 });
		assert.equal(warnings(harness).filter((item) => /futile/.test(item.message)).length, 0);

		await harness.emit({ type: "session_before_compact", reason: "threshold" });
		await harness.emit({ type: "turn_end", turnIndex: 1 });
		assert.equal(warnings(harness).filter((item) => /after 2 futile compactions/.test(item.message)).length, 1);
		await harness.run("status");
		assert.match(lastInfo(harness), /^state: stopped after 2 futile compactions/m);

		assert.deepEqual(await harness.emit({ type: "session_before_compact", reason: "threshold" }), { cancel: true });
		assert.equal(await harness.emit({ type: "session_before_compact", reason: "manual" }), undefined);
		assert.equal(await harness.emit({ type: "session_before_compact", reason: "overflow" }), undefined);

		harness.state.usage = usage(100_000, 1_000_000, 10);
		await harness.emit({ type: "turn_end", turnIndex: 2 });
		await harness.run("status");
		assert.match(lastInfo(harness), /^state: ready$/m);
		assert.equal(await harness.emit({ type: "session_before_compact", reason: "threshold" }), undefined);
	});
});

test("native compaction failures clear awaiting, warn once, and aborted events do not count as futile", async () => {
	await withAgentDir(async () => {
		const model = { provider: "test", id: "model", contextWindow: 1_000_000 };
		const harness = createHarness({ model, usage: usage(300_000, 1_000_000, 30) });
		await harness.emit({ type: "session_start" });

		await harness.emit({ type: "session_before_compact", reason: "threshold" });
		await harness.emit({
			type: "session_compact_failed",
			reason: "threshold",
			aborted: true,
		});
		assert.equal(warnings(harness).filter((item) => item.message.includes("compaction failed")).length, 0);
		await harness.run("status");
		assert.match(lastInfo(harness), /^state: ready$/m);
		await harness.emit({ type: "turn_end", turnIndex: 0 });
		await harness.run("status");
		assert.match(lastInfo(harness), /^state: ready$/m);

		await harness.emit({ type: "session_before_compact", reason: "threshold" });
		await harness.emit({
			type: "session_compact_failed",
			reason: "threshold",
			aborted: true,
		});
		await harness.run("status");
		assert.match(lastInfo(harness), /^state: ready$/m);
		await harness.emit({ type: "turn_end", turnIndex: 1 });
		await harness.run("status");
		assert.match(lastInfo(harness), /^state: ready$/m);
		assert.equal(warnings(harness).filter((item) => /after 2 futile compactions/.test(item.message)).length, 0);

		for (const turnIndex of [2, 3]) {
			await harness.emit({ type: "session_before_compact", reason: "threshold" });
			await harness.emit({
				type: "session_compact_failed",
				reason: "threshold",
				aborted: false,
				errorMessage: "boom",
			});
			await harness.run("status");
			assert.match(lastInfo(harness), /^state: ready$/m);
			assert.equal(warnings(harness).filter((item) => item.message.includes("boom")).length, turnIndex - 1);
			await harness.emit({ type: "turn_end", turnIndex });
			await harness.run("status");
			assert.match(lastInfo(harness), /^state: ready$/m);
		}
		assert.equal(warnings(harness).filter((item) => item.message.includes("boom")).length, 2);
		assert.equal(warnings(harness).filter((item) => /after 2 futile compactions/.test(item.message)).length, 0);
		assert.equal(await harness.emit({ type: "session_before_compact", reason: "threshold" }), undefined);
	});
});

test("invalid active model window warns and leaves status native unavailable", async () => {
	await withAgentDir(async () => {
		const model = { provider: "test", id: "model", contextWindow: 0 };
		const harness = createHarness({ model, usage: usage(100_000, 0, 0) });
		await harness.emit({ type: "session_start" });
		assert.equal(existsSync(nativeSettingsPath()), false);
		assert.match(warnings(harness).at(-1).message, /invalid context window/);
		await harness.run("status");
		assert.match(lastInfo(harness), /^native: unavailable \(invalid context window for test\/model;/m);
	});
});

test("native threshold before-compact hook does not cancel pi's own compaction when the extension is off", async () => {
	await withAgentDir(async () => {
		const model = { provider: "test", id: "model", contextWindow: 1_000_000 };
		const harness = createHarness({ model, usage: usage(300_000, 1_000_000, 30) });
		await harness.emit({ type: "session_start" });
		await harness.run("off");
		assert.equal(await harness.emit({ type: "session_before_compact", reason: "threshold" }), undefined);
	});
});

test("native apply rejects wrong JSON shapes without touching either file", async () => {
	await withAgentDir(async () => {
		const settingsPath = nativeSettingsPath();
		const statePath = nativeStatePath();
		const model = { provider: "test", id: "model", contextWindow: 1_000_000 };

		const settingsShapes = [
			["[]\n", /must be a JSON object/],
			['{"compaction":[]}\n', /compaction must be an object/],
			['{"compaction":{"modelOverrides":[]}}\n', /modelOverrides must be an object/],
			['{"compaction":{"modelOverrides":{"test/model":[]}}}\n', /test\/model must be an object/],
			['{"compaction":{"modelOverrides":{"test/model":{"reserveTokens":"800001"}}}}\n', /reserveTokens must be a non-negative integer/],
		];
		for (const [content, pattern] of settingsShapes) {
			writeFileSync(settingsPath, content);
			if (existsSync(statePath)) rmSync(statePath);
			const result = applyNativeThreshold(model, { kind: "percent", percent: 20 });
			assert.equal(result.ok, false, content);
			if (!result.ok) assert.match(result.error, pattern, content);
			assert.equal(readFileSync(settingsPath, "utf8"), content, content);
			assert.equal(existsSync(statePath), false, content);
		}

		const stateShapes = [
			"[]\n",
			"{}\n",
			'{"models":[]}\n',
			'{"models":{"test/model":"bad"}}\n',
			'{"models":{"test/model":{"previous":"x","applied":1}}}\n',
			'{"models":{"test/model":{"previous":null,"applied":1.5}}}\n',
			'{"models":{"test/model":{"previous":null,"applied":-1}}}\n',
		];
		for (const content of stateShapes) {
			writeFileSync(settingsPath, '{"theme":"dark"}\n');
			writeFileSync(statePath, content);
			const result = applyNativeThreshold(model, { kind: "percent", percent: 20 });
			assert.equal(result.ok, false, content);
			assert.equal(readFileSync(settingsPath, "utf8"), '{"theme":"dark"}\n', content);
			assert.equal(readFileSync(statePath, "utf8"), content, content);
		}
	});
});

test("native writes refuse a fresh lock and reclaim a stale lock", async () => {
	await withAgentDir(async () => {
		const settingsPath = nativeSettingsPath();
		const statePath = nativeStatePath();
		const model = { provider: "test", id: "model", contextWindow: 1_000_000 };
		writeFileSync(settingsPath, '{"theme":"dark"}\n');
		mkdirSync(`${settingsPath}.lock`);
		const blocked = applyNativeThreshold(model, { kind: "percent", percent: 20 });
		assert.equal(blocked.ok, false);
		if (!blocked.ok) assert.match(blocked.error, /cannot lock/);
		assert.equal(readFileSync(settingsPath, "utf8"), '{"theme":"dark"}\n');
		assert.equal(existsSync(statePath), false);
		assert.equal(existsSync(`${settingsPath}.lock`), true);

		const old = new Date(Date.now() - 20_000);
		utimesSync(`${settingsPath}.lock`, old, old);
		const reclaimed = applyNativeThreshold(model, { kind: "percent", percent: 20 });
		assert.equal(reclaimed.ok, true);
		if (reclaimed.ok) assert.equal(reclaimed.changed, true);
		assert.equal(existsSync(`${settingsPath}.lock`), false);
		assert.deepEqual(JSON.parse(readFileSync(settingsPath, "utf8")), {
			theme: "dark",
			compaction: { modelOverrides: { "test/model": { reserveTokens: 800_001 } } },
		});
	});
});

test("native reserve and apply reject fractional and huge context windows", async () => {
	await withAgentDir(async () => {
		const settingsPath = nativeSettingsPath();
		const statePath = nativeStatePath();
		for (const contextWindow of [100_000.5, 1e20]) {
			assert.equal(reserveTokensFor({ kind: "percent", percent: 20 }, contextWindow), null, String(contextWindow));
			assert.equal(reserveTokensFor({ kind: "tokens", tokens: 250_000 }, contextWindow), null, String(contextWindow));
			const result = applyNativeThreshold({ provider: "test", id: "model", contextWindow }, { kind: "percent", percent: 20 });
			assert.equal(result.ok, false, String(contextWindow));
			if (!result.ok) assert.match(result.error, /invalid context window/);
			assert.equal(existsSync(settingsPath), false, String(contextWindow));
			assert.equal(existsSync(statePath), false, String(contextWindow));
		}

		const model = { provider: "test", id: "model", contextWindow: 1_000_000 };
		applyNativeThreshold(model, { kind: "percent", percent: 20 });
		const invalid = applyNativeThreshold({ ...model, contextWindow: 100_000.5 }, { kind: "percent", percent: 20 });
		assert.equal(invalid.ok, false);
		assert.deepEqual(JSON.parse(readFileSync(settingsPath, "utf8")), {});
		assert.deepEqual(JSON.parse(readFileSync(statePath, "utf8")), { models: {} });
	});
});

test("model switch resets futility even when the threshold value is unchanged", async () => {
	await withAgentDir(async () => {
		const modelA = { provider: "test", id: "a", contextWindow: 1_000_000 };
		const harness = createHarness({ model: modelA, usage: usage(300_000, 1_000_000, 30) });
		await harness.emit({ type: "session_start" });
		await harness.emit({ type: "session_before_compact", reason: "threshold" });
		await harness.emit({ type: "turn_end", turnIndex: 0 });
		await harness.emit({ type: "session_before_compact", reason: "threshold" });
		await harness.emit({ type: "turn_end", turnIndex: 1 });
		await harness.run("status");
		assert.match(lastInfo(harness), /^state: stopped after 2 futile compactions/m);
		assert.deepEqual(await harness.emit({ type: "session_before_compact", reason: "threshold" }), { cancel: true });

		harness.state.model = { provider: "test", id: "b", contextWindow: 200_000 };
		harness.state.usage = usage(60_000, 200_000, 30);
		await harness.emit({ type: "model_select" });
		await harness.run("status");
		assert.match(lastInfo(harness), /^state: ready$/m);
		assert.equal(await harness.emit({ type: "session_before_compact", reason: "threshold" }), undefined);
		await harness.emit({ type: "turn_end", turnIndex: 2 });
		await harness.run("status");
		assert.match(lastInfo(harness), /^state: ready$/m);
	});
});

test("threshold change while busy writes the file and asks for /reload without reloading", async () => {
	await withAgentDir(async () => {
		const model = { provider: "test", id: "model", contextWindow: 1_000_000 };
		const harness = createHarness({ model, usage: usage(100_000, 1_000_000, 10), idle: false });
		await harness.emit({ type: "session_start" });
		assert.equal(harness.reloadCalls.length, 0);

		await harness.run("250k");
		assert.equal(harness.reloadCalls.length, 0);
		assert.match(lastInfo(harness), /Run \/reload after the current run or compaction finishes to apply mid-run compaction/);
		assert.deepEqual(JSON.parse(readFileSync(nativeSettingsPath(), "utf8")), {
			compaction: { modelOverrides: { "test/model": { reserveTokens: 750_001 } } },
		});
		await harness.run("status");
		assert.match(
			lastInfo(harness),
			/^native: pending \/reload \(file has 750001 for test\/model; run \/reload when idle to activate mid-run compaction\)$/m,
		);

		harness.state.idle = true;
		await harness.run("250k");
		assert.equal(harness.reloadCalls.length, 1);
		assert.match(lastInfo(harness), /Reloading pi to apply mid-run compaction/);
		await harness.run("status");
		assert.match(lastInfo(harness), /^native: applied \(reserve 750001 for test\/model\)$/m);
	});
});

test("off notifications say disable and session restore reports removing the native override", async () => {
	await withAgentDir(async () => {
		const model = { provider: "test", id: "model", contextWindow: 1_000_000 };
		const harness = createHarness({ model, usage: usage(100_000, 1_000_000, 10) });
		await harness.emit({ type: "session_start" });
		await harness.run("250k");
		assert.equal(harness.reloadCalls.length, 1);
		await harness.run("off");
		assert.equal(harness.reloadCalls.length, 2);
		assert.match(lastInfo(harness), /^Session threshold set to off\. Reloading pi to disable mid-run compaction\.$/m);
		assert.deepEqual(JSON.parse(readFileSync(nativeSettingsPath(), "utf8")), {});
		await harness.run("status");
		assert.match(lastInfo(harness), /^native: off \(no override for test\/model\)$/m);

		applyNativeThreshold(model, { kind: "percent", percent: 20 });
		const resumed = createHarness({
			branch: [{ type: "custom", customType: "pi-compact-at:choice", data: { kind: "off" } }],
			model,
			usage: usage(100_000, 1_000_000, 10),
		});
		await resumed.emit({ type: "session_start" });
		assert.deepEqual(JSON.parse(readFileSync(nativeSettingsPath(), "utf8")), {});
		assert.match(
			lastInfo(resumed),
			/^pi-compact-at: restored native compaction settings for test\/model; run \/reload to disable mid-run compaction\. Mid-run compaction at the previous threshold stays active until \/reload\.$/m,
		);
	});
});

test("session_start on reload clears pending native reload without rewriting", async () => {
	await withAgentDir(async () => {
		const model = { provider: "test", id: "model", contextWindow: 1_000_000 };
		const harness = createHarness({ model, usage: usage(100_000, 1_000_000, 10) });
		await harness.emit({ type: "session_start" });
		await harness.run("status");
		assert.match(lastInfo(harness), /^native: pending \/reload/m);
		const notificationsBefore = harness.notifications.length;
		await harness.emit({ type: "session_start", reason: "reload" });
		assert.equal(harness.notifications.length, notificationsBefore);
		await harness.run("status");
		assert.match(lastInfo(harness), /^native: applied \(reserve 700001 for test\/model\)$/m);
	});
});

test("status reports native unavailable without a model and unknown for malformed settings", async () => {
	await withAgentDir(async () => {
		const noModel = createHarness({ usage: usage(100_000, 1_000_000, 10) });
		await noModel.emit({ type: "session_start" });
		await noModel.run("status");
		assert.match(lastInfo(noModel), /^native: unavailable \(no active model\)$/m);

		const settingsPath = nativeSettingsPath();
		writeFileSync(settingsPath, '{"compaction":[]}\n');
		const model = { provider: "test", id: "model", contextWindow: 1_000_000 };
		const harness = createHarness({ model, usage: usage(100_000, 1_000_000, 10) });
		await harness.emit({ type: "session_start" });
		assert.match(warnings(harness).at(-1).message, /compaction must be an object/);
		await harness.run("status");
		assert.match(lastInfo(harness), /^native: unknown \(.*compaction must be an object;/m);
	});
});

test("a reload that does not emit session_start keeps the native threshold pending", async () => {
	await withAgentDir(async () => {
		const model = { provider: "test", id: "model", contextWindow: 1_000_000 };
		const harness = createHarness({
			model,
			usage: usage(100_000, 1_000_000, 10),
			reloadSkipsSessionStart: true,
		});
		await harness.emit({ type: "session_start" });
		await harness.run("250k");
		assert.equal(harness.reloadCalls.length, 1);
		assert.match(lastInfo(harness), /Reloading pi to apply mid-run compaction\./);
		await harness.run("status");
		assert.match(
			lastInfo(harness),
			/^native: pending \/reload \(file has 750001 for test\/model; run \/reload when idle to activate mid-run compaction\)$/m,
		);
	});
});

test("busy off copy says the previous threshold stays active until reload", async () => {
	await withAgentDir(async () => {
		const model = { provider: "test", id: "model", contextWindow: 1_000_000 };
		const harness = createHarness({ model, usage: usage(100_000, 1_000_000, 10), idle: false });
		await harness.emit({ type: "session_start" });
		await harness.run("off");
		assert.equal(harness.reloadCalls.length, 0);
		assert.match(
			lastInfo(harness),
			/^Session threshold set to off\. Run \/reload after the current run or compaction finishes to disable mid-run compaction\. Mid-run compaction at the previous threshold stays active until then\.$/m,
		);
		assert.deepEqual(JSON.parse(readFileSync(nativeSettingsPath(), "utf8")), {});
		await harness.run("status");
		assert.match(
			lastInfo(harness),
			/^native: pending \/reload \(no override for test\/model; run \/reload when idle to disable mid-run compaction\)$/m,
		);
	});
});

test("a throwing reload warns and keeps the native threshold pending", async () => {
	await withAgentDir(async () => {
		const model = { provider: "test", id: "model", contextWindow: 1_000_000 };
		const harness = createHarness({ model, usage: usage(100_000, 1_000_000, 10), reloadThrows: true });
		await harness.emit({ type: "session_start" });
		await harness.run("250k");
		assert.equal(harness.reloadCalls.length, 1);
		assert.match(lastNotification(harness).message, /reload failed: reload refused/);
		await harness.run("status");
		assert.match(
			lastInfo(harness),
			/^native: pending \/reload \(file has 750001 for test\/model; run \/reload when idle to activate mid-run compaction\)$/m,
		);
	});
});

const DRAFT_USAGE = {
	input: 10,
	output: 5,
	cacheRead: 0,
	cacheWrite: 0,
	totalTokens: 15,
	cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
};

function entryLabel(label) {
	return label.padEnd(40, "x");
}

function linkedEntries(entries) {
	return entries.map((entry, index) => ({
		...entry,
		parentId: index === 0 ? null : entries[index - 1].id,
		timestamp: entry.timestamp ?? "2026-01-01T00:00:00.000Z",
	}));
}

function precomputeUserEntry(id) {
	return { type: "message", id, message: { role: "user", content: entryLabel(id), timestamp: 0 } };
}

function precomputeAssistantEntry(id) {
	return {
		type: "message",
		id,
		message: {
			role: "assistant",
			content: [{ type: "text", text: entryLabel(id) }],
			api: "openai-completions",
			provider: "test",
			model: "test-model",
			usage: {
				input: 0,
				output: 0,
				cacheRead: 0,
				cacheWrite: 0,
				totalTokens: 0,
				cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
			},
			stopReason: "stop",
			timestamp: 0,
		},
	};
}

function precomputeBranch() {
	return linkedEntries([
		precomputeUserEntry("u1"),
		precomputeAssistantEntry("a1"),
		precomputeUserEntry("u2"),
		precomputeAssistantEntry("a2"),
	]);
}

function editedPrecomputeBranch() {
	return linkedEntries([
		precomputeUserEntry("u1"),
		precomputeAssistantEntry("a1"),
		precomputeUserEntry("u2"),
		precomputeAssistantEntry("a2"),
		{ type: "context_edit", id: "ce1", targetId: "u1", replacement: null },
	]);
}

function precomputeSettings(extra = {}) {
	return { compaction: { keepRecentTokens: 15, ...extra } };
}

function createFakeSummarizer(availability = () => ({ ok: true })) {
	const calls = [];
	const pending = [];
	const summarizer = {
		availability(ctx) {
			return availability(ctx);
		},
		summarize(plan, signal) {
			calls.push({ plan, signal });
			return new Promise((resolve, reject) => {
				pending.push({ plan, signal, resolve, reject });
				signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
			});
		},
	};
	return {
		summarizer,
		calls,
		pending,
		resolve(index, result) {
			pending[index].resolve(result);
		},
		reject(index, error) {
			pending[index].reject(error);
		},
	};
}

function draftResult(plan, overrides = {}) {
	return {
		summary: "background summary",
		firstKeptEntryId: plan.firstKeptEntryId,
		details: { readFiles: ["/notes.md"], modifiedFiles: [] },
		usage: DRAFT_USAGE,
		...overrides,
	};
}

async function flushMicrotasks() {
	await new Promise((resolve) => setImmediate(resolve));
}

function completedTurnEvent(overrides = {}) {
	return {
		type: "turn_end",
		turnIndex: 0,
		outcome: "completed",
		message: { role: "assistant", content: [], stopReason: "stop", timestamp: 0 },
		entries: [],
		...overrides,
	};
}

async function startPreparing(options = {}) {
	const fake = options.fake ?? createFakeSummarizer();
	const branch = options.branch ?? precomputeBranch();
	const harness = createHarness({
		branch,
		usage: options.usage ?? usage(100_000, 1_000_000, 10),
		settings: options.settings ?? precomputeSettings(),
		model: options.model,
		summarizer: options.summarizer ?? fake.summarizer,
	});
	await harness.emit({ type: "session_start" });
	const plan = planPrecompute(branch, 15);
	assert.ok(plan, "test branch has a precompute plan");
	harness.state.usage = usage(250_000, 1_000_000, 25);
	await harness.emit(completedTurnEvent());
	assert.equal(fake.calls.length, 1, "one background summary started in band");
	return { harness, fake, branch, plan };
}

async function holdSummary(options = {}) {
	const state = await startPreparing(options);
	const result = draftResult(state.plan, options.result);
	state.fake.resolve(0, result);
	await flushMicrotasks();
	return { ...state, result };
}

function singlePrecomputeLine(harness) {
	const text = lastInfo(harness);
	const lines = text.split("\n");
	const precomputeLines = lines.filter((line) => line.startsWith("precompute:"));
	assert.equal(precomputeLines.length, 1, "status has exactly one precompute line");
	const stateIndex = lines.findIndex((line) => line.startsWith("state:"));
	const precomputeIndex = lines.findIndex((line) => line.startsWith("precompute:"));
	const nativeIndex = lines.findIndex((line) => line.startsWith("native:"));
	assert.ok(stateIndex >= 0, "status has a state line");
	assert.equal(precomputeIndex, stateIndex + 1, "precompute line follows state line");
	assert.ok(nativeIndex > precomputeIndex, "precompute line precedes native line");
	return precomputeLines[0];
}

test("completed turn_end at threshold applies the held background summary without a summarizer call", async () => {
	await withAgentDir(async () => {
		const { harness, fake, plan } = await startPreparing();
		const summaryTokens = estimateSummaryTokens("background summary");
		await harness.run("status");
		assert.equal(singlePrecomputeLine(harness), "precompute: preparing (background summary)");

		const result = draftResult(plan);
		fake.resolve(0, result);
		await flushMicrotasks();
		await harness.run("status");
		assert.equal(
			singlePrecomputeLine(harness),
			`precompute: held (summary ${formatTokens(summaryTokens)} tokens, kept ${formatTokens(plan.keptTokens)} tokens)`,
		);

		harness.notifications.length = 0;
		const earlier = { type: "custom", customType: "earlier", data: { keep: true } };
		harness.state.usage = usage(300_000, 1_000_000, 30);
		const applied = await harness.emit(completedTurnEvent({ entries: [earlier] }));
		assert.ok(applied, "boundary result returned");
		assert.equal(applied.entries.length, 2);
		assert.equal(applied.entries[0], earlier);
		assert.deepEqual(applied.entries[1], {
			type: "compaction",
			summary: "background summary",
			firstKeptEntryId: plan.firstKeptEntryId,
			details: result.details,
			usage: result.usage,
		});
		assert.equal(fake.calls.length, 1, "no extra summarizer call at the threshold hook");
		assert.deepEqual(harness.notifications, [
			{ message: "pi-compact-at: compacted at 300k tokens with the background summary.", type: "info" },
		]);

		await harness.run("status");
		assert.equal(
			singlePrecomputeLine(harness),
			"precompute: idle (at threshold; the next completed turn uses pi's normal compaction)",
		);
		assert.equal(fake.calls.length, 1);
	});
});

test("error, aborted, and outcome-less turns never take a held summary, and changed context edits stale it", async () => {
	await withAgentDir(async () => {
		const { harness, fake, branch, plan } = await holdSummary();
		harness.notifications.length = 0;
		const before = fake.calls.length;
		harness.state.usage = usage(300_000, 1_000_000, 30);

		const errorTurn = completedTurnEvent({
			message: { role: "assistant", content: [], stopReason: "error", timestamp: 0 },
		});
		const abortedTurn = completedTurnEvent({
			message: { role: "assistant", content: [], stopReason: "aborted", timestamp: 0 },
		});
		const missingOutcome = completedTurnEvent();
		delete missingOutcome.outcome;
		const abortedOutcome = completedTurnEvent({ outcome: "aborted" });
		for (const event of [errorTurn, abortedTurn, missingOutcome, abortedOutcome]) {
			assert.equal(await harness.emit(event), undefined);
		}
		assert.equal(fake.calls.length, before);
		assert.equal(harness.notifications.filter((item) => item.message.includes("compacted at")).length, 0);

		await harness.run("status");
		assert.equal(
			singlePrecomputeLine(harness),
			`precompute: held (summary ${formatTokens(estimateSummaryTokens("background summary"))} tokens, kept ${formatTokens(plan.keptTokens)} tokens)`,
		);

		harness.notifications.length = 0;
		harness.state.branch = [
			...branch,
			{ type: "context_edit", id: "ce1", targetId: "u1", replacement: null },
		];
		assert.equal(await harness.emit(completedTurnEvent()), undefined);
		assert.equal(harness.notifications.filter((item) => item.message.includes("compacted at")).length, 0);
		assert.equal(fake.calls.length, before);
		await harness.run("status");
		assert.equal(
			singlePrecomputeLine(harness),
			"precompute: failed (falls back to pi's normal compaction): context edits changed on this branch",
		);
	});
});

test("held summary applies at threshold with a pre-existing active context edit", async () => {
	await withAgentDir(async () => {
		const branch = editedPrecomputeBranch();
		const { harness, fake, plan } = await holdSummary({ branch });
		const summaryTokens = estimateSummaryTokens("background summary");
		await harness.run("status");
		assert.equal(
			singlePrecomputeLine(harness),
			`precompute: held (summary ${formatTokens(summaryTokens)} tokens, kept ${formatTokens(plan.keptTokens)} tokens)`,
		);

		harness.state.usage = usage(300_000, 1_000_000, 30);
		harness.notifications.length = 0;
		const applied = await harness.emit(completedTurnEvent());
		assert.ok(applied, "boundary result returned");
		assert.equal(applied.entries.length, 1);
		assert.deepEqual(applied.entries[0], {
			type: "compaction",
			summary: "background summary",
			firstKeptEntryId: plan.firstKeptEntryId,
			details: { readFiles: ["/notes.md"], modifiedFiles: [] },
			usage: DRAFT_USAGE,
		});
		assert.equal(fake.calls.length, 1, "no extra summarizer call at the threshold hook");
		assert.deepEqual(harness.notifications, [
			{ message: "pi-compact-at: compacted at 300k tokens with the background summary.", type: "info" },
		]);
		await harness.run("status");
		assert.equal(
			singlePrecomputeLine(harness),
			"precompute: idle (at threshold; the next completed turn uses pi's normal compaction)",
		);
		assert.equal(fake.calls.length, 1);
	});
});

test("below-threshold completed turn observes in band; below band and failed turns do not", async () => {
	await withAgentDir(async () => {
		const fake = createFakeSummarizer();
		const branch = precomputeBranch();
		const harness = createHarness({
			branch,
			usage: usage(100_000, 1_000_000, 10),
			settings: precomputeSettings(),
			summarizer: fake.summarizer,
		});
		await harness.emit({ type: "session_start" });

		harness.state.usage = usage(239_999, 1_000_000, 23.9999);
		assert.equal(await harness.emit(completedTurnEvent()), undefined);
		assert.equal(fake.calls.length, 0, "below band starts no job");

		harness.state.usage = usage(250_000, 1_000_000, 25);
		assert.equal(
			await harness.emit(completedTurnEvent({
				message: { role: "assistant", content: [], stopReason: "error", timestamp: 0 },
			})),
			undefined,
		);
		assert.equal(await harness.emit(completedTurnEvent({ outcome: "aborted" })), undefined);
		assert.equal(fake.calls.length, 0, "error and aborted turns never start a job");

		assert.equal(await harness.emit(completedTurnEvent()), undefined);
		assert.equal(fake.calls.length, 1, "in-band completed turn starts one job");
		harness.state.usage = usage(251_000, 1_000_000, 25.1);
		await harness.emit(completedTurnEvent());
		assert.equal(fake.calls.length, 1, "one in-flight job per controller");
	});
});

test("a pending background job is awaited by take at the threshold", async () => {
	await withAgentDir(async () => {
		const { harness, fake, plan } = await startPreparing();
		const result = draftResult(plan);
		harness.state.usage = usage(300_000, 1_000_000, 30);
		const appliedPromise = harness.emit(completedTurnEvent());
		fake.resolve(0, result);
		const applied = await appliedPromise;
		assert.ok(applied);
		assert.equal(applied.entries.length, 1);
		assert.equal(applied.entries[0].type, "compaction");
		assert.equal(applied.entries[0].summary, result.summary);
		assert.equal(applied.entries[0].firstKeptEntryId, plan.firstKeptEntryId);
		assert.equal(fake.calls.length, 1);
		assert.equal(harness.notifications.at(-1).message, "pi-compact-at: compacted at 300k tokens with the background summary.");
		assert.equal(harness.notifications.at(-1).type, "info");
	});
});

test("completed turn_end at threshold aborts a preparing job when a new active edit appears without observe", async () => {
	await withAgentDir(async () => {
		const { harness, fake, branch } = await startPreparing({ branch: editedPrecomputeBranch() });
		const signal = fake.calls[0].signal;
		harness.state.branch = [
			...branch,
			{ type: "context_edit", id: "ce2", targetId: "a1", replacement: null },
		];
		harness.state.usage = usage(300_000, 1_000_000, 30);
		harness.notifications.length = 0;
		const turn = harness.emit(completedTurnEvent());
		await flushMicrotasks();
		fake.reject(0, new Error("aborted"));
		assert.equal(await turn, undefined);
		assert.equal(signal.aborted, true);
		assert.equal(fake.calls.length, 1);
		assert.equal(harness.notifications.filter((item) => item.message.includes("compacted at")).length, 0);
	});
});

test("failed, stale, and unfit held summaries fall back to undefined without cancelling", async () => {
	await withAgentDir(async () => {
		const failedState = await startPreparing();
		failedState.fake.reject(0, new Error("provider down"));
		await flushMicrotasks();
		failedState.harness.state.usage = usage(300_000, 1_000_000, 30);
		assert.equal(await failedState.harness.emit(completedTurnEvent()), undefined);
		await failedState.harness.run("status");
		assert.equal(
			singlePrecomputeLine(failedState.harness),
			"precompute: failed (falls back to pi's normal compaction): provider down",
		);
		assert.equal(failedState.fake.calls.length, 1);

		const stale = await holdSummary();
		stale.harness.state.branch = stale.branch.filter((entry) => entry.id !== "u1");
		stale.harness.state.usage = usage(300_000, 1_000_000, 30);
		assert.equal(await stale.harness.emit(completedTurnEvent()), undefined);
		await stale.harness.run("status");
		assert.equal(
			singlePrecomputeLine(stale.harness),
			"precompute: failed (falls back to pi's normal compaction): summarized entries are missing from the branch",
		);
		assert.equal(stale.fake.calls.length, 1);

		const unfit = await holdSummary();
		unfit.harness.state.usage = usage(300_000, 200_000, 150);
		assert.equal(await unfit.harness.emit(completedTurnEvent()), undefined);
		await unfit.harness.run("status");
		assert.equal(
			singlePrecomputeLine(unfit.harness),
			"precompute: failed (falls back to pi's normal compaction): summary no longer fits",
		);
		assert.equal(unfit.fake.calls.length, 1);
	});
});

test("manual, overflow, and threshold before-compact hooks drop the held summary", async () => {
	await withAgentDir(async () => {
		for (const reason of ["manual", "overflow"]) {
			const { harness, fake } = await holdSummary();
			harness.state.usage = usage(300_000, 1_000_000, 30);
			harness.notifications.length = 0;
			assert.equal(await harness.emit({ type: "session_before_compact", reason }), undefined);
			assert.equal(await harness.emit(completedTurnEvent()), undefined, reason);
			assert.equal(fake.calls.length, 1, reason);
			assert.equal(harness.notifications.filter((item) => item.message.includes("compacted at")).length, 0, reason);
		}

		const invalidated = await holdSummary();
		invalidated.harness.state.usage = usage(300_000, 1_000_000, 30);
		invalidated.harness.notifications.length = 0;
		assert.equal(await invalidated.harness.emit({ type: "session_before_compact", reason: "threshold" }), undefined);
		assert.equal(await invalidated.harness.emit(completedTurnEvent()), undefined);
		assert.equal(invalidated.fake.calls.length, 1);
		assert.equal(invalidated.harness.notifications.filter((item) => item.message.includes("compacted at")).length, 0);
	});
});

test("lifecycle events clear held state and abort in-flight background work", async () => {
	await withAgentDir(async () => {
		const events = [
			{ type: "session_compact", reason: "threshold" },
			{ type: "session_compact_failed", reason: "threshold", aborted: true },
			{ type: "session_before_switch", reason: "new" },
			{ type: "session_before_fork", entryId: "u1", position: "at" },
			{ type: "session_tree", newLeafId: null, oldLeafId: null },
			{ type: "session_shutdown", reason: "quit" },
		];
		for (const event of events) {
			const { harness, fake } = await startPreparing();
			const signal = fake.calls[0].signal;
			assert.equal(signal.aborted, false, event.type);
			await harness.emit(event);
			assert.equal(signal.aborted, true, event.type);
			harness.state.usage = usage(300_000, 1_000_000, 30);
			harness.notifications.length = 0;
			assert.equal(await harness.emit(completedTurnEvent()), undefined, event.type);
			assert.equal(harness.notifications.filter((item) => item.message.includes("compacted at")).length, 0, event.type);
			assert.equal(fake.calls.length, 1, event.type);
		}
	});
});

test("threshold key change and model_select reset held state and abort in-flight work", async () => {
	await withAgentDir(async () => {
		const held = await holdSummary();
		held.harness.state.usage = usage(300_000, 1_000_000, 30);
		await held.harness.run("250k");
		held.harness.notifications.length = 0;
		assert.equal(await held.harness.emit(completedTurnEvent()), undefined);
		assert.equal(held.harness.notifications.filter((item) => item.message.includes("compacted at")).length, 0);
		assert.equal(held.fake.calls.length, 1);

		const pendingThreshold = await startPreparing();
		const thresholdSignal = pendingThreshold.fake.calls[0].signal;
		await pendingThreshold.harness.run("250k");
		assert.equal(thresholdSignal.aborted, true);

		const pendingModel = await startPreparing();
		const modelSignal = pendingModel.fake.calls[0].signal;
		pendingModel.harness.state.usage = usage(300_000, 1_000_000, 30);
		await pendingModel.harness.emit({ type: "model_select", model: undefined, previousModel: undefined, source: "set" });
		assert.equal(modelSignal.aborted, true);
		pendingModel.harness.notifications.length = 0;
		assert.equal(await pendingModel.harness.emit(completedTurnEvent()), undefined);
		assert.equal(pendingModel.fake.calls.length, 1);
	});
});

test("changing pi compaction enabled resets precompute and shows the disabled block", async () => {
	await withAgentDir(async () => {
		const { harness, fake } = await holdSummary();
		harness.state.settings = precomputeSettings({ enabled: false });
		await harness.run("status");
		assert.equal(singlePrecomputeLine(harness), "precompute: off (pi compaction is disabled in settings)");

		harness.state.settings = precomputeSettings({ enabled: true });
		harness.state.usage = usage(300_000, 1_000_000, 30);
		harness.notifications.length = 0;
		assert.equal(await harness.emit(completedTurnEvent()), undefined);
		assert.equal(harness.notifications.filter((item) => item.message.includes("compacted at")).length, 0);
		await harness.run("status");
		assert.equal(
			singlePrecomputeLine(harness),
			"precompute: idle (at threshold; the next completed turn uses pi's normal compaction)",
		);
		assert.equal(fake.calls.length, 1);
	});
});

test("status reports exact off blocks for threshold, gave-up, disabled, and native provider states", async () => {
	await withAgentDir(async () => {
		const off = createHarness({ usage: usage(100_000, 1_000_000, 10), summarizer: createFakeSummarizer().summarizer });
		await off.emit({ type: "session_start" });
		await off.run("off");
		await off.run("status");
		assert.equal(singlePrecomputeLine(off), "precompute: off (threshold off)");

		const unresolved = createHarness({ usage: usage(100_000, 0, 0), summarizer: createFakeSummarizer().summarizer });
		await unresolved.emit({ type: "session_start" });
		await unresolved.run("status");
		assert.equal(
			singlePrecomputeLine(unresolved),
			"precompute: off (threshold unresolved; use a model with a valid context window)",
		);

		const gaveUp = createHarness({ usage: usage(300_000, 1_000_000, 30), summarizer: createFakeSummarizer().summarizer });
		await gaveUp.emit({ type: "session_start" });
		await gaveUp.emit({ type: "session_before_compact", reason: "threshold" });
		await gaveUp.emit({ type: "turn_end", turnIndex: 0 });
		await gaveUp.emit({ type: "session_before_compact", reason: "threshold" });
		await gaveUp.emit({ type: "turn_end", turnIndex: 1 });
		await gaveUp.run("status");
		assert.equal(singlePrecomputeLine(gaveUp), "precompute: off (compaction stopped)");

		const nativeAvailability = () => ({
			ok: false,
			reason: "native-provider",
			detail: "better-compaction handles this provider natively",
		});
		const disabled = createHarness({
			usage: usage(100_000, 1_000_000, 10),
			settings: precomputeSettings({ enabled: false }),
			summarizer: createFakeSummarizer(nativeAvailability).summarizer,
		});
		await disabled.emit({ type: "session_start" });
		await disabled.run("status");
		assert.equal(singlePrecomputeLine(disabled), "precompute: off (pi compaction is disabled in settings)");

		const native = createHarness({
			usage: usage(100_000, 1_000_000, 10),
			summarizer: createFakeSummarizer(nativeAvailability).summarizer,
		});
		await native.emit({ type: "session_start" });
		await native.run("status");
		assert.equal(singlePrecomputeLine(native), "precompute: off (better-compaction handles this provider natively)");
	});
});

test("status reports idle waiting, below band, no room, and paused failure lines", async () => {
	await withAgentDir(async () => {
		const waiting = createHarness({
			usage: undefined,
			settings: precomputeSettings(),
			summarizer: createFakeSummarizer().summarizer,
		});
		await waiting.emit({ type: "session_start" });
		await waiting.run("250k");
		await waiting.run("status");
		assert.equal(singlePrecomputeLine(waiting), "precompute: idle (waiting for context usage)");

		const below = createHarness({
			branch: precomputeBranch(),
			usage: usage(100_000, 1_000_000, 10),
			settings: precomputeSettings(),
			summarizer: createFakeSummarizer().summarizer,
		});
		await below.emit({ type: "session_start" });
		await below.run("status");
		assert.equal(singlePrecomputeLine(below), "precompute: idle (starts at 240k tokens)");

		const noRoom = createHarness({
			branch: precomputeBranch(),
			usage: usage(100_000, 1_000_000, 10),
			settings: { compaction: { keepRecentTokens: 250_000 } },
			summarizer: createFakeSummarizer().summarizer,
		});
		await noRoom.emit({ type: "session_start" });
		await noRoom.run("status");
		assert.equal(
			singlePrecomputeLine(noRoom),
			"precompute: idle (not enough room before threshold; pi's normal compaction will run)",
		);

		const failed = await startPreparing();
		failed.fake.reject(0, new Error("boom"));
		await flushMicrotasks();
		failed.harness.state.usage = usage(260_000, 1_000_000, 26);
		await failed.harness.emit(completedTurnEvent());
		assert.equal(failed.fake.calls.length, 2);
		failed.fake.reject(1, new Error("boom"));
		await flushMicrotasks();
		await failed.harness.run("status");
		assert.equal(
			singlePrecomputeLine(failed.harness),
			"precompute: failed (falls back to pi's normal compaction; retries paused until the next compaction, model change, or new session): boom",
		);
	});
});

test("model override keepRecentTokens selects the precompute cut", async () => {
	await withAgentDir(async () => {
		const fake = createFakeSummarizer();
		const branch = precomputeBranch();
		const harness = createHarness({
			branch,
			usage: usage(100_000, 1_000_000, 10),
			model: { provider: "test", id: "model", contextWindow: 1_000_000 },
			settings: {
				compaction: {
					keepRecentTokens: 1,
					modelOverrides: { "test/model": { keepRecentTokens: 15 } },
				},
			},
			summarizer: fake.summarizer,
		});
		await harness.emit({ type: "session_start" });
		harness.state.usage = usage(250_000, 1_000_000, 25);
		await harness.emit(completedTurnEvent());
		assert.equal(fake.calls.length, 1);
		assert.equal(fake.calls[0].plan.firstKeptEntryId, "u2");
	});
});

test("status records current usage and branch at threshold without starting a job", async () => {
	await withAgentDir(async () => {
		const resumedFake = createFakeSummarizer();
		const resumed = createHarness({
			branch: precomputeBranch(),
			usage: usage(320_000, 1_000_000, 32),
			settings: precomputeSettings(),
			summarizer: resumedFake.summarizer,
		});
		await resumed.emit({ type: "session_start" });
		await resumed.run("status");
		assert.match(lastInfo(resumed), /^usage: 320k tokens \(32%\)$/m);
		assert.equal(
			singlePrecomputeLine(resumed),
			"precompute: idle (at threshold; the next completed turn uses pi's normal compaction)",
		);
		assert.equal(resumedFake.calls.length, 0, "status never starts a background job");
		assert.equal(resumed.notifications.filter((item) => item.message.includes("compacted at")).length, 0);

		const turnFake = createFakeSummarizer();
		const turn = createHarness({
			branch: precomputeBranch(),
			usage: usage(100_000, 1_000_000, 10),
			settings: precomputeSettings(),
			summarizer: turnFake.summarizer,
		});
		await turn.emit({ type: "session_start" });
		turn.state.usage = usage(320_000, 1_000_000, 32);
		assert.equal(await turn.emit(completedTurnEvent()), undefined);
		await turn.run("status");
		assert.equal(
			singlePrecomputeLine(turn),
			"precompute: idle (at threshold; the next completed turn uses pi's normal compaction)",
		);
		assert.equal(turnFake.calls.length, 0);

		const belowFake = createFakeSummarizer();
		const below = createHarness({
			branch: precomputeBranch(),
			usage: usage(100_000, 1_000_000, 10),
			settings: precomputeSettings(),
			summarizer: belowFake.summarizer,
		});
		await below.emit({ type: "session_start" });
		await below.run("status");
		assert.equal(singlePrecomputeLine(below), "precompute: idle (starts at 240k tokens)");
		assert.equal(belowFake.calls.length, 0);
	});
});

test("off blocks start no background job and show their off line", async () => {
	await withAgentDir(async () => {
		const disabledFake = createFakeSummarizer();
		const disabled = createHarness({
			branch: precomputeBranch(),
			usage: usage(100_000, 1_000_000, 10),
			settings: precomputeSettings({ enabled: false }),
			summarizer: disabledFake.summarizer,
		});
		await disabled.emit({ type: "session_start" });
		disabled.state.usage = usage(250_000, 1_000_000, 25);
		assert.equal(await disabled.emit(completedTurnEvent()), undefined);
		assert.equal(disabledFake.calls.length, 0, "disabled settings never start a job");
		await disabled.run("status");
		assert.equal(singlePrecomputeLine(disabled), "precompute: off (pi compaction is disabled in settings)");

		const nativeAvailability = {
			ok: false,
			reason: "native-provider",
			detail: "better-compaction handles this provider natively",
		};
		const nativeFake = createFakeSummarizer(() => nativeAvailability);
		const native = createHarness({
			branch: precomputeBranch(),
			usage: usage(100_000, 1_000_000, 10),
			settings: precomputeSettings(),
			summarizer: nativeFake.summarizer,
		});
		await native.emit({ type: "session_start" });
		native.state.usage = usage(250_000, 1_000_000, 25);
		assert.equal(await native.emit(completedTurnEvent()), undefined);
		assert.equal(nativeFake.calls.length, 0, "native provider never starts a job");
		await native.run("status");
		assert.equal(singlePrecomputeLine(native), "precompute: off (better-compaction handles this provider natively)");
	});
});

test("a held summary is not applied while a block applies", async () => {
	await withAgentDir(async () => {
		let available = true;
		const fake = createFakeSummarizer(() =>
			available
				? { ok: true }
				: { ok: false, reason: "native-provider", detail: "better-compaction handles this provider natively" },
		);
		const state = await holdSummary({ fake });
		available = false;
		state.harness.state.usage = usage(300_000, 1_000_000, 30);
		state.harness.notifications.length = 0;
		assert.equal(await state.harness.emit(completedTurnEvent()), undefined);
		assert.equal(
			state.harness.notifications.filter((item) => item.message.includes("compacted at")).length,
			0,
		);
		assert.equal(state.fake.calls.length, 1);
		await state.harness.run("status");
		assert.equal(
			singlePrecomputeLine(state.harness),
			"precompute: off (better-compaction handles this provider natively)",
		);
		const disabledState = await holdSummary();
		disabledState.harness.state.settings = precomputeSettings({ enabled: false });
		disabledState.harness.state.usage = usage(300_000, 1_000_000, 30);
		disabledState.harness.notifications.length = 0;
		assert.equal(await disabledState.harness.emit(completedTurnEvent()), undefined);
		assert.equal(
			disabledState.harness.notifications.filter((item) => item.message.includes("compacted at")).length,
			0,
		);
		assert.equal(disabledState.fake.calls.length, 1);
		await disabledState.harness.run("status");
		assert.equal(
			singlePrecomputeLine(disabledState.harness),
			"precompute: off (pi compaction is disabled in settings)",
		);
	});
});

test("manual and overflow before-compact hooks reset in-flight, paused, and held precompute state", async () => {
	await withAgentDir(async () => {
		for (const reason of ["manual", "overflow"]) {
			const pending = await startPreparing();
			const signal = pending.fake.calls[0].signal;
			assert.equal(signal.aborted, false, reason);
			assert.equal(await pending.harness.emit({ type: "session_before_compact", reason }), undefined);
			assert.equal(signal.aborted, true, reason);
			await pending.harness.run("status");
			assert.equal(singlePrecomputeLine(pending.harness), "precompute: idle (starts at 275k tokens)", reason);
			pending.harness.state.usage = usage(100_000, 1_000_000, 10);
			await pending.harness.emit(completedTurnEvent());
			pending.harness.state.usage = usage(250_000, 1_000_000, 25);
			await pending.harness.emit(completedTurnEvent());
			assert.equal(pending.fake.calls.length, 2, `${reason}: a later in-band turn starts a fresh job`);

			const paused = await startPreparing();
			paused.fake.reject(0, new Error("boom"));
			await flushMicrotasks();
			paused.harness.state.usage = usage(260_000, 1_000_000, 26);
			await paused.harness.emit(completedTurnEvent());
			assert.equal(paused.fake.calls.length, 2, reason);
			paused.fake.reject(1, new Error("boom"));
			await flushMicrotasks();
			await paused.harness.run("status");
			assert.match(singlePrecomputeLine(paused.harness), /^precompute: failed .*retries paused.*: boom$/, reason);
			assert.equal(await paused.harness.emit({ type: "session_before_compact", reason }), undefined);
			paused.harness.state.usage = usage(100_000, 1_000_000, 10);
			await paused.harness.emit(completedTurnEvent());
			paused.harness.state.usage = usage(250_000, 1_000_000, 25);
			await paused.harness.emit(completedTurnEvent());
			assert.equal(paused.fake.calls.length, 3, `${reason}: attempts clear so a new job starts`);

			const held = await holdSummary();
			held.harness.state.usage = usage(300_000, 1_000_000, 30);
			held.harness.notifications.length = 0;
			assert.equal(await held.harness.emit({ type: "session_before_compact", reason }), undefined);
			assert.equal(await held.harness.emit(completedTurnEvent()), undefined);
			assert.equal(held.fake.calls.length, 1, reason);
			assert.equal(
				held.harness.notifications.filter((item) => item.message.includes("compacted at")).length,
				0,
				reason,
			);
		}
	});
});
