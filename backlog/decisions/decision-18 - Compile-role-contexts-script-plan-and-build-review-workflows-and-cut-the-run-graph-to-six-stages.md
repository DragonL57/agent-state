---
id: decision-18
title: Compile role contexts, script plan and build-review workflows, and cut the run graph to six stages
date: '2026-12-25T08:20:00Z'
status: accepted
---
## Context

TASK-73 starts from the 2026-12-25 ledger snapshot (`python3 -I tools/riglog.py brief`: 100 marks, 20 sessions in 14 days, 197 child sessions, 9 tasks, median 68.338 min, 290,943,000 tokens). Step spans put `dispatch->review` at 646.9 min over 8 transitions (62.3% of 1,038.0 min step time, median 25.5, max 428.5), the plan loop (`plan->plan-review`, `plan->plan`, `plan-review->plan-review`) at 17.2% of step time, and 8 of 9 tasks carrying a `plan-review(fail)` round. Session `01a2ab80` ran 164.3 min parent wall with 19 children totaling 50.0 min and 84.0% of wall at zero children. Every child reads `pi/AGENTS.md` plus playbooks, a read ramp of roughly 700 lines before a diff review.

The proposal that preceded this task surveyed multi-agent patterns (Anthropic's multi-agent research system, Cognition's "Don't Build Multi-Agents", LLMCompiler, DPPM, Mixture-of-Agents, STORM, CooperativeReview, the MAST failure taxonomy, and the negative result on splitting one judge into four) and settled on three moves that cut relay and ramp without weakening the review gate: stop making children read rule sources at runtime, schedule fan-out and pipelines in saved scripts instead of one-agent-at-a-time tool calls, and shorten the ledger graph.

## Decision

- **Compiled role contexts.** `pi/agents/*.md` cards become self-contained through `{{include: <clone-relative path>}}` expansion in `tools/state.py`; shared rule text lives in playbook fragments (including new `.rig/playbooks/core-rules.md`) and compiles into every card. Cross-references inside included fragments are inline rule ids, not playbook paths, so a rendered card never tells an agent to read the harness contract or a playbook; it reads only the repository's own `AGENTS.md` when present and its brief. The single include reader refuses empty, absolute, `..`, symlinked, missing, non-regular, and cyclic targets before any home write.
- **Roles split for the gate, not around it.** `spec-reviewer` keeps S1-S6 (product S6 only when routed); `security-reviewer` owns S7 and `performance-reviewer` owns S8, each launched only when `security.md` or `performance.md` is routed. New `scout`, `planner`, `plan-critic`, and `review-coordinator` roles support the workflows; `fallback-runner` is removed and a fallback launches the failed role with an explicit model override, reporting the substitution as a defect. Every check id, E1-E3, A1-A8, the report format, 400-line cap, one approval per tree, turn budgets, and two-round loops stay.
- **Saved deterministic workflows.** `pi/subagents.json` sets `workflowsEnabled: true` and `workflowToolExposure: "skill"`; `tools/state.py` renders `pi/workflows/*.js` into `~/.pi/agent/workflows/` and validates the exposure key. `plan-swarm.js` (Scout, Draft, Synthesize, Critique) and `build-review.js` (one implementer per unit, routed reviewers only on a passing check, one coordinator consolidation for two or more reports) validate `args` at the boundary (role allowlists, relative paths, bounded strings and arrays, positive integers) and run one list-run shape: `parallel` for more than one item, one `agent()` for one, `[]` for zero. The orchestrator computes the wait-ordered waves and passes only shared-checkout units. Scripts never compute a verdict, accept a finding, or resolve a user decision; the coordinator returns consolidated findings and coverage only.
- **Six-stage run graph.** `tools/riglog.py` chains `plan -> plan-review -> build -> review -> verify -> commit`; `SKIPPABLE_PHASES` is `plan-review, review`; `OWNING_RETURNS` returns `plan-review` fail to `plan`, `review` fail to `build`, and `verify` fail to `plan` or `build`; `VERIFY_BRANCHES` names `step 1 plan defect` and `step 3 build defect`. One legacy declaration (`LEGACY_PHASES`, `LEGACY_SKIPPABLE`, `LEGACY_CHAIN`) keeps stored legacy marks and `skipped: ["invariants","dispatch"]` records readable by `check` and `report`, while `mark` accepts current phases and `stop` only.
- **Playbooks and pins follow.** `pi/AGENTS.md` carries the six-step flow; `.rig/playbooks/workflow.md`, `parallel.md`, `review.md`, `reviewing.md`, and the routed playbooks match it; `README.md`, `docs/design.md`, `docs/rendering.md`, and `pi/skills/agent-state/SKILL.md` describe the graph, include expansion, workflows render rule, and compiled cards. Tests pin include refusal cases, workflow arg validation and list shapes, six-phase transitions with legacy compatibility, rendered cards free of playbook reads, and the unchanged gate checks.

## Alternatives

- **Keep runtime playbook reads and only adjust prompts.** Rejected: every child still pays the read ramp and the orchestrator still relays one agent at a time.
- **Let saved workflows take verdicts or user decisions.** Rejected: the workflow is a scheduler; finding judgment, user decisions, stop conditions, and commits stay with the orchestrator, and the review gate cannot be delegated to a script.
- **Split reserved checks across more reviewers or drop the second review round.** Rejected: the gate stays as it is; the new security and performance reviewers are routed only when their playbook is routed, and the two-round loop is unchanged.
- **Add same-file regions, worktree units, and a merge queue in this change.** Rejected for this change: it is a separate boundary with its own overlap checks and conflict return; TASK-74 carries it, blocked by TASK-73.
- **Rewrite or migrate the ledger.** Rejected: the host ledger has 34 legacy marks and 3 legacy skip records; one legacy chain declaration keeps them valid without touching history.

## Consequences

- Runtime files changed: `tools/state.py`, `tools/riglog.py`, `pi/subagents.json`, new `pi/workflows/plan-swarm.js` and `build-review.js`, `docs/rendering.md`.
- Instruction files changed: `pi/AGENTS.md`, every `pi/agents/*.md` (new roles added, `fallback-runner.md` removed), `.rig/playbooks/*.md` (including new `core-rules.md`), `pi/skills/agent-state/SKILL.md`, `README.md`, `docs/design.md`, `CHANGELOG.md`.
- Tests changed: new `tests/workflows.test.mjs` and `tests/compiled-rules.test.mjs`; updated `tests/state.test.mjs`, `tests/riglog.test.mjs`, `tests/measure-surface.test.mjs`, and instruction pins `tests/rig-*.test.mjs`.
- Follow-ups: TASK-74 (same-file regions, worktree units, merge queue) and TASK-75 (measure the next 3-5 tasks against the recorded baseline) are created with TASK-73 as a dependency.
- Live speed gain is UNVERIFIED: no task has run under the new flow yet; TASK-75 compares step spans, child-active wall share, plan-review first-round pass rate, tokens/cost, and card read lines against the baseline.
