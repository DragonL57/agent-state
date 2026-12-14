---
id: TASK-16
title: Bump the development Node to 24
status: Done
assignee: []
created_date: '2026-12-14T07:58:16Z'
updated_date: '2026-12-14T08:06:28Z'
labels: []
dependencies: []
priority: high
ordinal: 16000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Official Node 24 is the development runtime. The Ubuntu nodejs 22.22.1 package is compiled without TypeScript support, so the two test files importing .ts fail with ERR_UNKNOWN_FILE_EXTENSION. Pin Node 24 in .node-version and CI, and record the official-build requirement. Runtime engines stays >=20.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Official Node 24.24.0 runs npm test with 63 tests passing
- [x] #2 npm run typecheck passes with node_modules installed
- [x] #3 README Development records the official-build requirement
- [x] #4 .node-version names Node 24, and CI resolves the version from it
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Pin Node 24 in .node-version and CI, add the README note, and record TASK-16 in the changelog. Verify with npm run check and git diff --check.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Root cause: Ubuntu's /usr/bin/node 22.22.1 is compiled without TypeScript support (process.features.typescript false), so tests/core.test.mjs and tests/translate.test.mjs fail to import .ts with ERR_UNKNOWN_FILE_EXTENSION; the run was 53 tests, 51 pass, 2 fail. Installed official Node v24.24.0 under ~/.local/node/24.24.0 and linked node/npm/npx/corepack into ~/.local/bin (first on PATH). Official v24.24.0 and v22.24.0 both strip types and run 63/63. Added .node-version (24); CI uses node-version-file: .node-version; README Development and CONTRIBUTING name the official-build requirement; CHANGELOG records TASK-16. Runtime engines stays >=20. Verified with npm ci, npm test 63/63, npm run typecheck, npm run check, and git diff --check. .node-version is untracked and must be included in the commit.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Development runs on official Node v24.24.0: npm test 63/63, typecheck clean. .node-version pins 24 and CI derives from it; README and CONTRIBUTING warn that Ubuntu's nodejs package lacks TypeScript support and fails the .ts imports. Runtime engines stays >=20. The tree is uncommitted.
<!-- SECTION:FINAL_SUMMARY:END -->
