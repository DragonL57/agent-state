---
id: TASK-19
title: Bump the GitHub Actions to v5
status: Done
assignee: []
created_date: '2026-12-14T08:39:41Z'
updated_date: '2026-12-14T08:39:48Z'
labels: []
dependencies: []
priority: high
ordinal: 19000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Move actions/checkout and actions/setup-node from v4 to v5 in the CI workflow. Both run on the current runner image and keep the existing inputs.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 actions/checkout and actions/setup-node use v5
- [x] #2 The workflow keeps node-version-file and the npm cache input
- [x] #3 The change is committed and pushed
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Bump both refs, verify the workflow, commit, push, and watch CI.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Bumped actions/checkout@v4 to @v5 and actions/setup-node@v4 to @v5 in .github/workflows/ci.yml, the only workflow file. The job keeps node-version-file: .node-version, cache: npm, and the same steps.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
CI uses actions/checkout@v5 and actions/setup-node@v5; the Node pin and npm cache inputs are unchanged. The commit is pushed and CI runs on the v5 actions.
<!-- SECTION:FINAL_SUMMARY:END -->
