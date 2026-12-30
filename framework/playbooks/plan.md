# Plan playbook

Use at the Plan node on every task.

## Load domain rules first

1. Identify every area the task touches.
2. Open the owning playbooks from [README.md](README.md) for backend, database, API, or scaling. Name the loaded playbooks in the plan.
3. For security or UI areas, follow [security.md](../security.md) and [roles.md](../roles.md) → "UI/UX reviewer". No domain playbook owns those areas.
4. Resolve any unknown a repository read or command can settle before drafting. See [context.md](../context.md) → "Sweep for information".

## Parallel plan review

When [workflow.md](../workflow.md) → Plan triggers a plan review (trust boundary, public contract change, or owner request only), launch the triggered read-only lenses in one message with the same short plan and the affected files: spec reviewer on every triggered review, security reviewer on a trust boundary, docs reviewer on a public contract change or a documented rule, contract, or procedure change. This is one plan-review round inside the Plan node, not a new control state and not the whole-diff Review round in [workflow.md](../workflow.md) → Review. Lenses return findings only; the orchestrator stays the sole plan author, judges every finding in one pass, and no plan-critic role is restored ([decision-21](../../backlog/decisions/decision-21 - Run-the-rig-lean-one-writer-one-review-no-workload-caps.md), [decision-24](../../backlog/decisions/decision-24 - Try-narrow-conditional-fan-out-with-the-current-model.md)).

## Draft and check the plan

1. Follow the flow map and decision table in [design.md](../design.md) → "Model the flow first" and "Write decisions as rows".
2. Name every file the change touches, the check that proves the task done before the first edit, the defaults, and the stop conditions. Give every step a goal, its input, its tool, and a done condition, mapped onto the Input/Output/Check/Failure branch fields in [design.md](../design.md) → "Plan as a graph"; order steps as a dependency graph and validate before execution that every tool exists, no step waits on a later one, and every step has a done condition. See [workflow.md](../workflow.md) → Plan.
3. When the work splits into disjoint files with separate checks, name each delegate's owned files and check. See [roles.md](../roles.md) → "Give a delegate its own files".
4. Run the design review checklist in [design.md](../design.md) → "Design review checklist" before the first edit. Use the plan review routing in [workflow.md](../workflow.md) → Plan.

## Failure branch

Return to Resume when the task record contradicts the repository. See [workflow.md](../workflow.md) → Resume.
