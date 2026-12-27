---
id: TASK-88
title: Map Modulator concepts into a holistic rig architecture
status: Done
assignee: []
created_date: '2026-12-27T07:54:42Z'
updated_date: '2026-12-27T08:00:02Z'
labels: []
dependencies: []
ordinal: 83000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Add framework/architecture.md that organizes hook/injection/context/gate concepts into one logical architecture and maps each to the live rig components, sources, and evidence status.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 One canonical home for the cross-component concept model
- [x] #2 Every concept cites its Modulator source and its live rig component or explicit not-ported status
- [x] #3 Links, ASCII, check.mjs, git diff --check pass
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
framework/architecture.md owns the cross-component concept model: seven separated layers, vocabulary, coupling rules, concept map, and explicit not-ported / UNVERIFIED boundary. Taste and docs reviewers ran on the whole diff; all findings fixed (no duplicated study figures, Trust split from Measurement, corrected rule homes and ported-rule pointer, fixed pre-existing harness.md timeout rule listing).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Holistic architecture doc maps Modulator concepts to rig components with one rule home per topic; links, ASCII, check.mjs (14 groups), and git diff --check pass.
<!-- SECTION:FINAL_SUMMARY:END -->
