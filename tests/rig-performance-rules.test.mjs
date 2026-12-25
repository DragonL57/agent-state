import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

// The rig ships instructions, so the text is what an agent will do.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const flat = (text) => text.replace(/\s+/g, " ");
const lineStarting = (text, prefix) => text.split("\n").find((line) => line.startsWith(prefix));
const levelTwoSection = (text, heading) => {
	const marker = `\n${heading}\n`;
	const start = text.indexOf(marker);
	assert.ok(start !== -1, `the section heading is missing: ${heading}`);
	const bodyStart = start + marker.length;
	const end = text.indexOf("\n## ", bodyStart);
	return text.slice(bodyStart, end === -1 ? undefined : end);
};

const TRIGGER_CORE =
	"a request path, loop, query, index, cache, batch, concurrency limit, benchmark, startup or bundle step, or a latency, memory, or scale limit";
const TRIGGER = `${TRIGGER_CORE}, or makes a performance claim`;
const SEVERITY =
	"An unchosen default that breaks a rule here is a `must-fix`; a deliberate project choice that differs is a `user decision` with its options and costs, recorded in the project knowledge file.";

test("the performance playbook carries the trigger, sketch, steps, defaults, and red flags", () => {
	const path = ".rig/playbooks/performance.md";
	assert.ok(existsSync(new URL(`../${path}`, import.meta.url)), "performance.md is missing");
	const raw = read(path);
	const performance = flat(raw);
	assert.ok(performance.includes("# Performance"), "the title is missing");
	assert.ok(
		performance.includes(`Use this playbook when a task changes ${TRIGGER}.`),
		"the trigger line is missing",
	);
	assert.ok(performance.includes(SEVERITY), "the severity sentence is missing");
	for (const heading of ["## Sketch before code", "## Measure, change, verify", "## Red flags"]) {
		assert.ok(performance.includes(heading), `the section heading is missing: ${heading}`);
	}
	for (const field of [
		"- workload:",
		"- baseline:",
		"- budget:",
		"- hot path:",
		"- order:",
		"- scale:",
		"- evidence:",
	]) {
		assert.ok(performance.includes(field), `the sketch field is missing: ${field}`);
	}
	for (const step of [
		"1. **Measure before changing.**",
		"2. **Attribute the cost.**",
		"3. **Change one thing.**",
		"4. **Preserve behavior.**",
		"5. **Verify the claim.**",
		"6. **Record and guard.**",
	]) {
		assert.ok(performance.includes(step), `the step is missing: ${step}`);
	}
	for (const clause of [
		"report the claim as unverified and measure first.",
		"a waiting function is not fixed by tuning CPU.",
		"Apply one idea per attempt in the sketch's order.",
		"Keep output, order, duplicate identity, exceptions, and writes identical.",
		"interleaved (original, candidate, second original), in fresh processes after a warmup",
		"Compare medians with a 95% interval",
		"Default to 7 runs per side and extend once to 21",
		"use a 3% minimum gain and a 15% maximum memory growth",
		"Override these in the plan with the reason.",
		"One run, a sequential comparison, or a microbenchmark of one function is not evidence for a workload claim.",
		"Report an inconclusive result as inconclusive",
		"add the benchmark or regression check with the plan's threshold",
	]) {
		assert.ok(performance.includes(clause), `the playbook clause is missing: ${clause}`);
	}
	const redFlags = flat(levelTwoSection(raw, "## Red flags"));
	for (const flag of [
		"- **Quadratic or repeated scan on growing input**: a nested loop over the same rows, a linear search (`find`, `indexOf`, `includes`) inside a loop or per request, or the same sort or filter repeated. Check: name the growth rate and the input size that triggers it, measure the growth, and use a set, map, index, or one pass where the measured share warrants it.",
		"- **N+1 query or round trip**: a query, HTTP call, or file read inside a loop or serializer that a join, eager load, batch, or page replaces. Check: count the queries or round trips for one request and show the count after the change.",
		"- **Missing access path**: a `WHERE`, `ORDER BY`, `JOIN`, or unique lookup on an unindexed column, or a query with no matching index. Check: run the query plan (`EXPLAIN`) or query log and quote the index used.",
		"- **Cache without a contract**: a cache with no owner, invalidation, TTL, size limit, or miss path; a cache keyed by mutable per-request state; a cache that can serve stale data. Check: name the key, owner, invalidation, size limit, and miss path, and add a stale or negative-path test. A cache, queue, worker pool, or second service needs a measured limit first.",
		"- **Serial independent I/O**: independent reads, calls, or writes awaited one after another, or a fan-out that waits on the slowest call. Check: time the stage before and after, show the overlap, and bound the pool with timeouts.",
		"- **Unbounded work or queues**: an unbounded queue, batch, page, retry, or payload; a request with no timeout; a retry with no cap, backoff, or jitter; reading a whole file or response into memory. Check: name the bound, the timeout, and what happens at saturation (shed, reject, or back-pressure).",
		"- **Blocked loop or lock held across I/O**: synchronous I/O or CPU-heavy work in a request handler, or a transaction or mutex held during a network call. Check: quote the hold time and the requests or workers blocked behind it.",
		"- **Churn in the hot loop**: string concatenation, repeated parsing or serialization per item, a copy per record, or a per-row object for a bulk pass. Check: allocation profile, sample, or loop timing showing the removed work.",
		"- **Startup and payload cost**: eager imports, unused modules or data loaded at boot, unminified or unbundled client assets, or per-request work that can run at build time. Check: cold-start time or bundle size before and after, with the lazy or build-time path named.",
		"- **Unmeasured claim or gamed benchmark**: a speedup claim with no baseline, no percentile, no memory reading, a changed workload or output, a warmup only for the candidate, or a lowered threshold. Check: quote the baseline and verify evidence; report a missing one as unverified.",
		"- **Premature distribution or tuning**: a cache, queue, worker pool, or second service built for an unmeasured limit, or micro-optimization of code that owns no measured share. Check: quote the profile share or measured limit that justifies the change; a cache, queue, worker pool, or second service needs a measured limit first.",
		"- **Main-thread long task or row dump**: a synchronous task that blocks input, a read-then-write layout loop, work on the UI thread that a worker or yield point could split or move, or every row of a long list or table mounted at once. Check: browser trace or device profiler showing long tasks, dropped frames, or interaction latency before and after, and the worker, yield, batched layout, or visible-window path that replaced it.",
		"- **Client request waterfall or render-blocking load**: first content waiting on a script chain and then sequential data requests, a render-blocking script, style, or font, the same resource fetched by several components on one view, or an immutable asset served without a long cache header. Check: browser network trace with request start and finish times, the response cache header before and after, and the removed hop, parallelized fetch, preloaded critical asset, or deduplicated request.",
		"- **Unsized media or async content**: an image, video, embed, ad, web font, or async panel without reserved dimensions or fallback metrics. Check: layout shift measurement on the target viewport and network profile before and after, with the reserved dimensions or font fallback metrics named.",
		"- **Oversized or eager media**: a full-size image rendered small, a legacy or oversized image or video format, or offscreen media loaded eagerly. Check: transfer bytes, pixel dimensions, and lazy-loading before and after.",
		"- **Retained resource or hidden work**: an event listener, observer, subscription, timer, interval, worker, object URL, or connection not disposed on unmount or close, or polling, animation, or network work that continues while the interface is hidden or backgrounded. Check: a memory profile across repeated open and close cycles and a trace while hidden or backgrounded showing the disposed resource or stopped work.",
	]) {
		assert.ok(redFlags.includes(flag), `the red flag is missing: ${flag}`);
	}
});

test("the performance playbook sets browser and device budgets inside its section", () => {
	const browser = flat(levelTwoSection(read(".rig/playbooks/performance.md"), "## Browser and device"));
	for (const rule of [
		"When the product runs in a browser or on a device:",
		"- measure the interaction the user performs on the slowest supported device class and network profile, and record both in the plan's baseline; a server or desktop request time does not prove interaction speed;",
		"- when the plan sets no target, use the 75th percentile of page loads: Largest Contentful Paint at or under 2.5 s, Interaction to Next Paint at or under 200 ms, and Cumulative Layout Shift at or under 0.1, and override these in the plan with the reason;",
		"- show visible feedback for an action within 100 ms, keep one main-thread task under 50 ms, and keep a 60 Hz frame under 16.7 ms, and override these in the plan with the reason;",
		"- for a native app, set cold and warm start targets in the plan and measure to first frame on the slowest supported device.",
	]) {
		assert.ok(browser.includes(rule), `the browser/device rule is missing: ${rule}`);
	}
});

test("the workflow routes performance work and requires its check", () => {
	const workflow = read(".rig/playbooks/workflow.md");
	const start = workflow.indexOf("1. **Write the plan.**");
	const end = workflow.indexOf("2. **Review the plan.**");
	assert.ok(start !== -1 && end > start, "workflow step 1 is missing");
	const plan = workflow.slice(start, end);
	assert.ok(
		flat(plan).includes(
			`a change to ${TRIGGER_CORE}, or a performance claim: \`{{AGENT_STATE}}/.rig/playbooks/performance.md\`;`,
		),
		"workflow step 1 does not route the performance trigger list to performance.md",
	);
	const step5Start = workflow.indexOf("5. **Verify and stop.**");
	const step5End = workflow.indexOf("6. **Hand off and commit once.**");
	assert.ok(step5Start !== -1 && step5End > step5Start, "workflow step 5 is missing");
	const step5 = flat(workflow.slice(step5Start, step5End));
	assert.ok(
		step5.includes(
			"When the plan routes `{{AGENT_STATE}}/.rig/playbooks/performance.md`, run its performance check and report the before and after numbers with the interval or spread and the memory reading; report a claim with no such measurement as unverified.",
		),
		"workflow step 5 does not require the plan's performance check",
	);
});

test("review, the reviewers, the implementer, and README carry the performance route", () => {
	const review = flat(read(".rig/playbooks/review.md"));
	assert.ok(
		review.includes("`spec-reviewer` owns S1-S6 (product S6 only when the plan routes the product rules), `security-reviewer` owns S7, `performance-reviewer` owns S8"),
		"review.md does not give performance-reviewer performance S8",
	);

	const specReviewer = read("pi/agents/spec-reviewer.md");
	assert.ok(specReviewer.includes("{{include: .rig/playbooks/product.md}}"), "spec-reviewer does not compile its product checklist");
	assert.ok(!specReviewer.includes("{{include: .rig/playbooks/performance.md}}"), "spec-reviewer still compiles the performance checklist");
	assert.ok(!/- \*\*S8\*\*/.test(specReviewer), "spec-reviewer still owns S8");
	assert.ok(
		flat(specReviewer).includes("Then judge the diff, or the plan on a plan review, on the six checks in scope."),
		"the spec-reviewer check count is not six",
	);
	const performanceReviewer = read("pi/agents/performance-reviewer.md");
	assert.ok(performanceReviewer.includes("{{include: .rig/playbooks/performance.md}}"), "performance-reviewer does not compile performance.md");
	const s8 = lineStarting(performanceReviewer, "- **S8**");
	assert.ok(s8, "S8 is missing from performance-reviewer");
	for (const phrase of [
		"When the workflow routes the performance rules",
		"check the plan sketch and the diff against the performance rules below",
		"report each sketch line the plan leaves out and each red flag the diff breaks, quoted",
		"Report a missing baseline or evidence line as the finding",
		"Follow the performance severity model below.",
	]) {
		assert.ok(s8.includes(phrase), `S8 does not name: ${phrase}`);
	}

	const testReviewer = read("pi/agents/test-reviewer.md");
	assert.ok(testReviewer.includes("{{include: .rig/playbooks/performance.md}}"), "test-reviewer does not compile performance.md");
	for (const sentence of [
		"Shipping code is judged by the eight checks below.",
		"Then judge the evidence on eight checks.",
	]) {
		assert.ok(flat(testReviewer).includes(sentence), `test-reviewer.md is missing: ${sentence}`);
	}
	const v8 = lineStarting(testReviewer, "- **V8**");
	assert.ok(v8, "V8 is missing");
	for (const phrase of [
		"When the workflow routes the performance rules",
		"report missing or dishonest benchmark evidence",
		"no baseline command or number",
		"a toy or changed workload",
		"no warmup",
		"a sequential instead of interleaved comparison",
		"no interval or noise reading",
		"a lowered threshold",
		"changed output or writes",
		"an unmeasured memory change",
		"Report the gap even when the change makes no speed claim",
		"Follow the performance evidence rules below.",
	]) {
		assert.ok(v8.includes(phrase), `V8 does not name: ${phrase}`);
	}

	for (let index = 1; index <= 6; index += 1) {
		assert.ok(specReviewer.includes(`- **S${index}**`), `spec-reviewer check S${index} is missing`);
	}
	for (let index = 1; index <= 8; index += 1) {
		assert.ok(testReviewer.includes(`- **V${index}**`), `test-reviewer check V${index} is missing`);
	}

	const implementer = read("pi/agents/implementer.md");
	assert.ok(implementer.includes("the reviewed plan, the routed sketches, and your owned files"), "the implementer brief does not carry routed sketches");
	assert.ok(!/Read\s+`?\{\{AGENT_STATE\}\}\/\.rig\/playbooks/.test(implementer), "the implementer still reads a playbook at run time");
	const readmePlaybooks = lineStarting(read("README.md"), "| Playbooks |");
	assert.ok(
		readmePlaybooks && readmePlaybooks.includes("performance"),
		"README playbook row does not name performance",
	);
});
