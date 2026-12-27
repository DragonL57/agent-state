---
id: TASK-87
title: Consolidate custom Pi extensions into one tracked agent-rig extension
status: To Do
assignee: []
created_date: '2026-12-27T07:26:48Z'
labels: []
dependencies: []
ordinal: 82000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Package lean-harness runtime hooks and pi-compact-at early compaction into a single Pi extension tracked in agent-state (extensions/agent-rig/), install it as the sole extensions path in ~/.pi/agent/settings.json, keep third-party npm packages and pi-better-compaction config working, verify load and checks.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 One settings.json extensions entry for all custom code
- [ ] #2 tsc and check.mjs pass against Pi 1.12.0
- [ ] #3 pi loads cleanly and /compact-at, /rig-status available
- [ ] #4 canonical repo commit records the change
<!-- AC:END -->
