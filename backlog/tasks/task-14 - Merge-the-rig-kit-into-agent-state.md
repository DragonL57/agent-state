---
id: TASK-14
title: Merge the rig kit into agent-state
status: Done
assignee: []
created_date: '2026-12-14T07:13:16Z'
updated_date: '2026-12-14T07:29:55Z'
labels: []
dependencies: []
priority: medium
ordinal: 14000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The rig kit sits in a nested rig/ directory so the repository has two roots for the same playbooks, agents, and installer. rig/ is not a separate repository: it has no .git, no .gitmodules entry, and no remote of its own, so the merge is a plain move of tracked files to the repository root plus a reference update. Nothing outside agent-state consumes rig, and its history does not matter.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The files under rig/ live at the repository root: .rig/playbooks/, agents/, skills/, install.sh, harnesses.sh, models.sh, check-update, and the installer tests merged into tests/; no file collision is overwritten and the tests/ directory overlap is reported
- [x] #2 No separate rig git data, submodule entry, or rig remote remains, and the absence of each is verified
- [x] #3 Every live reference to rig/ is updated: shared/AGENTS.md, HARNESS.md, CONTRIBUTING.md, docs/design.md, docs/subagents.md, shared/agents/*.md, tests/*.mjs, package.json, README.md, and tools/rig-sync.sh
- [x] #4 The seven literals tests/test_install.sh asserts are still present in the moved playbooks
- [x] #5 npm test runs and the pre-existing 2 of 53 failures are reported as pre-existing
- [x] #6 tests/test_install.sh runs against the new layout and any failure that predates the move is reported, not fixed
- [x] #7 One commit is made on main and nothing is pushed
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Confirm rig/ is not a separate repository (no .git, no .gitmodules, no own remote) and list its files against the root to find collisions. Exit: inventory written.
2. Move rig/.rig, rig/agents, rig/skills, rig/check-update, rig/harnesses.sh, rig/install.sh, rig/models.sh with git mv; merge rig/tests/* into tests/ and remove the empty rig/. Exit: git status shows renames only.
3. Update every live reference: shared/AGENTS.md, shared/agents/*.md, HARNESS.md, CONTRIBUTING.md, docs/design.md, docs/subagents.md, README.md, package.json, tests/*.mjs, tools/rig-sync.sh, install.sh, check-update. Leave dated changelog and audit records, adding a dated note to docs/rendering.md. Exit: git grep finds no live rig/ path.
4. Add the Unreleased changelog entry and update TASK-14.
5. Verify: seven installer literals; npm test matches the 2/53 baseline; tests/test_install.sh run and its pre-existing failure recorded. Exit: outputs captured.
6. Commit once on main, do not push. Exit: git show --stat HEAD.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Moved with git mv: .rig/playbooks, agents, skills, install.sh, harnesses.sh, models.sh, check-update, and tests/test_install.sh, tests/test_bench_timeout.py, tests/test_review_bench.sh. rig/ held no .git, no .gitmodules entry, and no remote of its own; origin is agent-state, so no git data or remote needed removal.

Collision: tests/ existed at both roots, but no file path collided, so both sets merged under tests/. No other path collided.

References updated in shared/AGENTS.md, shared/agents/*, HARNESS.md, CONTRIBUTING.md, docs/design.md, docs/subagents.md, README.md, package.json, tests/state.test.mjs, tests/translate.test.mjs, tests/rig-ui-rules.test.mjs, and tools/rig-sync.sh. install.sh, check-update, and tests/test_install.sh keep DragonL57/rig as the kit upstream because this repository lacks the kit's root AGENTS.md template and .agents/skills/; HARNESS.md records why. docs/rendering.md keeps the 2026-11-18 paths with a dated note; CHANGELOG history stays.

Verified: eight distinct installer literals exist in .rig/playbooks (the task calls them seven), though tests/test_install.sh still stops at its pre-existing .agents/skills check; npm test 53 tests, 51 pass, 2 pre-existing .ts import failures; npm run typecheck fails with tsc not found; bash -n clean on the moved scripts; git diff --check clean; npm pack --dry-run ships agents/ and skills/.

Review: spec-reviewer clean with pre-existing minors; taste-reviewer, docs-reviewer, and final-reviewer required changes on the re-pointed installer, so the URL repoint was reverted and the corrections amended into the single commit. tools/rig-sync.sh is a pre-existing dead helper, left alone. Correction checks: docs found this task record still naming the reverted upstream, now fixed; taste and final clean.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
The rig kit now lives at the repository root. .rig/playbooks, agents, skills, install.sh, harnesses.sh, models.sh, check-update, and the installer tests moved from rig/ with git mv, and the tests/ directory merged without a file collision. Every live reference was updated; the installer, check-update, and their test keep DragonL57/rig as the kit upstream because this repository lacks the kit's root AGENTS.md template and .agents/skills/. Verification: eight distinct installer literals exist in .rig/playbooks; npm test 53 tests, 51 pass, 2 pre-existing .ts failures; npm run typecheck fails with tsc not found; tests/test_install.sh fails at the pre-existing .agents/skills check; bash -n and git diff --check clean; npm pack --dry-run ships agents/ and skills/. Historical rig/ paths remain in CHANGELOG.md and the dated docs/rendering.md audit, and the rendered host copies still point at rig/ until the next state.py sync.
<!-- SECTION:FINAL_SUMMARY:END -->
