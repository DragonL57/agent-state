---
id: TASK-25
title: Remove the final-reviewer agent completely
status: Done
assignee:
  - '@omp'
created_date: '2026-12-15T02:39:02Z'
updated_date: '2026-12-15T03:15:16Z'
labels: []
dependencies: []
priority: high
type: chore
ordinal: 25000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
TASK-11 removed the step from the review flow but kept the agent definition like fallback-runner. Delete both agent copies, drop the workflow roles entry, update the agent count in rig-update, and remove the rendered copies from the four host homes.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 No final-reviewer agent file remains in shared/agents/ or agents/
- [x] #2 No live workflow, skill, or doc references the final-reviewer agent
- [x] #3 Rendered final-reviewer files are gone from the four host homes and npm run check passes
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Removed shared/agents/final-reviewer.md and agents/final-reviewer.md. Dropped final-reviewer from .rig/playbooks/workflow.md roles list. Changed eight agents to seven in both rig-update skill copies. Removed rendered final-reviewer files from all four host homes.

Verified: no live final-reviewer references in the repo; both agent directories have seven files; all four rendered host homes are clean; npm run check passes (107 tests, typecheck clean, observations clean); git diff --check clean.

Review round 2026-12-15: SpecPrompts and DocsDrift both flagged stale rendered homes and dangling final-reviewer cross-references; fixed and synced all four homes. SpecCorrection 3m1s 5/8 and DocsCorrection 4m9s 6/8 both clean; final state has no live final-reviewer references, seven agents per directory, and state.py check silent.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Deleted final-reviewer from shared/agents/ and agents/, removed its role entry from workflow.md, updated rig-update from eight agents to seven, and removed the rendered copies from all four host homes. npm run check passes.
<!-- SECTION:FINAL_SUMMARY:END -->
