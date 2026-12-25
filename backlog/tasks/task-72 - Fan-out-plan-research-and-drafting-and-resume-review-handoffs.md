---
id: TASK-72
title: Fan out plan research and drafting and resume review handoffs
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-25T06:59:00Z'
updated_date: '2026-12-25T07:19:00Z'
labels: []
dependencies: []
ordinal: 67000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Speed up plan research and review fixes by fanning plan work out and resuming sessions. Evidence from the host ledger and 163 child sessions: dispatch->review 646.9m across 8 transitions (median 25.5m), plan->plan-review 102.5m across 12 (median 7.0m), plan->plan 45.0m across 2, review->review 67.0m; orchestrator Agent-tool waits 70 with a 12.5s median; zero Explore child sessions exist despite workflow step 1 allowing 2 to 4 Explore agents; plan steps ran serially in the orchestrator (TASK-65 16.8m, TASK-66 11.1 + 5.1m, TASK-70 10.0m); reviewer wall time is model-wait dominated (spec 578.3m, test 466.7m, taste 350.1m across their sessions). Proposed change from research (Anthropic multi-agent orchestrator-worker; Cognition shared-context caution; LLMCompiler ready-task streaming; DPPM parallel plans and merge; DeLM relay bubble; Adversarial Review bounded inner loop): (1) workflow step 1 fans the multi-area sweep to 2 to 4 Explore agents and drafts disjoint-file units with one read-only Plan agent each from a shared settled-facts brief, merged and verified by the orchestrator; (2) workflow step 6, review.md, reviewing.md, and implementer.md resume the unit's implementer session and the raising reviewer's session for must-fix and correction checks, with a fresh agent only as fallback; (3) the run graph branch/loop edges, README graph labels and workflow rows 1 and 6 describe both.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 `.rig/playbooks/workflow.md` step 1 makes a multi-area sweep fan out to 2 to 4 read-only `Explore` agents in one message with a 25-turn budget and drafts each disjoint-file unit with one read-only `Plan` agent in one message from a shared settled-facts brief, verified and merged by the orchestrator; `.rig/playbooks/parallel.md` names four moments, the drafting brief contents, and the resume fallback rule.
- [x] #2 `.rig/playbooks/workflow.md` step 6, `.rig/playbooks/review.md` steps 4-5, `.rig/playbooks/reviewing.md` A6, and `pi/agents/implementer.md` resume the unit's implementer session for an accepted must-fix and the raising reviewer's session for the correction check with the new revision and only the delta, falling back to a fresh agent only when resume cannot run and reporting the fallback.
- [x] #3 `.rig/playbooks/workflow.md` run graph branch and loop edges, `README.md` Loop definition, graph paragraph, mermaid review edge label, and workflow rows 1 and 6 describe the step 1 fan-out and the resumed review handoff.
- [x] #4 `tests/rig-fanout.test.mjs` and `tests/rig-graph.test.mjs` pin the new sentences, graph edges, and README text; the new pins fail before the edits and pass after; `node --test tests/rig-fanout.test.mjs tests/rig-graph.test.mjs`, `npm run check`, and `python3 -I tools/state.py check` exit 0.
- [x] #5 `backlog/decisions/decision-17` records the parallel plan drafting and resumed review handoff choice, its alternatives, and its unverified live-timing limit.
- [x] #6 `CHANGELOG.md` `[Unreleased]` carries the `### TASK-72` entry naming decision-17.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-72 plan: fan out plan research and drafting and resume review handoffs

```text
Goal: Fan out plan research and unit drafting to read-only agents and resume the implementer and raising reviewer sessions on review fixes.
Scope: workflow step 1 recon and drafting fan-out, step 6 and review-loop session resume, run-graph and README edge labels, decision-17, tests, CHANGELOG.
Requirements: AC 1 step 1 fan-out with 25-turn budgets; AC 2 session resume with fallback reporting in workflow step 6, review.md, reviewing.md, implementer.md; AC 3 run-graph and README; AC 4 pins and npm run check; AC 5 decision-17; AC 6 CHANGELOG.
Files: workflow.md (step 1 fan-out, step 6 and graph edges); parallel.md (four moments, drafting brief, resume); review.md (steps 4-5); reviewing.md (A6); implementer.md (resume); README.md (loop, edge, rows 1 and 6); decision-17 (choice, alternatives, limit); tests/rig-fanout.test.mjs and tests/rig-graph.test.mjs (new pins); CHANGELOG.md (TASK-72 entry).
Units and waits: U, waits none; Fan-out: one unit, because the fan-out and resume sentences and the pins that hold them are one rule change.
Routed playbooks: instruction-craft, agentic-system-design, product.md, performance.md, docs.md, writing.md, reviewing.md, testing.md, parallel.md.
Defaults: orchestrator stays the plan author and finding judge; resume with fresh fallback; 25-turn Plan drafting budget; no new agent type or cap change; no riglog node change; live timing deferred.
Out of scope: workflow node merges, riglog.py phase changes, pi/AGENTS.md, pi/subagents.json, nested subagent delegation, the over-400-line split observation.
Risks: live wall-time gain is unverified; worktree unit sessions cannot resume after their tree is removed; parallel drafts can conflict if the shared settled-facts brief is thin.
Checks: node --test tests/rig-fanout.test.mjs tests/rig-graph.test.mjs && npm run check && python3 -I tools/state.py check.
```

## Context and interpretation

Mining the host ledger and session store on 2026-12-25 shows where task time goes. `python3 -I tools/riglog.py brief` reports 91 marks, 19 sessions in 14 days, 191 child sessions, 8 tasks, median task 73.452 min, 277,469,669 tokens, cost 6.445819; `report --json` emits the per-task mark chains and session rows, and the transition one-liner below prints the per-step spans. The task Description carries the earlier pre-TASK-67 scan (82 marks, 163 child sessions, plan->plan-review 102.5 min across 12 with median 7.0); this plan and its Baseline measurement note use the 91-mark 2026-12-25 snapshot (191 child sessions), which includes TASK-67's own marks and agents and supersedes those figures for this baseline. In the current scan the step 6 review span is 646.9 minutes across 8 transitions (median 25.5, max 428.5), 63.3% of the 1021.1 minutes of step time, and the step 2 plan review span is 110.0 minutes across 14 transitions (median 5.7, max 23.0), 10.8%. The step 1 plan step before TASK-67 ran serially in the orchestrator (TASK-65 16.8 min, TASK-66 11.1 and 5.1 min, TASK-70 10.0 min), and no `Explore` child session existed before TASK-67's mining spawned three, though workflow step 1 allows 2 to 4 `Explore` agents. The cheap hops are already tiny: verify->handoff median 0.5 min, handoff->commit 0.2 min, review->verify 0.0 min, plan-review->proceed 0.0 min.

In scope: (1) workflow step 1 makes the multi-area sweep fan out to 2 to 4 read-only `Explore` agents and drafts each disjoint-file unit with one read-only `Plan` agent from a shared settled-facts brief, merged and verified by the orchestrator; (2) workflow step 6, `review.md`, `reviewing.md`, `implementer.md`, and `parallel.md` resume the unit's implementer session for an accepted must-fix and the raising reviewer's session for the correction check, with a fresh agent only as fallback and the fallback reported; (3) the workflow run graph branch and loop edges and the README run-graph label, Loop definition, and workflow rows 1 and 6 carry both rules; (4) decision-17, test pins, and the CHANGELOG entry.

Out of scope: merging workflow nodes or changing `tools/riglog.py` phases (the cheap hops total under 5 min median and the review and plan-review spans own the time; topology is a later task), changing `pi/AGENTS.md` or `pi/subagents.json` (sensitive), a new agent type or nested delegation, and resolving the open over-400-line split observation.

## Research basis

- Anthropic's multi-agent research system reports an orchestrator-worker split with parallel subagents and compressed findings beating single-agent research by 90.2% on its internal eval, and parallel subagent or tool calls cutting research time up to 90% (https://www.anthropic.com/research/multi-agent-research-system, 2025-06-13).
- Anthropic's Building Effective Agents names orchestrator-workers and evaluator-optimizer and says to use the simplest pattern that passes (https://www.anthropic.com/research/building-effective-agents, 2024-12).
- Cognition's Don't Build Multi-Agents warns that parallel agents acting without shared context make conflicting implicit decisions; fan out only independent, fully specified work and give every worker the shared settled facts (https://cognition.ai/blog/dont-build-multi-agents, 2025-06-12).
- DPPM decomposes a task, plans subtasks in parallel, then merges with verification and refinement to resolve conflicts (arXiv:2506.02683, 2025-06-03).
- LLMCompiler streams ready tasks from a dependency DAG as soon as dependencies finish, in one scheduled wave instead of serial handoffs (arXiv:2312.04511, ICML 2024).
- DeLM measures the relay bubble in centralized orchestration (the main agent blocked on subagents) and removes it with shared context and a task queue (arXiv:2606.10662, 2026-06-09).
- Adversarial Review keeps the artifact fixed in an inner reviewer-critic loop with a round cap and edits only in the outer loop (arXiv:2608.18167, 2026-08-16).
- Claude Code subagents ship built-in read-only Explore and Plan agents with separate contexts (https://docs.claude.com/en/docs/claude-code/sub-agents); the pi-subagents package here exposes the same built-in `Explore` and `Plan` types with read-only tools (`read`, `bash`, `grep`, `find`, `ls`), and `Agent(resume: <id>, max_turns: <turns>)` continues a previous session with a fresh turn budget.

## Routed playbooks and skills

- `instruction-craft`: condition-first, one-action rules for the new sentences.
- `agentic-system-design`: owner roles, context handoff, fallback, and one home per rule.
- `product.md`: changes the plan-review and review-fix flow; product sketch below.
- `performance.md`: makes a throughput change with a measured baseline; performance sketch below.
- `docs.md`, `writing.md`: the workflow graph, README graph, decision record, and CHANGELOG.
- `reviewing.md`, `review.md`: the reviewer contract and review loop the resume rule edits.
- `testing.md`: pins that fail before the edit and pass after.
- `parallel.md`: fan-out default and brief ownership.

`security.md` is not routed: the change touches no authentication, authorization, secrets, untrusted input, network exposure, crypto, personal data, new dependency, or host exposure. `pi/AGENTS.md` and `pi/subagents.json` stay untouched.

## Product sketch

- User and job: the owner's orchestrator wants the plan step and review fixes to finish faster without losing context or review independence.
- Current workaround: the orchestrator runs a multi-area plan sweep and drafts the plan serially (10 to 16.8 min per plan), then re-briefs fresh implementers and reviewers for each must-fix (step 6 review span 646.9 min across 8 transitions, 63.3% of step time; zero `Explore` child sessions before TASK-67).
- Smallest end-to-end outcome: step 1 fans the sweep to 2 to 4 `Explore` agents and drafts each disjoint-file unit with one `Plan` agent from a shared settled-facts brief in one message; step 6 resumes the unit's implementer session with the accepted finding and the raising reviewer's session with only the delta; the run graph and README name both.
- Non-goals: no workflow node merge, no cap change, no new agent type, no nested delegation, no live A/B timing run in this task.
- Success signal: the new pins and decision-17 show the fan-out and resume rules, green in `npm run check`; the next multi-area task compares its step spans and session tokens against the baseline in the task notes.
- Failure path: parallel drafts conflict or a resumed session lacks its tree; the orchestrator verifies each draft against the repository before merging and falls back to a fresh agent with the full brief, reporting the fallback.

## Performance sketch

- Workload: every task's plan step, review round, and must-fix loop on this host; the baseline data is the host-local ledger (`~/.local/state/rig/ledger/events.jsonl`) and session store over 14 days: 91 marks, 8 tasks, 19 sessions, 191 child sessions, median task 73.452 min, 277,469,669 tokens, cost 6.445819.
- Baseline: `python3 -I tools/riglog.py brief` prints the totals and `report --json` prints the session rows and per-task mark chains (environment: this Linux host, pi session harness, ledger at /home/thelong/.local/state/rig/ledger and sessions under /home/thelong/.pi/agent/sessions/--home-thelong-Projects-agent-state--/ on 2026-12-25). In the 91-mark 2026-12-25 snapshot, the transition spans come from the scan command below over that ledger (elapsed minutes between consecutive non-stop mark timestamps per task); a rerun after later marks adds those marks, so compare the next task's spans against this dated snapshot: step 6 review 646.9 min across 8 transitions (median 25.5, max 428.5), step 2 plan review 110.0 min across 14 (median 5.7, max 23.0), step 5 dispatch 39.7 min across 6 (median 1.2), step 4 invariants 19.0 min across 6 (median 1.4), cheap hops under 5 min total median.
- Baseline measurement command (runnable in bash on this host):
```bash
python3 -c "import json,collections,statistics,datetime,pathlib; ev=[json.loads(l) for l in (pathlib.Path.home()/'.local/state/rig/ledger/events.jsonl').read_text().splitlines() if l.strip()]; by=collections.defaultdict(list); [by[e['task']].append(e) for e in ev if e.get('event')=='mark' and e.get('phase')!='stop']; d=collections.defaultdict(list); [d[(a['phase'],b['phase'])].append((datetime.datetime.fromisoformat(b['ts'].replace('Z','+00:00'))-datetime.datetime.fromisoformat(a['ts'].replace('Z','+00:00'))).total_seconds()/60) for t,ms in by.items() for a,b in zip(sorted(ms,key=lambda e:e['ts']),sorted(ms,key=lambda e:e['ts'])[1:])]; [print(k[0]+'->'+k[1], len(v), round(sum(v),1), round(statistics.median(v),1), round(max(v),1)) for k,v in sorted(d.items(), key=lambda kv:-sum(kv[1]))]"
```
- Budget: structural target with no numeric wall-time target or percentile: one fan-out message for multi-area recon and per-unit drafts, one resumed implementer call and one resumed reviewer call per must-fix, and no fresh re-brief on the common path; the recorded limit is the 8 active-subagent cap with 25-turn read-only agents and two-round loops. The next multi-area task's step spans and session token count are compared against this baseline, and live wall-time reduction stays UNVERIFIED until then, as the recorded default says.
- Hot path: the step 6 review span owns 646.9 min of 1021.1 min of step time (63.3%) over 8 calls on 8 task chains (7 prior tasks plus TASK-72 pre-marks; distinct inputs: 8 tasks' mark chains); the step 2 plan review span owns 110.0 min (10.8%) over 14 calls; zero `Explore` child sessions existed before TASK-67 despite the step 1 rule. An earlier scan of 163 child sessions recorded reviewer wall time as model-wait dominated (spec-reviewer 578.3 min wall with 202.4 min model wait; test-reviewer 466.7 min wall with 277.8 min model wait; taste-reviewer 350.1 min wall with 177.7 min model wait; implementer 294.0 min wall with 11.3 min tool wait) and 70 orchestrator Agent-tool waits totaling 23.2 min (median 12.5 s). That model wait is inference time, so resume does not shorten it; the structural gain is overlapping the serial 10 to 16.8 min plan sweep across parallel read-only agents and removing repeat reads and re-brief turns on must-fix correction checks (fewer reviewer tool calls and tokens); the scan did not recompute per-role model wait and the per-file token share is UNVERIFIED.
- Order: structural first - parallelize the independent sweep and unit drafting, and resume existing sessions instead of re-briefing and re-reading. Rejected cheaper option: add a reminder to run `Explore` serially, which costs no new files but leaves the serial wait and does not remove the zero-`Explore` gap; its cost is the same rule edit without the fan-out.
- Scale: targeted concurrency is 2 to 4 `Explore` plus one `Plan` per disjoint unit and the unchanged reviewer round, all within the 8 active-subagent cap; a 10x task adds units launched in waves, units past the eight active-subagent cap wait in the harness queue (as `parallel.md` states, the harness queues the rest), read-only agents run 25 turns each, and loop budgets stay at two rounds; the rule adds no unbounded queue, pool, cache, retry, or payload.
- Evidence: `node --test tests/rig-fanout.test.mjs tests/rig-graph.test.mjs && npm run check && python3 -I tools/state.py check`; warmup and run count do not apply (no runtime code; static rules and pins), the behavior check is the pins failing before the edit and passing after with the existing graph and record tests still green, and memory is not applicable.

Defaults recorded:

- The orchestrator stays the single plan author and the single finding judge; drafting agents return only their unit's steps, and every draft is verified against the repository before merge. Alternative: let drafting agents write plan files or decide defaults, rejected because parallel agents without shared settled facts make conflicting implicit decisions (Cognition; DPPM merges with verification).
- Resume is the default for an accepted must-fix and its correction check; a fresh agent with the full self-contained brief is the fallback when resume cannot run, such as a worktree unit whose temporary tree the tool removed, and the fallback is reported. Alternative: always resume and never re-brief; rejected because the parallel.md tail and worktree rules already recover removed trees by `git apply`, and a lost agent id would otherwise block a fix.
- Briefs stay self-contained (`parallel.md` "The brief is the whole context") and `reviewing.md` A5 still requires each verdict to name the revision it covers; a resume passes the new revision with the delta.
- Each read-only `Plan` drafting agent gets 25 turns, matching the `Explore` recon budget. Options: (a) keep 25 turns, bounded like recon (chosen default); (b) use the repo subagent default of 40 turns for larger units; (c) omit the budget. The user can ask for (b).
- No numeric wall-time target or percentile is set for this rule change; the recorded limit is the structural one in the budget line, and the next task comparison is default (a) below. The user can ask for a matched before-and-after pair instead.
- No new agent type, no `pi/subagents.json` change (sensitive), no `workflowsEnabled` scripted workflow, and the cap stays eight; built-in read-only `Explore` and `Plan` are used. Alternative: define a custom planning agent or raise the cap.
- No node or phase change in `tools/riglog.py`; the cheap hop medians are under 5 min and the review and plan-review spans dominate, so topology moves to a separate task. Alternative: merge proceed/invariants/handoff now, rejected for this change's scope and risk.
- Live A/B timing is not run in this task. Options: (a) compare the next multi-area task's step spans and session tokens against the baseline in the task notes (chosen; one report read; the claim stays UNVERIFIED until then); (b) run a matched before-and-after planning pair (costs extra planning sessions and a throwaway copy); (c) measure nothing. The user can ask for (b).
- Add `backlog/decisions/decision-17` with Context, Decision, Alternatives, and Consequences sections recording the parallel plan drafting and resumed review handoff choice, the rejected alternatives (serial drafting, fresh briefs only, nested implementer-reviewer delegation, node merge), and the UNVERIFIED live-timing limit. An assertion in `tests/rig-fanout.test.mjs` checks its Context, Decision, Alternatives, and Consequences content, so the assertion fails against the empty CLI skeleton before the decision is written.

## Exact wording

- `.rig/playbooks/workflow.md` step 1 paragraph (replace the existing information-sweep paragraph):
  `Run the information sweep before drafting: read the task entry, relevant repository files, git status and recent history, and open observations; resolve every unknown a repository read, command, or public source can settle; record every user-only unknown with a recommended default. Do not ask a question a command can answer. Run the command, and report the result. When the sweep spans two or more independent areas, fan it out: spawn 2 to 4 read-only \`Explore\` agents in one message for the areas that do not decide the plan, each with its area, search breadth, paths, and a 25-turn budget, and read the files that decide it yourself. Do not run a multi-area sweep serially. Read-only recon runs beside plan review. When the work has two or more units with disjoint files, spawn one read-only \`Plan\` agent per unit in one message, each with the shared settled-facts brief, its unit's owned files, and a 25-turn budget, to return only its unit's steps in the plan's format; verify each draft against the repository and write the merged plan, its card, and its graph yourself. The drafting brief follows `{{AGENT_STATE}}/.rig/playbooks/parallel.md`; the plan's decisions stay with the orchestrator. When a task is difficult, mature, or controversial, plan, execute, and verify it like any other.`
- `.rig/playbooks/workflow.md` run graph branch edge: `- Step 6 (review): a must-fix verdict returns to step 5 and resumes the unit's implementer session, or proceeds to step 7.`
- `.rig/playbooks/workflow.md` run graph loop bullet: `- Review must-fix to implementer: a must-fix verdict re-enters step 5 for at most two rounds and resumes the unit's implementer session; the correction check resumes the raising reviewer's session with only the delta; reaching the cap stops at a stop condition in \`AGENTS.md\`.`
- `.rig/playbooks/workflow.md` step 6: `When a must-fix returns the work to step 5, resume the unit's implementer session with the accepted finding, and resume the raising reviewer's session for the correction check with only the delta and the new revision, per \`{{AGENT_STATE}}/.rig/playbooks/review.md\`; re-brief a fresh agent only when resume cannot run and report the fallback.`
- `.rig/playbooks/parallel.md` intro: `Four moments carry the work:` replacing `Three moments carry the work:`.
- `.rig/playbooks/parallel.md` recon bullet: `- Read-only recon: during plan drafting (workflow step 1), when the sweep spans two or more independent areas, fan it out: spawn 2 to 4 read-only \`Explore\` agents in one message, each with its area, search breadth, paths, and a 25-turn budget. Read-only recon needs no isolation and no go-ahead.`
- `.rig/playbooks/parallel.md` new bullet after recon: `- Plan drafts: when the work has two or more units with disjoint files, spawn one read-only \`Plan\` agent per unit in one message from a shared settled-facts brief, each with its unit's owned files and a 25-turn budget; the orchestrator verifies each draft and writes the merged plan, its card, and its graph.`
- `.rig/playbooks/parallel.md` after `Do not split a task into a brief you cannot write.`: `Every drafting brief names the task, the routed playbooks, the settled facts, the rejected approaches, the unit's owned files, the plan template, and the plan-readiness card fields; the draft returns only its unit's steps, and the orchestrator owns the plan, card, and graph.`
- `.rig/playbooks/parallel.md` after `Put the brief on a durable path inside the repo or the workspace, and when it points at \`/tmp\`, repeat the essentials in the prompt.`: `Resume the same agent for a must-fix or a correction check, passing only the accepted finding or the delta and the current revision; when a resume cannot run, such as a worktree unit whose temporary tree the tool removed, brief a fresh agent with the full brief and report the fallback.`
- `.rig/playbooks/review.md` step 4 after `Hand every other finding to the \`implementer\`.`: `Resume the implementer session that wrote the unit for an accepted must-fix, passing the finding and the orchestrator's decision for it; re-brief a fresh implementer only when resume cannot run, and report the fallback.`
- `.rig/playbooks/review.md` step 5 after the first sentence: `After a must-fix lands, identify what changed and which findings or evidence it affects, and resume the reviewers that raised it with the new revision and only that delta (on pi, \`Agent(resume: <agent-id>, max_turns: <turns>, ...)\`), passing the correction-check turn budget from step 3 explicitly in the call; re-brief a fresh reviewer with \`Agent(max_turns: <turns>, ...)\` only when resume cannot run, and report the fallback.`
- `.rig/playbooks/reviewing.md` A6: `- **A6 Send findings to the author; do not apply the fix yourself.** A correction check resumes your session with the new revision and only the delta; name the revision your verdict covers under A5.`
- `pi/agents/implementer.md` paragraph 1: `When the orchestrator resumes your session for a must-fix, apply the accepted finding to your owned files, run the check, and return the same certification block.`
- `README.md` Loop bullet: `- **Loop:** a rework edge that re-enters an earlier node, with a fixed two-round budget on the plan-review and review must-fix edges; the review must-fix edge resumes the unit's implementer and the raising reviewer's sessions.`
- `README.md` graph paragraph: replace `the review must-fix loop re-enters the implementer for at most two rounds` with `the review must-fix loop resumes the unit's implementer and the raising reviewer's sessions for at most two rounds`.
- `README.md` mermaid edge: `    G4 -->|"must-fix: resume implementer, max 2 rounds"| S5`
- `README.md` row 1 after `End the plan with its \`Fan-out:\` line.`: `Fan the information sweep to 2 to 4 read-only \`Explore\` agents in one message and draft each disjoint-file unit with a \`Plan\` agent from a shared settled-facts brief; verify each draft and write the merged plan, card, and graph.`
- `README.md` row 6 after `Fix valid findings; send a correction check only when a must-fix lands.`: `A must-fix resumes the unit's implementer session and the raising reviewer's session with only the delta.`
- `backlog/decisions/decision-17 - Fan-out-plan-research-and-drafting-and-resume-review-handoffs.md`: Context names TASK-72, the baseline, and that the decision supersedes decision-7's three fan-out moments and read-only agent clause while its cap and worktree exemption stand; Decision names the step 1 `Explore` and `Plan` fan-out, the shared settled-facts brief, and the implementer and reviewer session resume with fresh fallback; Alternatives lists the rejected serial drafting, fresh-brief-only, nested-delegation, and node-merge options; Consequences names the edited files, the CHANGELOG, and the UNVERIFIED live-timing limit. decision-7 is marked superseded with `backlog decision edit decision-7 -s superseded`.
- `tests/rig-fanout.test.mjs` pins the four moments, the drafting brief, the resume fallback, the workflow and review sentences, the implementer sentence, the README rows, and the decision-17 content.
- `tests/rig-graph.test.mjs` pins the updated run graph branch and loop bullets, the README Loop definition, the review edge label, and the graph paragraph phrase.

## Files

- `.rig/playbooks/workflow.md`: step 1 sweep and drafting fan-out, run graph step 6 edge and loop bullet, step 6 resume sentence.
- `.rig/playbooks/parallel.md`: four moments, drafting bullet, drafting brief contents, resume and fallback paragraph.
- `.rig/playbooks/review.md`: step 4 must-fix resume sentence, step 5 correction-check resume sentence with fallback reporting.
- `.rig/playbooks/reviewing.md`: A6 resume sentence.
- `pi/agents/implementer.md`: resumed must-fix sentence.
- `README.md`: Loop definition, graph paragraph, mermaid review edge label, workflow rows 1 and 6.
- `backlog/decisions/decision-17 - Fan-out-plan-research-and-drafting-and-resume-review-handoffs.md`: decision record with Context, Decision, Alternatives (rejected options), and Consequences (files, CHANGELOG, UNVERIFIED live-timing limit).
- `tests/rig-fanout.test.mjs`: updated moments, brief, and workflow pins plus the new drafting, resume, README, and decision-17 content assertions.
- `tests/rig-graph.test.mjs`: updated run graph, README Loop, mermaid edge, and graph phrase pins.
- `CHANGELOG.md`: `### TASK-72` under `## [Unreleased]`.

### Graph

```rig-graph
U | files=.rig/playbooks/workflow.md,.rig/playbooks/parallel.md,.rig/playbooks/review.md,.rig/playbooks/reviewing.md,pi/agents/implementer.md,README.md,backlog/decisions/decision-17 - Fan-out-plan-research-and-drafting-and-resume-review-handoffs.md,tests/rig-fanout.test.mjs,tests/rig-graph.test.mjs,CHANGELOG.md | waits=none | check=npm run check | isolation=shared | turns=30
```

Fan-out: one unit, because the fan-out and resume sentences and the pins that hold them are one rule change.

## Steps

1. Pin the new sentences, updated graph labels, and decision-17 content in `tests/rig-fanout.test.mjs` and `tests/rig-graph.test.mjs`; run `node --test tests/rig-fanout.test.mjs tests/rig-graph.test.mjs` and watch the new pins fail.
2. Edit `.rig/playbooks/workflow.md`: replace the step 1 sweep paragraph, update the run graph step 6 branch edge and review loop bullet, add the step 6 resume sentence.
3. Edit `.rig/playbooks/parallel.md`: four moments intro, recon bullet, new Plan drafts bullet, drafting brief sentence, resume and fallback paragraph.
4. Edit `.rig/playbooks/review.md` steps 4 and 5, `.rig/playbooks/reviewing.md` A6, and `pi/agents/implementer.md`.
5. Edit `README.md`: Loop bullet, graph paragraph, mermaid edge label, workflow rows 1 and 6.
6. Write `backlog/decisions/decision-17` with Context, Decision, Alternatives, and Consequences, and the `### TASK-72` CHANGELOG entry.
7. Run `node --test tests/rig-fanout.test.mjs tests/rig-graph.test.mjs && npm run check && python3 -I tools/state.py check`; sync rendered `pi/agents/implementer.md` with `python3 -I tools/state.py sync`.
8. Diff review in one message: baseline `spec-reviewer` and `taste-reviewer`, plus `docs-reviewer` (documented rules changed) and `test-reviewer` (tests changed); fix valid findings and run correction checks with resumed sessions where available.
9. Mark review with `--skip invariants,dispatch`, run verify, handoff notes with AC outcomes and the phase chain, and commit with the TASK-72 code.
10. Retrospective and automatic upgrade gate per observations.md; report the timing comparison default and any open observations.

Done when: node --test tests/rig-fanout.test.mjs tests/rig-graph.test.mjs && npm run check && python3 -I tools/state.py check
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Baseline measurement (this host, 2026-12-25, Linux, pi harness, host-local ledger ~/.local/state/rig/ledger/events.jsonl and session store ~/.pi/agent/sessions/--home-thelong-Projects-agent-state--/):
- Command: python3 -I tools/riglog.py report --json -> 91 marks, 8 tasks, 19 sessions in 14 days, 191 child sessions in 14 days, median 73.452 min, 277469669 tokens, cost 6.445819; python3 -I tools/riglog.py brief prints the same totals and the ledger path.
- Per-transition spans (elapsed minutes between consecutive non-stop mark timestamps per task, scanned from events.jsonl): dispatch->review n=8 total=646.9m median=25.5m max=428.5m; plan->plan-review n=14 total=110.0m median=5.7m max=23.0m; review->review n=1 total=67.0m; dispatch->dispatch n=2 total=45.1m median=22.5m; plan->plan n=2 total=45.0m median=22.5m; invariants->dispatch n=6 total=39.7m median=1.2m max=27.7m; proceed->review n=2 total=24.1m; proceed->invariants n=6 total=19.0m median=1.4m; plan-review->plan-review n=1 total=12.8m; verify->handoff n=8 total=5.1m median=0.5m; handoff->commit n=7 total=2.5m median=0.2m; review->verify n=8 total=2.1m; plan-review->plan n=6 total=0.9m; review->dispatch n=2 total=0.7m; plan-review->proceed n=8 0.0m. Sum 1021.1m: the step 6 review span is 63.3% of step time and the step 2 plan review span 10.8%.
- Mark chains: TASK-1/2/61/62/65/66 have 11-15 marks; TASK-67 and TASK-70 have 9 marks after TASK-67 skipped invariants and dispatch; child session roles from the session store: 51 spec-reviewer, 37 implementer, 31 taste-reviewer, 26 test-reviewer, 13 docs-reviewer, 5 uiux-reviewer, and 0 Explore before TASK-67's mining spawned 3.

Baseline note correction: the earlier 163-child-session role counts (51 spec, 37 implementer, 31 taste, 26 test, 13 docs, 5 uiux) and model-wait figures (spec 578.3m wall / 202.4m model wait; test 466.7m / 277.8m; taste 350.1m / 177.7m; implementer 294.0m wall / 11.3m tool wait; 70 orchestrator Agent-tool waits 23.2m total, 12.5s median) come from the pre-TASK-67 scan. The current baseline uses the post-TASK-67 scan: brief -> 91 marks, 19 sessions, 191 child sessions, 8 tasks, median 73.452 min, 277469669 tokens, cost 6.445819; the transition scan command is in the plan and gives dispatch->review 646.9m/8 median 25.5m, plan->plan-review 110.0m/14 median 5.7m. The Description's 102.5m/12/7.0m and 163 child sessions are from the earlier scan and are superseded for this baseline.

Round 2 plan-review: clean after 2 minor notes applied; plan review times round 1 361.6s (10/12 turns, 27 tool uses, 174.2k tokens), round 2 101.6s (8/12 turns, 25 tool uses, 94.1k tokens), both under the universal-read path that TASK-67 scoped.

Implementation verification (base HEAD 4ec0278):

- Pre-edit pin run: `node --test tests/rig-fanout.test.mjs tests/rig-graph.test.mjs` -> 25 tests, 17 pass, 8 fail (the updated parallel moments/brief/workflow/README/run-graph/decision-17 pins and the new TASK-72 CHANGELOG entry). After edits: 25/25 pass.
- `npm run check` -> exit 0: 455 tests pass, tsc clean, observations 3 files 0 problems.
- `python3 -I tools/state.py sync` -> rendered 1 files into pi; `python3 -I tools/state.py check` -> exit 0.
- `python3 -I tools/riglog.py check-plan TASK-72` -> exit 0.
- `git diff --check` -> clean; non-ASCII scan of task-72 and decision-17 files -> none.
- `backlog decision edit decision-7 -s superseded` -> decision-7 status superseded; decision-17 names it and records its three-moments/read-only clause as superseded while its eight-subagent cap and worktree exemption stand.

Plan review:
- Round 1 spec-reviewer: changes needed (2 must-fix: baseline command mismatch and missing transition-scan command; dropped model-wait hot-path numbers; 1 minor; 2 user decisions). Turns 10/12, 361.6s, 27 tool uses, 174.2k tokens. All applied in the revised plan.
- Round 2 spec-reviewer: clean. Turns 8/12, 101.6s, 25 tool uses, 94.1k tokens. Minor plan notes applied (single home for drafting-brief list, card Files clauses, dated baseline snapshot label, deduped fresh-budget clause); two-round budget reached.

Implementation review round 1 (4 reviewers in one message, 20-turn budget):
- spec-reviewer: clean. 9/20 turns, 105.5s, 28 tool uses, 68.7k tokens.
- taste-reviewer: changes needed: 1 must-fix (workflow step-6 sentence placed after `]) {` so unasserted) + 4 minors (review step 5 duplicate delta send; workflow/parallel drafting-brief hand-sync; review step 4 pronoun/outcome; README row 6 possessive; decision lookup duplication). 7/20 turns, 102.4s, 20 tool uses, 62.2k tokens. Must-fix and 4 minors fixed; hand-sync minor dropped with reason (workflow step 1 points at parallel.md as the brief list owner).
- docs-reviewer: changes needed: 1 must-fix (decision-17 must name and supersede decision-7) + 2 minors (review step 5 duplicate launch forms; decision-17/CHANGELOG overstate which graph/README places name fan-out vs resumed handoff). 13/20 turns, 108.6s, 23 tool uses, 94.5k tokens. All fixed.
- test-reviewer: changes needed: 2 must-fix (step-6 sentence unasserted; decision-17 pin only heading/token depth) + 1 minor (reviewing.md A6 pin matched whole file). 7/20 turns, 111.7s, 17 tool uses, 65.1k tokens. All fixed (step-6 moved into phrase array; decision-17 asserts 15 concrete phrases; A6 pin scoped to the A6 line; decision lookup helper hoisted).

Correction checks (resumed reviewer sessions, 8-turn budget):
- taste-reviewer: clean, 3/8 turns, 11.6s, 23 tool uses, 68.1k tokens.
- docs-reviewer: clean, 2/8 turns, 10.9s, 25 tool uses, 100.7k tokens.
- test-reviewer: clean, 2/8 turns, 18.3s, 19 tool uses, 79.5k tokens.

No timed-out commands in any review. Finding outcomes: fixed 14 (6 must-fix, 8 minors) and 2 plan user decisions applied; 1 taste minor dropped with reason (drafting-brief hand-sync); wrong 0; waived 0.

Timing comparison for TASK-72: plan drafting was not fanned out (single-unit plan, one unit, fan-out exemption); the review used fresh reviewers because the resume rule did not exist during the review; the three correction checks used resumed sessions and each returned in 2-3 turns / 11-18s. Against the dated 91-mark 2026-12-25 baseline (dispatch->review 646.9m/8 median 25.5m; plan->plan-review 110.0m/14 median 5.7m), live fan-out wall-time gain stays UNVERIFIED until the next multi-area task. Open observation `20261224T084730Z` (over-400-line single unit has no split path for review batch) is not resolved by TASK-72.

Phases: plan -> plan-review -> plan -> plan-review -> proceed -> review -> verify -> handoff -> commit
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Fan out plan research and drafting and resume review handoffs.

- Workflow step 1 now fans a multi-area sweep to 2 to 4 read-only `Explore` agents in one message with a 25-turn budget and spawns one read-only `Plan` agent per disjoint-file unit in one message from a shared settled-facts brief; the orchestrator verifies each draft and writes the merged plan, card, and graph. `parallel.md` names four moments, the drafting brief contents, and the resume fallback rule.
- Workflow step 6, `review.md` steps 4-5, `reviewing.md` A6, and `implementer.md` resume the implementer session for an accepted must-fix and the raising reviewer session for the correction check with the new revision and only the delta, falling back to a fresh agent only when resume cannot run and reporting the fallback.
- Workflow run-graph branch/loop edges, README Loop definition, graph paragraph, mermaid edge label, and rows 1 and 6 carry the rules. `decision-17` records the choice, rejected alternatives, and UNVERIFIED live-timing limit; `decision-7` is superseded on its three-moments/read-only clause. `tests/rig-fanout.test.mjs` and `tests/rig-graph.test.mjs` pin the rules and fail before the edits. `CHANGELOG.md` carries `### TASK-72`.
- Verified: `node --test tests/rig-fanout.test.mjs tests/rig-graph.test.mjs` 25/25; `npm run check` exit 0 (455 tests, tsc clean, observations 3 files 0 problems); `python3 -I tools/state.py check` exit 0; `check-plan` exit 0; `git diff --check` clean. Reviewers: spec clean, taste/docs/test findings fixed, resumed correction checks clean.
<!-- SECTION:FINAL_SUMMARY:END -->
