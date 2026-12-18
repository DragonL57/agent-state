---
id: TASK-38
title: Tighten the verify report, diagnosis review, and subagent briefs
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-18T04:00:31Z'
updated_date: '2026-12-18T04:49:24Z'
labels: []
dependencies: []
priority: medium
type: feature
ordinal: 38000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Verification should map each Done when item to met or not met and name what was not covered. A high-impact diagnosis gets one adversarial check before the fix. Subagent briefs state the shared-machine rules.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 workflow.md verify step marks each Done when item met or not met and ends with what the checks did not cover
- [x] #2 debugging.md adds an adversarial diagnosis check for a high-impact regression before the fix
- [x] #3 parallel.md brief states not alone in the repo, no spawning agents, a build/test concurrency limit, stop started jobs and delete temp files, and at most 15 lines with no raw logs
- [x] #4 review.md brief template tells the reviewer it is not alone, not to spawn agents, and to stop its jobs and delete temp files
- [x] #5 CHANGELOG.md records the change under the task code
- [x] #6 README.md review and verify rows match the brief rules and the Done when report
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-38 plan: verify report, diagnosis review, subagent briefs

## Intent
Verification maps each Done when item to met or not met and names what was not covered. A high-impact diagnosis gets one adversarial check before the fix. A subagent brief states the shared-machine rules.

## Files
- `.rig/playbooks/workflow.md` step 7: mark each Done when item met or not met; end with what the checks did not cover
- `.rig/playbooks/debugging.md`: adversarial diagnosis check for a high-impact regression before the fix
- `.rig/playbooks/parallel.md`: brief states not alone in the repo, no spawning agents, build/test concurrency limit, stop started jobs and delete temp files, at most 15 lines with no raw logs
- `.rig/playbooks/review.md`: brief template says the reviewer is not alone, does not spawn agents, stops its jobs and deletes temp files
- `CHANGELOG.md`

## Slices
Slices: A only, because `.rig/playbooks/workflow.md` step 7 also changes under TASK-36.

## Exit condition
Done when: the four playbook changes are on disk and read back; `npm run check` passes.

## Plan review fixes
- High-impact regression: data loss, security exposure, a released feature broken, or a wrong result users see. Before the fix, one reviewer on a different model tries to refute the diagnosis: it states what the diagnosis predicts, runs one probe that would disprove it, reports the result, and the orchestrator records it in the task notes.
- Concurrency limit: at most two builds or tests at once. The 15-line no-raw-logs cap is the implementer reply; reviewers keep the reviewing.md report format.
- Each clause of the plan Done when line is one item.
- README parts and workflow table plus CHANGELOG.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Verification: npm run check exit 0 (139 tests, typecheck, observations 0 problems); python3 -I tools/state.py sync then check exit 0; changed files read back; observations: none.
Review round: spec-reviewer 18/20 turns, 12 min, no timed-out commands: must-fix review.md grant user-decision route added, missing README acceptance criterion added as AC #6 (fixed). taste-reviewer 14/20 turns, 4 min, clean: parallel.md brief paragraph wrapped into bullets, README row (fixed). docs-reviewer 16/20 turns, 8 min: minor CHANGELOG attribution for the concurrency cap and 15-line reply fixed. All fixed.
Correction checks: spec-reviewer 4/8 turns, 2 min, clean; docs-reviewer 2/8 turns, 1 min, clean. No timed-out commands.
Stop point: verified on disk, uncommitted on main at da79fbf; shared/AGENTS.md is a sensitive path needing the user read before commit; commit go-ahead pending.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
workflow.md step 7 maps each Done when item and names uncovered checks; debugging.md adds the refutation probe; parallel.md and review.md add shared-machine brief rules and the grant user-decision route; README and CHANGELOG updated.
<!-- SECTION:FINAL_SUMMARY:END -->
