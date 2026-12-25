---
id: decision-17
title: Fan out plan research and drafting and resume review handoffs
date: '2026-12-25T07:00:00Z'
status: accepted
---
## Context

TASK-72 follows the 2026-12-25 ledger snapshot (91 marks, 8 tasks, 19 sessions in 14 days, 191 child sessions) where the step 6 review span owns 646.9 minutes across 8 transitions (median 25.5, max 428.5), 63.3% of 1021.1 minutes of step time, the step 2 plan review span owns 110.0 minutes across 14 transitions (median 5.7, max 23.0), 10.8%, and no `Explore` child session existed before TASK-67's mining spawned three. Earlier plan steps ran serially in the orchestrator (TASK-65 16.8 min, TASK-66 11.1 and 5.1 min, TASK-70 10.0 min), and review must-fixes re-briefed fresh implementers and reviewers on every round. The cheap phase hops are already tiny (verify->handoff median 0.5 min, handoff->commit 0.2 min, review->verify 0.0 min). This decision supersedes decision-7's three fan-out moments and read-only agent clause; decision-7's eight-subagent cap and temporary worktree exemption stand.

## Decision

- Workflow step 1 fans a multi-area information sweep out to 2 to 4 read-only `Explore` agents in one message, each with its area, search breadth, paths, and a 25-turn budget, and does not run a multi-area sweep serially.
- When the work has two or more units with disjoint files, step 1 spawns one read-only `Plan` agent per unit in one message from a shared settled-facts brief carrying the task, routed playbooks, settled facts, rejected approaches, the unit's owned files, the plan template, and the plan-readiness card fields. The draft returns only its unit's steps; the orchestrator verifies each draft against the repository and writes the merged plan, card, and graph.
- Workflow step 6, `.rig/playbooks/review.md` steps 4-5, `.rig/playbooks/reviewing.md` A6, `.rig/playbooks/parallel.md`, and `pi/agents/implementer.md` resume the unit's implementer session for an accepted must-fix and the raising reviewer's session for the correction check with the new revision and only the delta. A fresh agent with the full self-contained brief is the fallback only when resume cannot run, such as a worktree unit whose temporary tree the tool removed, and the fallback is reported.
- The workflow run graph branch and loop edges, the README Loop definition, graph paragraph, and mermaid review edge label name the resumed review handoff; README row 1 names the step 1 fan-out and row 6 names the resumed handoff.
- Live timing is not measured in TASK-72: the default is to compare the next multi-area task's step spans and session tokens against the dated baseline in the TASK-72 task notes, and the live wall-time gain stays UNVERIFIED until then. The earlier model-wait scan (spec-reviewer 202.4 min, test-reviewer 277.8 min, taste-reviewer 177.7 min across their sessions) shows model wait dominates reviewer time, so resume targets repeat reads and re-brief turns rather than inference time.

## Alternatives

- **Keep serial plan sweeping and drafting.** Rejected: the orchestrator ran serial 10 to 16.8 min plan sweeps and zero `Explore` sessions existed; the fan-out is read-only and bounded by the 25-turn budget and the eight-subagent cap.
- **Let drafting agents write the plan or decide defaults.** Rejected: parallel agents without shared settled facts make conflicting implicit decisions (Cognition; DPPM merges plans with verification), so the orchestrator stays the single plan author and finding judge.
- **Re-brief a fresh implementer and reviewer on every must-fix.** Rejected: a fresh reviewer re-reads the change and the implementer re-reads the plan and mapped files; `Agent(resume: <id>, max_turns: <turns>)` keeps prior context and gets a fresh turn budget, while the self-contained brief stays the fallback.
- **Nest implementer and reviewer delegation so they hand off directly without the orchestrator.** Rejected: the orchestrator owns the finding decision and the user decision, the nested subagent cap and worktree handling complicate it, and the rig keeps one decision owner.
- **Merge or cut workflow nodes in `tools/riglog.py` now.** Rejected for this change: cheap hop medians are under 5 min, while the review and plan-review spans dominate; a topology change is a separate task.
- **Always resume and never re-brief.** Rejected: worktree units remove their temporary tree on completion and a lost session id would block a fix; the fresh fallback keeps both safe.

## Consequences

- Edited instruction files: `.rig/playbooks/workflow.md`, `.rig/playbooks/parallel.md`, `.rig/playbooks/review.md`, `.rig/playbooks/reviewing.md`, `pi/agents/implementer.md`, and `README.md`; `tests/rig-fanout.test.mjs`, `tests/rig-graph.test.mjs`, and `CHANGELOG.md` carry the pins and the `TASK-72` entry.
- `pi/AGENTS.md`, `pi/subagents.json`, and `tools/riglog.py` are unchanged: no new agent type, no cap change, no scripted workflow, and no phase change.
- Live wall-time gain remains UNVERIFIED until a multi-area task runs with the new rules and its step spans and session tokens are compared against the dated baseline.
