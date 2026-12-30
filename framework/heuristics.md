# Owner-experience starting points

Use these values as owner-experience starting points. Every value is a starting point, not a universal constant. No value is a machine-enforced task cap; runtime gate refusals are host bounds, not task caps. When a starting point stops serving the task, adjust it and record the result.

These values come from personal sessions and uncontrolled records.

## Workflow effort

Do not set a fixed cap on turns, minutes, changed lines, delegated assignments, review rounds, corrections, or diff batch size. Judge each task by its scope and its exit check: do the fewest passes and the fewest model calls that clear the check.

| Area | Measure | Starting point | Use |
| --- | --- | --- | --- |
| Workflow | Writers per task | 1 | The main session writes; add a delegate only when the scope splits into parallel parts with separate owners. |
| Workflow | Review rounds | 1 | One review round covers the whole diff. Add another only for a new must-fix. |
| Workflow | Fix passes | 1 | Apply the accepted must-fix in one pass and rerun the affected check. |
| Workflow | Plan review | Conditional | Review the plan only for a trust boundary, a public contract change, or an owner request. |
| Workflow | Diff split for review | Never by line count | Split only when separate ownership or a distinct concern needs its own verdict. |
| Workflow | Delegation reason | 1 line | State why a step uses more than one agent. |
| Workflow | Research lanes | 2 to 3 | Read-only lanes in one message for multi-area work; 1 sweeps directly in the main session. See [playbooks/research.md](playbooks/research.md). |
| Workflow | Parallel lanes | Smallest wait-free set | Batch independent lanes in one message so wall time is the longest lane, not the sum; a lane earns its place only if it shortens the critical path without a new sequential round. This is a critical-path filter, not a workload cap. See [workflow.md](workflow.md) → "Keep the default lean" and [playbooks/README.md](playbooks/README.md) → "Fan-out bounds". |
| Workflow | Reviewer playbooks | At most 1 per reviewer | One role card plus one routed domain playbook; avoids loading several playbooks per reviewer. See [playbooks/review.md](playbooks/review.md) and [decision-18](../backlog/decisions/decision-18 - Compile-role-contexts-script-plan-and-build-review-workflows-and-cut-the-run-graph-to-six-stages.md). |
| Workflow | Plateau signal | Same exit check keeps failing after approved fixes | Name the plateau and stop. |
| Runtime | Finish-gate refusal | 1 hold per unresolved state | A runtime gate bounds its own refusals; task effort is not capped. See [harness.md](harness.md). |
| Runtime | Stall signal | 3 identical checks with intervening work | Return to Plan with what was learned, not a fourth attempt at the same fix; a signal, not a workload cap. See [workflow.md](workflow.md) → "Progress metric and stuck state". |
| Runtime | Stall-to-wait attempts | 2 | After one replan, a second identical check stall ends in `Wait` for an owner answer; `MAX_REPLANS = 2` in `control.ts` is a stall signal and gate bound, not a workload cap. See [workflow.md](workflow.md) → "Progress metric and stuck state". |
| Verification | Reviewer calibration sample | 20 finished jobs with known truth | Count real problems missed and problems invented before trusting a reviewer; a starting point, not a workload cap. See [verification.md](verification.md) → "Check the checker". |
| Runtime | Shared helper budget | One budget per job | A cost bound shared by a job and its helpers, like `MAX_FINISH_REFUSALS`, not a task effort cap; not enforced by this extension. See [workflow.md](workflow.md) → "Approval, event log, and lease". |
| Runtime | Recovery reminder | Apply before any billed review | Edit-mismatch, missing-path, and large-output trims cost no model call. |

## Observations and compaction

| Area | Measure | Starting point | Use |
| --- | --- | --- | --- |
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
- Live speed and token savings from narrow conditional fan-out with the current model are UNVERIFIED; measure one multi-area task against a baseline.
- Live wall-clock gain from parallel plan review, parallel implementers on disjoint files, and batched checks beyond the decision-24 narrow fan-out is UNVERIFIED; measure a representative task against the decision-24 baseline and record in "Tuning record", or apply the decision-24 revert clause in `backlog/decisions/decision-24 - Try-narrow-conditional-fan-out-with-the-current-model.md`.
- Live speedup from leaner workflow effort is UNVERIFIED.
- Live latency and token cost for background summaries are UNVERIFIED.
- Actual assignment counts require accurate task records.
- Live effect of `plan-continuous`, `plan-turn-nudge`, and `plan-finish-hold` on the current model is UNVERIFIED; screen with `RIG_MODE=observe` and record a paired comparison before treating the nudges as proven.
- The owner-supplied five-job architecture course reports a two-agent simulation and third-party benchmark numbers; those figures are second-hand here and UNVERIFIED. Live gains from the five-job control loop, state-scoped tool permissions, event log, and lease are UNVERIFIED; screen with `RIG_MODE=observe` and record a paired comparison before treating them as proven.

## Tuning record

Copy this template into Markdown task notes:

- Date: YYYY-MM-DD.
- Task: name, scope, and model.
- Baseline: starting value and evidence.
- Change: one adjusted value and reason.
- Result: observed value, quality, cost, and evidence.
- Decision: keep, revise, or revert, with reason.

Change one starting point per record. When evidence is uncontrolled or missing, mark the result UNVERIFIED. Keep inconclusive and failed records.
