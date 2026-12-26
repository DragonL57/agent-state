---
id: TASK-79
title: Scope Vibe dispatch and review to focused work
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-26T02:57:00Z'
updated_date: '2026-12-26T03:18:00Z'
labels: []
dependencies: []
priority: high
type: bug
ordinal: 74000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The Vibe rig multiplied a focused port into 155 review assignments and repeated full-tree rounds. Revise the Vibe host procedure so focused work stays small, fan-out and specialists require independent value or concrete risk, corrections stay delta-scoped, and optional findings never create tasks automatically. The owner rejected a cap-only fix and directed one focused main-session revision with no further review loops.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Focused Vibe work defaults to the main session or one implementer with focused tests and one whole-diff spec review; specialists require concrete triggers and no per-file role matrix or focused-plan swarm is generated.
- [x] #2 Fan-out requires independent deliverables with disjoint files and independent checks; the default range is 1-4 children, larger plans need explicit owner approval, over-400-line work is reduced or split by behavior before dispatch, and optional findings create no automatic tasks.
- [x] #3 Corrections re-review only affected deltas while unchanged-hash approvals remain valid; read-back tests, npm run check, scrubbed temporary pi+vibe sync/check, and pi preservation all pass.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-79 plan

```text
Goal: Scope Vibe dispatch and review to focused, finishable work instead of multiplying assignments.
Scope: Change the Vibe host procedure and its read-back tests; no budget CLI and no new task.
Requirements: AC1-AC3: risk-based focused defaults, earned fan-out with an acceptable range, delta-only corrections, and no automatic task expansion.
Files: vibe/HARNESS.md (scope rules); tests/vibe-agents.test.mjs (read-back tests); docs/design.md (orchestration note); CHANGELOG.md (TASK-79 entry); TASK-79 record through Backlog CLI.
Units and waits: one main-session unit owns procedure, tests, and docs.
Routed playbooks: workflow.md, parallel.md, review.md, testing.md, docs.md, writing.md; agent-state skill.
Defaults: focused work means one behavior and at most 400 changed lines; main session or one implementer; one whole-diff spec review; specialists only for concrete triggers; 1-4 children by default and more only with explicit owner approval for a large plan.
Out of scope: the abandoned dispatch-budget CLI, pi workflow scripts, TASK-78 features, real-home sync, push, new tasks, and further plan-review rounds.
Risks: this is a Vibe host-procedure narrowing, not a claim that pi changed or that live speedup is measured; the owner explicitly directed no further review loops for this revision.
Checks: focused Vibe tests, npm run check, scrubbed temporary pi+vibe sync/check, and pi source/render preservation.
```

Add the failing read-back tests first. Add a `## Vibe dispatch scope` section after the canonical includes so it explicitly narrows those defaults for direct Vibe orchestration:

- Focused work stays in the main session or one implementer with focused tests and one whole-diff spec review. Test, docs, security, performance, taste, and UI specialists are added only for their concrete triggers, never per file or every role by default.
- Fan-out is earned only by independent deliverables with disjoint files and independent checks where parallel work shortens the critical path. No scout/planner/critic swarm for focused work. The default acceptable range is 1-4 children; more requires explicit owner approval for a large plan.
- One review covers the whole landed diff up to 400 changed lines. Above that, reduce or split by behavior before dispatch; do not multiply roles to cover overflow. If the work cannot fit, stop for an owner scope decision instead of creating assignments or follow-up tasks automatically.
- Corrections re-review only the changed delta and affected evidence. Unchanged packets and approvals remain valid while their hashes are unchanged; unrelated edits do not restart the full tree.
- Valid in-scope findings are fixed in the current task. Optional hardening and minor findings are recorded as nonblocking notes and never create Backlog tasks without an owner-requested deliverable.

Update the direct-orchestration design note and add the TASK-79 changelog entry under `[Unreleased]`. Before any real-home sync or commit, the owner reads the exact sensitive diff and manifest. Temporary verification uses `env -i`, fixed PATH, explicit AGENT_STATE_DIR and `AGENT_STATE_HOSTS=pi,vibe`, `AGENT_STATE_TEST=1`, and temporary HOME/VIBE_HOME/AGENT_PI_HOME/AGENT_VIBE_HOME.

### Graph

```rig-graph
G | files=vibe/HARNESS.md,tests/vibe-agents.test.mjs,docs/design.md,CHANGELOG.md | waits=none | check=node --test tests/vibe-agents.test.mjs | isolation=shared | turns=30
```

Fan-out: one unit, because the owner directed one focused main-session revision with no further review loops.

Done when: `node --test tests/vibe-agents.test.mjs && npm run check` passes, scrubbed temporary `pi,vibe` sync and check pass, and `git diff --exit-code HEAD -- pi .rig extensions`, empty `git status --porcelain -- pi .rig extensions`, and the root-inclusive temporary pi baseline comparison prove preservation.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
# TASK-79 final notes

Owner direction: cap-only was rejected. The initial plan reviews produced no code and are superseded; the owner directed one main-session revision with no further review loops and no new tasks.

Baseline provenance: `/tmp/task78-full-r12-schedule.json`, produced by `python3 -I /tmp/task78-schedule-full-review.py` in the Vibe 3.2.9 direct-child environment, records 155 assignments, 10 waves, max_active 8, child_turn_count 78, and wave sizes [16,16,16,16,16,16,16,16,16,11]. These figures are preserved here because `/tmp` is ephemeral.

Implementation: `vibe/HARNESS.md` now narrows direct Vibe orchestration to focused one-behavior/400-line work, one whole-diff spec review, risk-triggered specialists, earned 1-4-child fan-out, delta-only corrections, and no automatic task expansion. `docs/design.md` and `CHANGELOG.md` match. No dispatch-budget CLI was created.

Verification: intended red tests are `/tmp/task79-scope-tests-red.log` (2 failures before implementation); focused green tests are `/tmp/task79-scope-tests-green.log` (2/2); full Vibe tests are `/tmp/task79-vibe-agents-full.log` (18/18); `npm run check` is `/tmp/task79-npm-check.log` (560/560, typecheck, observations 3 files/0 problems); scrubbed combined/explicit/omitted render verification is `/tmp/task79-render-verification.log` (all pass, pi 168 files/189 entries identical each time, unselected Vibe homes untouched). `git diff --exit-code HEAD -- pi .rig extensions`, empty `git status --porcelain -- pi .rig extensions`, and `git diff --check` pass.

Limits: live turnaround improvement is UNVERIFIED. Orchestrator compliance is procedural and checked by procedure read-back, not claimed as host-enforced. Owner read of the exact sensitive diff/manifest is required before any real-home sync or commit. No real-home sync, commit, or push has occurred.

Phases: plan -> plan-review -> build -> review -> verify
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Replaced the cap-only approach with focused Vibe scope rules. One behavior up to 400 changed lines now defaults to the main session or one implementer with focused tests and one whole-diff spec review. Specialists require concrete triggers; fan-out requires independent deliverables and defaults to 1-4 children; larger or over-400-line work needs reduction, behavioral splits, or an owner scope decision. Corrections re-review only affected deltas while unchanged-hash approvals remain valid, and optional findings create no automatic tasks.

Verified intended red-to-green tests, Vibe 18/18, npm 560/560 plus typecheck/observations, scrubbed combined/explicit/omitted renders, exact 168-file/189-entry pi baselines, and zero pi/.rig/extensions changes. Live speedup remains UNVERIFIED. Owner read is still required before real-home sync or commit; no push occurred. Final logs: /tmp/task79-npm-check-final.log and /tmp/task79-render-verification-final.log.
<!-- SECTION:FINAL_SUMMARY:END -->
