---
id: TASK-92
title: Consolidate rig naming and harness guidance
status: Done
assignee: []
created_date: '2026-12-27T10:56:40Z'
updated_date: '2026-12-27T10:56:40Z'
labels: []
dependencies: []
ordinal: 87000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Consolidate the pending extension fixes into one rig-custom naming scheme and revise the one-time start nudge so Q&A and research sessions are not steered toward a nonexistent project. Remove the state-directory checkout-confinement guard so Pi loads from any working directory.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 Commands, env flags, prefixes, state dir, and extension-owned config use one rig scheme
- [x] #2 Start nudge keeps runtime guidance for code changes and explicitly scopes Q&A and research to answer directly
- [x] #3 Pi loads from the home directory, a parent of the state dir, and a git checkout without error
- [x] #4 tsc, all check.mjs groups, git diff --check, and live docs align
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Plan: /tmp/task-92-plan.md. Renamed `/compact-at` to `/rig-compact`, `/lean-harness-status` to `/rig-workflow`, `LEAN_HARNESS_*` to `RIG_*`, `lean-harness` prefixes and custom types to `rig`, default state dir to `~/.local/state/rig`, and config files to `rig-compact.json` / `rig-compact-native.json`. Kept the third-party pi-better-compaction config path. Removed the `isInside(stateDir, process.cwd())` rejection that failed whenever Pi started in a parent of the default state dir (for example `~`). Migrated the existing host `pi-compact-at-native.json` to `rig-compact-native.json` with a backup.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
One consolidated rig-custom naming pass across the tracked Pi extension and live docs, conditional start-nudge wording, and no checkout-confinement load failure. Verified with strict tsc, 22 check groups, and real Pi loads from four working directories.
<!-- SECTION:FINAL_SUMMARY:END -->
