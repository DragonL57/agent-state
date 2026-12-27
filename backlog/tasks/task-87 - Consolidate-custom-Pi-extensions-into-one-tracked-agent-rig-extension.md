---
id: TASK-87
title: Consolidate custom Pi extensions into one tracked agent-rig extension
status: Done
assignee: []
created_date: '2026-12-27T07:26:48Z'
updated_date: '2026-12-27T07:35:01Z'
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
- [x] #1 One custom extension path in settings.json extensions
- [x] #2 tsc and check.mjs pass against Pi 1.12.0
- [x] #3 pi loads cleanly and /compact-at, /rig-status available
- [x] #4 canonical repo commit records the change
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Consolidated into extensions/agent-rig/ (hooks.ts, compact/, config/pi-better-compaction.json, index.ts, check.mjs, README.md). Installed as the sole custom extension path in settings.json extensions. Security review must-fixes applied: realpath path confinement, symlinked state dir rejection, offload-only pruning, value-level redaction, byte-bounded offload, wx/0600 config seeding, shortError on compaction errors. Verified: tsc clean, 14 check groups pass, real Pi 1.12.0 load clean, commit 0d68e5e.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
One tracked Pi extension replaces separate home-local custom extensions. tsc, 14 check groups, and real Pi load pass; committed 0d68e5e.
<!-- SECTION:FINAL_SUMMARY:END -->
