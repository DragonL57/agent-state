---
id: TASK-73
title: >-
  Redesign the rig for throughput with compiled role contexts, workflow scripts,
  and a six-stage graph
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-25T08:00:00Z'
updated_date: '2026-12-25T11:48:00Z'
labels: []
dependencies: []
priority: high
ordinal: 68000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The rig spends most wall time with one agent running and pays a runtime rule ramp on every child: the ledger shows dispatch->review at 646.9 min across 8 transitions (62.3% of 1,038.0 min step time) and plan->plan-review plus plan->plan at 178.2 min (17.2%), 8 of 9 tasks had a plan-review fail round, and session 01a2ab80 spent 84.0% of its 164.3 min at zero running children. Each child starts by reading pi/AGENTS.md plus playbooks. This task implements the approved core redesign: compiled self-contained role cards, saved SubagentWorkflow scripts for plan research and build-review pipelines, and the six-stage run graph, with the review gate, safety gates, and sensitive-path read unchanged. Same-file regions and the merge queue are TASK-74.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 tools/state.py expands {{include: <clone-relative path>}} sources (refusing traversal, symlink, missing, and cycle) into rendered pi/AGENTS.md and agent cards, renders pi/workflows/ into ~/.pi/agent/workflows/, and docs/rendering.md lists both; state tests cover the cases.
- [x] #2 pi/subagents.json enables workflows with workflowToolExposure skill, state.py validates the key, and pi/workflows/plan-swarm.js and pi/workflows/build-review.js ship with pure-literal meta, structured schemas, bounded stages, and no finding/user decision authority; tests validate both scripts.
- [x] #3 tools/riglog.py uses the six-phase graph plan -> plan-review -> build -> review -> verify -> commit, keeps legacy ledger marks readable, updates skip/owning returns/next/report/check, and tests/riglog.test.mjs and tests/rig-graph.test.mjs pin the new graph.
- [x] #4 Self-contained rendered role cards replace runtime playbook and contract reads: shared fragments compile through includes, new roles scout, planner, plan-critic, review-coordinator, security-reviewer, and performance-reviewer exist, fallback-runner is removed, and a test proves every rendered card embeds its rules and contains no playbook read instruction.
- [x] #5 .rig/playbooks/workflow.md, parallel.md, review.md, reviewing.md, and routed playbooks match the six-stage flow, plan swarm, build-review pipeline, coordinator, and unchanged review gate (checks, E1-E3, A1-A8, budgets, 400-line cap, two-round loops); README.md and docs/design.md are updated.
- [x] #6 Verification passes: node --test tests/workflows.test.mjs tests/state.test.mjs tests/riglog.test.mjs tests/measure-surface.test.mjs tests/rig-graph.test.mjs and npm run check; after the owner's sensitive-path read and python3 -I tools/state.py sync, python3 -I tools/state.py check exits 0.
- [x] #7 backlog/decisions/decision-18 records the compiled-context, scripted-workflow, six-stage choice, its alternatives, and unverified live timing; CHANGELOG.md [Unreleased] carries the TASK-73 entry; the sensitive paths pi/AGENTS.md, pi/subagents.json, and tools/state.py are shown to the owner before sync or commit.
- [x] #8 TASK-74 is created with the approved same-file regions, worktree, and merge-queue design, blocked by TASK-73.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-73 plan: compile role contexts, script the workflow, and cut the run graph

```text
Goal: Replace runtime playbook reads with compiled self-contained role cards, enable saved SubagentWorkflow scripts for plan research and build-review pipelines, and cut the ledger graph to six stages while keeping the review gate and safety gates.
Scope: tools/state.py include reader and pi/workflows rendering; pi/subagents.json workflow flags; pi/workflows/plan-swarm.js and build-review.js; self-contained agent cards and consolidated playbook sources; six-phase tools/riglog.py; README, docs, tests, decision-18, CHANGELOG.
Requirements: AC1 includes and workflow render; AC2 workflows enabled and scripts shipped; AC3 six-stage graph; AC4 self-contained cards and new roles; AC5 playbooks and README match the flow and gate; AC6 checks green; AC7 decision-18, CHANGELOG, sensitive-path read; AC8 TASK-74 created; AC9 TASK-75 created.
Files: tools/state.py (include expansion through one reader, workflows tree), tools/riglog.py (six phases plus one legacy tuple), pi/subagents.json (workflow flags), pi/workflows/plan-swarm.js and build-review.js (new), pi/AGENTS.md and pi/agents/*.md (compiled cards, new roles, fallback-runner removed), .rig/playbooks/*.md (sources aligned to the six-stage flow), README.md and docs/design.md and docs/rendering.md (graphs and layout), pi/skills/agent-state/SKILL.md (render list wording), tests (state, riglog, workflows, compiled-rules, measure-surface, rig-* pins), CHANGELOG.md, backlog/decisions/decision-18 (orchestrator).
Units and waits: W runtime; I instructions waits W. Fan-out: W first; I after W, because instruction tests render and assert the runtime phase names, workflow scripts, and includes W lands.
Routed playbooks: agentic-system-design, instruction-craft, architecture.md, review.md, reviewing.md, parallel.md, performance.md, product.md, docs.md, writing.md, testing.md, security.md.
Defaults: keep review checks, budgets, caps, and E1-E3/A1-A8 unchanged; keep maxConcurrent 8 and defaultMaxTurns 40; keep max(1, min(16, cores-2)) workflow run cap; keep legacy ledger phases readable through one legacy tuple; no new dependency; no live speed claim; same-file regions and merge queue are TASK-74; the measurement of the next 3-5 tasks is TASK-75; the orchestrator keeps finding judgment, user decisions, stop conditions, ledger marks, and commits; route security-reviewer and performance-reviewer only when security.md or performance.md is routed.
Out of scope: same-file regions, worktree unit integration, and tools/merge_queue.py (TASK-74); live before-and-after timing runs (TASK-75); Tier 0, autonomy, git-hygiene, or sensitive-path rule changes; pi/bin/pi, pi/settings.json, pi/pi-permissions.jsonc.
Risks: compiled cards can flatten or drop a rule (mitigated by compiling from single-source playbook fragments and pinning check IDs, report format, and absence of playbook references in rendered cards); workflow scripts could take decision authority (mitigated by scripts only validating args, scheduling, and collecting structured child reports, with verdicts, finding decisions, and user decisions outside); instruction test churn is large (mitigated by keeping unchanged pinned rules and editing only the statements the redesign changes); the three sensitive paths need the owner's read before sync or commit.
Checks: node --test tests/workflows.test.mjs tests/state.test.mjs tests/riglog.test.mjs tests/measure-surface.test.mjs tests/compiled-rules.test.mjs && npm run check; after the owner's read and python3 -I tools/state.py sync, python3 -I tools/state.py check; create TASK-74 and TASK-75 with --depends-on TASK-73.
```

## Context and interpretation

The 2026-12-25 ledger snapshot (`python3 -I tools/riglog.py brief`: 100 marks, 20 sessions in 14 days, 197 child sessions, 9 tasks, median 68.338 min, 290,943,000 tokens, cost 6.83529) puts 646.9 min across 8 `dispatch->review` spans (median 25.5, max 428.5), 62.3% of 1,038.0 min of step time, and 178.2 min in the plan loop (17.2%), with 8 of 9 tasks carrying a `plan-review(fail)` round. Session `01a2ab80` ran 164.3 min with 19 child sessions totaling 50.0 min of child wall and 84.0% of parent wall at zero running children. Every child currently reads `pi/AGENTS.md` (464 lines) plus `reviewing.md` (110 lines) and role playbooks; a diff review reads about 700 lines before the diff.

This change is the approved core redesign (items 1-3 of the proposal): compiled role context replacing runtime playbook reads, saved scripted workflows that schedule fan-out and pipelines, and the six-stage graph. Same-file regions and the merge queue follow in TASK-74, and the measured comparison of the next 3-5 tasks is TASK-75. Live wall-time improvement stays UNVERIFIED until TASK-75 measures it against the recorded baseline.

## Runtime design

### include reader and workflow rendering (`tools/state.py`)

- One reader owns include expansion: `_source_text(path, root, *, required)` reads the source, expands `{{include: <clone-relative path>}}` before `rewrite_paths`, and refuses traversal (`..`), absolute paths, symlinks along the resolved chain, missing files, and include cycles; `_source_file_action` calls that reader for every rendered text source (`.md`, `.sh`, `.py`, `.js`) instead of calling `rewrite_paths` itself. Include targets resolve from the clone root and must be regular files under it. Tests cover the contract and agent cards, plus negative paths for each refusal.
- `_owned_tree` gains a flat `.js` rule for `workflows` beside the flat `.md` rule for `agents`/`prompts`: each `pi/workflows/*.js` renders to `~/.pi/agent/workflows/<name>.js` as text through the one reader, with its mode preserved; the recursive rule keeps covering `skills`. Include `workflows` in render, drift, prune, and orphan checks, and list it in `docs/rendering.md` and `docs/design.md`.
- `pi/subagents.json` sets `"workflowsEnabled": true` and `"workflowToolExposure": "skill"`, keeping `defaultMaxTurns: 40`, `toolDescriptionMode: "compact"`, `maxConcurrent: 8`, and `maxConcurrentForeground: 8`. `_validate_subagents` validates `workflowToolExposure` as one of `inline`, `skill`, `deferred`.

### saved workflow scripts (`pi/workflows/`)

Both scripts are deterministic schedulers: pure-literal `export const meta`, no imports, no filesystem or network, no `Date.now`, bounded lists, and structured `schema` outputs. They validate `args` at the boundary before any child starts: required object fields, string ids and paths, positive integers, array lengths within fixed bounds (units, areas, critics at most the plan lists; brief and prompt strings at most 8000 characters), role ids from the fixed allowlist, file paths relative with no `..` and no leading `/`, and a reject for wrong-type, malformed, or oversized values with the offending field named. They never compute or return a verdict, never resolve a user decision, and never accept or apply a finding: the orchestrator judges every finding and decision.

- `plan-swarm.js`, args `{task, context, areas:[{id, question, paths}], units:[{id, files, waits, focus}], lenses:[...]}`:
  1. One list run shape: a list of length > 1 runs through `parallel` with one call per item, a list of length 1 runs one `agent()` call, and an empty list returns `[]` without spawning.
  2. `Scout` phase over `areas` with `agentType: "scout"`, schema returning `{area, facts:[{ref, fact}], risks:[], open:[]}`.
  3. `Draft` phase over `units` with `agentType: "planner"`, schema returning `{unit, steps:[], files:[], checks:[], risks:[], decisions:[]}`.
  4. `Synthesize` phase: one `planner` call receives the context, recon results, and drafts; returns `{plan_markdown, card:{...}, open_decisions:[]}` with no invented user decisions.
  5. `Critique` phase over `lenses` with `agentType: "plan-critic"`, schema returning `{lens, must_fix:[{claim, evidence, fix}], minor:[]}`; at most five must-fix per lens.
  Return `{recon, drafts, plan, critics}`. The workflow never marks a plan approved; the independent plan-review gate remains step 2.
- `build-review.js`, args `{task, plan, waves:[[{id, files, check, reviewers, brief}, ...], ...]}`. The orchestrator computes the wait-ordered waves from the validated `### Graph` using `tools/riglog.py`'s `wait_edges` knowledge, so the script carries no scheduler, no dependency parser, and no second `waits` implementation. Each wave is one bounded `parallel` call; a wave with one unit runs one `agent()` call; an empty wave returns `[]`. The orchestrator passes only shared-checkout units, so the script carries no isolation clause; it rejects a unit whose reviewers list is empty or names an id outside the allowlist (`implementer`, `spec-reviewer`, `taste-reviewer`, `test-reviewer`, `docs-reviewer`, `uiux-reviewer`, `security-reviewer`, `performance-reviewer`), and a wave or unit outside the fixed bounds:
  1. `implementer` runs with `agentType: "implementer"`, schema `{unit, summary, files_changed:[], first_failing_test:{command, output}, check:{command, exit, result}, criteria_met:[], risks:[]}`.
  2. When the returned `check.exit` is non-zero or the schema is null, that unit stops without reviewers and is reported failed. A passing unit launches its routed reviewer roles in `parallel`, each with `agentType` the named role and the `reviewing.md` report shape as schema `{verdict, provisional, must_fix:[{path, line, check, defect, evidence, fix}], minor:[], user_decisions:[], good:[], coverage:{checked:[], unverified:[]}}`.
  3. When a unit has two or more reviewer reports, one `review-coordinator` call consolidates them with schema `{duplicates_removed, conflicts:[{finding, reports, resolution}], must_fix:[], minor:[], user_decisions:[], coverage:{files:[], uncovered:[]}}`. The coordinator returns consolidated findings and coverage only, with no verdict field; the orchestrator computes the verdict from the reports and states the decision.
  4. Return `{units:[{id, ok, implementation, reviews, consolidated, error}]}`. Must-fix judgment, user decisions, fixes, and the verdict stay with the orchestrator. Worktree isolation and same-file regions are TASK-74.
- Both scripts pass the shared context and the unit brief inline; they do not ask children to read playbooks.

### six-stage run graph (`tools/riglog.py`)

- Current chain `LINEAR_PHASES = ("plan", "plan-review", "build", "review", "verify", "commit")`; `SKIPPABLE_PHASES = ("plan-review", "review")` for the single-file exemption; `STATUS_PHASES = ("plan-review", "review", "verify")`.
- One legacy declaration, used once: `LEGACY_PHASES = ("proceed", "invariants", "dispatch", "handoff")`, `LEGACY_SKIPPABLE = ("invariants", "dispatch")`, and `LEGACY_CHAIN = ("plan", "plan-review", "proceed", "invariants", "dispatch", "review", "verify", "handoff", "commit")`. `validate_record` and `skip_shape_problem` validate a stored record against current phases plus `LEGACY_PHASES` and against current skippable plus `LEGACY_SKIPPABLE`, and order a stored skip list against the chain it belongs to: `LEGACY_CHAIN` when any phase is legacy, `LINEAR_PHASES` otherwise. The existing ledger (34 legacy marks and 3 records with `skipped: ["invariants","dispatch"]`) stays clean under `check` and readable by `report`. `mark` accepts current phases and `stop` only, with transitions from the current chain.
- `OWNING_RETURNS = {"plan-review": ("plan",), "review": ("build",), "verify": ("plan", "build")}`; `VERIFY_BRANCHES = ["step 1 plan defect", "step 3 build defect"]`.
- `WORKFLOW_NODES`: 1 Plan (Write the plan), 2 Plan-review, 3 Build (Build units with tests first), 4 Review, 5 Verify, 6 Commit (Hand off and commit once).
- `next` reads trailing `stop` marks and the two-round fail caps; a failed `verify` lists `plan` and `build` as the owning-node marks. Ledger mark order for this task itself: `plan`, `plan-review` under the pre-change graph, then after the new code lands `build`, `review`, `verify`, `commit`; no legacy marks are written for this task.

### roles and compiled context (`pi/agents/`, `.rig/playbooks/`, `pi/AGENTS.md`)

- Agent cards become self-contained through includes. `reviewing.md`, `design.md`, `architecture.md`, `testing.md`, the role checklist playbooks, and a new `.rig/playbooks/core-rules.md` (the contract's dependency, security, error, and code-quality rules, included by `pi/AGENTS.md` and every working role) compile into the rendered card. Cross-references inside those playbook sources are rewritten to inline ids and rule text, not playbook paths, before they are included. Cards carry no instruction to read the harness `AGENTS.md`, `.rig/playbooks/`, or any playbook; they read only the repository's own `AGENTS.md` when present and the brief.
- Role split: `spec-reviewer` keeps S1-S6 (product S6 when routed) and stops owning S7 and S8; `security-reviewer` owns S7; `performance-reviewer` owns S8; `test-reviewer`, `taste-reviewer`, `docs-reviewer`, `uiux-reviewer`, and `implementer` keep their current checks. New roles: `scout`, `planner`, `plan-critic`, `review-coordinator`, `security-reviewer`, `performance-reviewer`. `fallback-runner` is removed; the fallback launches the failed role with an explicit model override and reports the substitution as a defect.
- The plan-review gate keeps the baseline `spec-reviewer` plus the routed roles: `taste-reviewer` for an architecture sketch or user-visible code-shape choice, `uiux-reviewer` for a user-visible surface, `security-reviewer` only when `security.md` is routed, and `performance-reviewer` only when `performance.md` is routed. Diff review routes the same four plus `test-reviewer` for shipping behavior and `docs-reviewer` for a documented rule. Every check ID, E1-E3, A1-A8, the report format, the 400-line cap, one approval per tree, the turn budgets (12 plan, 20 ordinary, 30 interface, 8 correction), and the two-round loops stay.
- `pi/AGENTS.md` keeps Tier 0, autonomy, git hygiene, and safety text and replaces the nine-step workflow with the six-step flow: Resume; 1 Plan with the plan-swarm fan-out; 2 Plan-review gate; 3 Build units with test-first implementers and the build-review pipeline; 4 Review with routed reviewers, coordinator, and resume; 5 Verify; 6 Hand off and commit. Playbooks and skills remain source and conditional references, not runtime reads for subagents.
- Playbook sources updated: `workflow.md` (six steps, run graph branches, loop budgets, resume), `parallel.md` (four moments: recon via plan-swarm scouts, drafts via planners, build waves via build-review, review corpus and coordinator; worktree and same-file rules remain the TASK-74 boundary), `review.md` (new reviewer roles and routing, coordinator, pipeline, fallback without fallback-runner), `reviewing.md` and routed checklist playbooks (no contract or playbook read; inline references), `pi/skills/agent-state/SKILL.md` (render list names workflows and compiled cards).

## Routed sketches

### Product sketch

- User and job: the owner runs multi-task development in the rig and wants work to finish faster with the same review quality.
- Current workaround: the orchestrator runs a 9-stage serial flow, fans out one wave at a time, and every child re-reads the contract and playbooks.
- Smallest end-to-end outcome: a task runs plan swarm -> plan gate -> build/review pipeline -> verify -> commit using self-contained cards and saved workflows, with the review gate unchanged.
- Non-goals: new providers, models, services, or UI; no relaxation of review checks or sensitive-path rules.
- Success signal: `npm run check` and `state.py check` pass, and TASK-75 records the next 3-5 tasks' step spans, child-active wall share, plan-review first-round pass rate, and tokens against the recorded baseline.
- Failure path: a workflow fails or returns null children; the orchestrator records the failure, falls back to named Agent calls with the same briefs, and reports the substitution; a missing review verdict blocks approval.

### Performance sketch

- Workload: every rig task's plan, build, and review flow on this 8-core (`nproc` 8) Linux host; baseline is the 2026-12-25 ledger snapshot (`python3 -I tools/riglog.py brief`: 100 marks, 9 tasks, 20 sessions, 197 child sessions, median 68.338 min, 290,943,000 tokens, cost 6.83529) and the session span scan of `01a2ab80` (164.3 min parent, 19 children, 50.0 min child wall, max 4 concurrent, 84.0% of wall at zero children).
- Baseline command and environment: `python3 -I tools/riglog.py brief` and `report --json`, plus the span scan over `~/.local/state/rig/ledger/events.jsonl` and `~/.pi/agent/sessions/--home-thelong-Projects-agent-state--/` on pi 1.11.0.
- Budget: structural target, no wall-time percentile or token target here. Source: `pi/subagents.json` sets `maxConcurrent: 8` and `maxConcurrentForeground: 8`; pi-subagents caps a workflow run at `max(1, min(16, cpus - 2))` = 6 with 8 cores (pi-subagents README concurrency rule). Turn budgets stay as `review.md` sets them; two-round loops stay.
- Hot path: `dispatch->review` is 62.3% of 1,038.0 min step time over 8 transitions, distinct inputs 8 task chains (median 25.5 min, max 428.5); `plan->plan-review` 119.5 min over 16 transitions; `plan->plan` 45.0 over 2; `plan-review->plan-review` 12.8 over 1 (17.2% combined); per-child read ramp about 700 lines before a diff review; 84% of one measured session ran with zero children active.
- Order: structural first - compile contexts to remove reads, schedule fan-out and build/review waves without orchestrator relay, keep gate checks. Rejected cheaper option: keep runtime playbook reads and only adjust prompts; it leaves the read ramp and the relay.
- Scale: workflow children use the workflow run cap 6 on this host, independent of the 8-slot session pool; units past the six start in the next wave inside the same run, bounded by the wave count from the plan; plan phases run at most 2-4 scouts, one planner per unit, 2-4 critics; one implementer and one reviewer per routed role per unit; briefs and args bounded as above; no unbounded queue, pool, cache, retry, or payload.
- Evidence: structural instruction and scheduler change, so warmup, run count, and memory checks do not apply (no measured runtime path changes); behavior check is the new pins failing before the edit and passing after, state render/drift tests, ledger compatibility tests, and the workflow arg-validation tests; live speed claim remains UNVERIFIED until TASK-75 compares the next 3-5 tasks with the recorded baseline.

### Security sketch

- Trust boundary: include paths from tracked sources to resolved files (validated by `tools/state.py`'s one reader); workflow `args` from the orchestrator JSON to child prompts and `agentType` (validated by the script's arg checks against fixed types, bounds, path rules, and the role allowlist); model child output to the orchestrator (validated by the workflow `schema`, treated as data).
- Protected asset: the clone tree and its `.git`; the rendered pi home; the sensitive paths `pi/AGENTS.md`, `pi/subagents.json`, and `tools/state.py` (owner read before sync or commit); host-only config and secrets outside the tracked tree.
- Sink: file path resolution in include expansion and in the workflows tree render; the shell `check` command string handed to the implementer; child prompts and `agentType` values; file writes into the rendered home.
- Secret: no new secret; no credential is read, rendered, logged, or placed in prompts; host-only values stay outside the clone and rendered output.
- Negative path: `..` escape, absolute path, symlink, missing include, and include cycle each refuse with a clear error and no write; workflow args reject wrong type, oversized string, non-positive int, unknown role id, and absolute or `..` file path before any child starts; a review with a missing verdict or uncovered file stays unapproved.

## Units and checks

Unit W (runtime) owns `tools/state.py`, `tools/riglog.py`, `pi/subagents.json`, `pi/workflows/plan-swarm.js`, `pi/workflows/build-review.js`, `docs/rendering.md`, `tests/state.test.mjs`, `tests/riglog.test.mjs`, `tests/measure-surface.test.mjs`, and new `tests/workflows.test.mjs`. Its check runs those four test files. Unit I (instructions) waits for W and owns `pi/AGENTS.md`, every `pi/agents/*.md` (including new roles and the removed `fallback-runner.md`), every `.rig/playbooks/*.md`, `pi/skills/agent-state/SKILL.md`, `README.md`, `docs/design.md`, `CHANGELOG.md`, the new `tests/compiled-rules.test.mjs` (renders every agent card and asserts each embeds its checks, report format, and route rules, contains no `.rig/playbooks/` string, and contains no instruction to read the harness `AGENTS.md`), and the instruction pin tests listed below. Its check runs the rig test files. After both settle, the orchestrator runs the global check, updates the task notes, and the owner reads the sensitive diffs `pi/AGENTS.md`, `pi/subagents.json`, and `tools/state.py` before sync or commit. The orchestrator also creates TASK-74 and TASK-75 with `--depends-on TASK-73`.

### Graph

```rig-graph
W | files=tools/state.py,tools/riglog.py,pi/subagents.json,pi/workflows/plan-swarm.js,pi/workflows/build-review.js,docs/rendering.md,tests/state.test.mjs,tests/riglog.test.mjs,tests/measure-surface.test.mjs,tests/workflows.test.mjs | waits=none | check=node --test tests/state.test.mjs tests/riglog.test.mjs tests/measure-surface.test.mjs tests/workflows.test.mjs | isolation=shared | turns=70
I | files=pi/AGENTS.md,pi/agents/implementer.md,pi/agents/spec-reviewer.md,pi/agents/taste-reviewer.md,pi/agents/test-reviewer.md,pi/agents/docs-reviewer.md,pi/agents/uiux-reviewer.md,pi/agents/scout.md,pi/agents/planner.md,pi/agents/plan-critic.md,pi/agents/review-coordinator.md,pi/agents/security-reviewer.md,pi/agents/performance-reviewer.md,pi/agents/fallback-runner.md,.rig/playbooks/core-rules.md,.rig/playbooks/workflow.md,.rig/playbooks/parallel.md,.rig/playbooks/review.md,.rig/playbooks/reviewing.md,.rig/playbooks/observations.md,.rig/playbooks/loop.md,.rig/playbooks/prune.md,.rig/playbooks/workspaces.md,.rig/playbooks/design.md,.rig/playbooks/testing.md,.rig/playbooks/architecture.md,.rig/playbooks/security.md,.rig/playbooks/performance.md,.rig/playbooks/product.md,.rig/playbooks/docs.md,.rig/playbooks/writing.md,.rig/playbooks/ui.md,.rig/playbooks/debugging.md,pi/skills/agent-state/SKILL.md,README.md,docs/design.md,CHANGELOG.md,tests/compiled-rules.test.mjs,tests/rig-anti-slop.test.mjs,tests/rig-architecture-rules.test.mjs,tests/rig-autonomy.test.mjs,tests/rig-fanout.test.mjs,tests/rig-graph.test.mjs,tests/rig-handoff.test.mjs,tests/rig-performance-rules.test.mjs,tests/rig-product-rules.test.mjs,tests/rig-records.test.mjs,tests/rig-routing.test.mjs,tests/rig-security-rules.test.mjs,tests/rig-token-surface.test.mjs,tests/rig-ui-rules.test.mjs,tests/rig-verification-rules.test.mjs | waits=W | check=node --test tests/compiled-rules.test.mjs tests/rig-anti-slop.test.mjs tests/rig-architecture-rules.test.mjs tests/rig-autonomy.test.mjs tests/rig-fanout.test.mjs tests/rig-graph.test.mjs tests/rig-handoff.test.mjs tests/rig-performance-rules.test.mjs tests/rig-product-rules.test.mjs tests/rig-records.test.mjs tests/rig-routing.test.mjs tests/rig-security-rules.test.mjs tests/rig-token-surface.test.mjs tests/rig-ui-rules.test.mjs tests/rig-verification-rules.test.mjs | isolation=shared | turns=70
```

Fan-out: W first; I after W in one message.

Done when: `node --test tests/workflows.test.mjs tests/state.test.mjs tests/riglog.test.mjs tests/measure-surface.test.mjs tests/compiled-rules.test.mjs && npm run check` exits 0, after the owner's read of `pi/AGENTS.md`, `pi/subagents.json`, and `tools/state.py`, `python3 -I tools/state.py sync && python3 -I tools/state.py check` exits 0, and `backlog task list --plain` shows TASK-74 and TASK-75 with TASK-73 as a dependency.

Review correction: fix the compiled-card Operating Protocol reference and include documentation; make diff and plan review routing agree; correct per-role include claims and stale graph wording. In both workflow scripts remove the unenforced optional turns field, reject duplicate plan lenses, stop plan synthesis after missing scout or draft output, tighten build-review report schemas and missing-output errors, and add regression coverage. Keep the documented 100000-character plan bound and .js skill rendering; record other minor findings as waived with reasons.

Correction-check regression fix: FINDING_SCHEMA requires a bounded role field; both workflow validators reject unknown fields, including removed turns, instead of silently ignoring them. parallel.md keeps the pinned unit-budget sentence and adds that graph turns budget named Agent calls while saved workflow children use defaultMaxTurns 40. Strengthen compiled-rule E/A assertions to the bold check-id form and remove the unused test helper.

Final correction set: handle undefined synthesis output; test multi-item missing results and decoupled check exit/result; replace coordinator JSON slicing with bounded complete-field projections or explicit omission; use structural import/meta checks. Unify the 40-turn workflow-child contract and its fanout pin. Strengthen compiled-rule, owning-return, legacy-mapping, and mixed-ledger pins. Reclassify exhaustive additional boundary matrices, prompt-layout churn, required-array ordering, and cosmetic blank lines as minor residual coverage; retain the representative boundary tests and actual mixed-ledger check/next evidence.

Last test correction: require const in the structural meta check and add focused semantic schema type/items/nested-card assertions, then rerun the workflow and full suites.

Restore the final four instruction-test pins without changing production files, then rerun their tests and the full suite.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Review round batches (working tree vs HEAD e611ef0, cap 8): A state+riglog code (180 lines; spec/taste/security/test), B plan-swarm (274; spec/taste/test/performance), C build-review (389; spec/taste/test/performance), D riglog tests (394; spec/taste/test), E/F workflows tests (574 split 300/274; spec/taste/test each), G cards+core-rules+SKILL+HARNESS (379; spec/taste/docs/security), H contract+README+design+rendering+CHANGELOG+decision-18 (339; spec/taste/docs), I playbooks (149; spec/taste/docs), J rig tests part1 (337; spec/taste/test), K rig tests part2 + compiled-rules (394; spec/taste/test). Wave 1 runs A and B; batches C-K start Unverified until their round within the active-subagent cap. Defect: security-reviewer and performance-reviewer launches resolved to general-purpose because the new cards are not synced to the harness home yet; steered to the source cards and reviewing.md until the owner's sensitive-path read and sync.

Pre-existing S5 gap closed: priority set to high on TASK-73.

Review round 1 decisions: fix the card authority reference, SKILL include examples, per-role include claims, review-gate contradiction, and stale graph docs. Drop optional workflow turns because the runtime has no turns option and the prompt-only value is unenforced. Keep TEXT_SUFFIXES .js and MAX_PLAN=100000 as documented bounded choices. Waive unknown-key rejection, wrong-type clipping beyond schema validation, and the small coordinator embed overage as bounded or outside the documented runtime contract; record the evidence in final notes.

Correction check before the review mark found two delta regressions: closed FINDING_SCHEMA omitted the required role field, and removed turns was accepted then ignored. Fix both in the current correction round. Unknown-field rejection also closes the prior minor finding. The budget contract keeps graph turns for named Agent calls and uses the runtime defaultMaxTurns 40 for saved workflow children.

Final review disposition: fix undefined synthesis, coordinator truncation of required finding fields, the contradictory 50/40 budget contract, non-independent check-gate fixtures, dynamic-import/literal-meta evidence, compiled-rule regex false positives, and missing negative owning-return assertions. Minor residual coverage waived: exhaustive per-constant boundary matrices, complete schema deep equality beyond the contract pins, prompt layout and required-array order churn, and cosmetic blank lines. Actual TASK-73 mixed legacy/current ledger already runs riglog check/next successfully; live speed remains UNVERIFIED for TASK-75.

Final targeted recheck: add the missing NodeFlags.Const assertion and export-let rejection to the AST meta test. Add focused semantic schema assertions for object/array types, item schemas, and nested card properties/required so RECON_SCHEMA.type and card.required mutations fail. These are central AC2 evidence, not presentation churn; the broader exhaustive matrix remains waived.

Instruction-test final disposition: restore the Backlog qualifier in the finalization sentence, assert the stop note before the independent general mark command, rename the generic UI brief test and pin the UI route, link the security sketch to its route/handoff/prompt, and rename stale step-9 labels while restoring the observations README step-6 pin. UI.md has no sketch section, so no interface-sketch claim will be invented.

Final acceptance evidence: AC1 include expansion, refusal cases, workflow rendering, and rendering docs are pinned by state/include/measure tests. AC2 workflow flags, literal meta, semantic schemas, bounded stages, and role authority limits are pinned by workflow and plan-swarm coverage tests. AC3 six-phase behavior and legacy reads are pinned by riglog/rig-graph tests; riglog check reports 111 events and 0 problems. AC4 compiled self-contained cards, six new roles, and fallback-runner removal are pinned by compiled-rules tests. AC5 playbook/contract/documentation routing and unchanged gates are pinned by the rig instruction tests. AC6 required targeted command passed 151/151; final npm run check passed 499/499 plus typecheck and observations 3 files/0 problems; after the owner read, real-home sync rendered 18 files and state.py check exited 0. AC7 decision-18 and the CHANGELOG entry are present; the owner personally read and approved the three sensitive diffs before sync/commit. AC8 TASK-74 exists in To Do with dependency TASK-73; TASK-75 also exists with that dependency.

Final review evidence: all production and test batches are clean; the last private-prompt parsing minor was resolved by mocked-agent boundary coverage and its focused recheck passed. Run defect: generic Vibe children substituted for unavailable pi implementer/reviewer profiles, including security-reviewer and performance-reviewer launches; no live speed claim is made. Live timing remains UNVERIFIED for TASK-75.

Phases: plan -> plan-review -> plan -> plan-review -> proceed -> invariants -> dispatch -> build -> review -> build -> review -> verify
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
TASK-73 compiles shared rules into self-contained agent cards, adds guarded include expansion and workflow rendering, ships the plan-swarm and build-review workflows, and moves the ledger and operating docs to the six-stage plan -> plan-review -> build -> review -> verify -> commit graph. It adds the new specialist/coordination roles, removes fallback-runner, updates decision-18 and the changelog, and records TASK-74 and TASK-75 as dependent follow-ups.

Verification: required targeted tests 151/151; full npm run check 499/499 plus typecheck and observation checks; post-owner-read sync rendered 18 files and state.py check exited 0; riglog check found 0 problems across 111 events. Generic Vibe children substituted for unavailable pi roles, recorded as a run defect. Live timing remains UNVERIFIED and is assigned to TASK-75.
<!-- SECTION:FINAL_SUMMARY:END -->
