+++
title = "Plan review spends minutes on unconditional universal playbook reads and full task context"
date = 2026-12-23
targets = ["agent:spec-reviewer", "playbook:workflow"]
kind = "gap"
status = "done"
task = "TASK-65"
resolution = "TASK-67 (d29d4df): spec-reviewer reads reviewing.md and, on a plan review, only the playbooks the plan routes plus a bounded 12-line plan-readiness card; workflow step 1 and review.md brief carry the card and a Check line with the check-plan gate result; decision-16 records the choice; live timing claim stays UNVERIFIED. The over-400-line single-unit split path stays open as observation 20261224T084730Z. (commit d29d4df)"
resolved = 2026-12-25
+++

## What happened

A plan-only spec review on the first round of TASK-65 took 704.1s across 43 tool uses and 255.2k tokens (9 of 12 turns), while the narrow correction check on the same plan took 59.2s across 6 tool uses and 28.0k tokens (2 of 8 turns). Review-wide timing shows the same startup cost: spec review 306.6s, test review 356.8s, docs review 172.9s, and taste review 172.2s, with no model substitutions. The review agent definition requires reading four universal playbooks (`docs.md`, `product.md`, `security.md`, `performance.md`) plus `reviewing.md` before a plan-only review begins, even when the plan routes few or none of those concerns, and the plan review brief sends the whole task rather than a short review card.

External practice points the same way: Google's code-review guidance optimizes review latency for team velocity; SmartBear/Cisco's review study finds most reviews are under 200 lines and best defect detection occurs below 500 LOC/hour; the Lucent 5ESS inspection study finds reviewer and unit variation dominate structure and that better techniques, not more process structure, raise detection; a one-page RFC template forces clarity with a hard length cap and fixed sections (Problem, Proposal, Impact, Alternatives, Decision).

## The generalizable rule

A review role should read only the playbooks routed by the change plus the review contract, and should receive a bounded review card (scope, behavior claims, gate evidence, known limits, out-of-scope list) instead of reconstructing them from a long task. A plan review should be capped in size and read budget, and extra reviewers should widen concern coverage rather than shorten one reviewer's queue.

## Proposed change

Edit the `spec-reviewer` agent definition so its plan-only path reads `reviewing.md` and only the routed playbooks, with a plan-review card listed as its input; keep the full universal read for diff reviews that touch those concerns. Add a plan-readiness card template with a short line cap to the workflow's plan step, and add a `Check:` line to the plan review brief. Keep fan-out reviewers assigned by disjoint concern or file batch, not copies of the same check.

## Evidence

- User request: plan review is too slow; make it faster for throughput and research a plan-writing concept for fast review.
- TASK-65 ledger timings: plan review round 1 = 704.1s, 43 tool uses, 255.2k tokens; correction check = 59.2s, 6 tool uses, 28.0k tokens; review round total 1157.0s across five batches; correction check 99.2s.
- `pi/agents/spec-reviewer.md` lists universal reads `docs.md`, `product.md`, `security.md`, `performance.md`, and `reviewing.md`.
- Google Engineering Practices, "Speed of Code Reviews": https://google.github.io/eng-practices/review/reviewer/speed.html
- SmartBear/Cisco peer code review case study: 2500 reviews, 3.2M LOC, 50 developers; most reviews under 200 lines, best detection below 500 LOC/hour.
- Lucent 5ESS inspection study, "Understanding the Sources of Variation in Software Inspections" (ACM).
- Petri Lahdelma, one-page RFC template: Problem with evidence, Proposal with API snippet, Impact, Alternatives considered, Decision, optional Open questions; 400-word and 45-line cap.
