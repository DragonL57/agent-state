---
id: TASK-27
title: Rewrite the README around the rig
status: Done
assignee:
  - '@omp'
created_date: '2026-12-15T07:28:32Z'
updated_date: '2026-12-15T07:29:01Z'
labels: []
dependencies: []
priority: high
ordinal: 27000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Revise the README so the rig is the main subject, with agent-state presented as the tool that backs up and restores the rig setup. Ground every claim in the repository.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The README opens with the rig as the essential part and states that agent-state only backs up and restores the rig setup
- [x] #2 The README explains the rig setup at a high architecture level and how its main components fit together
- [x] #3 The README explains the rig workflow end to end with a concrete output for each step
- [x] #4 Agent-state detail is short and supportive, and agent-state internals are trimmed
- [x] #5 Existing accurate and relevant content is kept, and no commands, paths, or features are invented
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Rewrite README.md around the rig as the main subject. 2. Review the change with spec-reviewer and taste-reviewer, then fix findings. 3. Run npm run check and git diff --check. 4. Record notes and close the task.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Rewrote README.md around the rig: component architecture table, render flow diagram, end-to-end workflow with per-step outputs, then a shorter agent-state backup/restore section and trimmed host setup/layout. Removed the translation-rules table and linked the authoritative skill/docs. Fixed review findings: Vibe prompt exception, snapshot task-code qualifiers, single-file exemption, commit approval gate, reviewing playbook, HARNESS.md sync note, and Backlog field duplication. Verified npm run check (107 tests pass, typecheck clean, observations 0 problems) and git diff --check.
<!-- SECTION:NOTES:END -->
