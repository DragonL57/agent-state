---
id: TASK-86
title: Document the runtime hook layer a good harness needs
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-27T06:13:14Z'
updated_date: '2026-12-27T06:15:59Z'
labels: []
dependencies: []
priority: high
ordinal: 81000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The framework describes a workflow but not the runtime surface that makes a coding harness enforce it: events in the agent loop, host capabilities, finish holds, tool-call refusals, tool-output transforms, and isolated review. The Modulator repository (PathGuided/modulator, accessed 2026-12-27) publishes an evidence-backed hook layer and 225 interventions. Add a conceptual harness guide with citations, doc each hook-backed rule where the workflow uses it, and keep the no-cap rule from TASK-85.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 framework/harness.md documents the hook layer: the four event points, seven host capabilities, four response actions, activation fail-closed, trust, and the rules pack model, with citations to PathGuided/modulator paths
- [x] #2 Hook-backed rules are documented where the workflow uses them: verify-on-current-revision, reviewer interface cone, fact-only fix reset, runtime recovery reminders, and finish holds that bound the gate rather than the task
- [x] #3 framework/README.md and README.md link framework/harness.md and name its topic ownership
- [x] #4 No numeric workload caps are reintroduced; gate retry limits are host refusal bounds distinct from task caps
- [x] #5 Every edited document is read back, relative links resolve, decision-22 is recorded, and live harness gains remain UNVERIFIED
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add framework/harness.md with the hook model, capability table, event and action table, activation rules, trust, and citations to the Modulator research and docs.
2. Add hook-backed rules to framework/workflow.md Verify and Review, framework/context.md fix loop, framework/roles.md reviewer brief, and framework/heuristics.md recovery rows.
3. Link the new document from framework/README.md and README.md and update the reading path and topic ownership.
4. Add the CHANGELOG entry and decision-22, read every edited file back, verify links and git diff --check, then finalize TASK-86.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Files: framework/harness.md (new, 155 lines), framework/workflow.md, framework/context.md, framework/roles.md, framework/heuristics.md, framework/README.md, README.md, CHANGELOG.md, decision-22. All Modulator citations come from the cloned repo at commit 434cb8b read 2026-12-27; the Workhorses 18.5-point figure is cited as PathGuided's own report, not replicated. Relative links checked with a script; git diff --check clean; every edited file read back. Live harness gains remain UNVERIFIED.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added framework/harness.md documenting the runtime hook layer a coding harness needs: the four loop events, seven host capabilities, four responses and action precedence, activation fail-closed, repository trust, bounded gate refusals, hook-backed behaviors with citations, rule measurement, and the host-install fields a hook needs. Linked hook-backed rules from workflow, context, roles, heuristics, and README. decision-22 records the choice. No numeric workload caps were reintroduced; gate refusals are bounded separately from task effort. Relative links resolve, git diff --check is clean, and live harness gains remain UNVERIFIED.
<!-- SECTION:FINAL_SUMMARY:END -->
