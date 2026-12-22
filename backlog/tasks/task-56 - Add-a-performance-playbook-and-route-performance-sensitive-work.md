---
id: TASK-56
title: Add a performance playbook and route performance-sensitive work
status: Done
assignee: []
created_date: '2026-12-22T04:56:00Z'
updated_date: '2026-12-22T05:31:00Z'
labels: []
dependencies: []
priority: high
ordinal: 55000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The rig enforces clean design, tests, and security, but nothing requires a measured baseline, profiling, benchmark evidence, performance budgets, or scale limits, so agents can ship slow code that looks clean. Add a performance playbook, route performance-sensitive work to it in the workflow and reviewers, and ground the rules in measured practice and the fast-anything verification workflow.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 `.rig/playbooks/performance.md` defines the trigger line, the severity sentence, the `## Sketch before code` fields, the numbered `## Measure, change, verify` steps, the eleven red flags with `Check:` lines, and the benchmark defaults (7 runs per side, extend once to 21, 3% minimum gain, 15% maximum memory growth); `tests/rig-performance-rules.test.mjs` pins each section.
- [x] #2 `workflow.md` step 1 routes the literal trigger list to `performance.md`, and step 7 requires its performance check, before and after numbers, interval or spread, memory reading, and unverified report; `tests/rig-performance-rules.test.mjs` pins both lines.
- [x] #3 `review.md` names performance S8; `spec-reviewer.md` reads `performance.md` and runs S8 on any change workflow step 1 routes; `test-reviewer.md` reads `performance.md` and runs V8 on any routed change; the implementer reads `performance.md` when routed; `decision-6` records the ownership, defaults, and rejected alternatives.
- [x] #4 `tests/rig-performance-rules.test.mjs` pins the playbook, route, S8, V8, read lines, implementer read line, and README; the check-count tests expect eight; `npm run check` exits 0 and `state.py check` exits 0 after sync; README lists performance and CHANGELOG has the TASK-56 entry.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Files
  .rig/playbooks/performance.md   new playbook: trigger and severity, sketch before code, measure/change/verify loop, red flags with checks, benchmark evidence standard
  .rig/playbooks/workflow.md      step 1 bullet routes the performance trigger list; step 7 runs the plan's performance check and reports numbers
  .rig/playbooks/review.md        spec-reviewer owns product S6, security S7, and performance S8
  pi/agents/spec-reviewer.md      read performance.md; eight checks; add S8
  pi/agents/test-reviewer.md      read performance.md; eight checks; add V8
  pi/agents/implementer.md        read performance.md when the plan routes it
  README.md                       playbook list names performance.md
  CHANGELOG.md                    TASK-56 entry under Unreleased
  backlog/decisions/decision-6 ...md  record S8/V8 ownership, the rejected new reviewer, the benchmark defaults, and the optional-tool choice
  tests/rig-performance-rules.test.mjs   pin the playbook, the step 1 route, the step 7 sentence, S8, V8, read lines, implementer read line, README
  tests/rig-security-rules.test.mjs      update spec-reviewer check count to eight and the S6/S7/S8 ownership line
  tests/rig-product-rules.test.mjs       update spec-reviewer check count to eight
  tests/rig-verification-rules.test.mjs  update test-reviewer check count to eight

Slices
  T tests      tests/rig-performance-rules.test.mjs, tests/rig-security-rules.test.mjs, tests/rig-product-rules.test.mjs, tests/rig-verification-rules.test.mjs   check: node --test tests/rig-performance-rules.test.mjs tests/rig-security-rules.test.mjs tests/rig-product-rules.test.mjs tests/rig-verification-rules.test.mjs (must fail on the missing playbook, route, S8, V8, and old check counts)
  AB playbook and routing   .rig/playbooks/performance.md, .rig/playbooks/workflow.md, .rig/playbooks/review.md, pi/agents/spec-reviewer.md, pi/agents/test-reviewer.md, pi/agents/implementer.md, README.md, backlog/decisions/decision-6   check: npm run check && python3 -I tools/state.py sync && python3 -I tools/state.py check   waits: T
  D changelog  CHANGELOG.md   check: npm run check   waits: AB

Slices: T; AB after T; D after AB.

Steps
  T1 Create tests/rig-performance-rules.test.mjs and update the three existing check-count assertions. The new test guards the missing playbook with existsSync before reading it, then pins the `# Performance` heading and the `## Sketch before code`, `## Measure, change, verify`, and `## Red flags` headings, the trigger line, the severity sentence, all seven sketch bullet starts, the six numbered step starts with each step's required clause, the steps 5 and 6 evidence numbers, and all eleven red flags with their Check lines; it pins the workflow step 1 route, the step 7 sentence, the review.md ownership line, spec-reviewer's read line and S8, test-reviewer's read line and V8, the implementer read line, and README. Run the slice check and confirm it fails on the missing behavior, not a typo.
  AB1 Write .rig/playbooks/performance.md with the literal draft below.
  AB2 Add the workflow step 1 route bullet and the step 7 performance sentence, worded as below.
  AB3 Update review.md's ownership sentence to S6, S7, and S8.
  AB4 Update spec-reviewer.md's read line, eight-check count, and S8 line as below.
  AB5 Update test-reviewer.md's read line, eight-check counts, and V8 line as below.
  AB6 Add performance.md to implementer.md's routed-playbook read list and README.md's playbook list.
  AB7 Create backlog/decisions/decision-6 with the Context, Decision, Consequences, and Alternatives below, using the Backlog CLI.
  D1 Add the CHANGELOG entry under Unreleased with TASK-56.

Routed sketches
  writing.md: playbook mode, imperative how-to sentences, condition first, no citations in the playbook.
  instruction-craft: constraint not prescription; one action per rule; define noise floor and remove placeholder wording; keep fast-anything out of the playbook as a dead option.
  docs.md: record the reviewer ownership, rejected alternative, and defaults in backlog/decisions/decision-6; update README and CHANGELOG.
  testing.md: write the pinning tests first and watch them fail; every slice names its check command.
  agentic-system-design: flow map below; one home per rule; S8 and V8 point at the workflow route rather than restating the trigger list.

Checks
  npm run check (tests, typecheck, observations). Rendered agent sources change, so run python3 -I tools/state.py sync and python3 -I tools/state.py check after edits.
Done when: npm run check exits 0 with tests/rig-performance-rules.test.mjs passing, python3 -I tools/state.py check exits 0 after sync, and a read-back of performance.md and workflow.md step 1 shows the trigger line and route.

Decisions and defaults
  - Extend spec-reviewer (S8) and test-reviewer (V8); add no new reviewer agent, so the active-subagent cap and baseline round stay unchanged.
  - Keep pi/AGENTS.md unchanged: it is a sensitive path, the workflow route reaches every >30-line change, and a contract line waits for the owner's own read. Record the one-file exemption gap in decision-6.
  - Name fast-anything nowhere in the playbook; its verification gate (isolated copy, replay parity, interleaved timing, 7 to 21 runs, 95% interval, memory ratio, 3% gain, 15% memory growth) is the evidence standard. It is not installed here (Node 22 against its Node 24.14+ requirement), so this change adds no dependency or MCP server.
  - When the task sets no target, the playbook defaults to 7 runs per side, extend once to 21, 3% minimum gain, and 15% maximum memory growth; the plan overrides each with the reason.

Sketch
  entry: a task changes a request path, loop, query, index, cache, batch, concurrency limit, benchmark, startup or bundle step, or a latency, memory, or scale limit, or makes a performance claim; workflow step 1 routes performance.md.
  actors: orchestrator writes the sketch and routes the plan; implementer measures, changes one thing, and verifies; spec-reviewer runs S8 on any routed change; test-reviewer runs V8 on any routed change; docs-reviewer checks the documented rule; test pins the route.
  artifacts: the plan sketch (workload, baseline, budget, hot path, order, scale, evidence), the benchmark evidence, performance.md, decision-6, and the pinning tests.
  flow: plan sketch -> implementer measurement loop -> S8 -> V8 -> workflow step 7 check -> commit.
  check: tests/rig-performance-rules.test.mjs and npm run check.
  on failure: a must-fix is fixed or reported at a stop condition; an unmeasured claim is reported unverified.

Literal draft: .rig/playbooks/performance.md
# Performance

Use this playbook when a task changes a request path, loop, query, index, cache, batch, concurrency limit, benchmark, startup or bundle step, or a latency, memory, or scale limit, or makes a performance claim. An unchosen default that breaks a rule here is a `must-fix`; a deliberate project choice that differs is a `user decision` with its options and costs, recorded in the project knowledge file.

## Sketch before code

In the plan, name each:
- workload: the command and representative input that reproduce the slow or claimed case, with its data size and shape;
- baseline: the measured number before the change, its unit (wall time, CPU, peak memory, p50, p95, or p99), the command that produced it, and the environment;
- budget: the target number and percentile, or the recorded scale limit, and where the number comes from;
- hot path: the measured function, query, or I/O step that owns the largest share, with its share, call count, and distinct inputs;
- order: the structural fix first (removed work, data structure or algorithm, query or index, batching, bounded concurrency, cache), then constant-factor tuning; the cheaper option rejected and its cost;
- scale: the input size and concurrency the change targets, what 10x does, and the bound on queues, pools, memory, retries, and payloads;
- evidence: the check command, warmup, run count, behavior check for output, order, writes, and exceptions, and the memory check.

## Measure, change, verify

1. **Measure before changing.** Run the workload for the baseline and record the command and the number. When a task claims a result with no baseline, report the claim as unverified and measure first.
2. **Attribute the cost.** Use a CPU profile or flame graph for compute, a trace, off-CPU profile, or query log for waiting, and a startup or bundle report for load cost. Compare share, self time, call count, and distinct inputs. Pick the largest measured contributor; a waiting function is not fixed by tuning CPU.
3. **Change one thing.** Apply one idea per attempt in the sketch's order. Remove work first, then fix the complexity or data structure, then the query or access path, then batch or overlap independent I/O inside a fixed pool, then cache with an owner, invalidation, and size limit. Tune a constant factor only in the loop the profile shows.
4. **Preserve behavior.** Keep output, order, duplicate identity, exceptions, and writes identical. Add the edge or repeated-input case the change touches to the tests or replay and run them.
5. **Verify the claim.** Run the baseline and candidate in one session, interleaved (original, candidate, second original), in fresh processes after a warmup. Compare medians with a 95% interval: the lower bound must clear the larger of the observed run-to-run noise and the minimum gain. Default to 7 runs per side and extend once to 21 when the interval misses; when no target is set, use a 3% minimum gain and a 15% maximum memory growth. Override these in the plan with the reason. Check peak memory and output parity. Report an inconclusive result as inconclusive and keep earlier runs visible. One run, a sequential comparison, or a microbenchmark of one function is not evidence for a workload claim.
6. **Record and guard.** Put the command, before and after numbers, interval or spread, memory, environment, and limits in the task notes. When the repository's checks cover the workload, add the benchmark or regression check with the plan's threshold so a later change cannot regress it silently.

## Red flags

- **Quadratic or repeated scan on growing input**: a nested loop over the same rows, a linear search (`find`, `indexOf`, `includes`) inside a loop or per request, or the same sort or filter repeated. Check: name the growth rate and the input size that triggers it, measure the growth, and use a set, map, index, or one pass where the measured share warrants it.
- **N+1 query or round trip**: a query, HTTP call, or file read inside a loop or serializer that a join, eager load, batch, or page replaces. Check: count the queries or round trips for one request and show the count after the change.
- **Missing access path**: a `WHERE`, `ORDER BY`, `JOIN`, or unique lookup on an unindexed column, or a query with no matching index. Check: run the query plan (`EXPLAIN`) or query log and quote the index used.
- **Cache without a contract**: a cache with no owner, invalidation, TTL, size limit, or miss path; a cache keyed by mutable per-request state; a cache that can serve stale data. Check: name the key, owner, invalidation, size limit, and miss path, and add a stale or negative-path test. `{{AGENT_STATE}}/.rig/playbooks/architecture.md` owns the premature-cache decision.
- **Serial independent I/O**: independent reads, calls, or writes awaited one after another, or a fan-out that waits on the slowest call. Check: time the stage before and after, show the overlap, and bound the pool with timeouts.
- **Unbounded work or queues**: an unbounded queue, batch, page, retry, or payload; a request with no timeout; a retry with no cap, backoff, or jitter; reading a whole file or response into memory. Check: name the bound, the timeout, and what happens at saturation (shed, reject, or back-pressure).
- **Blocked loop or lock held across I/O**: synchronous I/O or CPU-heavy work in a request handler, or a transaction or mutex held during a network call. Check: quote the hold time and the requests or workers blocked behind it.
- **Churn in the hot loop**: string concatenation, repeated parsing or serialization per item, a copy per record, or a per-row object for a bulk pass. Check: allocation profile, sample, or loop timing showing the removed work.
- **Startup and payload cost**: eager imports, unused modules or data loaded at boot, unminified or unbundled client assets, or per-request work that can run at build time. Check: cold-start time or bundle size before and after, with the lazy or build-time path named.
- **Unmeasured claim or gamed benchmark**: a speedup claim with no baseline, no percentile, no memory reading, a changed workload or output, a warmup only for the candidate, or a lowered threshold. Check: quote the baseline and verify evidence; report a missing one as unverified.
- **Premature distribution or tuning**: a cache, queue, worker pool, or second service built for an unmeasured limit, or micro-optimization of code that owns no measured share. Check: quote the profile share or measured limit that justifies the change; `{{AGENT_STATE}}/.rig/playbooks/architecture.md` owns the premature-distribution rule.

Literal draft: .rig/playbooks/workflow.md edits
Step 1, after the security route bullet:
     - a change to a request path, loop, query, index, cache, batch, concurrency limit, benchmark, startup or bundle step, or a latency, memory, or scale limit, or a performance claim: `{{AGENT_STATE}}/.rig/playbooks/performance.md`;
Step 7, after the testing.md sentence:
   When the plan routes `{{AGENT_STATE}}/.rig/playbooks/performance.md`, run its performance check and report the before and after numbers with the interval or spread and the memory reading; report a claim with no such measurement as unverified.

Literal draft: .rig/playbooks/review.md edit
   Reviewer choice is by role; `spec-reviewer` owns product S6, security S7, and performance S8. The user reads a change touching a path on the sensitive-path list in `pi/HARNESS.md`; no per-path owner file exists in this repository. Keep each reviewer to its role.

Literal draft: pi/agents/spec-reviewer.md edits
Read line:
Read `{{AGENT_STATE}}/.rig/playbooks/docs.md`, `{{AGENT_STATE}}/.rig/playbooks/product.md`, `{{AGENT_STATE}}/.rig/playbooks/security.md`, and `{{AGENT_STATE}}/.rig/playbooks/performance.md`; `{{AGENT_STATE}}/.rig/playbooks/reviewing.md` owns the contract read, scope, limits, and report format.
Count line:
Then judge the diff on eight checks. Each check is decidable from the change, or from a judgment that quotes the instance it rests on.
S8 line:
- **S8** When workflow step 1 routes `performance.md`, check the plan sketch and the diff against `performance.md`: report each sketch line the plan leaves out and each red flag the diff breaks, quoted. Report a missing baseline or evidence line as the finding. Follow `performance.md`'s severity model.

Literal draft: pi/agents/test-reviewer.md edits
Read line:
Read `{{AGENT_STATE}}/.rig/playbooks/testing.md` and `{{AGENT_STATE}}/.rig/playbooks/performance.md`; `{{AGENT_STATE}}/.rig/playbooks/reviewing.md` owns the contract read, scope, limits, and report format.
Count lines:
Follow `testing.md` for the evidence-by-purpose choice and the test-design rules. Shipping code is judged by the eight checks below.
Then judge the evidence on eight checks. Each check is decidable from the change, or from a judgment that quotes the test it rests on.
V8 line:
- **V8** When workflow step 1 routes `performance.md`, report missing or dishonest benchmark evidence: no baseline command or number, a toy or changed workload, no warmup, a sequential instead of interleaved comparison, no interval or noise reading, a lowered threshold, changed output or writes, or an unmeasured memory change. Report the gap even when the change makes no speed claim. Follow `performance.md`'s evidence rules.

Literal draft: pi/agents/implementer.md edit
Add `{{AGENT_STATE}}/.rig/playbooks/performance.md` to the routed-playbook read list in item 1.

Literal draft: README.md edit
Add `performance` to the playbook row between `security` and `debugging`.

Literal draft: backlog/decisions/decision-6
Title: Route performance through spec-reviewer S8 and test-reviewer V8
Context: The rig enforced clean design, tests, and security but had no route or evidence standard for performance, so an agent could ship a cache, query, loop, or benchmark claim without a baseline, profile, or confidence interval. Fast Anything's verification gate supplied the evidence pattern: an isolated copy, output and write parity, interleaved original/candidate/original timing, 7 runs per side extended once to 21, a 95% interval above the observed noise and minimum gain, a memory ratio, and an inconclusive result that cannot be applied.
Decision: No performance agent. `spec-reviewer` runs S8 on any change workflow step 1 routes to `.rig/playbooks/performance.md`; `test-reviewer` runs V8 on the same route; the implementer reads the playbook when routed. The playbook owns the trigger, sketch, red flags, and default benchmark thresholds (7/21 runs, 3% minimum gain, 15% maximum memory growth) and the plan overrides each with a reason. `pi/AGENTS.md` stays unchanged because it is a sensitive path; a one-file change under the exemption therefore gets no performance review unless another route applies.
Consequences: Routed work owes a measured baseline, a sketch, and benchmark evidence; no new agent or dependency is installed; fast-anything stays an optional external tool, not a requirement; the playbook text and route are pinned by tests/rig-performance-rules.test.mjs.
Alternatives: A performance-reviewer agent (cost: an extra launch per review round, overlap with S8 and V8, reverses the extra-reviewer removal); hired per-task thresholds with no defaults (cost: every task reinvents the run count, gain, and memory budget); adding fast-anything as a tracked dependency or MCP server (cost: Node 24.14+ requirement against Node 22, plus a maintainer dependency for a verification gate the playbook can state directly); editing pi/AGENTS.md now (cost: waits on the owner's sensitive-path read).

Out of scope
  Editing pi/AGENTS.md or other sensitive paths; adding fast-anything as a dependency or MCP server; adding a new skill or reviewer agent; changing existing security, product, or verification rules beyond the check-count and ownership wording.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Verification
- TDD: node --test on the four pinning/check-count files failed on the missing playbook, route, S8/V8, and old counts before implementation; after implementation 9/9 passed.
- npm run check: 225 tests pass, tsc --noEmit clean, observations 0 file(s)/0 problem(s).
- python3 -I tools/state.py sync rendered 3 files; python3 -I tools/state.py check exit 0.
- Read-back: performance.md matches TASK-56 literal draft; workflow.md step 1 route and step 7 sentence match; spec-reviewer and test-reviewer read lines, S8/V8, and eight-check counts verified; README playbook row names performance; decision-6 records ownership, defaults, and alternatives.

Review costs and outcomes
- spec-reviewer: clean, 7 of 20 turns, 195s, no timed-out commands; no findings.
- taste-reviewer: clean, 12 of 20 turns, 192s, no timed-out commands; one minor (decision-6 markers/updated_date) fixed.
- test-reviewer: clean, 15 of 20 turns, 370s, no timed-out commands; two minors fixed (pin override and anti-microbenchmark clauses; assert S1-S8 and V1-V8 check bullets).
- docs-reviewer: clean, 13 of 20 turns, 339s, no timed-out commands; no findings.

Defaults applied: no user decisions arose; all reviewer minors were fixed.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added .rig/playbooks/performance.md with the trigger, seven-line sketch, six measurement steps, eleven red flags, and default benchmark thresholds; routed performance-sensitive work through workflow step 1 and step 7, review.md, spec-reviewer S8, test-reviewer V8, implementer, README, CHANGELOG, and decision-6. Verified with npm run check (225 pass, tsc clean, 0 observation problems), state sync/check, fail-first tests, and clean reviews from spec, taste, test, and docs reviewers with all minor findings fixed.
<!-- SECTION:FINAL_SUMMARY:END -->
