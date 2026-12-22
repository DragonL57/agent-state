---
id: TASK-58
title: Fan out parallel units and cut the serial delegation path
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-22T12:17:00Z'
updated_date: '2026-12-22T13:24:00Z'
labels:
  - rig
  - workflow
  - performance
dependencies: []
priority: high
type: enhancement
ordinal: 57000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The rig delegates one implementer per slice in a chain and gates worktrees behind a per-turn go-ahead, so a single-repo task never fans out. External practice and an observed 20-agent package batch show fan-out over disjoint write units with baseline validation and parallel review. Revise the delegation playbooks, the contract, the review rounds, the implementer agent, and the subagents turn default to make fan-out the default.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 parallel.md defines fan-out at three moments (read-only recon, write units, review batches), context-centric units that own code, tests, and docs of one behavior, one message per fan-out, the isolation ladder (no isolation, disjoint shared-checkout writers up to five, Agent temp worktree with no go-ahead, rig workspace gated), and cap eight active subagents counting implementers and reviewers.
- [x] #2 parallel.md carries the fan-out contract: one self-contained brief with owned files, invariants, anti-goals, a quality example marked not a template, per-unit check, and reply certification block; per-role turn budgets; baseline snapshot and one orchestrator global diff check; tail handling; recovery from a turn-limit stop; explicit judgment-call reporting.
- [x] #3 workflow.md step 1 routes parallel.md, plans units, ends the plan with a Fan-out: line, and starts read-only recon fan-out during planning; step 5 spawns all ready units in one message; step 6 launches concurrent review rounds; step 7 runs the baseline global check.
- [x] #4 review.md launches baseline reviewers in one message and runs over-cap split rounds concurrently instead of serial Unverified rounds; never approves one tree from another tree's review.
- [x] #5 pi/AGENTS.md Delegation and workflow bullets state the fan-out default, cap eight, isolation ladder, and concurrent reviews; git hygiene exempts Agent temporary worktrees while persistent worktree and workspace actions keep the go-ahead; the user reads this sensitive-path diff.
- [x] #6 pi/agents/implementer.md uses unit wording; pi/subagents.json defaultMaxTurns rises 20 to 40; README rows 1, 5, 6, CHANGELOG [Unreleased], decision-7, and decision-3 supersession record the change; tests pin the new rules; npm run check passes.
- [x] #7 python3 -I tools/state.py sync and state.py check pass after the user's read of the sensitive-path diff (pi/AGENTS.md, pi/subagents.json).
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-58 plan: fan out parallel units and cut the serial delegation path

## Problem

The rig's delegation path is serial in every common case. A task is planned as slices, one implementer owns each slice, and the shared-checkout rule ("A shared-checkout stream runs alone") plus the worktree go-ahead gate mean a single-repository task can only run one implementer at a time. Fan-out is only defined for multiple ready Backlog tasks, each needing its own branch/workspace go-ahead. The observed 20-agent package batch and external practice (Anthropic orchestrator-worker and context-centric decomposition, Claude Code worktrees and `/batch`, worktree-per-unit pipelines) show the faster shape: fan out disjoint write units in one message, isolate only where needed, verify globally against a baseline, and review in parallel batches.

## Product sketch

- **User and job**: the owner running coding sessions wants a task with several independent units delivered in one wave, not one serial slice chain.
- **Current workaround**: the orchestrator plans slices, spawns one implementer in the shared checkout, waits, reviews, repeats; read-only research is done in the main context; the user must ask for worktrees or extra agents.
- **Smallest end-to-end outcome**: a plan names its units and a `Fan-out:` line; read-only recon agents run during planning; write units with disjoint files spawn in one message; the orchestrator snapshots a baseline, runs one global diff check, and launches review rounds concurrently.
- **Non-goals**: no new dependency, no package install, no change to tools/state.py, no subagent workflow tool enablement, no merge/push automation, no multi-host layout change.
- **Success signal**: `npm run check` passes with tests pinning the fan-out triggers, cap eight, isolation ladder, budgets, baseline check, tail handling, and concurrent review rounds; `state.py sync` and `state.py check` pass after the user reads the sensitive diff.
- **Failure path**: a unit that hits `max_turns` is recovered from its branch/outputs rather than rerunning the batch; a flagged global-check item is inspected, not auto-failed; missing blocked sensitive read stops before sync/commit.

## Performance sketch (performance.md)

- **Workload**: no reproducible wall-clock command exists here; the claimed case is a multi-unit coding task in the 20-agent package-batch class, where the old rules run one shared-checkout implementer and one review round at a time.
- **Baseline**: wall-clock unmeasured (model-bound orchestration time); recorded structural baseline on this machine: `nproc` = 8, pi `maxConcurrent` = 8, old prose allows one shared-checkout writer and serial review rounds.
- **Budget**: no wall-clock target; recorded scale limits only: 8 active subagents (matching `maxConcurrent: 8`), at most 5 shared-checkout writers, queues beyond that, one unit per agent.
- **Hot path**: coordination waits (single-writer gate, per-turn worktree go-ahead, serial review rounds), not token compute.
- **Order**: structural first (remove the serial gates: one message per fan-out, concurrent review rounds, orchestrator-owned baseline check); no constant-factor tuning.
- **Scale**: 8 active subagents targeted; 10x units queue behind `maxConcurrent`; bounded by the cap and per-unit owned files; no unbounded retry.
- **Evidence**: tests pin the rules; the observed 20-agent disjoint-package batch is the structural evidence; the speed claim stays UNVERIFIED with no wall-clock baseline, and the upgrade path is a timed 5-unit task comparison later.

## Decisions and defaults

- **Unit replaces slice as the fan-out atom.** A unit is the smallest self-contained deliverable: one behavior with its code, tests, and docs in one agent (context-centric decomposition; do not split a behavior's code and tests across agents). One Backlog task can fan out into several units; a Backlog task per unit is not required. The `Slices:` plan line and the parallel.md example plan are replaced by units and a `Fan-out:` line.
- **Three fan-out moments**: (1) read-only recon during plan drafting with `Explore` agents, no isolation and no go-ahead; (2) write units after the plan, one `implementer` per unit in one message; (3) review batches after landing, reviewers launched in one message.
- **Isolation ladder**: read-only needs none; shared-checkout writers need disjoint files, no git, no shared-artifact regeneration, at most five at once; `Agent(isolation: "worktree")` temp worktrees for git-touching, isolated-check, or wider units and need no user go-ahead (the tool creates the tree at `HEAD` and removes it; the branch `pi-agent-*` remains). The orchestrator commits the session's foundation and verified first edit by owned path so `HEAD` is the launch base before worktree units spawn, never commits the user's dirty files, and spawns no worktree unit that depends on uncommitted user changes. It records the launch commit, checks every file in `git diff --name-only <launch>..<branch>` is owned and reports extras instead of applying them silently, then applies the owned files with `git diff <launch> <branch> -- <owned files> | git apply` (never `merge`/`cherry-pick` without go-ahead). Rig workspaces for runtime units keep the batched current-turn go-ahead.
- **Cap**: eight active subagents counting implementers and reviewers (matches `maxConcurrent: 8`); five is the recommended start when the split is uncertain. The go-ahead is only for persistent worktrees and rig workspaces.
- **Git hygiene**: add one clause exempting the Agent tool's temporary `isolation: "worktree"` trees from the go-ahead list; persistent `git worktree add`/`remove` and workspace create/destroy keep it. Sensitive path: user reads the diff before sync/commit.
- **Budgets**: launch-call `max_turns` by role: recon/Explore 25, implementer 50 per unit (narrow the unit instead of raising), reviewer budgets as review.md owns (12 plan, 20 ordinary, 30 interface, 8 correction), and resume with a fresh budget for recovery. `pi/subagents.json` `defaultMaxTurns` rises 20 to 40 as the omitting-call safety net. Sensitive path.
- **Fan-out contract in parallel.md**: one self-contained brief; owned files exact; invariants; anti-goals; a quality example explicitly marked "example of quality, not a template to copy"; per-unit check; reply certification block; a judgment call reported with evidence. Baseline capture before launch: record the commit SHA or a sha256 manifest of each owned file plus the pre-launch status listing. Per-unit validation may run as units land; the global diff/build/test check runs once all shared-checkout writers of the wave settle. Flag criteria: changed immutable region, changed unowned file, count/structure mismatch, banned string, duplicate, missing or extra word; inspect every flag plus samples; a count drop in a deliberately rewritten region is a suspect to investigate, not an automatic failure.
- **Tail and recovery**: launch all units in one message, do not poll; when the wave settles, collect missing ids and the full output file of any truncated notification, then wait for the notification, resume/steer the straggler, or finish that unit with a deterministic script; one straggler does not block validating finished units. Per-file atomic edits or idempotent scripts; apply a turn-limited unit's valid outputs instead of rerunning the batch.
- **Review rounds run concurrently**: baseline round launched in one message; over the 400-line cap, split by unit/batch and launch every batch's reviewers at once instead of serial rounds marked `Unverified`; never approve one tree from another tree's review.
- **README row updates**: rows 1, 5, 6 describe units, fan-out, cap eight, concurrent review.
- **Decision record**: `decision-7` records the fan-out model, cap eight, and temp-worktree exemption; `decision-3` bullets that stop being true point to decision-7.
- **Test-first order**: write the new and updated pinning tests before editing the rule text, run them, and record the failure; then apply the text edits.

## Files

- `.rig/playbooks/parallel.md`: fan-out model (three moments, units, isolation ladder, cap eight, go-aheads), fan-out contract (brief, baseline/global check, tail, recovery, judgment calls), review rounds concurrent; replace the `Slices` example plan with units and a `Fan-out:` line; replace the stale "worktree starts from the default branch" paragraph with the temp-worktree launch-base, ownership-diff, and apply rule.
- `.rig/playbooks/workflow.md`: step 1 routes parallel.md, defines units and the `Fan-out:` line in place of `Slices:`, with recon fan-out; step 2 plan review runs beside read-only recon; step 5 spawns all ready units in one message; step 6 concurrent review rounds; step 7 baseline global check.
- `.rig/playbooks/review.md`: reviewers launch in one message; split rounds run concurrently; cap wording updated; role/budget rules unchanged.
- `pi/AGENTS.md`: Delegation bullets (fan-out default, cap eight, isolation ladder, concurrent reviews), workflow bullet replaced with fan-out default, git hygiene temp-worktree clause. Sensitive path.
- `pi/agents/implementer.md`: unit wording and unit-owned-files rule.
- `pi/subagents.json`: `defaultMaxTurns` 20 to 40. Sensitive path.
- `README.md`: workflow rows 1, 5, 6.
- `CHANGELOG.md`: `[Unreleased]` TASK-58 entry.
- `backlog/decisions/decision-7`: fan-out defaults record; `decision-3` superseded bullets.
- `tests/rig-token-surface.test.mjs`: update reworded phrase pins; `tests/rig-fanout.test.mjs` new: pin fan-out triggers, cap eight, isolation ladder, budgets, baseline check, tail handling, concurrent review rounds.
- `tests/measure-surface.test.mjs`: `defaultMaxTurns` pin 20 to 40.
- `tests/rig-autonomy.test.mjs`: worktree paragraph pin updated to the launch-base, ownership-diff, and apply rule.
- `backlog/tasks/task-58`: this task, plan updated.

## Steps and checks

1. Plan review by `spec-reviewer`; apply findings; update the task plan (this text).
2. Write `tests/rig-fanout.test.mjs` and update the pins in `tests/rig-token-surface.test.mjs`, `tests/measure-surface.test.mjs`, `tests/rig-autonomy.test.mjs`; run them and record the expected failure before rule text lands.
3. Write `.rig/playbooks/parallel.md` (fan-out model and contract). Check: read back.
4. Update `.rig/playbooks/workflow.md` steps 1, 2, 5, 6, 7 and `.rig/playbooks/review.md` launch/round wording. Check: `node --test tests/rig-routing.test.mjs tests/rig-product-rules.test.mjs tests/rig-autonomy.test.mjs`.
5. Update `pi/AGENTS.md` Delegation, workflow bullet, git hygiene clause; update `pi/agents/implementer.md` unit wording; raise `pi/subagents.json` `defaultMaxTurns` to 40. Check: read-back diff for the sensitive paths.
6. Update `README.md` rows and `CHANGELOG.md` entry; create `decision-7`; note supersession in `decision-3`. Check: read back.
7. Run `npm run check` and the pinning tests. Check: `npm run check` exits 0.
8. Review the diff: spec-reviewer, taste-reviewer, docs-reviewer, test-reviewer in one round if combined diff <= 400 changed lines; otherwise split into under-cap batches launched concurrently and report one verdict per batch.
9. Stop for the user's read of the sensitive-path diff (`pi/AGENTS.md`, `pi/subagents.json`) before sync or commit; then `python3 -I tools/state.py sync`, `python3 -I tools/state.py check`, Backlog finalization, local commit, observation check.

Exit condition: `npm run check` exits 0 with the new tests and `python3 -I tools/state.py check` reports no drift after sync.

Out of scope: enabling `SubagentWorkflow` scripts, raising `maxConcurrent` beyond 8, auto-merge automation, tools/state.py changes, other project playbooks.

## Units

- A  tests first          `tests/rig-fanout.test.mjs`, `tests/rig-token-surface.test.mjs`, `tests/measure-surface.test.mjs`, `tests/rig-autonomy.test.mjs`, `tests/rig-handoff.test.mjs`, `tests/rig-routing.test.mjs`  check: `node --test tests/rig-fanout.test.mjs`
- B  parallel playbook    `.rig/playbooks/parallel.md`  check: read-back
- C  workflow + review    `.rig/playbooks/workflow.md`, `.rig/playbooks/review.md`  check: `node --test tests/rig-routing.test.mjs`
- D  contract + agents    `pi/AGENTS.md`, `pi/agents/implementer.md`, `pi/subagents.json`  check: read-back
- E  docs + records       `README.md`, `CHANGELOG.md`, `backlog/decisions/`, `backlog/tasks/`  check: read-back

Fan-out: B, C, D, E after A in one message. One writer each, disjoint files; the orchestrator writes them and the checks run after each lands.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Plan review (spec-reviewer, 12 turns, changes needed): fixed all must-fix items before implementation: (1) added tests/measure-surface.test.mjs and tests/rig-autonomy.test.mjs to the change, worktree paragraph rewritten to HEAD-launch base with ownership diff; (2) baseline capture, flag criteria, and settled-wave global check stated; (3) worktree launch base committed by owned path, full branch-diff ownership check, apply via git diff|git apply; (4) tests-first red order; (5) performance.md sketch added with unmeasured wall-clock claim marked UNVERIFIED; (6) plan text synced to the task; (7) Slices: plan line replacement named in Files.

Implementation and review record (TASK-58):
- Red-first evidence: before rule text landed, tests/rig-fanout.test.mjs failed 5/5; rig-handoff, rig-autonomy, and measure-surface failed on the changed pins; npm run check failed.
- Implementation: parallel.md rewritten around units, three fan-out moments, isolation ladder, eight-subagent cap, brief, baseline/global verification, tail, branch/worktree, and workspace rules; workflow steps 1, 2, 5, 6, 7 and review.md steps/round updated; pi/AGENTS.md Delegation, fan-out bullet, and git-hygiene exemption updated; implementer.md unit wording and worktree copy; pi/subagents.json defaultMaxTurns 20 -> 40; workspaces.md, reviewer role descriptions, and patterns.md slice wording replaced; README rows 1, 5, 6 and CHANGELOG [Unreleased] updated; decision-7 created and decision-3 supersession recorded.
- Review round: 8 reviewers in 2 under-cap batches launched in one message (batch 1 rules/contract/decisions: spec, taste, docs, test; batch 2 tests/README/CHANGELOG: spec, taste, docs, test). Verdicts: spec-1 changes needed, taste-1 clean, docs-1 changes needed, test-1 changes needed, spec-2 changes needed, taste-2 clean, docs-2 changes needed, test-2 changes needed. Fixed all must-fix and in-scope minor findings: removed the stale raise-above-five clause and single trigger phrase, aligned serial owner with the plan exception, decision-3 stale lines, workspaces/agent/pattern slice wording, CHANGELOG attribution and rig-routing entry, decision-7 date/budget/test list, duplicate sentences and URL field, implementer outside-file wording, worktree straggler recovery, and expanded rig-fanout pins for brief fields, ladder, contract bullets, implementer, README, decisions, workflow unit grouping, worktree recovery, and README stale phrases.
- Worktree probe (Agent with isolation: "worktree"): git worktree list showed /tmp/pi-agent-5403b840-4ef8-4c0-c88a4d12 at detached HEAD 751d99b; probe file committed to branch pi-agent-5403b840-4ef8-4c0 (commit 58d59a8); worktree removed on completion; probe branch deleted afterward. This confirms launch at HEAD, commit on pi-agent-* branch, removal on completion.
- Decisions applied: durable brief path kept (default from spec-reviewer user decision); performance evidence stays structural-only with the fan-out speed claim UNVERIFIED (default from both test-reviewer user decisions).
- Verification: npm run check passes (233 tests, typecheck clean, observation check clean).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Fan-out is the default delegation path: one implementer per ready unit in one message, an eight-subagent cap counting implementers and reviewers, an isolation ladder whose Agent temporary worktree needs no go-ahead, concurrent under-cap review split rounds, and a fan-out contract with brief, baseline/global verification, tail handling, and recovery. Verified with 233 passing tests, typecheck, observation check, state.py check, and a live worktree-isolation probe; the wall-clock speed claim is UNVERIFIED.
<!-- SECTION:FINAL_SUMMARY:END -->
