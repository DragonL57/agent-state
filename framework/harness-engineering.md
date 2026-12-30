# Harness engineering

Use when designing, auditing, or changing this rig or another agentic system. It joins the five subsystems of walkinglabs Learn Harness Engineering with the run graph in [workflow.md](workflow.md), the runtime gate layer in [harness.md](harness.md), and the concept model in [architecture.md](architecture.md).

## Couple every component to the flow

Name four things before a rule or component lands:

1. Subsystem: Instructions, State, Verification, Scope, or Lifecycle.
2. Workflow node: Resume, Plan, Build, Review, Verify, or Hand off.
3. Artifact: the file or record it reads and writes.
4. Enforcement: the hook, gate, or check that acts when the rule is broken.

Delete a rule that cannot name all four. Link to its canonical home instead of copying it. [writing.md](writing.md) owns the one-home rule; [heuristics.md](heuristics.md) → "Tuning record" records observed changes.

## Five subsystems in this rig

| Subsystem | Canonical home | Live artifact | Enforcement |
| --- | --- | --- | --- |
| Instructions | [writing.md](writing.md), [playbooks/README.md](playbooks/README.md) | `~/.pi/agent/AGENTS.md`, `framework/*.md`, `framework/playbooks/`, `~/.pi/agent/agents/*.md`, `~/.pi/agent/skills/*/SKILL.md` | Link and section-reference checks, independent docs review |
| State | [context.md](context.md), [compaction.md](compaction.md) | Task notes, `HARNESS.md`, `observations/`, `backlog/decisions/`, `~/.local/state/rig` | Read-back and [verification.md](verification.md) → "Record the evidence" |
| Verification | [verification.md](verification.md), [workflow.md](workflow.md) → Verify | Plan's named check, `/rig-review-brief`, whole-diff review | `agent_before_settle` rules `verify-after-edit`, `blocked-check-finish`, `diff-hygiene`, `plan-finish-hold`; `tool_result` `green-checkpoint` |
| Scope | [roles.md](roles.md), [security.md](security.md) | Owned files per delegate, stop conditions, owner gates | `bash-guard`, `block-root-traversal`, owner approval on sensitive actions |
| Lifecycle | [workflow.md](workflow.md), [harness.md](harness.md) | Six nodes, `bg_run`, `/rig-compact`, `/rig-status` | Node checks, failure branches, terminal task notification, `RIG_MODE` fail-closed activation |

The five jobs in [architecture.md](architecture.md) cut across these subsystems: planning spans Instructions and Lifecycle, execution Scope, reflection Verification, memory State, and control Lifecycle and Verification.
Keep the root contract short: routing and invariants, not a manual. Put project facts in project docs, not in skills. Make verification commands explicit and runnable. See [verification.md](verification.md) → "Record the evidence" for the evidence requirement.

## Manage context with four operations

- **SELECT**: load context just-in-time by trigger. See [playbooks/README.md](playbooks/README.md) and [context.md](context.md) → "Load progressively".
- **WRITE**: persist settled facts in Markdown, not chat history. See [context.md](context.md) → "Externalize state in Markdown".
- **COMPRESS**: compact early at the calibrated threshold, with native fallback. See [compaction.md](compaction.md) and `extensions/agent-rig/compact/`.
- **ISOLATE**: hand fresh agents a short brief with settled facts, rejected approaches, and evidence, not transcripts. See [design.md](design.md) → "Hand off state, not transcripts" and [roles.md](roles.md) → "Fresh-agent brief template".

Memoize expensive context builders and invalidate at each mutation point. `agent-rig` has no memoized context builder today; add explicit invalidation if one is introduced.

## Host skills

- Progressive disclosure has three tiers: YAML frontmatter `name` and `description` load at startup, `SKILL.md` loads on match, and `references/`, `templates/`, and `evals/` load on demand. Front-load distinctive trigger language in `description` ([writing.md](writing.md) → "Describe and route skills").
- Put reusable workflows, domain decision procedures, checklists, and stable helper scripts in skills. Keep project facts, secrets, large always-read manuals, and hidden destructive commands out of them.
- Canonical rule text stays in [framework/](README.md). `agentic-system-design`, `instruction-craft`, and `humanizer` are thin pointers; `instruction-craft/references/skills.md` carries on-demand skill-authoring detail, with canonical rules taking precedence.
- Validate a skill: valid frontmatter, every referenced bundled file exists, safe templates, tested installation, and no private local paths in a portable copy. This owner's tracked skills and role cards use absolute canonical paths under `/home/thelong/coding/agent-state` as an accepted exception. On Pi, `/skill:name` force-loads and `/reload` refreshes.

## Host surface inventory

Pi discovers role cards in `~/.pi/agent/agents/` and skills in `~/.pi/agent/skills/` by frontmatter. Every component below maps to a subsystem, a workflow node (`All nodes` for response-wide rules), and one canonical home or named external authority. Thin pointer skills carry no rules of their own; the remaining skills name an external authority or runtime in the table below.
Canonical files live in this repository's `skills/` and `agents/`; [host-manifest.json](../host-manifest.json) and `tools/sync-host.mjs` (`--check` or `--apply --backup <dir>`) maintain the `~/.pi/agent/` copies.

| Role card | Subsystem | Node | Charter |
| --- | --- | --- | --- |
| `harness-designer` | Instructions, Lifecycle | Plan, Build, Review | [roles.md](roles.md) → "Harness designer" |
| `implementer` | Scope, Verification | Build | [roles.md](roles.md) → "Implementer" |
| `spec-reviewer`, `security-reviewer`, `taste-reviewer`, `test-reviewer`, `docs-reviewer`, `uiux-reviewer`, `performance-reviewer` | Verification | Review | [roles.md](roles.md) → "Reviewers" |

| Skill | Subsystem | Node | Purpose and home |
| --- | --- | --- | --- |
| `humanizer` | Instructions | All nodes | Thin pointer to [writing.md](writing.md) → "Use plain human writing" and upstream blader/humanizer |
| `instruction-craft` | Instructions | Plan, Build | Thin pointer to [writing.md](writing.md), [context.md](context.md), [roles.md](roles.md); on-demand `references/skills.md` |
| `agentic-system-design` | Instructions, Lifecycle | Plan, Build, Review | Thin pointer to this guide and [design.md](design.md) |
| `agent-state` | Lifecycle | Resume, Hand off | This repository's [README.md](../README.md) and [replication.md](replication.md) |
| `project-knowledge` | State | Resume, Plan | Own procedure for compiled project facts; [context.md](context.md) |
| `apple-design` | Verification | Review | Apple Human Interface Guidelines (external authority) |
| `browser-sessions` | Verification | Review, Verify | chrome-devtools MCP browser (external runtime) |
| `verify-app` | Verification | Review, Verify | Project-local feature map and runtime evidence |

## Coordinate agents

- The coordinator synthesizes findings into a self-contained spec before dispatch. See [roles.md](roles.md) → "Fresh-agent brief template" and [playbooks/research.md](playbooks/research.md).
- Filter each worker's tools to its role. Read-only research lanes cannot write.
- Delegation is single-level. See [playbooks/README.md](playbooks/README.md) → "Fan-out bounds" and [decision-21](../backlog/decisions/decision-21 - Run-the-rig-lean-one-writer-one-review-no-workload-caps.md).

## Parallelism and latency ceiling

Parallel lanes shorten wall time only when the work splits cleanly; these are code-verified structural limits in one checkout, not measured speedups. Guard mechanics and host capability flags live in [harness.md](harness.md); this section owns their implications for parallel work.

- `isolated_review: false`: no frozen-copy review isolation, so parallel reviewers and implementers share the main checkout.
- Whole-tree `diff-hygiene`: `git status` and `git diff` are unscoped at finish, so uncommitted artifacts from one lane can hold another lane's finish; see [harness.md](harness.md) → "Hook-backed behaviors".
- Shared `RIG_STATE_DIR`: every subagent constructs its own `ControlLoop` on one `events.jsonl`, `lease.json`, and non-retry `lease.lock`; `isForeignLiveLease` checks `pid !== process.pid` and cwd, so in-process lanes avoid foreign-lease blocks while separate Pi processes in one cwd conflict. Every append rereads the whole `events.jsonl` under the lock (`syncSeqFromLog`), so parallel tool-result volume raises lock contention and event-write errors.
- Synchronous `bash -n` (and optional ShellCheck) on the bash guard hot path and the static `before_agent_start` instruction injected once per `ExtensionAPI` instance add fixed cost to parallel lanes.

Future upgrade path, unimplemented here: lane-scoped control and hygiene state, retrying lease lock contention, and async guard validation. Until those land, keep lanes narrow as [workflow.md](workflow.md) → "Keep the default lean" requires.

## When an agent does not follow the workflow

The workflow defines the intended graph. The Modulator-derived runtime in [harness.md](harness.md) and `extensions/agent-rig/hooks.ts` acts at host events when the model drifts. Use the cheapest layer that fixes the observed failure, in order:

1. **Zero-token recovery** at `tool_call` and `tool_result`: `edit-mismatch`, `missing-path`, `recover-truncated-write`, `green-checkpoint`, `use-edit-tools`, `offload-large-output`, `shell-output-compact`, `limit-command-time`, `bash-guard`, `bash-style`, `block-root-traversal`, `backlog-guard`, `plan-before-edit`, `plan-continuous`. These remove a wasted turn without a model call. `plan-turn-nudge` escalates persistent drift at `turn_end`; see [harness.md](harness.md) → "Continuous plan discipline" for its caps.
2. **Held finish** at `agent_before_settle`: `verify-after-edit`, `blocked-check-finish`, `diff-hygiene`, and `plan-finish-hold` hold settlement on their own gates — a check that ran on the current revision, clean hygiene, or unmarked plan progress. A failed gate returns to the node that owns the fix ([workflow.md](workflow.md)). Refusals share one `MAX_FINISH_REFUSALS = 3` session cap; see [harness.md](harness.md).
3. **Measure, then change a rule**: `RIG_MODE=observe` logs opportunities with zero injected bytes. Record a paired comparison in [heuristics.md](heuristics.md) → "Tuning record" before defaulting new wording. The Modulator static-instruction screen in [harness.md](harness.md) found no consistent gain from extra wording on workhorse models, so adding paragraphs is not the default fix.

Activation fails closed with `RIG_MODE` and `RIG_SHELLCHECK=1`; hook trust is all-or-nothing (`extensions/agent-rig/hooks.ts`, `~/.pi/agent/trust.json`). Owner approval boundaries live in [security.md](security.md). Never weaken a guard to make a task pass.

## Production deployment

Use this index when taking an agent system to production. Rules that already have a canonical home are linked, not copied; course figures are second-hand and UNVERIFIED in [architecture.md](architecture.md) → "Course methods and second-hand results".

- **Gateway.** Put one gateway between many agents and many systems. It shrinks credential and connection sprawl and enforces rules outside the agent's code so a bug in the agent cannot skip them. [security.md](security.md) owns the narrow entry point, secret proxy, and owner gates.
- **Versioning.** Treat the model, prompt, tools, and rules as one versioned agent. Change one part and you have a different agent: send a small share of new jobs to the new version, let running jobs finish on the old one, and record the evidence in [heuristics.md](heuristics.md) → "Tuning record".
- **Evaluation.** Score each of the five jobs, not only the final result, using the rubric in [verification.md](verification.md) → "Evaluate the five jobs" and the trace fields in [workflow.md](workflow.md) → "Approval, event log, and lease".
- **Model tiering and cost.** Give planning and hard decisions the strongest model, and route shortening, sorting, and simple form filling to smaller ones; route choices must be validated per model in [harness.md](harness.md) → "Route by model, not by wish". For prompt-prefix caching, see [harness.md](harness.md) → "The seven host capabilities" (`tell`). Measure cost per finished job, not per call; a cheap model that needs three attempts is not cheap. Model tiering never downgrades security, approval, or verification gates, and cost measurement is not a budget cap on turns, review rounds, or replans.
- **Bad-day behavior.** On a provider outage, the job can wait on its event log state ([workflow.md](workflow.md) → "Approval, event log, and lease"); automatic mid-job model switching is UNVERIFIED and risks prompts tested on a different model. When memory or retrieval is unavailable, continue only as an explicit, logged degradation that names missing facts `UNVERIFIED`, never as a silent substitution or a pass on skipped retrieval ([design.md](design.md) → "Design review checklist", [security.md](security.md) → "Handle failure explicitly"). When the check on dangerous actions is down, those actions stop. No bad-day path skips checks, hygiene, or independent review.

## Build order

Build this sequence when creating an agent system from scratch; it is the course's build order, UNVERIFIED as a measured optimum here:

1. **Control first:** a simple loop with gate bounds, an event log, and the state table in [workflow.md](workflow.md) → "Control the loop".
2. **One real check:** an agent that can test its work improves every job after it; see [verification.md](verification.md) → "The reflection ladder".
3. **Planning:** when jobs grow long enough to need a graph; see [design.md](design.md) → "Plan as a graph".
4. **Memory:** when jobs begin to repeat; see [context.md](context.md) → "Remember inside a run and across runs".
5. **More agents last:** only for a clean context, parallel independent reads, or another owner; see [architecture.md](architecture.md) → "Multi-agent fit" and [roles.md](roles.md) → "Give a delegate its own files".

## Gotchas this rig must guard

From the walkinglabs Gotchas reference, the failure modes that apply here:

| Failure mode | Guard or open gap |
| --- | --- |
| Index caps fire silently | No hard byte cap on `HARNESS.md` or `observations/README.md`; keep entries short (open gap). |
| Local overrides win | Test instruction precedence with the full stack present before changing a contract. |
| Derivable content fills memory | Store settled facts and decisions only ([context.md](context.md)). |
| Concurrency is per-call, not per-tool | `guard.ts` classifies each shell call; launch parallel agents only for disjoint scopes. |
| Permission evaluation has side effects | Re-evaluate each call; do not cache permission results. |
| Most async work skips pending | `bg_run` returns a running task with an ID; do not assume a pending state. |
| Fork children must not fork | Single-level delegation in [playbooks/README.md](playbooks/README.md) → "Fan-out bounds". |
| Hook trust is all-or-nothing | `RIG_MODE` fail-closed activation in `hooks.ts`; trust gate in `~/.pi/agent/trust.json`. |
| Eviction requires notification | `bg_run` writes disk-backed output and delivers a terminal notification before result retrieval. |
| Skill description budgets are tight | Front-load trigger language in `description`. |
| Default tool permission is allow | `defaultTools`, `pi-permission-system`, and minimal `tools` lists in role cards. |

The remaining three walkinglabs gotchas cover background auto-memory extraction, team memory, and orphaned topic files. This rig has no such subsystem; do not build one without a named failure.

## Sources

- walkinglabs, *Learn Harness Engineering*, "Skills" and `harness-creator` (MIT): https://walkinglabs.github.io/learn-harness-engineering/en/skills ; https://github.com/walkinglabs/learn-harness-engineering/tree/main/skills/harness-creator
- walkinglabs, `harness-creator` reference patterns: `context-engineering-pattern.md`, `skill-runtime-pattern.md`, `memory-persistence-pattern.md`, `multi-agent-pattern.md`, `lifecycle-bootstrap-pattern.md`, `tool-registry-pattern.md`, `gotchas.md` in the directory above.
- Anthropic, "Skill authoring best practices": https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices
- Pi documentation, `docs/skills.md` (installed with Pi; see [replication.md](replication.md) → "2. Inventory the native surfaces"): `/skill:name` force-load and `/reload` refresh.
- PathGuided, `modulator` (Apache-2.0, commit `434cb8b`, cited in [harness.md](harness.md)): runtime event points and static-instruction findings.
- Owner-supplied course on the five agent jobs (second-hand here, UNVERIFIED): production gateway, versioning, model tiering, cost per finished job, bad-day behavior, and build order. Second-hand figures live in [architecture.md](architecture.md) → "Course methods and second-hand results".
