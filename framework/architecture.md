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

- **Planning sets intent.** A real step names a goal, its input, its tool, and a done condition. Ready steps in a dependency graph can run together; [workflow.md](workflow.md) → "Keep the default lean" owns the wall-clock filter on launching parallel lanes. A plan is data, so code can validate it before anything runs. See [design.md](design.md) → "Plan as a graph".
- **Execution bounds side effects.** Sort tools into read-only, reversible, and irreversible tiers; move agent-facing actions down the scale where possible, and keep the eventual irreversible step behind an owner check. See [security.md](security.md) → "Classify the action".
- **Reflection checks truth with evidence.** Use the strongest check you can afford: run it, look it up, ask a fresh reviewer, then same-context self-review as the weakest rung. See [verification.md](verification.md) → "The reflection ladder".
- **Memory carries facts across length and runs.** Put goal and rules at the top of the context, repeat the current step at the bottom, compact the middle with a pointer to the full record, and give every cross-run note a source, date, and scope. See [context.md](context.md).
- **Control enforces the arrows.** The state machine in [workflow.md](workflow.md) is the whole policy on one screen. The model suggests a move; the table decides. A missing arrow works every time where a prompt instruction only works most of the time.

## Multi-agent fit

Every added agent brings its own five jobs. Add one only for a clean review context, parallel independent reads, or an agent that belongs to another owner. Keep a single writer inside one system. See [roles.md](roles.md) → "Give a delegate its own files" and [design.md](design.md) → "Pick the simplest flow shape".

Across owners, A2A connects agents sideways through capability cards and task handoffs, while MCP connects an agent down to its tools. Treat what comes back from another agent as external input; [security.md](security.md) → "Protect secrets and private state" owns that rule.

## Architecture archetypes

Name the archetype by which of the five jobs carries the weight, then check that it fits the job. Selection rules and the rig's six-node flow live in [design.md](design.md) → "Pick the simplest flow shape" and [workflow.md](workflow.md) → "Control the loop"; this section names the course taxonomy only.

| Archetype | Job carrying the weight | Fits | Breaks when |
| --- | --- | --- | --- |
| Single loop | Control | A first version that is cheap to build and easy to debug | The job gets long enough to lose its goal |
| Planner and executor | Planning | Long jobs with clear, separable pieces | The first plan is wrong and nobody checks it |
| Writer and critic | Reflection | Work whose quality can be judged: code, reports, translations | The critic has no outside evidence and two models agree politely |
| Supervisor | Planning plus parallel execution | Research with many independent reads | Helpers need to know about each other's work, or cost grows unchecked |
| Event driven | Control | Work that arrives on its own: a ticket, a failed build, a changed price | One agent's result wakes another in a cycle; attach an event counter as a stop signal, not a workload cap |

The course's migration example is a planner and executor with a critic at the end, and event driven when started from a ticket. Real systems mix archetypes; the diagnostic question is always which job carries the weight and whether that job is the one this task needs. For the sequence in which to build these parts, see [harness-engineering.md](harness-engineering.md) → "Build order".

## Course methods and second-hand results

This is the sole canonical home for numerical results quoted from the owner-supplied course and the papers it cites. Every figure below is **second-hand and UNVERIFIED in this rig**; they are design context, not owner-experience starting points (those live in [heuristics.md](heuristics.md)) and not measured gains. Sources are listed in [Sources](#sources).

| Job | Method or finding | Second-hand result (UNVERIFIED) |
| --- | --- | --- |
| Planning | Two-agent simulation: sequential reads versus one planned parallel read with the same scripted model | 5 s / 28,500 tokens versus 1.4 s / 9,100 tokens |
| Planning | LLMCompiler: tool calls planned as a dependency graph | Up to 3.7× faster and 6.7× cheaper on its own benchmarks |
| Planning | ReWOO: plan with placeholders filled as results arrive | About one fifth of the tokens on a question-answering test |
| Planning | ReAct: think, act, look, think again | Adapts to newest evidence; short sighted, with no check on where steps lead |
| Planning | Tree of Thoughts: propose, score, backtrack | Game of 24 with GPT-4: 4% to 74%; only valid where attempts are free and easy to score |
| Execution | CodeAct: short code actions instead of structured tool calls | Up to 20% higher success across 17 models |
| Reflection | Huang et al., "Large Language Models Cannot Self-Correct Reasoning Yet" | Self-review with no outside evidence struggled, and sometimes made the second answer worse |
| Reflection | Madaan et al., "Self-Refine" | About 20% average improvement across seven tasks |
| Reflection | Shinn et al., "Reflexion" | GPT-4 80% to 91% on a coding benchmark with written failure lessons |
| Reflection | Cognition fresh-context review of its own coding agent's work | About two bugs per pull request (vendor report) |
| Memory | Liu et al., "Lost in the Middle" | Information at the beginning and end of an input is used better than information in the middle |
| Memory | Packer et al., "MemGPT"; Wang et al., "Voyager"; Park et al., "Generative Agents" | Prompt as fast memory with disk paging; saved reusable skills; relevance, recency, and importance scoring |
| Production | Gateway between agents and systems | Illustrative 50 × 30 connections reduced to 80; rules enforced outside agent code |
| Multi-agent | Cognition single-writer conclusion | Extra agents help with clean contexts and parallel reads; concurrent writers cause trouble |

Modulator's stack packs, opinion packs, `isolated_review`, `cancel_observation`, isolated interface-cone review sessions, executable-witness probes, and full event record and replay are **not ported**. The local `/rig-review-brief` builds a cone and `RIG_MODE=observe` logs opportunities, but neither starts a review session or replays events. Pi's runtime hooks are enforced at `tool_call`, `tool_result`, `turn_end`, and `agent_before_settle`; see `extensions/agent-rig/README.md` for exact host limits.

The owner-supplied course reports a simulation and third-party benchmark results; those figures are second-hand in this repository and remain UNVERIFIED here — see "Course methods and second-hand results" for the sole table. Live turn savings, quality parity, latency, and token cost for this rig remain UNVERIFIED until a controlled comparison is recorded in [heuristics.md](heuristics.md) → "Tuning record". This architecture is a coherent design, not a measured speedup.

## Sources

Peer-reviewed and preprint research behind the five jobs:

- Planning: Kim et al., "An LLM Compiler for Parallel Function Calling", ICML 2024 (`https://proceedings.mlr.press/v235/kim24y.html`); Kim et al., "ReWOO: Decoupling Reasoning from Observations", arXiv:2305.18323 (`https://arxiv.org/abs/2305.18323`); Yao et al., "ReAct: Synergizing Reasoning and Acting", arXiv:2210.03629 (`https://arxiv.org/abs/2210.03629`); Yao et al., "Tree of Thoughts", NeurIPS 2023 (`https://arxiv.org/abs/2305.10601`).
- Execution: Wang et al., "Executable Code Actions Elicit Better LLM Agents" (CodeAct), ICML 2024 (`https://proceedings.mlr.press/v235/wang24h.html`).
- Reflection: Huang et al., "Large Language Models Cannot Self-Correct Reasoning Yet", arXiv 2023 / ICLR 2024 (`https://arxiv.org/abs/2310.01798`); Madaan et al., "Self-Refine", arXiv:2303.17651 (`https://arxiv.org/abs/2303.17651`); Shinn et al., "Reflexion", NeurIPS 2023 (`https://arxiv.org/abs/2303.11366`).
- Memory: Liu et al., "Lost in the Middle", TACL 2024 (`https://arxiv.org/abs/2307.03172`); Packer et al., "MemGPT: Towards LLMs as Operating Systems", arXiv:2310.08560 (`https://arxiv.org/abs/2310.08560`); Wang et al., "Voyager", arXiv:2305.16291 (`https://arxiv.org/abs/2305.16291`); Park et al., "Generative Agents", UIST 2023 (`https://arxiv.org/abs/2304.03442`).
- Multi-agent: Cognition, "Multi-Agents: What's Actually Working", 2026-04-22, vendor blog post (`https://cognition.com/blog/multi-agents-working`); earlier post "Don't Build Multi-Agents", 2025-06-12 (`https://cognition.com/blog/dont-build-multi-agents`).
