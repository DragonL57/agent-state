# Architecture of the rig

Use this document to see how the parts of the rig fit together. This document owns the five-job concept model. Each rule has one canonical home linked below.

The model comes from an owner-supplied course on agent architecture, mapped onto this rig's existing contract, run graph, hooks, and review layer. The runtime vocabulary and provenance of the hook layer come from PathGuided Modulator (`https://github.com/PathGuided/modulator`, Apache-2.0, commit `434cb8b`, read 2026-12-27); see [harness.md](harness.md) for its event contract and cited interventions. The published research behind each job is listed at the end.

## Five jobs, one loop

A model keeps nothing between calls. The harness builds the prompt, calls the model, and carries out what it asks for. All five jobs live in that harness.

| Job | Question | Canonical policy home | Live rig component | Enforcement |
| --- | --- | --- | --- | --- |
| 1. Planning | What should happen next? | [design.md](design.md), [workflow.md](workflow.md) → Plan | Short plan in the main session, `todo` task tracker | Plan checks, `plan-before-edit`, `plan-continuous`, `plan-turn-nudge`, `plan-finish-hold` |
| 2. Execution | How do we do it safely? | [security.md](security.md) | Tool tiers, `extensions/agent-rig/guard.ts`, `/rig-review-brief` | `bash-guard`, `block-root-traversal`, `backlog-guard`, `limit-command-time`, owner gates |
| 3. Reflection | Was it right? | [verification.md](verification.md), [roles.md](roles.md) | Plan's named check, whole-diff review, interface cone | `verify-after-edit`, `blocked-check-finish`, `diff-hygiene`, `green-checkpoint` |
| 4. Memory | What should I already know? | [context.md](context.md), [compaction.md](compaction.md) | Task notes, `backlog/decisions/`, `observations/`, `extensions/agent-rig/compact/` | Read-back, early compaction, fresh-agent briefs |
| 5. Control | Do we continue, retry, ask someone, or stop? | [workflow.md](workflow.md) → "Control the loop" | Six-node run graph, `extensions/agent-rig/control.ts`, `hooks.ts` | State transition guard, state-scoped tool permissions, stall detection, lease, append-only event log |

Control wraps the other four. Inside it is a smaller loop for one tool step (call, check format, retry a transient network failure). Around it is the team loop (read failed runs, fix a tool or a test, release the change). Solve every failure in the smallest loop that has enough information: a lost connection never reaches the model, a wrong assumption goes back to the plan, and a failure repeated across many runs belongs to the harness owner. See [workflow.md](workflow.md) → "Control the loop".

## Walk backwards when something fails

The five jobs depend on each other, so the place where a failure shows up is often not the place it started. Weak memory looks like a bad plan when a fact is missing. A bad plan looks like bad execution because the tool did exactly what it was told. When something fails, walk backwards until you find the first job that got it wrong, and fix that one.

## How the jobs couple

- **Planning sets intent.** A real step names a goal, its input, its tool, and a done condition. Ready steps in a dependency graph can run together. A plan is data, so code can validate it before anything runs. See [design.md](design.md) → "Plan as a graph".
- **Execution bounds side effects.** Sort tools into read-only, reversible, and irreversible tiers; move agent-facing actions down the scale where possible, and keep the eventual irreversible step behind an owner check. See [security.md](security.md) → "Classify the action".
- **Reflection checks truth with evidence.** Use the strongest check you can afford: run it, look it up, ask a fresh reviewer, then same-context self-review as the weakest rung. See [verification.md](verification.md) → "The reflection ladder".
- **Memory carries facts across length and runs.** Put goal and rules at the top of the context, repeat the current step at the bottom, compact the middle with a pointer to the full record, and give every cross-run note a source, date, and scope. See [context.md](context.md).
- **Control enforces the arrows.** The state machine in [workflow.md](workflow.md) is the whole policy on one screen. The model suggests a move; the table decides. A missing arrow works every time where a prompt instruction only works most of the time.

## Multi-agent fit

Every added agent brings its own five jobs. Add one only for a clean review context, parallel independent reads, or an agent that belongs to another owner. Keep a single writer inside one system. See [roles.md](roles.md) → "Give a delegate its own files" and [design.md](design.md) → "Pick the simplest flow shape".

## Portability and evidence boundary

Modulator's stack packs, opinion packs, `isolated_review`, `cancel_observation`, isolated interface-cone review sessions, executable-witness probes, and full event record and replay are **not ported**. The local `/rig-review-brief` builds a cone and `RIG_MODE=observe` logs opportunities, but neither starts a review session or replays events. Pi's runtime hooks are enforced at `tool_call`, `tool_result`, `turn_end`, and `agent_before_settle`; see `extensions/agent-rig/README.md` for exact host limits.

The owner-supplied course reports a two-agent simulation (28,500 vs 9,100 tokens) and cites benchmark results from third-party papers. Those numbers are second-hand in this repository and remain UNVERIFIED here. Live turn savings, quality parity, latency, and token cost for this rig remain UNVERIFIED until a controlled comparison is recorded in [heuristics.md](heuristics.md) → "Tuning record". This architecture is a coherent design, not a measured speedup.

## Sources

Peer-reviewed and preprint research behind the five jobs:

- Planning: Kim et al., "An LLM Compiler for Parallel Function Calling", ICML 2024 (`https://proceedings.mlr.press/v235/kim24y.html`); Kim et al., "ReWOO: Decoupling Reasoning from Observations", arXiv:2305.18323 (`https://arxiv.org/abs/2305.18323`); Yao et al., "ReAct: Synergizing Reasoning and Acting", arXiv:2210.03629 (`https://arxiv.org/abs/2210.03629`); Yao et al., "Tree of Thoughts", NeurIPS 2023 (`https://arxiv.org/abs/2305.10601`).
- Execution: Wang et al., "Executable Code Actions Elicit Better LLM Agents" (CodeAct), ICML 2024 (`https://proceedings.mlr.press/v235/wang24h.html`).
- Reflection: Huang et al., "Large Language Models Cannot Self-Correct Reasoning Yet", arXiv 2023 / ICLR 2024 (`https://arxiv.org/abs/2310.01798`); Madaan et al., "Self-Refine", arXiv:2303.17651 (`https://arxiv.org/abs/2303.17651`); Shinn et al., "Reflexion", NeurIPS 2023 (`https://arxiv.org/abs/2303.11366`).
- Memory: Liu et al., "Lost in the Middle", TACL 2024 (`https://arxiv.org/abs/2307.03172`); Packer et al., "MemGPT: Towards LLMs as Operating Systems", arXiv:2310.08560 (`https://arxiv.org/abs/2310.08560`); Wang et al., "Voyager", arXiv:2305.16291 (`https://arxiv.org/abs/2305.16291`); Park et al., "Generative Agents", UIST 2023 (`https://arxiv.org/abs/2304.03442`).
- Multi-agent: Cognition, "Multi-Agents: What's Actually Working", 2026-04-22, vendor blog post (`https://cognition.com/blog/multi-agents-working`); earlier post "Don't Build Multi-Agents", 2025-06-12 (`https://cognition.com/blog/dont-build-multi-agents`).
