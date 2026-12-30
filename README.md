# Agent framework

This repository documents one owner's personal workflow for building software with AI agents. It is a plain-Markdown framework that a reader can adapt to its own harness. It replaces the earlier renderer-based agent-state project with instructions, concepts, and replication guidance.

## Read in this order

1. [Framework map](framework/README.md) for the concepts and canonical documents.
2. [Design the system](framework/design.md) when creating or changing an agentic system.
3. [Replicate the framework](framework/replication.md) when adapting it to a harness.
4. [Verify the result](framework/verification.md) before claiming that the replication works.

Root [AGENTS.md](AGENTS.md) owns maintenance of this repository. A reader replicating the framework in another project should map these ideas through its own official harness documentation instead of copying this repository's maintenance contract blindly.

## The workflow

```mermaid
flowchart TD
    R["Resume"] --> P["Plan"] --> B["Build"] --> RV["Review"] --> V["Verify"] --> H["Hand off"]
    P -->|"task record wrong"| R
    B -->|"plan defect"| P
    RV -->|"must-fix"| B
    V -->|"plan defect"| P
    V -->|"build defect"| B
```

The orchestrator keeps the flow, the owned files, the evidence, and the user decisions. The main session writes the change. Independent reviewers judge the whole diff in one round. A failed check returns to the node that owns the fix. A named stop condition ends the run with a next action.

## Replication lifecycle

The reader approves each install or upgrade, verifies the result, and rolls back on failure or owner request.

```mermaid
flowchart LR
    A["Identify host"] --> B["Inventory surfaces"] --> C["Map concepts"] --> D["Owner approves"] --> E["Back up"] --> F["Install manually"] --> G["Verify"]
    G -->|"pass"| H["Use"]
    G -->|"fail"| I["Roll back"]
    H -->|"update"| J["Inventory delta"] --> K["Back up and approve"] --> L["Apply delta"] --> G
    I --> M["Verify restored state"]
```

## The framework in one minute

- Model entry, exit, actors, artifacts, handoffs, checks, and failure branches before writing rules.
- Pick the simplest flow shape that clears the exit check.
- Give each rule one home and each stored fact one owner.
- Hand off settled facts, rejected approaches, evidence, and the next check, not a transcript.
- Treat context as finite. Compact early with a focused summary and a safe fallback.
- Keep safety constraints separate from numerical starting points.
- Use the fewest agents and model calls that clear the exit check. Write in the main session; review the whole diff in one round at any size; never cap work by diff lines, turns, minutes, or assignments.
- Decide, do, check, remember, and know when to stop: each of the five jobs has one canonical home in [architecture.md](framework/architecture.md), and a failure is fixed at the first job that got it wrong.
- Verify with read-back, host-native loading where available, a real task, and independent review.
- A static contract cannot react to a live tool error. Add runtime hooks at start, tool call, tool result, and finish; activation fails closed when a host lacks a capability. See [harness.md](framework/harness.md).

## Document map

| Document | Purpose |
| --- | --- |
| [design.md](framework/design.md) | Flow shapes, decision tables, ownership, and design checks |
| [workflow.md](framework/workflow.md) | Computation-graph nodes, gates, failure branches, and stops |
| [roles.md](framework/roles.md) | Role charters, delegation, reviewers, and fresh-agent briefs |
| [playbooks/README.md](framework/playbooks/README.md) | Trigger-loaded domain and workflow playbooks |
| [harness-engineering.md](framework/harness-engineering.md) | Five harness subsystems, four context operations, skills hosting, workflow enforcement, production deployment, and build order |
| [context.md](framework/context.md) | Context use, information sweeps, and handoffs |
| [compaction.md](framework/compaction.md) | The owner's preferred early-compaction concept |
| [heuristics.md](framework/heuristics.md) | Experience-based starting points and tuning records |
| [writing.md](framework/writing.md) | Instruction wording, routing, and document modes |
| [replication.md](framework/replication.md) | Reader-led install, verification, upgrade, and rollback |
| [verification.md](framework/verification.md) | Observable evidence and judgment rubrics |
| [security.md](framework/security.md) | Secrets, sensitive actions, guards, and recovery |
| [harness.md](framework/harness.md) | Runtime events, host capabilities, finish gates, and hook-backed rules |
| [architecture.md](framework/architecture.md) | Five-job concept model, archetypes, second-hand course results (UNVERIFIED), and how contract, flow, context, hooks, review, trust, and measurement couple |

## Evidence boundary

The framework comes from one owner's sessions and uncontrolled records. Owner-experience numbers in [heuristics.md](framework/heuristics.md) are starting points, not universal optima; second-hand course and benchmark figures in [architecture.md](framework/architecture.md) → "Course methods and second-hand results" are UNVERIFIED design context. Cross-harness compatibility, live speedup, and compaction gains remain `UNVERIFIED` until a reader records evidence in its own environment.

Where `backlog/config.yml` exists, `backlog/` is the task and decision authority under [framework/workflow.md](framework/workflow.md) → "Backlog owns the work". `observations/` retains optional lesson history and is not a canonical rule source.

## Repository layout

```text
AGENTS.md       maintenance contract for this documentation repository
README.md       orientation
CONTRIBUTING.md contribution and review flow
CHANGELOG.md    current rewrite record
framework/      canonical framework documents
extensions/     tracked agent-rig extension and index.json of needed Pi packages
backlog/        task and decision authority
skills/         canonical Pi skills, synced to ~/.pi/agent/skills/
agents/         canonical Pi role cards, synced to ~/.pi/agent/agents/
host-manifest.json  owned host file list
tools/          sync-host.mjs
observations/   optional correction and lesson history
LICENSE         MIT license
```

## Tracked Pi extension

`extensions/agent-rig/index.ts` is the owner's single Pi extension entry point. It composes the runtime hooks described in [harness.md](framework/harness.md), the early-compaction extension described in [compaction.md](framework/compaction.md), and the native Exa `web_search` tool, plus `/rig-status` and `/rig-review-brief` commands. See [extensions/agent-rig/README.md](extensions/agent-rig/README.md) for installation and verification.

## Tracked skills and role cards

Canonical Pi skills and role cards live in `skills/` and `agents/`. `host-manifest.json` lists every owned file. `node tools/sync-host.mjs --check` compares them with the `~/.pi/agent/` copies and reports missing, stale, and unknown files. `node tools/sync-host.mjs --apply --backup <dir>` backs up existing host files before copying; it never touches `settings.json`, credentials, sessions, caches, or unknown files. See [decision-25](backlog/decisions/decision-25%20-%20Track-and-sync-skills-and-agents-and-align-the-modulator-to-the-flow.md).

## License

MIT
