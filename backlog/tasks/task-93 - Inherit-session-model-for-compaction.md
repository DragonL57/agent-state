---
id: TASK-93
title: Inherit the session model for compaction
status: Done
assignee: []
created_date: '2026-12-27T12:54:10Z'
updated_date: '2026-12-27T12:54:10Z'
labels: []
dependencies: []
ordinal: 88000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Set `compactionModel` to `null` in the tracked seed config and the live host config so fallback compaction and background precompute use the active session model instead of a fixed provider model. Add a regression assertion and align live docs.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 Tracked seed config and live host config set `compactionModel` to `null`
- [x] #2 `check.mjs` fails if the seeded config pins a compaction model
- [x] #3 tsc, all check groups, Pi load, and git diff --check pass
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Plan: /tmp/task-93-compaction-plan.md. `@lll9p/pi-better-compaction` documents `compactionModel: null` as "let pi use the current chat model"; `extensions/agent-rig/compact/precompute-summary.ts` resolves `null` to `ctx.model` and `ctx.thinkingLevel`. Backed up the prior host config at `/home/thelong/Projects/pi-setup-backups/2026-12-27-agent-rig/pi-better-compaction-config.json`.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Compaction now inherits the active session model in both the tracked seed and the live host config, with a check assertion guarding the default.
<!-- SECTION:FINAL_SUMMARY:END -->
