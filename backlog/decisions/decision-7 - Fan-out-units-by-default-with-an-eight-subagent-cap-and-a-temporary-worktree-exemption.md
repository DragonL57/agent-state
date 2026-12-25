---
updated_date: '2026-12-22T12:55:00Z'
id: decision-7
title: Fan out units by default with an eight-subagent cap and a temporary worktree exemption
date: '2026-12-22T12:55:00Z'
status: superseded
---
## Context

<!-- SECTION:CONTEXT:BEGIN -->
The parallel playbook split a task into slices, defined as a set of files, and ran feature streams one at a time in the shared checkout. In practice the orchestrator serialized most work through one implementer and asked the user before parallelizing, because the old cap allowed five active subagents and required a per-stream branch or workspace plus an explicit go-ahead for anything above five. Review also ran one stream per round. Unit size followed a file boundary rather than a behavior, so code and its tests could land in separate agents.
<!-- SECTION:CONTEXT:END -->

## Decision

<!-- SECTION:DECISION:BEGIN -->
- **A unit is the fan-out atom.** One behavior with its code, tests, and docs in one agent, owning a named file list. One Backlog task can fan out into several units; a Backlog task per unit is not required. Read-only recon, build units, and review batches are the three fan-out moments, each launched in one message.
- **The default cap is eight active subagents, counting implementers and reviewers together.** Five is the recommended start when the split is uncertain. The cap matches the tracked `maxConcurrent: 8`. A plan with two or more ready units with disjoint files spawns one `implementer` per unit in one message; a serial single implementer is the exception the plan justifies in one clause.
- **Budgets and the safety net.** Read-only recon agents get 25 turns, implementers 50 per unit, and a unit that stops at its limit is narrowed rather than given a larger budget. `pi/subagents.json` raises `defaultMaxTurns` from 20 to 40 for a launch that omits the budget; explicit budgets in the launch call still win.
- **Isolation follows the work.** Read-only `Explore` agents need no isolation and no go-ahead. Shared-checkout writers own disjoint files, run no git command, and spawn at most five in one checkout. Worktree units spawn with `Agent(isolation: "worktree")`; the tool creates the temporary tree at `HEAD`, removes it on completion, and commits on a `pi-agent-*` branch. That temporary worktree needs no user go-ahead; persistent `git worktree add` and `git worktree remove` keep it, and rig workspace create and destroy keep their own go-ahead.
- **Every unit gets a self-contained brief and a baseline check.** The brief names the owned files, invariants, anti-goals, the unit's check, the judgment calls to report, and the certification block. The orchestrator records the launch commit or a sha256 manifest plus `git status --porcelain`, compares each returned block against it, and runs one global check after every shared-checkout writer settles. Flag criteria cover immutable regions, unowned files, count or structure mismatches, banned strings, duplicates, and missing or extra words.
- **Review batches run concurrently under the cap.** When the combined diff exceeds the 400-line cap, split it into under-cap batches by unit or stream and launch every batch's reviewers in the same message; mark a batch that cannot start within the cap `Unverified` until its own round. Never approve one tree from another tree's review.
<!-- SECTION:DECISION:END -->

## Alternatives
<!-- SECTION:ALTERNATIVES:BEGIN -->
- **Keep slices and serial feature streams.** Rejected: the orchestrator defaulted to one implementer and waited on the user for permission, which made the workflow slower than a single session.
- **Lift the cap with no isolation.** Rejected: unbounded shared-checkout writers collide on files and artifacts. Chosen instead: disjoint ownership with a shared-checkout writer limit of five, and worktrees or workspaces above it.
- **Require a go-ahead for every worktree.** Rejected: the harness already creates and removes temporary worktree trees and removes them on completion, so the gate only blocked reversible work. Persistent worktrees and workspaces keep their gate.

<!-- SECTION:ALTERNATIVES:END -->
## Consequences

<!-- SECTION:CONSEQUENCES:BEGIN -->
- The orchestrator fans out by default, and a single-implementer path must be justified in the plan.
- Parallel review rounds can exceed the old five-subagent default up to eight when batches fit the cap; a batch that cannot start stays `Unverified` rather than waiting silently.
- Worktree units return through their branch: `git diff --name-only <launch>..<branch>` checks ownership and `git diff <launch> <branch> -- <owned files> | git apply` applies the files; merge, cherry-pick, and push stay on the user's go-ahead.
- `pi/subagents.json` raises `defaultMaxTurns` to 40 as the safety net when a launch omits the budget; explicit per-role budgets still win.
- `tests/rig-fanout.test.mjs` pins the playbook, workflow, review, contract, implementer, and README text; `tests/rig-token-surface.test.mjs`, `tests/rig-autonomy.test.mjs`, `tests/rig-handoff.test.mjs`, `tests/measure-surface.test.mjs`, and `tests/rig-routing.test.mjs` pin the changed cap, default, and route wording.
- Evidence is structural: the fan-out speed claim stays UNVERIFIED and no timed five-unit comparison runs now; `state.py` drift and the user's read of the sensitive-path diff remain gated before sync and commit.
<!-- SECTION:CONSEQUENCES:END -->
