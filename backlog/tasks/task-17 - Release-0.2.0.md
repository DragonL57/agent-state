---
id: TASK-17
title: Release 0.2.0
status: In Progress
assignee: []
created_date: '2026-12-14T08:08:10Z'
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
- [ ] #1 package.json, package-lock.json, and plugin/.claude-plugin/plugin.json read 0.2.0
- [ ] #2 CHANGELOG.md has a 0.2.0 - 2026-12-14 heading with the landed entries
- [ ] #3 npm run check passes 63/63 and the typecheck
- [ ] #4 main is pushed to origin with the release commit
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Bump the three manifests, add the dated release heading, run npm run check and npm pack --dry-run, commit, push, and watch CI.
<!-- SECTION:PLAN:END -->
