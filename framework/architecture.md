# Architecture of the rig

Use this document to see how the parts of the rig fit together. Each rule has one canonical home linked below. This document owns only the cross-component concept model.

The concepts come from PathGuided Modulator (`https://github.com/PathGuided/modulator`, Apache-2.0, commit `434cb8b`, read 2026-12-27). We adapt its ideas about hooks, injections, context, and gates, not its rule packs or evaluation machinery.

## Why one model

A contract arrives once at turn 0. It cannot react to a failed edit or a blocked test command. Hooks can react, but they carry no task intent or owner approval. The contract chooses the destination. The runtime checks the ground under each step.

## Vocabulary

Modulator's four event points are `start`, `tool_call`, `tool_result`, and `finish`. Capability flags declare what the host can prove. Responses are `tell`, `change`, `refuse`, and `review`, with `refuse > change > review > tell` precedence. The Pi event mapping is in [harness.md](harness.md).

## Seven layers, one loop

![Seven layers of the rig](diagrams/rig-layers.svg)

| Layer | Question | Canonical home | Live rig component |
| --- | --- | --- | --- |
| 1. Contract | What holds in every session? | [writing.md](writing.md), [security.md](security.md) | `~/.pi/agent/AGENTS.md`, `agents/*.md`, `skills/*` |
| 2. Flow | What is the next node and stop? | [workflow.md](workflow.md), [design.md](design.md) | Main-session orchestrator; reviewer cards |
| 3. Context economy | What evidence enters the model? | [context.md](context.md), [compaction.md](compaction.md) | `extensions/agent-rig/compact/`, `extensions/agent-rig/web-search.ts`, hook output transforms |
| 4. Runtime reflexes | What reacts to a host event? | [harness.md](harness.md) | `extensions/agent-rig/hooks.ts` |
| 5. Independent judgment | Who checks the work? | [roles.md](roles.md), [verification.md](verification.md) | Whole-diff review briefs, held checks |
| 6. Trust | Who authorizes irreversible steps? | [security.md](security.md) | Owner gates, sensitive paths |
| 7. Measurement | How does a rule earn its place? | [heuristics.md](heuristics.md), [verification.md](verification.md) | Tuning records, `observations/` |

## How the layers couple

- **Contract sets intent.** Static text is cheap at turn 0 (judgment call). Give each rule one home and keep the start prefix stable ([design.md](design.md), [harness.md](harness.md)).
- **Flow names the exit check.** Task effort has no workload cap. Stop conditions, not budgets, end a task ([workflow.md](workflow.md)).
- **Reflexes remove local friction without a model call.** A missed edit, unknown path, truncated write, oversized output, or unbounded command gets an immediate note, rewrite, or timeout ([harness.md](harness.md)).
- **Context economy keeps evidence fresh.** Store large logs outside the checkout, trim to error lines, compact early, and hand off diffs and failures rather than prior reasoning ([context.md](context.md), [compaction.md](compaction.md)).
- **Gates bound retries, not work.** A finish hold opens while a check is unverified on the current revision. Gate refusals carry explicit ceilings; a blocked or substituted check is not a pass ([workflow.md](workflow.md), [harness.md](harness.md)).
- **Review widens the cone.** A reviewer sees the whole diff plus affected callers, wrappers, and signature headers ([roles.md](roles.md)); `/rig-review-brief` builds that bounded cone with zero model calls. Abstention and checkable findings come from [harness.md](harness.md).
- **Trust and measurement stay separate.** Owner gates protect irreversible actions ([security.md](security.md)). `RIG_MODE=observe` logs rule opportunities with zero injected bytes, and a paired comparison decides whether a rule becomes a default; unmeasured gains remain `UNVERIFIED` ([heuristics.md](heuristics.md), [verification.md](verification.md)).

## Concept map

| Concept | Fires at | Enforcer | Failure mode prevented |
| --- | --- | --- | --- |
| Stable contract + one-time start note | `before_agent_start` | `AGENTS.md`, `hooks.ts` | Repeated prefix injections; rule drift |
| Zero-token recovery | `tool_result` | `hooks.ts` | Wasted turns re-reading after a bad edit or path |
| Source-level context hygiene | `tool_call`, `tool_result` | `hooks.ts` | Hanging commands; giant logs flooding the window |
| Early compaction and clean handoff | Context threshold | `compact/`, `context.md` | Lost decisions and polluted repair threads |
| Current-revision check gate | `agent_before_settle` | `hooks.ts` | Finishing on unverified edits or a substituted check |
| Whole-diff review + interface cone | Review node | `agents/*.md`, `roles.md` | Missing untouched callers; manufactured findings |
| Owner gates + fail-closed activation | Irreversible action, load | `security.md`, `hooks.ts` | Unapproved host changes; silent capability downgrade |
| Measurement loop | After a change | `heuristics.md`, `verification.md` | Defaulting an unmeasured rule |

The order is the logic:

1. Contract sets intent.
2. Flow names the exit check.
3. Context economy keeps evidence fresh.
4. Reflexes remove local friction without a model call.
5. Gates hold the finish until a check runs on the current revision.
6. Reviewers judge the whole diff plus affected callers, wrappers, and signature headers.
7. The owner authorizes irreversible steps, and measurement decides which rules stay.

[harness-engineering.md](harness-engineering.md) maps these seven layers onto the five harness subsystems (Instructions, State, Verification, Scope, Lifecycle) and names the enforcement ladder when an agent drifts from the workflow: zero-token hook recovery, held finish gates, then measured rule changes.

## Portability and evidence boundary

Modulator's stack packs, opinion packs, `isolated_review`, `cancel_observation`, isolated interface-cone review sessions, executable-witness probes, and full event record and replay are **not ported**. The local `/rig-review-brief` builds a cone and `observe` logs opportunities, but neither starts a review session or replays events. See `extensions/agent-rig/README.md` and `extensions/agent-rig/hooks.ts` for the exact ported rules and live install. Modulator's own static-instruction screen found no consistent workhorse gain from more wording, and its timing hypothesis is still open. This architecture is a coherent design, not a measured speedup. Live turn savings, quality parity, and latency remain `UNVERIFIED`.

## Sources

- PathGuided, `modulator` (Apache-2.0), `https://github.com/PathGuided/modulator`, commit `434cb8b`, read 2026-12-27. See the source list in [harness.md](harness.md) for the cited interventions and trial records.
