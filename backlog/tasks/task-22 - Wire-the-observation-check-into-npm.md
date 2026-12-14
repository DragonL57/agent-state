---
id: TASK-22
title: Wire the observation check into npm
status: Done
assignee:
  - '@omp'
created_date: '2026-12-14T10:20:46Z'
updated_date: '2026-12-14T13:13:44Z'
labels: []
dependencies: []
priority: high
ordinal: 22000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Phase 3: npm run check validates the observation store, and the host-only scan refuses a tracked observations/local entry. Docs and changelog in the same change.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 npm run check runs observe.py check after the tests and typecheck
- [x] #2 tools/state.py refuses a staged observations/local path as host-only, covered by a test
- [x] #3 README Development and observations README name the store check
- [x] #4 npm run check passes
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add a state test: snapshot refuses a staged observations/local entry, HEAD unchanged. Run it first and watch it fail. 2. Add observations/local/ to HOST_ONLY and widen the is_forbidden docstring to cover a directory prefix. 3. Add check:observations to package.json and append it to check; name the check in README Development and observations/README.md. 4. Add the TASK-22 CHANGELOG entry. 5. Run npm run check. 6. Review; report the sensitive state.py diff for the owner's read.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Phase 3 wired npm run check to observe.py check and added observations/local/ to HOST_ONLY. Full review: spec, taste, docs, final, security clean; test-reviewer found the changelog's push claim untested, fixed with a bare-remote push test. Minors fixed: HEAD case re-adds the note, acceptance test pins local.md/locality, Privacy names the refusal. Evidence at this state: npm run check 101/101, typecheck clean, observations 0/0. Note: TASK-23 refines this state; commit 1 is the TASK-22 tree.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
The repo check now runs the observation store, refuses a force-added local entry at snapshot and push, and documents the Python floor. 101 tests, typecheck clean; the TASK-23 hardening follows in its own commit.
<!-- SECTION:FINAL_SUMMARY:END -->
