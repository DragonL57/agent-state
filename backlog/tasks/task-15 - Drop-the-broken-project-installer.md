---
id: TASK-15
title: Drop the broken project installer
status: Done
assignee: []
created_date: '2026-12-14T07:45:45Z'
updated_date: '2026-12-14T07:53:11Z'
labels: []
dependencies: []
priority: high
ordinal: 15000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Choose between dropping the project installer and rebuilding its upstream inside agent-state, then implement the chosen route. Drop: its upstream was deleted, its template was never in this repository, and tools/state.py is the one manager. Remove the installer, checker, harness writers, model picker, and installer test; document the clone-plus-sync route.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 install.sh, check-update, harnesses.sh, models.sh, and tests/test_install.sh are removed
- [x] #2 README, HARNESS.md, docs/design.md, and CHANGELOG.md describe the clone-plus-sync route
- [x] #3 No executable or documentation path fetches DragonL57/rig
- [x] #4 npm test runs and reports only the pre-existing .ts import failures
- [x] #5 A dated HARNESS entry records the drop and its reason
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Delete the five installer files, keeping the bench tests and state.py. Update README, HARNESS, docs/design.md, and CHANGELOG. Verify with npm test, a repo-wide rig-reference grep, and git status.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Decision: drop. The installer's upstream DragonL57/rig was deleted; rebuilding needed a root AGENTS.md kit template and .agents/skills/ that this repository never had, and shared/AGENTS.md is the four-host owner contract, not a project template. tools/state.py is the one manager. Deleted install.sh, check-update, harnesses.sh, models.sh, tests/test_install.sh, and the dead tools/rig-sync.sh. Edited README (quick start and layout), HARNESS (open item and install.sh sensitive path removed, dated settled entry, orphaned kit-copy item), docs/design.md (harnesses.sh sentence), CHANGELOG (TASK-15). Verified: npm test 53 tests, 51 pass, 2 pre-existing .ts import failures; npm run typecheck fails with tsc not found because node_modules is absent; python3 -I tools/state.py hosts exits 0; git diff --check clean; repo-wide grep leaves only dated history. The installer test was deleted with the installer. Review: spec clean, taste clean (one minor), docs clean (one minor, README route fixed), final clean; the root agents/ and skills/ copies remain as a recorded open item.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
The project installer is dropped. install.sh, check-update, harnesses.sh, models.sh, tests/test_install.sh, and the dead tools/rig-sync.sh are deleted; README, HARNESS.md, docs/design.md, and CHANGELOG.md now describe the one route, a clone plus python3 -I tools/state.py sync. npm test is 53 tests, 51 pass, 2 pre-existing .ts import failures; typecheck still cannot find tsc without node_modules. The tree is uncommitted.
<!-- SECTION:FINAL_SUMMARY:END -->
