---
id: TASK-85
title: Revise the rig model for fewer turns without workload caps
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-27T06:04:16Z'
updated_date: '2026-12-27T06:06:38Z'
labels: []
dependencies: []
priority: high
ordinal: 80000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The rig spends too many turns on small steps: plan swarms, a role matrix, per-unit bookkeeping, 400-line review batches, and fixed turn and assignment caps. Prior plain-playbook runs finished faster. Replace the capped, matrix-heavy model with one main-session writer, one short plan, one whole-diff review round, and one fix pass, keeping test-first checks, independent review, specialist triggers, and security and owner gates.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Workflow uses one main-session writer, one short plan, one review round on the whole diff, and one fix pass; plan review runs only for a trust boundary, a public contract change, or an owner request
- [x] #2 Role matrix is removed: scout, planner, plan critic, and review coordinator are gone; specialist reviewers run only when the change touches what their role protects
- [x] #3 All workload caps are removed from framework/heuristics.md and documents that cite them, including the 400-line review batch, turn, minute, assignment, correction, and round caps
- [x] #4 Quality gates stay: test-first checks, independent whole-diff review, security and owner gates, and recorded evidence
- [x] #5 Every edited document is read back, decision-21 is recorded, and live turn savings and quality parity are marked UNVERIFIED
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Rewrite framework/workflow.md and framework/roles.md to the one-writer, one-review, one-fix flow with no role matrix or units.
2. Remove every workload cap from framework/heuristics.md and the documents that cite one, including the 400-line review batch in framework/verification.md and the workload budget in framework/context.md.
3. Update framework/design.md and README.md to state the fewest-model-calls rule and the no-fixed-cap rule.
4. Add the CHANGELOG entry, record decision-21, read every edited file back, run git diff --check, and finalize TASK-85.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Files: framework/workflow.md, framework/roles.md, framework/heuristics.md, framework/design.md, framework/verification.md, framework/context.md, README.md, CHANGELOG.md. Removed scout, planner, plan critic, and review coordinator roles; workflow is one short plan, one main-session build, one whole-diff review round, one fix pass. Plan review is conditional on trust boundary, public contract change, or owner request. Removed the 400-line review batch, turn, minute, assignment, correction, and round caps; kept compaction and observation starting points as non-workflow values. Verified every relative link resolves, no stale cap wording remains, and git diff --check is clean. Live turn savings and quality parity are UNVERIFIED.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
The framework workflow now defaults to the main session writing the change, one short plan, one whole-diff review round at any size, and one fix pass. The role matrix is gone: specialist reviewers run only on their trigger and there are no unit/swarm/coordinator roles. All workload caps were removed, including the 400-line diff batch, turn and minute limits, assignment and correction counts, and loop-round limits. Test-first checks, independent whole-diff review, security and owner gates, and recorded evidence remain. decision-21 records the choice. Every edited file was read back, relative links resolve, and git diff --check is clean. Live turn savings and quality parity are UNVERIFIED.
<!-- SECTION:FINAL_SUMMARY:END -->
