---
id: TASK-18
title: Rewrite the README introduction
status: Done
assignee: []
created_date: '2026-12-14T08:31:51Z'
updated_date: '2026-12-14T08:31:58Z'
labels: []
dependencies: []
priority: high
ordinal: 18000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Open the README with a human-readable introduction for a personal production coding setup: the four hosts, the one versioned source, the rendered homes, drift checks, and the change path.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The opening states it is a personal production coding setup
- [x] #2 It names pi, Claude Code, Vibe, and omp and one versioned source
- [x] #3 It explains rendering, sync, check, pull/push, and the production change path
- [x] #4 The rendering inventory is not duplicated from the per-host sections
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Rewrite the opening three paragraphs, check them against the per-host install sections, and commit with the task file.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Replaced the label-plus-inventory opening with three paragraphs: personal production coding setup; one versioned source for pi, Claude Code, Vibe, and omp; per-host rendering, sync, check, and pull/push; and the production change path. The per-host file lists remain in the Install sections. git diff --check clean.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
README.md now opens with 'This is my personal production coding setup', explains the one versioned source and the four hosts, and describes rendering, drift checks, and the change path. The inventory stays in the per-host sections.
<!-- SECTION:FINAL_SUMMARY:END -->
