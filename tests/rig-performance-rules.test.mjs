import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

// The rig ships instructions, so the text is what an agent will do.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const flat = (text) => text.replace(/\s+/g, " ");
const lineStarting = (text, prefix) => text.split("\n").find((line) => line.startsWith(prefix));

const TRIGGER_CORE =
	"a request path, loop, query, index, cache, batch, concurrency limit, benchmark, startup or bundle step, or a latency, memory, or scale limit";
const TRIGGER = `${TRIGGER_CORE}, or makes a performance claim`;
const SEVERITY =
	"An unchosen default that breaks a rule here is a `must-fix`; a deliberate project choice that differs is a `user decision` with its options and costs, recorded in the project knowledge file.";

test("the performance playbook carries the trigger, sketch, steps, defaults, and red flags", () => {
	const path = ".rig/playbooks/performance.md";
	assert.ok(existsSync(new URL(`../${path}`, import.meta.url)), "performance.md is missing");
	const performance = flat(read(path));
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
	for (const flag of [
		"- **Quadratic or repeated scan on growing input**: a nested loop over the same rows, a linear search (`find`, `indexOf`, `includes`) inside a loop or per request, or the same sort or filter repeated. Check: name the growth rate and the input size that triggers it, measure the growth, and use a set, map, index, or one pass where the measured share warrants it.",
		"- **N+1 query or round trip**: a query, HTTP call, or file read inside a loop or serializer that a join, eager load, batch, or page replaces. Check: count the queries or round trips for one request and show the count after the change.",
		"- **Missing access path**: a `WHERE`, `ORDER BY`, `JOIN`, or unique lookup on an unindexed column, or a query with no matching index. Check: run the query plan (`EXPLAIN`) or query log and quote the index used.",
		"- **Cache without a contract**: a cache with no owner, invalidation, TTL, size limit, or miss path; a cache keyed by mutable per-request state; a cache that can serve stale data. Check: name the key, owner, invalidation, size limit, and miss path, and add a stale or negative-path test. `{{AGENT_STATE}}/.rig/playbooks/architecture.md` owns the premature-cache decision.",
		"- **Serial independent I/O**: independent reads, calls, or writes awaited one after another, or a fan-out that waits on the slowest call. Check: time the stage before and after, show the overlap, and bound the pool with timeouts.",
		"- **Unbounded work or queues**: an unbounded queue, batch, page, retry, or payload; a request with no timeout; a retry with no cap, backoff, or jitter; reading a whole file or response into memory. Check: name the bound, the timeout, and what happens at saturation (shed, reject, or back-pressure).",
		"- **Blocked loop or lock held across I/O**: synchronous I/O or CPU-heavy work in a request handler, or a transaction or mutex held during a network call. Check: quote the hold time and the requests or workers blocked behind it.",
		"- **Churn in the hot loop**: string concatenation, repeated parsing or serialization per item, a copy per record, or a per-row object for a bulk pass. Check: allocation profile, sample, or loop timing showing the removed work.",
		"- **Startup and payload cost**: eager imports, unused modules or data loaded at boot, unminified or unbundled client assets, or per-request work that can run at build time. Check: cold-start time or bundle size before and after, with the lazy or build-time path named.",
		"- **Unmeasured claim or gamed benchmark**: a speedup claim with no baseline, no percentile, no memory reading, a changed workload or output, a warmup only for the candidate, or a lowered threshold. Check: quote the baseline and verify evidence; report a missing one as unverified.",
		"- **Premature distribution or tuning**: a cache, queue, worker pool, or second service built for an unmeasured limit, or micro-optimization of code that owns no measured share. Check: quote the profile share or measured limit that justifies the change; `{{AGENT_STATE}}/.rig/playbooks/architecture.md` owns the premature-distribution rule.",
	]) {
		assert.ok(performance.includes(flag), `the red flag is missing: ${flag}`);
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
	const step7Start = workflow.indexOf("7. **Verify and stop.**");
	const step7End = workflow.indexOf("8. **Hand off the session state**");
	assert.ok(step7Start !== -1 && step7End > step7Start, "workflow step 7 is missing");
	const step7 = flat(workflow.slice(step7Start, step7End));
	assert.ok(
		step7.includes(
			"When the plan routes `{{AGENT_STATE}}/.rig/playbooks/performance.md`, run its performance check and report the before and after numbers with the interval or spread and the memory reading; report a claim with no such measurement as unverified.",
		),
		"workflow step 7 does not require the plan's performance check",
	);
});

test("review, the reviewers, the implementer, and README carry the performance route", () => {
	const review = flat(read(".rig/playbooks/review.md"));
	assert.ok(
		review.includes("`spec-reviewer` owns product S6, security S7, and performance S8."),
		"review.md does not give spec-reviewer performance S8",
	);

	const specReviewer = read("pi/agents/spec-reviewer.md");
	const specRead = lineStarting(specReviewer, "Read ");
	assert.ok(
		specRead.includes("`{{AGENT_STATE}}/.rig/playbooks/performance.md`"),
		"spec-reviewer read line does not name performance.md",
	);
	assert.ok(
		flat(specReviewer).includes("Then judge the diff on eight checks."),
		"the spec-reviewer check count is not eight",
	);
	const s8 = lineStarting(specReviewer, "- **S8**");
	assert.ok(s8, "S8 is missing");
	for (const phrase of [
		"When workflow step 1 routes `performance.md`",
		"check the plan sketch and the diff against `performance.md`",
		"report each sketch line the plan leaves out and each red flag the diff breaks, quoted",
		"Report a missing baseline or evidence line as the finding",
		"Follow `performance.md`'s severity model.",
	]) {
		assert.ok(s8.includes(phrase), `S8 does not name: ${phrase}`);
	}

	const testReviewer = read("pi/agents/test-reviewer.md");
	const testRead = lineStarting(testReviewer, "Read ");
	assert.ok(
		testRead.includes("`{{AGENT_STATE}}/.rig/playbooks/performance.md`"),
		"test-reviewer read line does not name performance.md",
	);
	for (const sentence of [
		"Shipping code is judged by the eight checks below.",
		"Then judge the evidence on eight checks.",
	]) {
		assert.ok(flat(testReviewer).includes(sentence), `test-reviewer.md is missing: ${sentence}`);
	}
	const v8 = lineStarting(testReviewer, "- **V8**");
	assert.ok(v8, "V8 is missing");
	for (const phrase of [
		"When workflow step 1 routes `performance.md`",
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
		"Follow `performance.md`'s evidence rules.",
	]) {
		assert.ok(v8.includes(phrase), `V8 does not name: ${phrase}`);
	}

	for (let index = 1; index <= 8; index += 1) {
		assert.ok(specReviewer.includes(`- **S${index}**`), `spec-reviewer check S${index} is missing`);
		assert.ok(testReviewer.includes(`- **V${index}**`), `test-reviewer check V${index} is missing`);
	}

	const implementer = lineStarting(read("pi/agents/implementer.md"), "1. Read ");
	assert.ok(
		implementer.includes("`{{AGENT_STATE}}/.rig/playbooks/performance.md`"),
		"the implementer read list does not name performance.md",
	);
	const readmePlaybooks = lineStarting(read("README.md"), "| Playbooks |");
	assert.ok(
		readmePlaybooks && readmePlaybooks.includes("performance"),
		"README playbook row does not name performance",
	);
});
