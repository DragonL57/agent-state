# Owner-experience starting points

Use these values as owner-experience starting points. Every value is a starting point, not a universal constant. No value is a machine-enforced cap. When a starting point stops serving the task, stop for re-scoping.

These values come from personal sessions and uncontrolled records.

| Area | Measure | Starting point | Use |
| --- | --- | --- | --- |
| Focused work | Total delegated assignments | 4 | Count implementation, review, and correction assignments together. |
| Focused work | Implementation assignments | 1 | Prefer the main session. For separate ownership, add a delegate. |
| Focused work | Initial reviews | 2 | Plan review plus whole-diff review. |
| Focused work | Delta corrections | 1 | Limit rework to the accepted finding and its delta. |
| Focused work | Turns | 40 | As the task approaches this budget, re-scope. |
| Focused work | Minutes | 30 | As the task approaches this wall-time budget, re-scope. |
| Rework | Plan or review loops | 2 rounds | After repeated rework, stop for reassessment. |
| Rework | Failed approaches at the same exit condition | 3 | Plateau signal for repeated failure. |
| Review | Changed lines per review batch | About 400 | Above this batch size, split the diff into focused batches. |
| Observations | Open entries before queue review | 10 entries | For a clear, safe fix, review earlier. |
| Observations | Age of the oldest open entry | 14 days | At this age, review even a smaller queue. |
| Early compaction | Used-context threshold | 30% of the active model window | Calibrate for each model and task. |
| Early compaction | Recent tail | 20,000 tokens | Keep recent detail verbatim. |
| Early compaction | Minimum resolved threshold | 50,000 tokens | Tail-fit guard for the resolved threshold. |
| Early compaction | Reserve at the early threshold | Window minus the chosen threshold | Align the apply boundary with the early threshold. |
| Former runtime | Observed native reserve | 16,384 tokens | Historical observation only; calibrate the native runtime instead of assuming this value. |
| Early compaction | Consecutive futile results before stop | 2 | Stop signal; native compaction remains the fallback. |
| Background precompute | Failed attempts per cycle before pause | 2 | Pause signal; native compaction remains the fallback. |

See [Early compaction](compaction.md) for apply, freshness, fallback, and stop rules. See [Context](context.md) for information sweeps and handoffs.

## Evidence limits

- Controlled cross-harness optimization is UNVERIFIED.
- Live speedup from focused budgets is UNVERIFIED.
- Live latency and token cost for background summaries are UNVERIFIED.
- Actual assignment counts require accurate task records.

## Tuning record

Copy this template into Markdown task notes:

- Date: YYYY-MM-DD.
- Task: name, scope, and model.
- Baseline: starting value, unit, and evidence.
- Change: one adjusted value and reason.
- Result: observed value, quality, cost, and evidence.
- Decision: keep, revise, or revert, with reason.

Change one starting point per record. When evidence is uncontrolled or missing, mark the result UNVERIFIED. Keep inconclusive and failed records.
