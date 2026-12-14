---
id: TASK-13
title: Revise the code review workflow against Google eng-practices
status: Done
assignee:
  - '@orchestrator'
created_date: '2026-12-14T06:44:09Z'
updated_date: '2026-12-14T07:04:36Z'
labels: []
dependencies: []
priority: medium
ordinal: 13000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The review playbooks define who reviews and how findings are filed, but not the code-health standard, a response time outside the run, or what an author owes a reviewer. Google's public code review guide supplies that standard, so the workflow adopts its substance in this repo's own terms (change, clean verdict, sensitive-path read, 400-line split) and records where no local convention exists instead of inventing one.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 reviewing.md states the approval standard: approve when the change clearly improves code health, seek continuous improvement over perfection, and never land a change that worsens code health outside an emergency
- [x] #2 reviewing.md maps Google severity labels to the local ones: minor is the Nit label, user decision is Optional/Consider, and FYI goes in Good or Coverage with no finding
- [x] #3 reviewing.md routes the review areas (design, functionality, complexity, tests, naming, comments, style, documentation) to the existing role checks and tool authority
- [x] #4 review.md states the speed convention: the review runs in the run that built the change, turn budgets bound it, and no first-response time exists outside that run
- [x] #5 review.md carries the small-change, change-description, and emergency rules in local terms, and CONTRIBUTING.md carries the author-side comment-handling rules, with a TODO for every missing convention
- [x] #6 CONTRIBUTING.md gives authors the same rules for pull requests: one self-contained change, a what-and-why description, fix the code rather than the comment, and no expedited review
- [x] #7 Google terms are mapped: CL to change, LGTM to clean, OWNERS to the sensitive-path read and role reviewers, one business day to the run boundary, per-language style guides to the formatter, linter, type checker, and npm run check
- [x] #8 Existing rules are kept and conflicts are recorded in the task notes
- [x] #9 The strings rig/tests/test_install.sh asserts are preserved
- [x] #10 CHANGELOG.md records the change under Unreleased with the task id
- [x] #11 npm run check was run and its pre-existing environmental failure is recorded in the task notes
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Edit reviewing.md: the approval standard, the review areas routed to the role checks, the label mapping, and finding/pushback conduct.
2. Edit review.md: the standard pointer, the run-boundary speed convention, the change-description rule, the small-change rule, finding settlement, ownership, and the emergency section.
3. Edit CONTRIBUTING.md: the author obligations for pull requests, descriptions, comments, and emergencies.
4. Edit CHANGELOG.md under Unreleased with TASK-13.
5. Verify: read the edits back, grep the strings rig/tests/test_install.sh asserts, and run npm run check.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Kept rules: the approval gate and the user-acceptance exception; the must-fix/minor/user-decision headings; the single-file exemption; the 400-line cap; the correction check; the reviewer roster; the "Written by" report line.

Translation: CL -> change (branch diff, commit range, or working diff); LGTM -> clean verdict; OWNERS -> the HARNESS.md sensitive-path read plus role-based reviewers (TODO: no per-path owner); one business day -> the run that built the change, bounded by the turn budget (TODO: no first-response time outside the run); per-language style guides -> formatter, linter, type checker, CI, and npm run check.

Conflicts flagged: Google lets review speed outrank quality in an emergency, while this repo has a mandatory review step and no expedited path; the narrow definition is carried and the missing authorization is a TODO. Google lets a reviewer deny an unwanted feature; here that choice routes to the user as a user decision. Google says the author fixes the code; here the orchestrator may fix an in-scope finding on a change it wrote alone, because it is the author in that case.

Pre-existing check failure: npm run check fails 2 of 53 tests because Node 22.22.1 throws ERR_UNKNOWN_FILE_EXTENSION on the .ts imports in tests/core.test.mjs and tests/translate.test.mjs, and tsc is not installed. The diff is prose only; it cannot affect either. The final criterion records the run without claiming green.

Review: spec-reviewer changes needed (priority, notes, AC split, design routing, threshold, emergency), all fixed; correction check clean. taste-reviewer clean with minor findings, applied; no correction owed. docs-reviewer changes needed (citation, emergency contradiction, changelog claim, AC #5/#8, description), all fixed; correction check clean. Correction checks: 8 turns each. Evidence after the last edit: read-back of all four files, git diff --check clean, node --test on the four non-TS suites 51/51 pass, seven installer literal greps present.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
TASK-13 revised the review workflow against Google eng-practices. reviewing.md carries the code-health approval standard, the Nit/Optional/FYI label mapping, review-area routing to the existing role checks, and finding/pushback conduct. review.md carries the run-boundary speed rule, small-change and description rules, finding settlement, the ownership note, and the narrow emergency definition. CONTRIBUTING.md carries the author obligations; CHANGELOG.md records the change. Verification: read-back, git diff --check clean, 51/51 non-TS tests, all seven installer-asserted strings, spec and docs correction checks clean. npm run check still fails 2/53 pre-existing: Node 22.22.1 cannot load the .ts imports in tests/core and tests/translate, and tsc is not installed. TODOs left: per-path ownership, a first-response time outside the run, and emergency authorization. No commit made.
<!-- SECTION:FINAL_SUMMARY:END -->
