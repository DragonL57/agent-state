---
id: TASK-23
title: Harden the local-observation boundary
status: Done
assignee:
  - '@omp'
created_date: '2026-12-14T12:28:37Z'
updated_date: '2026-12-14T13:13:44Z'
labels: []
dependencies: []
priority: high
ordinal: 23000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Close the three security nits on observations/local: case-variant paths, a bare observations/local path, and a plain-git tracked local entry that npm run check does not see.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A tracked bare observations/local path, including a symlink, is refused
- [x] #2 observe.py check reports a tracked local entry, so npm run check and CI fail
- [x] #3 A case variant is refused by the shared tracked-file scan used by snapshot and push
- [x] #4 Tests cover the three paths and fail on the parent behavior; npm run check exits 0
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. tools/state.py: casefold the HOST_ONLY comparison and refuse the bare directory path (entry without the trailing slash). 2. tests/state.test.mjs: a case-variant observations/local note and a symlink at observations/local are refused by snapshot with HEAD unchanged. 3. tools/observe.py: cmd_check runs git ls-files when the root has a .git, reports tracked paths under observations/local casefolded, skips without .git, and fails closed when git errors. 4. tests/observe.test.mjs: a force-added local entry makes check exit 1. 5. observations/README.md, docs/security.md, CHANGELOG.md: name the harder boundary. 6. Run npm run check; review with the full set.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Hardened case variants (casefold), bare observations/local paths, and plain-git tracked entries. Full review found the push guard index-only, so tracked_violations scans HEAD too; git()/git_ok decode with surrogateescape; observe.py check scans index+HEAD, detects parent repositories, prints ascii paths with the real state. Tests: case variant, bare symlink (both tools), index+HEAD check, bare check, locality boundary, nested repo, HEAD-only push. Evidence: npm run check 107/107, typecheck clean, observations 0/0. Reviews: spec, taste, test, docs, final, security clean after corrections. Sensitive: tools/state.py read approved by the owner's commit instruction.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
The local-observation boundary now refuses case variants and bare symlinks, scans the index and HEAD at snapshot and push, and reports a tracked local entry from check so npm run check and CI fail. 107 tests, typecheck clean; pre-HEAD history remains out of scope.
<!-- SECTION:FINAL_SUMMARY:END -->
