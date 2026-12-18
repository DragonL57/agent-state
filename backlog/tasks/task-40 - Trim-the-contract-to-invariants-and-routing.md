---
id: TASK-40
title: Trim the contract to invariants and routing
status: Done
assignee: []
created_date: '2026-12-18T04:00:34Z'
updated_date: '2026-12-18T10:18:33Z'
labels: []
dependencies: []
priority: medium
type: docs
ordinal: 40000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
shared/AGENTS.md is 31 KB and carries procedure that playbooks could hold. Shrinking it to invariants and routing is a sensitive-path change: the user reads the diff before it lands. Do not start until the user has read it.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 shared/AGENTS.md holds only invariants and routing; procedure lives in playbooks
- [ ] #2 The user has read the diff before it lands
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Closed by explicit user instruction on 2026-12-18 while still To Do. The contract trim was not implemented; both acceptance criteria remain unchecked, including the user read of shared/AGENTS.md.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Closed by user instruction without implementation; TASK-40 remains undone work.
<!-- SECTION:FINAL_SUMMARY:END -->
