# Playbook router

Load playbooks progressively by trigger. Do not read this directory as a whole. This router owns the trigger table and loading rules; [framework/README.md](../README.md), [workflow.md](../workflow.md), [roles.md](../roles.md), and [heuristics.md](../heuristics.md) link here.

| Moment | Condition | Owning playbook | Check |
| --- | --- | --- | --- |
| At Plan, before drafting | 2 or more distinct areas need investigation, such as code plus current public sources, or frontend plus backend | [research.md](research.md) | One consolidated settled-facts brief |
| At Plan, before drafting | Task touches backend services, workers, queues, or server-side code | [backend.md](backend.md) | Named boundaries and failure paths in the plan |
| At Plan, before drafting | Task touches schema, migrations, queries, transactions, or storage | [database.md](database.md) | Named migration, index, or query check in the plan |
| At Plan, before drafting | Task defines or changes an HTTP or RPC surface | [api-design.md](api-design.md) | Named contract, error, and compatibility check in the plan |
| At Plan, before drafting | Task names capacity, load, latency, availability, or growth | [scaling.md](scaling.md) | Named baseline, limit, and load check in the plan |
| At Plan | Any task ready for a plan | [plan.md](plan.md) | Plan passes the design review checklist in [design.md](../design.md) |
| At Review | Any diff ready for review | [review.md](review.md) | Every finding has a recorded decision |

## Loading rules

- At Plan, load one domain playbook per touched area, and only when its trigger fires. Name the loaded playbooks in the plan.
- At Review, apply the reviewer playbook bound in [review.md](review.md) and [heuristics.md](../heuristics.md).
- When a playbook opens on the wrong task or the right playbook stays closed, revise the router following [writing.md](../writing.md) → "Describe and route skills".
- Progressive disclosure, skills hosting, and the four context operations live in [harness-engineering.md](../harness-engineering.md).

## Fan-out bounds

| Parallel moment | Owning home |
| --- | --- |
| Research lanes | [research.md](research.md) → "Decide whether to fan out" |
| Plan review lenses | [plan.md](plan.md) → "Parallel plan review" (trigger in [workflow.md](../workflow.md) → Plan) |
| Implementers on disjoint files | [roles.md](../roles.md) → "Give a delegate its own files" |
| Reviewers on the whole diff | [workflow.md](../workflow.md) → Review and [review.md](review.md) → "Choose reviewers by trigger" |
| Independent checks | [workflow.md](../workflow.md) → Verify |

Wall-clock filter: [workflow.md](../workflow.md) → "Keep the default lean"; narrowness starting points: [heuristics.md](../heuristics.md) → "Workflow effort"; authority and evidence limits: [decision-21](../../backlog/decisions/decision-21 - Run-the-rig-lean-one-writer-one-review-no-workload-caps.md) and [decision-24](../../backlog/decisions/decision-24 - Try-narrow-conditional-fan-out-with-the-current-model.md).
- Role-restoration ban and approval boundaries remain in force: [decision-21](../../backlog/decisions/decision-21 - Run-the-rig-lean-one-writer-one-review-no-workload-caps.md), [decision-24](../../backlog/decisions/decision-24 - Try-narrow-conditional-fan-out-with-the-current-model.md), and [design.md](../design.md) → "Design review checklist".

## Authoring stability

Judgment call: concise, trigger-scoped rules beat a large rule corpus. [writing.md](../writing.md) owns the wording rules; these are the external principles behind them:

- Anthropic, "Skill authoring best practices" (Claude Platform Docs, https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices): concise is key because the context window is a public good; only metadata loads at startup; write descriptions that state what the skill does and when it applies; test with real usage.
- Anthropic, "Building effective agents" (2024-12-19, https://www.anthropic.com/research/building-effective-agents): use the simplest workflow that clears the task; routing and parallelization only when the input or subtasks require them.
- Cognition, "Don't Build Multi-Agents" (Walden Yan, 2025-06-12, https://cognition.com/blog/dont-build-multi-agents): share context, and note that actions carry implicit decisions. "Multi-Agents: What's Actually Working" (2026-04-22, https://cognition.com/blog/multi-agents-working) narrows the useful case to independent scopes.
- Modulator's static-instruction screen found no consistent workhorse gain from more wording; see [harness.md](../harness.md) and [heuristics.md](../heuristics.md) → "Evidence limits". Grow playbook text only with a measured reason.

## Evidence boundary

The narrow fan-out follows the model switch in [decision-24](../../backlog/decisions/decision-24 - Try-narrow-conditional-fan-out-with-the-current-model.md). Live speed and token savings remain `UNVERIFIED`; see [heuristics.md](../heuristics.md) → "Evidence limits" for the measurement rule.
