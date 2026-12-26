---
id: TASK-80
title: Lock workflow scope and bound corrections
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-26T03:32:00Z'
updated_date: '2026-12-26T04:01:00Z'
labels: []
dependencies: []
references:
  - https://www.pmi.org/learning/library/scope-control-projects-you-6972
  - https://scrumguides.org/scrum-guide.html
  - tools/riglog.py
  - .rig/playbooks/workflow.md
ordinal: 75000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The owner requested an architecture and executable graph revision, not more scope wording. The current graph allows failed verify to return to plan, applies separate correction budgets, reads stop through to automatic resume, and permits review work to expand into new tasks. Add a versioned scope lock and one bounded correction graph for newly approved plans while keeping legacy schema-1 ledgers readable. Do not port pi extensions or create follow-up tasks.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A versioned scope lock hashes canonical plan content and AC numbers/text with checkbox state excluded, records the approved deliverable, files, requirements, units, and fixed budget, rejects later scope edits, and disables skip edges after lock.
- [x] #2 One global budget of two fail marks spans all task history across plan-review, build, review, and verify; the second fail stops, a third is rejected, and locking at an exhausted history is rejected; marks without fail consume no budget.
- [x] #3 Failed verify returns only to build; plan or scope defects record a terminal stop that cannot resume; no graph edge creates a Backlog task.
- [x] #4 Any schema-2 mark locks the whole task; generic stop requires an explicit same-scope owner resume, terminal/cap stops and commit cannot resume, and schema-1-only tasks retain prior behavior.
- [x] #5 Canonical workflow and design documentation describe the bounded graph, explicit resume, nonblocking finding classes, and legacy migration without porting pi extensions.
- [x] #6 Focused and existing pinned tests prove red then green, npm run check passes, and isolated pi,vibe sync and check pass.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
```text
Goal: Stop review and verification from looping or expanding scope while preserving quality gates.
Scope: Add a versioned schema-2 scope lock and bounded transitions to riglog; document the migration.
Requirements: AC1-AC6; normalized plan/AC hash, two global fail marks, build-only verify return, terminal stop/commit.
Files: tools/riglog.py; tests/rig-scope.test.mjs; tests/riglog.test.mjs; tests/rig-graph.test.mjs; tests/vibe-agents.test.mjs; .rig/playbooks/workflow.md; README.md; docs/design.md; CHANGELOG.md; TASK-80 record.
Units and waits: A owns all files and waits for none; the main session writes because parser, transitions, and tests share one contract.
Routed playbooks: architecture, design, testing, product, docs, writing, performance; no pi extension work.
Defaults: Fixed budget 2; explicit --lock-scope; explicit same-scope --resume; post-lock skips disabled; one spec-reviewer only by owner direction.
Out of scope: Real-home sync, push, TASK-78 completion, follow-up tasks, pi extensions, saved Vibe workflows, specialist review swarms.
Risks: Live wall-time improvement and effective shell permissions remain UNVERIFIED; legacy tasks keep prior transitions; specialist reviews are waived by the owner.
Checks: Focused red/green tests, full npm run check, isolated pi,vibe sync/check, zero-diff pi and extensions sources.
```

Done when: `node --test tests/rig-scope.test.mjs && npm run check` passes and isolated `pi,vibe` sync/check exits 0.

Research: PMI scope control supplies the approved baseline and change-control boundary (https://www.pmi.org/learning/library/scope-control-projects-you-6972). The Scrum Guide supplies a fixed goal, time-box, and Definition of Done (https://scrumguides.org/scrum-guide.html). This plan applies those ideas without claiming either framework governs this repository.

Product sketch: The owner runs one rig task and currently sees review return to plan and stop resume automatically. The smallest outcome is one approved scope, at most two recorded corrections, then a visible owner decision. Success is observable when the second fail makes `next` print a cap stop and an invalid third correction exits 2 without appending. The failure path names the owner decision or new-task requirement. Scope drift and exhausted corrections never silently continue.

Architecture: `mark plan-review --status ok --lock-scope` creates the first schema-2 mark. The lock reruns `evaluate_plan` and requires the Goal, Scope, Requirements, Files, Units and waits, and Checks readiness fields. Its `scope` SHA-256 covers canonical UTF-8 plan content from `plan_section()` plus each AC number and text. Plan and AC canonicalization normalize line endings, trailing whitespace, and the final newline. AC parsing reads the AC:BEGIN/AC:END region and removes only checkbox state. Frontmatter, status, notes, final summary, and AC checkbox changes are excluded, so finalization cannot deadlock the commit mark. Editing plan scope or AC text changes the hash and fails closed. Every later mark and `next` recomputes the hash. A locked `mark` must run from the repository root; a missing task or hash mismatch exits 2 and appends nothing. The plan and AC text remain the only scope documents; no second scope file is added.

Schema resolution: One task is scope-locked when any mark has schema 2 and a scope hash. Its pre-lock schema-1 marks remain readable, all later marks use schema 2, and schema-2 stop/budget rules apply to the whole task. A task with no schema-2 mark keeps legacy schema-1 transitions and stop read-through. The global correction count spans all fail marks in that task's history, including pre-lock plan-review/review/verify fails.

Correction contract: Schema 2 accepts `--status ok|fail` on plan-review, build, review, and verify. A fail mark is written only when the prior global count is below 2. The second fail is recorded and `next` immediately reports the global cap stop. Any further non-stop mark, including a third fail, exits 2 and appends nothing. At the cap only `stop` is accepted; resume requires a new owner-requested task. If the historical count is already 2, the first `--lock-scope` mark is rejected under the schema-2 cap rule, exits 2, and appends nothing; the task stays legacy and the owner starts a new task for locked work. Marks without `--status fail` consume no budget. Workflow documentation classifies optional, duplicate, minor, and out-of-scope findings as nonblocking notes with no fail mark; tests prove those ok/note marks consume none.

Bounded graph: Normal successors stay `plan -> plan-review -> build -> review -> verify -> commit`. After lock, failed build returns to build; failed review or verify returns only to build, then review runs again. Failed verify never returns to plan. A post-lock plan-review fail is rejected and directs the owner to `mark stop --terminal`. No transition creates a Backlog task; new scope requires an explicit owner-requested new task. All skip edges are disabled after lock under AC1.

Terminal states: Commit is terminal. Stop has no automatic read-through for a scope-locked task. `mark stop --terminal` records a plan/scope-defect or other owner-declared terminal stop and is the only locked mark allowed after a hash mismatch. Terminal stops and cap stops cannot resume; they require a new owner-requested task. A generic stop with remaining budget may be explicitly resumed at its pending transition with `mark <phase> --resume --note "Owner resume: <reason>"`; the same hash and global count persist, and resume never targets plan after a post-lock defect. Legacy tasks retain their prior read-through behavior.

Performance boundary: The workload is one fixture task with one unit and repeated fail marks through six phases. Historical TASK-78 context (155 assignments and about 9.5 hours) is not a controlled baseline. The structural budget is two global fail marks and zero automatic task-creation edges; no wall-time or memory claim is made. The hot path is orchestrator transitions, so the fix removes edges before any tuning. Ten times more tasks use independent ledgers and add no shared queue. CLI tests assert transition and append counts; live turnaround remains UNVERIFIED.

### Graph
```rig-graph
A | files=tools/riglog.py,tests/rig-scope.test.mjs,tests/riglog.test.mjs,tests/rig-graph.test.mjs,tests/vibe-agents.test.mjs,.rig/playbooks/workflow.md,README.md,docs/design.md,CHANGELOG.md,backlog/tasks/task-80 - Lock-workflow-scope-and-bound-corrections.md | waits=none | check=node --test tests/rig-scope.test.mjs && npm run check | isolation=shared | turns=40
```
Fan-out: one unit, because the main session owns the shared ledger schema, transition function, and its regression tests; the owner excluded a review swarm.

Steps:
1. Record this revised plan and the orchestrator's disposition of both focused plan reviews; no further plan-review round runs before code.
2. Write schema-2 CLI regression tests first and run them red against the current tool.
3. Implement canonical plan/AC hashing, schema-2 validation, global correction counting, bounded returns, terminal stops, and explicit resume in `tools/riglog.py`.
4. Update only intentionally changed pinned assertions in `tests/riglog.test.mjs`, `tests/rig-graph.test.mjs`, and `tests/vibe-agents.test.mjs`; preserve legacy behavior tests. Update canonical workflow, README, design documentation, and changelog with schema-1 labeled as legacy.
5. Run focused tests green, the full suite, typecheck, observation check, and isolated temporary-home `pi,vibe` sync/check. Read back the diff and request one delta spec-review from the same reviewer.
6. Finalize TASK-80 through the CLI with evidence. Stop before commit/sync/push for the required fresh owner approval and exact manifest.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Plan review 1: accepted all five must-fix findings. The lock now covers canonical plan plus AC number/text while excluding checkbox/state metadata; build fail marks and the second-fail/third-fail write/read boundary are explicit; any schema-2 mark classifies the whole task and all historical fails count; finding classes are process rules with ok-mark tests; existing pinned test files are in scope. Accepted the recommended post-lock skip ban and made it explicit in AC1. Owner directed one spec-reviewer only; taste/performance/product specialist reviews are waived and will be reported. The unavailable agentic-system-design skill is replaced by the canonical architecture/design procedure; no live performance claim is made.

Plan review 2: accepted all three remaining must-fix findings and the AC whitespace/cwd residuals. tests/vibe-agents.test.mjs is now named; locking with historical count 2 is rejected without append; plan/scope-defect stops use --terminal and cannot resume; generic stops alone use explicit same-scope --resume. AC and plan canonicalization both normalize line endings/trailing whitespace/final newline. Locked mark now has a defined repo-root cwd error path. The orchestrator closes plan review after two rounds and proceeds to red tests; the same spec-reviewer gets one final delta review after implementation. Budget raised to 16 total turns for that reviewer.

Final delta review used the same spec-reviewer with a raised 24-turn total budget. Verdict: clean on must-fix findings. Two minor findings were fixed and rechecked: cap-plus-stop guidance no longer names an impossible stop action, and `## Steps` now labels legacy fail-return wording. No further review rounds or specialist swarms ran.

Verification: initial scope tests were red 6/7 with the missing `--lock-scope` behavior; readiness and cap-guidance regressions also failed before their fixes. Final focused result is 9/9 in `/tmp/task80-scope-tests-green-final.log`. Final `npm run check` is 569/569 plus typecheck and `observations: 3 file(s), 0 problem(s)` in `/tmp/task80-npm-check-final.log`. Vibe agents are 18/18 in `/tmp/task80-vibe-agents-final.log`. `/tmp/task80-render-verification-final.log` passes combined, explicit-pi, and omitted-selector sync/check; pi matches 168 files and 189 root-inclusive entries each time, unselected Vibe homes stay untouched, and derived Vibe HARNESS contains the new graph with 12 profiles and one skill. `git diff --check` passes and `pi/`, `extensions/`, `vibe/overlay.json`, and `vibe/HARNESS.md` have zero source diff.

Residual risks: live turnaround improvement is UNVERIFIED. The hash intentionally covers `plan_section()` output plus AC text; manual edits outside that marker-bounded region are outside the defined lock. Pre-existing host-local ledger task-id collision, append locking, and verify-then-append TOCTOU behavior are unchanged. Taste/test/docs/performance/product specialist reviews were waived by the owner; the single spec-reviewer covered S1-S6. The changed-line total exceeds the repository's 400-line review cap, so the owner must choose a split or an explicit exception before commit.

Scope close: no real-home sync, push, new follow-up task, new observation, or TASK-78 change was made. The existing observation queue was not drained or rewritten.

Owner landing decision: rejected a strict 400-line cap for this task and explicitly authorized commit, real Vibe home sync, and push in the current turn. Real-home preflight shows only /home/thelong/.vibe/HARNESS.md drifted; no unrelated rendered drift is present.

Landing receipt: commit dfbc89c16614704381bc0d7d13755dca55d27d85 contains exactly the eight reviewed paths; /tmp/task80-commit-verification.log passes parent, message, suffix, bytes, modes, and clean-tree checks. Real Vibe sync rendered only HARNESS.md and check reports clean in /tmp/task80-real-vibe-sync.log and /tmp/task80-real-vibe-check.log. Push updated origin vibe/rig-port from 3e1719d to dfbc89c; /tmp/task80-remote-readback.log matches local HEAD.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Implemented the schema-2 scope lock and bounded graph in `tools/riglog.py`: canonical plan/AC hashing, one global two-fail budget, build-only correction returns, disabled post-lock skips, explicit generic-stop resume, and terminal cap/defect/commit states. Schema-1-only behavior remains intact. Canonical workflow, README, design docs, and changelog describe the migration.

Verified 9/9 focused tests, 569/569 full tests, typecheck, observations, 18/18 Vibe agents, and isolated combined/explicit-pi/omitted-selector sync/check with the pi baseline identical. Spec-review found no must-fix findings; its two minor findings were fixed and rechecked. The main implementation landed as dfbc89c16614704381bc0d7d13755dca55d27d85. Real Vibe sync rendered HARNESS.md and reports clean. Origin vibe/rig-port was pushed and read back; the final receipt head is recorded in /tmp/task80-receipt-remote-readback.log.
<!-- SECTION:FINAL_SUMMARY:END -->
