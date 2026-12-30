# Framework map

This directory is the canonical framework book. Root [AGENTS.md](../AGENTS.md) owns maintenance of the repository. This map owns the concepts and the topic homes.

## Concepts

- Contract: rules that apply to every session in a project.
- Guide: a focused procedure read when its trigger matches the current step.
- Role charter: the scope, inputs, outputs, and limits of one actor.
- Artifact: a plan, file, decision, task note, review, or other durable output.
- Gate: a command or read-back whose result chooses the next edge.
- Heuristic: an experience-based starting point that a reader can tune and record.
- Observation: a correction, failed check, or repeated workflow worth learning from.
- Five jobs: planning, execution, reflection, memory, and control — how contract, flow, context economy, runtime reflexes, review, trust, and measurement couple into one loop.
- Archetype: a system shape named by which of the five jobs carries the weight (single loop, planner-executor, writer-critic, supervisor, event-driven).

Use [replication.md](replication.md) to record host support and portability.

## Choose a reading path

| Job | Read first | Then |
| --- | --- | --- |
| Design a subagent system | [design.md](design.md) | [workflow.md](workflow.md), [roles.md](roles.md) |
| Run a task | [workflow.md](workflow.md) | [roles.md](roles.md), [verification.md](verification.md) |
| Replicate the framework | [replication.md](replication.md) | [security.md](security.md), [verification.md](verification.md) |
| Design with domain playbooks | [playbooks/README.md](playbooks/README.md) | [research.md](playbooks/research.md), [plan.md](playbooks/plan.md), [review.md](playbooks/review.md) |
| Reduce context cost | [context.md](context.md) | [compaction.md](compaction.md), [heuristics.md](heuristics.md) |
| Edit an instruction | [writing.md](writing.md) | The document that owns the rule |
| Tune a number | [heuristics.md](heuristics.md) | The guide that uses the number |
| Change a trust boundary | [security.md](security.md) | Root [AGENTS.md](../AGENTS.md) |
| Build the runtime hook layer | [harness.md](harness.md) | [architecture.md](architecture.md), [replication.md](replication.md), [workflow.md](workflow.md) |
| Engineer the harness | [harness-engineering.md](harness-engineering.md) | [architecture.md](architecture.md), [harness.md](harness.md), [roles.md](roles.md) |
| Understand the five jobs and how the rig fits together | [architecture.md](architecture.md) | [harness.md](harness.md), [context.md](context.md), [roles.md](roles.md) |
| Take an agent system to production or build one from scratch | [harness-engineering.md](harness-engineering.md) → "Production deployment" and "Build order" | [architecture.md](architecture.md) → "Architecture archetypes", [verification.md](verification.md) → "Evaluate the five jobs" |

## Topic ownership

| Topic | Canonical home |
| --- | --- |
| System shape and decision routing | [design.md](design.md) |
| Five-job concept architecture, archetypes, and second-hand course results (UNVERIFIED) | [architecture.md](architecture.md) |
| Run graph and stop conditions | [workflow.md](workflow.md) |
| Actor charters and handoff briefs | [roles.md](roles.md) |
| Context spending and durable state | [context.md](context.md) |
| Early compaction and fallback | [compaction.md](compaction.md) |
| Numerical starting points and tuning | [heuristics.md](heuristics.md) |
| Instruction wording and document modes | [writing.md](writing.md) |
| Host mapping, install, upgrade, and rollback | [replication.md](replication.md) |
| Evidence and clean-room exercises | [verification.md](verification.md) |
| Secrets, sensitive actions, and guards | [security.md](security.md) |
| Runtime hooks, host capabilities, and finish gates | [harness.md](harness.md) |
| Harness subsystem fit, drift enforcement, production deployment, and build order | [harness-engineering.md](harness-engineering.md) |
| Repository maintenance | Root [AGENTS.md](../AGENTS.md) |
| Trigger-loaded playbooks | [playbooks/README.md](playbooks/README.md) |
| Backlog task authority and commit codes | [workflow.md](workflow.md) → "Backlog owns the work" |
| Orientation | Root [README.md](../README.md) |

Root [AGENTS.md](../AGENTS.md) owns this repository's maintenance and owner gates. [security.md](security.md) owns guard policy. [harness.md](harness.md) owns the runtime hook layer. [workflow.md](workflow.md) owns run-flow stops. [verification.md](verification.md) owns evidence checks. [replication.md](replication.md) owns the host-lifecycle steps that apply those policies. Use [writing.md](writing.md) to edit or move a rule.

## Backlog ownership

[workflow.md](workflow.md) → "Backlog owns the work" is the single home for task files, commit codes, and hand off records in repositories with `backlog/config.yml`.
