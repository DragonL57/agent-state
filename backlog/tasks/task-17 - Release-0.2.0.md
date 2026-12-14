---
id: TASK-17
title: Release 0.2.0
status: Done
assignee: []
created_date: '2026-12-14T08:08:10Z'
updated_date: '2026-12-14T08:09:11Z'
labels: []
dependencies: []
priority: high
ordinal: 17000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Bump package.json, package-lock.json, and the Claude plugin manifest to 0.2.0; release the Unreleased tasks under a dated heading; run the checks and push to origin/main.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 package.json, package-lock.json, and plugin/.claude-plugin/plugin.json read 0.2.0
- [x] #2 CHANGELOG.md has a 0.2.0 - 2026-12-14 heading with the landed entries
- [x] #3 npm run check passes 63/63 and the typecheck
- [x] #4 main is pushed to origin with the release commit
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Bump the three manifests, add the dated release heading, run npm run check and npm pack --dry-run, commit, push, and watch CI.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Bumped package.json, package-lock.json, and plugin/.claude-plugin/plugin.json to 0.2.0; moved the Unreleased entries under ## 0.2.0 - 2026-12-14. npm run check: 63/63 tests and a clean typecheck; npm pack --dry-run ships agent-state-0.2.0.tgz with 40 files and none of the deleted installer paths. Committed 5c9908904c as TASK-17 release: 0.2.0, carrying TASK-15 and TASK-16, and pushed to origin/main. CI run 49241338838 is green (npm ci, npm run check, npm pack).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
0.2.0 is released: package, lockfile, and plugin manifests at 0.2.0; CHANGELOG dated 2026-12-14; commit 5c99089 pushed to origin/main; CI green. The release carries the installer drop (TASK-15) and the Node 24 development bump (TASK-16).
<!-- SECTION:FINAL_SUMMARY:END -->
