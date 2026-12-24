---
id: TASK-67
title: >-
  Speed up plan review by scoping spec-reviewer reads and adding a plan-review
  card
status: To Do
assignee: []
created_date: '2026-12-24T08:47:00Z'
labels: []
dependencies: []
references:
  - >-
    observations/20261223T190817Z-plan-review-spends-minutes-on-unconditional-universal-playbo.md
priority: high
ordinal: 64000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Blocked automatic-upgrade cluster from open observation 20261223T190817Z-plan-review-spends-minutes-on-unconditional-universal-playbo.md (task TASK-65). Evidence: plan-only spec review round 1 took 704.1s, 43 tool uses, 255.2k tokens (9 of 12 turns) against 59.2s, 6 tool uses, 28.0k tokens for the narrow correction check; review-wide spec 306.6s, test 356.8s, docs 172.9s, taste 172.2s. pi/agents/spec-reviewer.md requires docs.md, product.md, security.md, and performance.md plus reviewing.md before a plan-only review, and the plan-review brief sends the whole task instead of a short card. Proposed change: make the plan-only path read reviewing.md and only the playbooks the plan routes, keep the full universal read for diff reviews that touch those concerns; add a short plan-readiness card template to workflow step 1 and a Check: line to the plan review brief. Larger edit than the automatic-upgrade gate allows: needs the owner's read and a normal plan/review cycle.
<!-- SECTION:DESCRIPTION:END -->
