---
id: TASK-21
title: Add the observation review loop
status: Done
assignee: []
created_date: '2026-12-14T09:46:46Z'
updated_date: '2026-12-14T10:15:40Z'
labels: []
dependencies: []
priority: high
ordinal: 21000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Phase 2: brief and resolve in tools/observe.py, the review playbook, the pickup due line, and the workflow commit checkpoint. Ends with the full test suite and a clean review.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 observe.py brief reports open count, oldest age, and the 10/14-day due rule
- [x] #2 observe.py resolve closes, declines, supersedes, or parks one entry; archive routes tracked and local entries separately
- [x] #3 .rig/playbooks/observations.md defines the review, worktree, reviewers, land, and resolve steps
- [x] #4 rig-pickup and the workflow commit step surface a due review
- [x] #5 Tests cover brief and resolve; npm run check passes
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Add brief/resolve and a generic header serializer; test them; write the playbook; wire pickup and the commit checkpoint; review; commit; push.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Phase 2 added observe.py brief (open and parked counts, oldest age, due at 10 open/14 days, broken-scan exit 2, unreadable count) and resolve (done/declined/superseded/parked/open; note and commit in the resolution; atomic header rewrite; tracked vs local archive; refusal and collision safety; closed entries skip target resolution). The playbook covers worktree, reviewers, commit/merge/sync, resolve, check, committing the moves, and cleanup. rig-pickup and workflow step 9 surface a due review. 35 observation tests, 98 total, tsc clean. Reviews: spec, taste, test, final, docs clean after corrections.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
The review loop is built: brief reports open and parked counts, oldest age, and due at 10 open or 14 days with a broken-scan exit 2; resolve closes, declines, supersedes, parks, and reopens, archives tracked and local entries in their own trees, and leaves the source intact on refusal. The playbook, pickup due line, and workflow checkpoint wire the review. 35 observation tests, 98 total, tsc clean.
<!-- SECTION:FINAL_SUMMARY:END -->
