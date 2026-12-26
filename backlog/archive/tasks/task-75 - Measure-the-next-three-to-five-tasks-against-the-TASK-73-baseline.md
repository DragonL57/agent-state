---
id: TASK-75
title: Measure the next three to five tasks against the TASK-73 baseline
status: To Do
assignee:
  - '@thelong'
created_date: '2026-12-25T08:14:00Z'
updated_date: '2026-12-26T17:18:00Z'
labels: []
dependencies:
  - TASK-73
ordinal: 70000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
TASK-75 (approved follow-up of TASK-73): gather the live evidence TASK-73 could not claim. Run 3-5 real tasks under the redesigned rig (compiled role cards, workflow scripts, six-stage graph) and record: step spans plan->plan-review, plan->build, build->review, review->verify; child-active wall share and concurrent children; plan-review first-round pass rate; total tokens and cost per task; and rendered-card read lines versus the old contract+playbook reads. Compare each metric against the 2026-12-25 baseline snapshot (python3 -I tools/riglog.py brief: 100 marks, 9 tasks, 197 child sessions, median 68.338 min, 290,943,000 tokens; dispatch->review 646.9 min over 8 transitions; plan loop 17.2% of step time; session 01a2ab80 84.0% wall at zero children). Report measured numbers with the baseline deltas; keep unmeasured claims marked UNVERIFIED.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Script records the baseline and post-redesign metrics for at least three real tasks using riglog and session transcripts
- [ ] #2 Numbers report per-task step spans, child-active wall share, plan-review first-round pass rate, tokens/cost, and card read lines
- [ ] #3 Write-up states measured deltas and clearly marks anything not measured as UNVERIFIED
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Superseded by decision-20 on 2026-12-26: the owner replaced the renderer-based product with a plain-Markdown framework. Archived as obsolete, not completed.
<!-- SECTION:NOTES:END -->
