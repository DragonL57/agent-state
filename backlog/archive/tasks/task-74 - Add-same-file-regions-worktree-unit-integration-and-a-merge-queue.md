---
id: TASK-74
title: Add same-file regions, worktree unit integration, and a merge queue
status: To Do
assignee:
  - '@thelong'
created_date: '2026-12-25T08:14:00Z'
updated_date: '2026-12-26T17:18:00Z'
labels: []
dependencies:
  - TASK-73
ordinal: 69000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
TASK-74 (approved follow-up of TASK-73): let parallel implementers edit the same module or file without conflicts while the review gate stays intact. Design: (1) plan graph units declare shared-file regions (line ranges or named regions) when two units touch one file, and the plan gate rejects overlapping regions; (2) worktree units run in isolated git worktrees from the shared checkout, merged through tools/merge_queue.py one unit at a time in wave order, rerunning each unit's check after merge; (3) merge-queue conflicts return to the owning unit's implementer with the conflicting diff, and the coordinator's coverage map blocks approval when any changed file is uncovered. Same-file regions, worktree unit integration, and the merge queue are deliberately out of TASK-73's scope. Must keep review checks, budgets, caps, E1-E3/A1-A8, 400-line cap, and sensitive-path rules unchanged.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Plan graph accepts per-unit shared-file regions and rejects overlapping regions at plan-review
- [ ] #2 Worktree units run in isolated worktrees and merge through tools/merge_queue.py in wave order with per-unit check reruns
- [ ] #3 A merge conflict returns to the owning implementer with the diff; the coordinator coverage map blocks approval on an uncovered changed file
- [ ] #4 npm run check and python3 -I tools/state.py check pass; tests cover overlap rejection, merge ordering, conflict return, and coverage blocking
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Superseded by decision-20 on 2026-12-26: the owner replaced the renderer-based product with a plain-Markdown framework. Archived as obsolete, not completed.
<!-- SECTION:NOTES:END -->
