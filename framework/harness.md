# Build the runtime harness

Use this document when you build or change the runtime a coding agent runs inside: its hooks, events, gates, and review sessions. The workflow this layer enforces is in [workflow.md](workflow.md). The host lifecycle is in [replication.md](replication.md).

A contract file such as `AGENTS.md` is static: it arrives once, at turn 0. A good harness also acts at the moments the agent loop already emits. The evidence base cited here is the PathGuided Modulator repository, `https://github.com/PathGuided/modulator` (Apache-2.0), read on 2026-12-27 at commit `434cb8b`; the source list is at the end of this document.

## Static instructions alone drift

PathGuided's Modulator README states the premise plainly: over long sessions a low-cost model drifts back to trained habits, and upfront instructions cannot react to live tool errors (`README.md`, "Modulator should help a less capable model..."). The correction is not another paragraph of advice. It is an event-driven runtime layer.
The research backs the limit of wording rather than only its author's product. In `research/behavior/verification/findings.md` (25 December 2026, 29 stack packs, 86 rules, 4,012 scored responses), workhorse models showed no consistent benefit from another static instruction: HY4.1 Flash scored 519/523 off and 520/523 on (4 gains, 3 losses); Muse Ember 1.1 scored 519/523 off and 518/523 on (1 gain, 2 losses). Both models were already close to perfect on the decisions tested.

The same project marks its own open question: whether pure trigger timing with fixed text beats the same reminder in `AGENTS.md` at turn 0 is still unverified (`docs/evaluation/timing-and-frontier-protocol.md`, "Claim 1: Timing Hypothesis"). Treat this layer as the place runtime evidence becomes available, not as a proven win over a good contract.

## The four event points

![Four events, capabilities, and gate bounds](diagrams/rig-events.svg)

Modulator's adapter contract names four events the host emits to the rule engine (`schema/event.schema.json`):

| Event | Moment | What the runtime can know |
| --- | --- | --- |
| `start` | Before the agent begins work | Mode, task id, review depth, prompt-prefix hash; adapter facts such as the review brief in the review role |
| `tool_call` | Before a tool runs | The proposed tool, its input, the path, the command |
| `tool_result` | After a tool returns | Success or error, the output, changed files, test outcomes |
| `finish` | When the agent tries to stop | The current diff, the last check that ran, whether the diff was reviewed |

A rule is a `when` clause over one of these events plus a `do` action. The observed event is immutable: the engine and detectors never read live files, call models, or inspect the clock (`schema/event.schema.json`). That is what makes the behavior deterministic and replayable offline.

## The seven host capabilities

Every adapter declares seven boolean flags (`schema/adapter-capabilities.schema.json`). A harness that claims a capability must actually provide it; a missing flag is a hard error, not a downgrade.

| Flag | Rule needs it when | Host must |
| --- | --- | --- |
| `tell` | A rule sends a reminder at start or on a tool result | Keep the start prefix byte-stable and deliver later notes at the turn tail |
| `change_input` | A rule rewrites a proposed tool call | Apply the same approval checks as a direct call |
| `change_output` | A rule transforms a tool result | Preserve error status and write offloaded files outside the checkout |
| `refuse_call` | A rule blocks a tool before it runs | Abort before side effects and return the reason |
| `refuse_finish` | A rule holds a finish or an ignored reminder | Hold settlement open synchronously and steer continuation |
| `isolated_review` | A rule starts a review | Review a frozen copy without mutating the builder checkout |
| `cancel_observation` | Session tracing needs outcomes | Distinguish user cancellation, timeout, and accepted finish |

The flag table is in `docs/adapters/README.md`; `schema/event.schema.json` and the per-host adapter guides show how each host wires it. If you build your own harness, implement only the flags your host can prove, and set the rest to `false` (`docs/adapters/README.md`, "Adding a new harness adapter").

## The four responses

| Action | Effect | Example |
| --- | --- | --- |
| **Tell** | Add a reminder or fresh evidence | Show the current file excerpt after an edit misses |
| **Change** | Adjust a tool input or result under the same approval rules | Offload a 16 KiB log outside the checkout |
| **Refuse** | Block a tool call or hold a finish while a check is open | Hold a build until a typecheck passes on the current files |
| **Review** | Start a fresh session to inspect the work | One isolated self-review on a finished diff |

When several actions fire on one event, Modulator resolves them in `refuse > change > review > tell` order and resolves overlapping rule IDs in `team > stack > universal` layer order (`schema/adapter-capabilities.schema.json`, `conflict_resolution`). A global action precedence matters: without one, two rules can each do the right thing and the agent still receives both.

## Activation fails closed

- A rule that is explicitly requested and needs a capability the host lacks fails activation before any model call (`docs/adapters/README.md`, "How activation fails closed").
- Bundled rules the host cannot run are left out and named, never silently turned into advice.
- A repository team pack is declarative JSON only: no shell, no executable code, no custom regexes, and it can never grant tool permissions or raise spend limits (`docs/team-rules.md`, "Trust and fail-closed rules").
- A team pack is bound to the repository path and an exact SHA-256 digest; an unapproved pack is skipped with a warning. Trust approval precedes activation (`docs/team-rules.md`).

This is the harness form of the framework's own rule: a check that cannot run must not look like a pass. See [security.md](security.md) for the approval boundary.

## Bound the gate, not the task

The framework's workflow carries no numeric workload caps: do the fewest passes that clear the exit check. A runtime harness needs the opposite kind of limit. A finish gate must not hold forever, so a rule carries its own `limit` (`per_session`, `cooldown_turns` in `schema/rule-pack.schema.json`), and adapter budgets bound refusals per session (`budgets.retries` in `schema/adapter-capabilities.schema.json`, defaults in `src/contracts/constants.mjs`: 5 style tool refusals, 3 finish refusals, 1 refusal per unresolved state, 1 review pass, review depth 1).

Keep the two kinds apart:

- **Task effort** is governed by scope and the exit check, not by a number. See [heuristics.md](heuristics.md).
- **Gate refusals** are bounded so a refusal cannot loop: one hold per session or per unresolved state, with a named cap.

`packs/README.md` "Unresolved Checks and Self-Review" and `src/core/conflicts.mjs` describe the refusal accounting. A gate that fires twice on the same unresolved state without new evidence is a stop condition, not a retry.

## Hook-backed behaviors

Each row is a behavior a static contract cannot enforce. Cite the Modulator pack or intervention when you port it.

### Verify on the current revision

- `verify-after-edit` (`agent_before_settle`, on by default): refuse the first build finish when source files changed after the last command that could check them (`packs/universal/pack.json`).
- `green-checkpoint` (`tool_result`, `tell`): remind on the second failure of a check that passed earlier, once per check command (`extensions/agent-rig/hooks.ts` `warnedRegressions`). It is a warning only and does not participate in the finish hold.
- `diff-hygiene` (`agent_before_settle`): refuse a finish with merge-conflict markers, focused test markers, or `.orig`/`.rej`/`.bak` files.
- `blocked-check-finish` (`research/interventions/blocked-check-finish/README.md`): a proposed rule, not shipped in `packs/universal/pack.json`; its one offline replay gave a hold verdict. In saved Mistral 5 Nano builds of one private Elixir task, 24 of 31 failures were compile errors the model never saw because a blocked test command let it fall back to a weaker check.

Generalize it as a rule: **a check counts only when it ran on the current revision; a blocked, skipped, or substituted check is not a pass.** A host can detect this only at `tool_result` and `agent_before_settle`.

### Review the interface, not only the diff

- `second-look-interface-cone` (`research/interventions/second-look-interface-cone/README.md`): across 90 paired 11-file episodes, a stock diff-only second look scored 21/30, and both the abstention-only control and the one-hop interface cone scored 24/30. Abstention alone accounts for the pass gain; the cone removed every clean-build false alarm (6/6 to 0/6) and cut cost per pass 45.4%. Verdicts were 3 advance and 1 retire, with Mistral 5 Nano falling 10/10 to 9/10, so the gain is not uniform.
- `stamp-review-interface-brief` (`research/interventions/stamp-review-interface-brief/README.md`): the interface-boundary brief cut reviewer `grep` calls 42.9% and turns 22.4% on DeepSeek and scored 28/30 against 27/30 for the numstat brief and 30/30 for a prose reminder; the grader was later corrected, so the accuracy ceiling is unproven.

A reviewer that sees only `git diff` cannot verify an untouched sibling caller. Add the affected call sites and signature headers to the review brief, and let the reviewer abstain explicitly when it finds nothing rather than manufacturing a third finding.

### Deliver only reproduced failures

`executable-witness` (`research/interventions/executable-witness/README.md`): an independent model writes up to three small executable probes against the spec; only probes that fail in a fresh copy reach the builder; the same probes are replayed after the repair. One same-model trial rescued 3 of 12 failures against 1 of 12 for static review, without breaking passing controls. One cross-family trial lifted a combined pass rate from 7/12 to 8/12 with zero regressions.

The port is a review form, not a new role: a failing test is a checkable finding; a prose concern is not.

### Reset a polluted fix thread

`charnov-context-reset` (`research/interventions/charnov-context-reset/README.md`): across 120 Turn-3 repairs, stripping prior assistant reasoning while keeping compact diffs and exact failing output solved 39/40, against 35/40 for continuing the polluted thread and 38/40 for a blank restart, at 26.2% lower input tokens. One model advanced; three held.

Generalize: after a failed fix attempt, hand the next attempt the diffs tried and the exact failure lines, not the model's prior diagnosis. See [context.md](context.md).

### Cheap recovery reminders

![Pre-execution Bash guard](diagrams/rig-bash-guard.svg)

These remove a wasted turn at zero model calls (`packs/universal/pack.json`):

- `edit-mismatch`: show the current excerpt when an edit misses its target text.
- `missing-path`: show nearby entries when a path does not exist.
- `recover-truncated-write`: flag a written file that is cut off.
- `offload-large-output` / `shell-output-compact`: course target (UNVERIFIED in `hooks.ts`): store the full log outside the checkout, preserve the error status and exit code, and return a summary, the first failure, and the saved file path. Live `offload()` returns head/tail plus an offload path, `compact()` returns head/tail plus error lines, and `replaceText()` does not pass through `isError` or exit code; see `extensions/agent-rig/hooks.ts`. Preserve error status and write offloaded files outside the checkout under the `change_output` capability.
- `limit-command-time` (covers `limit-root-search-time` and `limit-test-time`): stop a hanging command that set no timeout.
- `plan-before-edit` (`tool_result`, `tell`, local to this rig): once per session on the first edit tool result, including bash source writes, when no `todo` call occurred. Reminds about [workflow.md](workflow.md) → Plan. Its continuous successor is below.
- `bash-guard` / `bash-style` / `block-root-traversal` (`tool_call`, `refuse_call`): `bash -n` decides syntax and refuses malformed commands before side effects with a one-turn correction reason. One zero-dependency parser drives destructive, root-traversal, and source-write policy; its ceiling (aliases and dynamic command names) is recorded in `extensions/agent-rig/README.md`. The `bash-complex` safety verdict (TASK-98, dispatched under `bash-guard`) refuses script-like inline commands with a write-file-and-review remedy. Style refusals use the 5/session and 1-per-unresolved-state caps; owner-gate safety denials always block.

Local addition outside the pack: `RIG_SHELLCHECK=1` opts into a semantic ShellCheck `--severity=error` gate; it fails closed if ShellCheck is missing.
- `backlog-guard` (`tool_call`, `refuse_call`, uncapped) refuses `git commit` without a task code matching a file in `backlog/tasks/`, owner-gates mutations of `backlog/config.yml`, and no-ops where `backlog/config.yml` is absent; [workflow.md](workflow.md) → "Backlog owns the work" owns the rule.

`use-edit-tools` (`tool_result`, `tell`): remind when a shell command rewrote a source file instead of using native edit tools. These are the highest benefit per token in the pack because they add no model call. Port them before any billed review.

### Continuous plan discipline

Local to this rig, on top of the universal pack:

- `before_agent_start` injects one byte-stable sequence for code changes: research, short plan, review the plan before executing (self-check; independent plan reviewer when it touches a trust boundary, changes a public contract, or the owner asks), execute and verify, track each step in the todo list, and revise the plan before executing further work when new context appears. Q&A and research keep the direct-answer exemption.
- `plan-continuous` (`tool_result`, `tell`): reads the `todo` tool's `event.details.tasks` snapshot (rpiv-todo's real envelope, with a `structuredContent.details.tasks` fallback) instead of parsing prose self-report. Maps edit paths onto step paths and emits one bounded nudge per unresolved state (≤12 notes/session, not reset by plan revision): `plan-step` with the exact `todo(update id=... status=completed)` call, `plan-skip-ahead`, `plan-out-of-scope`, `plan-stale-marks`, and `plan-unrevised`. Revising the plan clears the per-state dedupe, out-of-scope, and escalation state. Path matching is heuristic, so out-of-scope is a warning on `tool_result` and drift input to `plan-turn-nudge`, never a tool-call block or a finish hold.
- `plan-turn-nudge` (`turn_end`, `tell`, `refuse_finish`): after two consecutive turns of unresolved drift, appends a `rig-plan-nudge` message and forces one continuation (`continue: true`), bounded at 2 per session and 1 per drift type per plan.
- `plan-finish-hold` (`agent_before_settle`, `refuse_finish`): holds a finish when planned steps have unmarked evidence, under the shared `MAX_FINISH_REFUSALS = 3` session cap across check, hygiene, and plan holds. Firing conditions are independent gates, though they share that cap; warning-only out-of-scope edits never hold, and zero-evidence `in_progress` steps do not hold.

The independent observer matters because a model's own todo list is self-report; drift has to be scored against real tool events. This layer stacks on [workflow.md](workflow.md) → "Backlog owns the work" for code changes on this host: the `todo` tracker is required for continuous plan enforcement, while the conditional independent plan review in workflow.md → Plan stays in force. No ledger script or file in the checkout is required; see [decision-20](../backlog/decisions/decision-20 - Rewrite-the-repo-as-a-plain-agent-framework.md) on why the retired `riglog.py` phase ledger is not restored. See also [harness-engineering.md](harness-engineering.md) → "When an agent does not follow the workflow".

### Route by model, not by wish

Modulator excludes "frontier" model families from workhorse-only rules and self-review (`docs/roles-and-reviews.md`, "Frontier model exclusions"), and keeps per-model reminder profiles (`research/trials/model-profiles.md`). The 86-rule screen above shows the same wording can gain on one model and lose on another.

Port: record which model a rule was validated on, and re-validate before defaulting it. A rule that helped one route is `UNVERIFIED` on another. See [heuristics.md](heuristics.md).

When the model drifts from the workflow, apply the cheapest enforcement layer in [harness-engineering.md](harness-engineering.md) → "When an agent does not follow the workflow".

## Control-loop enforcement on Pi

[workflow.md](workflow.md) → "Control the loop" owns the state table, replan triggers, start values, event log, and lease policy. This section maps that policy onto Pi's hook events and names the host limits.

| Policy | Host event | Capability | Live enforcement |
| --- | --- | --- | --- |
| State transition and state-scoped tool permission | `tool_call` | `refuse_call` | `extensions/agent-rig/control.ts` refuses a call when its tool or state move is not legal from the inferred state |
| Stall detection from check signatures | `tool_result` | `tell` | Bounded `control-replan` and `control-wait` notes when a check result repeats with intervening work |
| Append-only event log and lease | `before_agent_start`, `tool_call`, `tool_result` | `tell`, `refuse_call` | Redacted JSONL lines appended under `RIG_STATE_DIR` (resume state with `RIG_RESUME=1`); a lock-protected lease with expiry blocks external-world mutations from a second live worker |
| Evaluation trace | `before_agent_start`, `turn_end`, `tool_result`, `tool_execution_end` | `tell` | `model_input` metadata, `model_output` asks/duration/usage, `tool_duration`, and `tool_result` usage appended to `events.jsonl`; [workflow.md](workflow.md) → "Approval, event log, and lease" owns the schema and redaction ceiling (TASK-100) |
| Finish gate | `agent_before_settle` | `refuse_finish` | Check, hygiene, and plan holds apply under the existing `MAX_FINISH_REFUSALS` gate bound |

`tool_call` keeps `bash-guard` and `backlog-guard` safety denials first. Control rules are registered in `RULES` and fail closed with `RIG_MODE` and `RIG_RULES`. `RIG_MODE=observe` and `silent` inject zero bytes, block nothing, and record opportunities. `Wait` always permits read-only tools, `todo`, and `/rig-status` so the agent can report what it tried, what it saw, and what it needs.

Host limits: `isolated_review` and `cancel_observation` are `false`, so fresh-context review comes from workflow-level delegation rather than a hook and cancellation is not distinguished in the log. `tool_call` does not cover `user_bash` or command handlers, and Pi's `setActiveTools` ignores hidden as well as `codemode` and deferred tools; state-scoped permissions are therefore enforced in the hook, not by the tool registry. Cross-process lease atomicity and redaction of arbitrary secret shapes are not proven by the stubbed-loader check; see [extensions/agent-rig/README.md](../extensions/agent-rig/README.md) → "Verification".

## Measure before defaulting a rule

Modulator's own loop for a new rule is the portable part (`docs/team-rules.md`, "Distilling and measuring candidate rules"):

1. Observe in silent mode with zero injected bytes and log opportunities and natural recovery (`RIG_MODE=observe` in the tracked Pi extension).
2. Distill recurring failures from transcripts.
3. Run a zero-interference silent trial and screen the outcomes.
4. Run paired comparisons with the contract, task, model, and other rules fixed.
5. Count passes before the agent's first attempt to finish separately from fixes after a refusal.

The equivalent for this framework is the tuning record in [heuristics.md](heuristics.md) and the evidence rubric in [verification.md](verification.md). Do not turn an idea into a default rule because it sounds right; a rule is a change that needs a measured result.

## Document a host-specific install

When a hook-backed behavior needs wiring, the install is part of the change, not an afterthought. For each new hook record:

- **Event and capability.** Which of the four events fires it, and which of the seven flags the host must implement.
- **Install surface.** The file the host reads: a hook config, a plugin module, a package entry. Name the exact path per host.
- **Trust.** Whether the rule is bundled or a repository team pack, and whether approval is a digest, a config file, or a user prompt.
- **Fallback when the capability is missing.** The rule is omitted and named; it never degrades into advice.
- **Verification.** The native loader or parser, one real task, and one failure case.

Map the host with [replication.md](replication.md) and the mapping worksheet there. A behavior that needs a hook is `not portable` on a host without that capability.

## Sources

- PathGuided, `modulator` (Apache-2.0), `https://github.com/PathGuided/modulator`, read 2026-12-27 at commit `434cb8b`.
- `README.md`; `docs/adapters/README.md`; `docs/roles-and-reviews.md`; `docs/team-rules.md`; `docs/cli-and-configuration.md`; `docs/project-checks.md`; `docs/evaluation/timing-and-frontier-protocol.md`; `packs/README.md`.
- `schema/adapter-capabilities.schema.json`; `schema/event.schema.json`; `schema/rule-pack.schema.json`.
- `packs/universal/pack.json` and `packs/universal/README.md`.
- `src/contracts/constants.mjs`; `src/core/conflicts.mjs`.
- `research/behavior/verification/findings.md`; `research/trials/model-profiles.md`; `research/interventions/second-look-interface-cone/README.md`; `research/interventions/stamp-review-interface-brief/README.md`; `research/interventions/executable-witness/README.md`; `research/interventions/charnov-context-reset/README.md`; `research/interventions/blocked-check-finish/README.md`.
- `research/STATUS.md`: 224 interventions, 364 logged trials, $50.45 recorded spend at read time.
- The 18.5 percentage-point pass-rate average from the 28-scenario Workhorses study is PathGuided's own report (`https://pathguided.com/reports/workhorses`), not independently replicated here.
