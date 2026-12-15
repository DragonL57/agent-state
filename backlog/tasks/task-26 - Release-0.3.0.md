---
id: TASK-26
title: Release 0.3.0
status: In Progress
assignee:
  - '@omp'
created_date: '2026-12-15T03:18:29Z'
updated_date: '2026-12-15T03:18:37Z'
labels: []
dependencies: []
priority: high
type: chore
ordinal: 26000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Bump package.json, package-lock.json, and the Claude plugin manifest to 0.3.0; release the Unreleased tasks under a dated heading; run the checks, commit, push to origin/main, and tag v0.3.0.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 package.json, package-lock.json, and plugin/.claude-plugin/plugin.json read 0.3.0
- [ ] #2 CHANGELOG.md has a 0.3.0 - 2026-12-15 heading with the landed entries
- [ ] #3 npm run check passes and npm pack --dry-run succeeds
- [ ] #4 main and tag v0.3.0 are pushed to origin
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Bump package.json, package-lock.json, and plugin/.claude-plugin/plugin.json to 0.3.0.\n2. Add the 0.3.0 dated heading to CHANGELOG.md and place the Unreleased entries under it.\n3. Run npm run check and npm pack --dry-run.\n4. Commit the release, push main, create and push tag v0.3.0, and watch CI.
<!-- SECTION:PLAN:END -->
