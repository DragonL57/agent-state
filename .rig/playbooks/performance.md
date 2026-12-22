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
