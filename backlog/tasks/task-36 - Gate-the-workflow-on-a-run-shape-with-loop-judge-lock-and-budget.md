---
id: TASK-36
title: Gate the workflow on a run shape with loop, judge lock, and budget
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-18T04:00:29Z'
updated_date: '2026-12-18T04:49:24Z'
labels: []
dependencies: []
priority: high
type: feature
ordinal: 36000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Long autonomous work needs a second run shape beside plan-build-review. Work that one command can score runs as short tries with an immutable judge and a declared budget; work that cannot fail a check does not run unattended. The grant stays permission and the gate picks the shape.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 workflow.md step 1 asks whether a check can fail and whether one command prints a number, and records the chosen shape in the plan
- [x] #2 .rig/playbooks/loop.md defines baseline first, one change per try, keep/discard/crash, a per-try kill limit, and one review with the repo checks on the best commit at the end
- [x] #3 Plan names the files that score the run as read-only for the run and the budget: time, tries, kill limit per try, stop conditions
- [x] #4 A loop try writes one row in decisions/<slug>.tsv with the existing columns
- [x] #5 Contract says no checkpoint after the first implementation until a stop condition or completion
- [x] #6 README.md and CHANGELOG.md describe the change under the task code
- [x] #7 workflow.md step 7 notes one loop verify on the best commit
- [x] #8 shared/AGENTS.md carries the grant gate and shape, budget, no-checkpoint, judge lock, and write-after-check trail rows
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-36 plan: verifier gate, loop shape, judge lock, budget

## Intent
Autonomous long-horizon work gets a second run shape beside the plan-build-review flow. The verifier decides which shape the grant may fund; the judge and the budget are fixed in the plan before the first edit.

## Interpretation and defaults
- Gate adds two questions to `.rig/playbooks/workflow.md` step 1: does a check exist that can fail; does one command print a number that improves. Both yes -> loop. A check but no number -> brief. No check -> no unattended run.
- Loop runs minutes per try: baseline first, one change per try, keep/discard/crash, a per-try kill limit, and one review plus the repo checks on the best commit at the end. An equal number with less code is a keep.
- Judge: files that score the run (tests, metric script, fixtures, data, the exit command) are named in the plan and read-only for the run; the diff is checked against the list before reporting.
- Budget: time, tries, kill limit per try, stop conditions; enforced outside the agent (bg_run timeout, external timer, bg_kill). A token ceiling stays advisory.
- A loop try writes one row in `decisions/<slug>.tsv` with the existing columns: phase=try, decision=change, reason=hypothesis, evidence=number and commit, result=keep/discard/crash. The last keep row is best so far.
- After the first implementation lands, no checkpoint until a stop condition fires or the work finishes.
- The grant stays permission; the gate picks the shape.
- Rollback default: a reset exception only for the loop branch, to its last kept commit (`git reset --keep`). No other reset.

## Files
- `.rig/playbooks/loop.md` (new): loop shape procedure
- `.rig/playbooks/workflow.md`: gate and shape in step 1; judge and budget in the plan fields; loop verify note in step 7
- `shared/AGENTS.md` (sensitive path, owner reads the diff): grant/gate line, no checkpoint, loop route, judge lock, budget, trail
- `README.md`, `CHANGELOG.md`

## Slices
Slices: A only, because shared/AGENTS.md and .rig/playbooks/workflow.md carry rules for every task in this change; the playbooks reference those rules and do not land independently.

## Exit condition
Done when: `npm run check` passes; `python3 -I tools/state.py sync` then `python3 -I tools/state.py check` exits 0; every changed file is read back.

## Plan review fixes (spec-reviewer, 10 turns)
- Gate is asked at workflow.md step 1 for a run that asks for a grant: loop when one command prints a number to improve, brief (the existing plan-build-review flow) when only a check can settle it, no unattended run when no check can fail. A granted run records shape, judge files, and budget in the plan.
- Loop exit: the plan Done when states the target the number reaches; budget exhaustion ends the loop without calling it done. Stop conditions: time or try budget ends, baseline fails, every remaining idea needs an out-of-scope or judge change, or a judge file changed.
- Judge files stay read-only for the run; a diff to one stops the run and voids the measure.
- Rollback: create loop/<task>-<tag> from a clean tree (grant covers branch and commit), commit the unchanged baseline first, commit each kept try, return to the last kept commit with git reset --keep on discard, leave untracked logs untracked. Add one git-hygiene sentence allowing only that reset on the loop branch.
- Trail: the orchestrator writes one row after each try check returns, never before; replace the Capture-is-automatic bullet, since no capture code exists in the repo or home. Columns: time ISO, phase try, decision the approach phrase, reason the hypothesis, evidence metric=number commit=<sha>, result keep|discard|crash.
- Tie-break: fewer lines in git diff --numstat <baseline> total added plus deleted is a keep.
- Budget: time, tries, kill limit per try, stop conditions; no token ceiling.
- Commits: none this run without the user go-ahead; when asked, one commit starting TASK-36 and naming TASK-36..39; CHANGELOG carries one section per task code.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Verification: npm run check exit 0 (139 tests, typecheck, observations 0 problems); python3 -I tools/state.py sync then check exit 0; changed files read back; observations: none.
Review round: spec-reviewer 18/20 turns, 12 min, no timed-out commands: 6 must-fix (loop baseline never ran metric; kill limit defined twice; stop list missing blocking-rule report; review.md missing grant user-decision route; TASK-36/38/39 missing acceptance criteria), 3 minor (judge exit command, loop uncovered-checks line, prune cleanup), all fixed. taste-reviewer 14/20 turns, 4 min, clean: 5 minor, all fixed. docs-reviewer 16/20 turns, 8 min: 1 must-fix (judge list omitted exit command), 4 minor, all fixed.
Correction checks: spec-reviewer 4/8 turns, 2 min, clean; docs-reviewer 2/8 turns, 1 min, clean. No timed-out commands.
Stop point: verified on disk, uncommitted on main at da79fbf; shared/AGENTS.md is a sensitive path needing the user read before commit; commit go-ahead pending.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Loop run shape added in .rig/playbooks/loop.md; workflow.md gate, judge/budget plan fields, and loop verify note; shared/AGENTS.md grant gate, budget, no-checkpoint, judge lock, loop-branch reset exception, and write-after-check trail rows; README and CHANGELOG updated.
<!-- SECTION:FINAL_SUMMARY:END -->
