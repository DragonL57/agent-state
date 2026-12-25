---
id: decision-16
title: Scope plan review reads and add a plan-readiness card
date: '2026-12-25T06:50:00Z'
status: accepted
---
## Context

Open observation `20261223T190817Z` recorded that a spec review of a plan on TASK-65 round 1 took 704.1s across 43 tool uses and 255.2k tokens, while the narrow correction check on the same plan took 59.2s across 6 tool uses and 28.0k tokens. `pi/agents/spec-reviewer.md` required four universal playbooks (`docs.md`, `product.md`, `security.md`, `performance.md`) plus `reviewing.md` before every review, including a plan review, and the plan-review brief carried the whole task rather than a short card. TASK-67 scopes the plan-review read path and adds a bounded plan-readiness card and a `Check:` line to the plan-review brief.

## Decision

- `pi/agents/spec-reviewer.md` reads `reviewing.md` before every review. A diff review reads `docs.md`, `product.md`, `security.md`, and `performance.md`; a plan review reads only the playbooks the plan routes and no other playbooks and judges the supplied plan-readiness card against S1, S2, S4, and the routed checks S6, S7, and S8 with no diff to trace. The checks preamble and closing line cover a diff or a plan.
- `.rig/playbooks/workflow.md` step 1 defines a fenced plan-readiness card template of at most 12 lines, one field per line: goal, scope, requirements, files, units and waits, routed playbooks, defaults, out of scope, risks, and checks.
- `.rig/playbooks/workflow.md` step 2, `.rig/playbooks/review.md` step 2, and the Brief template put the plan's plan-readiness card and a `Check:` line in a plan-review brief: the line names the `check-plan` gate result, or `gate skipped: no backlog/` when the repository has no `backlog/`. The brief does not paste the whole task.
- Live timing is not claimed: the plan's performance sketch records the TASK-65 baseline and the read-surface change, and the speed claim stays unverified. The observation is resolved against the rule and its pins, not against a measured speedup.

## Alternatives

- **Keep the four universal playbook reads on a plan review.** Rejected: the review read four playbooks no plan routed, and the observation measured 704.1s and 255.2k tokens for a plan review against 59.2s and 28.0k tokens for a narrow correction check.
- **Keep the whole task as the plan-review brief.** Rejected: a bounded card with the gate evidence gives the reviewer the same claims in at most 12 lines.
- **Run a matched before-and-after timing pair inside TASK-67.** Rejected for this task: it costs two extra plan reviews and a throwaway rendered agent file; the plan records the option and the owner can ask for it. The claim stays unverified instead of resting on a changed-workload comparison.
- **Add a new reviewer role for plans.** Rejected: the existing `spec-reviewer` owns the specification checks; only its read set and input change.

## Consequences

- `pi/agents/spec-reviewer.md`, `.rig/playbooks/workflow.md`, `.rig/playbooks/review.md`, `tests/rig-graph.test.mjs`, `tests/rig-product-rules.test.mjs`, `tests/rig-security-rules.test.mjs`, and `tests/rig-performance-rules.test.mjs` carry the new rule and its pins; `CHANGELOG.md` carries the `TASK-67` entry.
- `tools/riglog.py`, `pi/AGENTS.md`, reviewer roles, turn budgets, and the run graph are unchanged.
- Live speedup remains unverified until a plan review runs with the new read set.
