---
id: decision-24
title: 'Try narrow conditional fan-out with the current model'
date: '2026-12-28'
status: accepted
---

## Context

The fan-out tried in decision-17 and decision-18 and removed in decision-21 ran on DeepSeek models. The owner reports that those models reasoned at length, burned tokens, and took too long to finish a task. The 2026-12-25 ledger in decision-18 recorded 100 marks, 197 child sessions, and 290,943,000 tokens in 14 days, with 62.3% of step time in dispatch to review, 17.2% in the plan loop, and 84% of parent wall time at zero active children. The owner has since switched the active model away from DeepSeek and asked for a middle ground: retry bounded fan-out, keep the stable workflow, write a plan, complete the review gate, and minimize the number of agents.

## Decision

- Add `framework/playbooks/` as the canonical home for trigger-loaded domain and workflow playbooks, with the trigger table in `framework/playbooks/README.md` and pointers from `framework/README.md`, `framework/workflow.md`, `framework/roles.md`, and `framework/heuristics.md`.
- Keep the lean six-node flow from decision-21. Do not restore the scout, planner, plan-critic, or review-coordinator roles, fixed task caps, or an approval gate on a reversible step.
- Fan out conditionally and narrowly: 2 to 3 read-only research lanes in one message only for multi-area work, with single-area work swept directly in the main session. Launch parallel implementers only when the work splits into disjoint files with separate checks. The orchestrator stays the single plan author and finding judge.
- Require the orchestrator to load the routed domain playbooks for the areas a task touches before drafting the plan (backend, database, API design, scaling), and require each reviewer to read its role card plus at most one routed domain playbook to avoid the read ramp recorded in decision-18.
- Add backend, database fundamentals and design, API design, and scaling playbooks with checkable rules, named checks, and cited canonical sources.
- Treat the live speed and token result as `UNVERIFIED` until one real multi-area task is measured on the current model against a baseline and recorded in `framework/heuristics.md` → Tuning record.

## Consequences

- Canonical framework documents change. This decision also landed two owner-requested host edits: the fit-check pointer in `/home/thelong/.pi/agent/AGENTS.md` and the new `/home/thelong/.pi/agent/agents/harness-designer.md`. Those writes happened without a prior backup or an install record, which `framework/replication.md` → "5. Install manually" requires; before the next host write, back up the current `~/.pi/agent/` targets to an owner-named directory outside the harness home and record both files. Full activation of `framework/playbooks/` as host skills still needs the mapping, exact target files, backup path, and owner approval required by `framework/replication.md` → "4. Present the plan" and `framework/security.md` → "Stop at sensitive boundaries".
- Decision-21 stays in force for everything except this conditional narrow fan-out. If tokens or wall time exceed the recorded baseline on a comparable task, revert the fan-out rows in `framework/heuristics.md` and `framework/playbooks/research.md` and keep the domain playbooks.

## Alternatives

- **Restore the previous 18 playbooks, saved workflows, and swarm roles.** Rejected: the DeepSeek-era token burn, read ramp, and per-unit bookkeeping that decision-21 removed.
- **Keep zero fan-out permanently.** Rejected: the owner asked to retry a bounded version under the new model.
- **Mandate owner approval of every plan.** Rejected: it conflicts with [framework/design.md](../../framework/design.md) checklist item "No approval gate sits on a reversible step" and [workflow.md](../../framework/workflow.md) → Plan.
- **Make every reviewer read several domain playbooks.** Rejected: it recreates the ~700-line child read ramp measured in decision-18.
