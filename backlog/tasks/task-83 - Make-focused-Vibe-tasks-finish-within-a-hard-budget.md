---
id: TASK-83
title: Make focused Vibe tasks finish within a hard budget
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-26T16:20:00Z'
updated_date: '2026-12-26T16:42:00Z'
labels: []
dependencies: []
ordinal: 78000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Prior Vibe sessions spent days on small tasks because review assignments multiplied and corrections restarted full rounds. Local metadata for session 710a4505 records 306 child sessions and 527,597,031 child tokens, with 257 named reviewer sessions versus 5 implementers. TASK-79 and TASK-80 bounded wording and graph corrections, but both left live turnaround unverified. Add an automatic fast path for focused, non-sensitive Vibe work with an executable plan budget, no planning swarm, main-session implementation by default, one targeted review, one delta correction, and no automatic observation upgrades or task expansion. Preserve Pi rendering, security triggers, sensitive-path owner reads, and Git gates.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Focused Vibe plans declare host, child, review, correction, turn, and wall-time budgets; check-plan rejects values above the focused limits and malformed values
- [x] #2 The Vibe procedure defaults focused non-sensitive work to the main session with no planning swarm, at most one implementer and one targeted review, and at most one delta correction; larger or sensitive work keeps the existing gates
- [x] #3 Focused tasks capture observations without automatic upgrades or new tasks, and notes-only closeout does not rerun unchanged code checks
- [x] #4 Regression and read-back tests cover budget boundaries and the Vibe procedure; npm run check and isolated pi,vibe sync/check pass with Pi output preserved
- [x] #5 The task record compares baseline and candidate wall time, child assignments, and available token evidence, marking any unmeasured speedup UNVERIFIED
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
```text
Goal: Make focused Vibe tasks finish within declared assignment and wall-time budgets.
Scope: Add a Vibe-only fast path and check-plan budget validation; preserve Pi rendering, security triggers, owner reads, and Git gates.
Requirements: AC1-AC5: validated budgets, focused dispatch limits, no side quests or notes-only reruns, regression/render evidence, and measured limits.
Files: tools/riglog.py (budget parser/gate); tests/riglog.test.mjs (boundaries); vibe/HARNESS.md (fast path); tests/vibe-agents.test.mjs (read-back); docs/design.md and backlog doc-1 (contract); CHANGELOG.md (TASK-83 entry); TASK-83/TASK-84 records through Backlog CLI only.
Units and waits: A owns all files and waits for none; the main session writes because the parser, procedure, and tests share one contract. Fan-out: one unit.
Routed playbooks: workflow, review, parallel, testing, performance, product, architecture, docs, writing; agent-state skill. agentic-system-design and instruction-craft are unavailable, so canonical procedures are the recorded substitute.
Defaults: Owner approved Vibe only and expedited review for TASK-83. Focused multi-file work keeps one mandatory plan spec-review plus one targeted diff spec-review; caps are children=4, reviews=2, corrections=1, turns=40, minutes=30. The single-file exemption omits Host/Budget. Legacy plans without the pair stay valid.
Out of scope: Pi behavior/render changes, TASK-84 universal installation, host-level spawn enforcement, weaker security/owner-read/Git gates, automatic upgrades, real-home sync, push, and new follow-up tasks.
Risks: check-plan validates declared budgets and sensitive graph files, not actual spawn counts or whether the author called one behavior focused; those remainders are reported and host enforcement is UNVERIFIED. Live speedup is UNVERIFIED without a controlled run. vibe/HARNESS.md needs owner read before sync or commit.
Checks: Red/green budget boundaries, node --test tests/riglog.test.mjs tests/vibe-agents.test.mjs, npm run check, isolated pi,vibe sync/check, Pi baseline preservation, and TASK-83 wall/child/token evidence.
Host: vibe
Budget: mode=standard, children=3, reviews=2, corrections=1, turns=80, minutes=60
```

# TASK-83 implementation plan

## Evidence and product sketch

The owner runs a small task and currently sees planning swarms, reviewer matrices, full-tree correction rounds, and automatic side work. The smallest outcome is a declared budget that stops the task at its cap and names the owner scope decision. Success is observable when the task reaches its Done when command inside the declared caps with no unapproved assignment. The failure path is explicit: budget exhaustion or scope growth stops for the owner instead of creating assignments or tasks.

Baseline context, not a controlled benchmark: `python3 -I tools/riglog.py brief` reported 143 marks, 20 sessions, 231 child sessions, 14 tasks, median 75.153 min, and 333,555,554 tokens over 14 days. Prior root session 710a4505 had 306 child sessions and 527,597,031 child tokens, with 257 named reviewer sessions versus 5 implementers. TASK-78 recorded 155 assignments in 10 waves and about 9.5 hours to push. These windows overlap and measure different work.

Performance sketch: the workload is one focused, non-sensitive behavior up to 400 changed lines. The hot path is review assignment multiplication and full-tree re-review, not CPU. Remove work first: no planning swarm, no specialist matrix, no automatic observation upgrade, and no unchanged-tree re-review. Then add the plan gate. Ten focused tasks use independent ledgers and per-task caps; no queue, service, cache, or dependency is added. A controlled seven-run wall-time comparison is not claimed; TASK-83 records one candidate run and leaves live improvement UNVERIFIED.

Architecture: `tools/riglog.py` owns budget parsing and validation. The Backlog Implementation Plan is the input; `check-plan` errors are the output before build. `vibe/HARNESS.md` owns the Vibe dispatch procedure and the sensitive-path list used for focused refusal. No new component, store, service, dependency, or public spawn wrapper is added. Actual `agents.spawn` enforcement remains outside this patch.

## Budget contract

Host and Budget are optional together; plans with neither keep legacy behavior. `Host:` accepts only `vibe`; every other value is an error, so this patch adds no Pi declaration surface. The lines are valid only as line-anchored entries inside the opening ```text plan-readiness card, the first text fence containing `Goal:` in the Implementation Plan. A line-anchored Host or Budget outside that card is an error. Inline backticked grammar and prose mentions are ignored. Each line may occur once inside the card, and Host and Budget must occur together there. This makes the exemplar valid and prevents fenced examples or the grammar paragraph from being parsed as declarations.

Budget syntax is `Budget: mode=standard|focused, children=N, reviews=N, corrections=N, turns=N, minutes=N`, with exactly those six keys in that order. Every value is a positive integer; zero, negatives, duplicates, unknown keys, missing keys, and malformed values are errors. Children is the cap on all child assignments, including correction re-reviews. Reviews counts initial plan and diff reviews only. Corrections counts re-reviews and is included in children, not reviews. Children must be at least reviews plus corrections. The single-file exemption does not use Host/Budget and keeps its existing zero-review behavior.

For both modes, the sum of graph unit turns must be no greater than Budget turns. Standard mode keeps the existing gates and has no focused numerical ceilings. Focused mode requires exactly one graph unit, children<=4, reviews=2 (one mandatory plan spec-review and one targeted whole-diff spec-review), corrections<=1, turns<=40, and minutes<=30. The remaining child slot above reviews plus corrections permits at most one implementer; the main session uses fewer children. A focused graph that names any path in the Vibe owner-read sensitive list is refused and must use standard mode. The orchestrator owns the remaining one-behavior/400-line classification, records it, and reports it; check-plan cannot infer that judgment or actual spawn counts.

TASK-83 uses standard mode because it touches sensitive `vibe/HARNESS.md` and shared validation. Its expedited owner-approved budget is three total children (plan spec-review, final-diff spec-review, and at most one correction check), two initial reviews, one correction, 80 turns, and 60 minutes from plan approval. The first plan correction consumes the one allowed correction; any further correction stops for the owner.

## Steps

1. Record the revised plan through the Backlog CLI, run `python3 -I tools/riglog.py check-plan TASK-83`, mark `plan`, and resume `task83-plan-spec` for the single allowed correction check with only the review dispositions and revised delta. After a clean verdict, mark `plan-review --status ok --lock-scope`.
2. Add failing CLI cases to `tests/riglog.test.mjs` for valid focused and standard plans; every focused ceiling; exact reviews=2 and children lower bounds; zero/negative/malformed/duplicate/missing fields; Host values other than vibe; opening-card placement, duplicates, outside-card and inline-grammar handling; sensitive graph-file refusal; graph unit/turn sums; and legacy plans without Host/Budget. Run them red.
3. Implement the smallest opening-card parser and validator in `tools/riglog.py`, reusing `plan_section`, `parse_plan_graph`, and integer helpers. Keep the Vibe sensitive list in one owned place and add a read-back assertion that the validator and `vibe/HARNESS.md` agree. Run the focused cases green.
4. Replace the Vibe dispatch scope with the automatic focused path: main-session default, no planning swarm, at most one implementer, the mandatory plan spec-review and mark/lock chain, one targeted whole-diff spec-review, and one delta correction. Single-file exemption behavior is unchanged. Sensitive or large work uses standard gates. Capture observations without automatic upgrades or new tasks. Notes-only closeout does not rerun unchanged code checks; code or instruction edits rerun affected checks. State the host-enforcement and author-classification boundaries.
5. Update and replace the dispatch-scope read-back assertions in `tests/vibe-agents.test.mjs` so they pin the exact new section wording rather than the removed phrases. Update `docs/design.md`, authoritative Backlog `doc-1` through `backlog doc update` (including header ownership for TASK-83 AC1-AC5), and `CHANGELOG.md`. Do not edit `pi/`, `.rig/`, `extensions/`, or `vibe/overlay.json`.
6. Run focused tests, `npm run check`, `git diff --check`, and isolated temporary-home `pi,vibe` sync/check with Pi baseline preservation. Read the full diff and resume the same spec-reviewer for the approved final review, which is an initial diff review rather than a correction. Any finding that needs another correction stops for the owner because the one correction was spent on the plan. Record actual wall time, child assignments, and available token evidence in TASK-83; mark unmeasured improvement UNVERIFIED.
7. Finalize acceptance criteria through the Backlog CLI. Stop before real-home sync or commit for the owner's read of the exact sensitive diff and current manifest. Do not push.

### Graph

```rig-graph
A | files=tools/riglog.py,tests/riglog.test.mjs,vibe/HARNESS.md,tests/vibe-agents.test.mjs,docs/design.md,backlog/docs/specs/vibe-host.md,CHANGELOG.md | waits=none | check=node --test tests/riglog.test.mjs tests/vibe-agents.test.mjs && npm run check | isolation=shared | turns=80
```

Fan-out: one unit, because the main session owns the shared budget parser, Vibe procedure, and their regression tests under the expedited review approval.

Done when: `node --test tests/riglog.test.mjs tests/vibe-agents.test.mjs && npm run check` passes, isolated `pi,vibe` sync/check and Pi preservation pass, and TASK-83 records actual budget evidence with unverified claims named.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Owner scope decision: Vibe only for TASK-83. Expedited review approved: one spec-reviewer for the plan and one for the final diff, with no specialist child swarm; the orchestrator runs focused/full checks and before/after measurements. Sensitive-path owner read, security rules, and Git gates remain unchanged. Separate follow-up TASK-84 is To Do for a universal instruction-led rig install and is out of scope here.

Plan review 1 (task83-plan-spec): changes needed; 10/12 turns, about 15 minutes (precise wall time UNVERIFIED), no timed-out commands. Accepted five must-fix findings: keep focused plan spec-review and define mark/lock interaction; reject zero numeric fields and keep the single-file exemption outside the budget grammar; anchor Host/Budget to the opening readiness card; define standard graph-turn consistency as sum(unit turns)<=Budget turns; refuse sensitive graph files in focused mode and label remaining mode classification author-declared. Accepted the read-back update minor. Chose the reviewer-recommended conservative default to refuse Host values other than vibe; legacy Pi plans without Host/Budget remain unchanged. Doc-1 header ownership will name TASK-83 for the new throughput criteria.

Plan correction check (same task83-plan-spec): clean; 4/8 turns, no timed-out commands. All five must-fix findings settled. This consumed the one allowed correction; the final diff review remains an initial review, and any further correction stops for the owner.

Build evidence: budget CLI test red at tests/riglog.test.mjs:458 because declarations were ignored, then green; Vibe read-back red at tests/vibe-agents.test.mjs:1323 because the focused budget text was absent, then green. Full riglog 59/59, Vibe 24/24, combined focused 83/83. Backlog doc update renamed doc-1 and treated a file path as a directory; content was updated through the CLI, then the original backlog/docs/specs/vibe-host.md path was restored by rename only because the CLI supports directory paths but not custom filenames. No document content was edited outside the CLI.

Final diff review (same task83-plan-spec): clean, no must-fix or minor findings; 8/12 turns, reviewer wall estimate about 25 minutes (not precise), no timed-out commands. Approval covers the 7-file pre-closeout diff (267 insertions, 11 deletions) and the TASK-83 record before these closeout notes. Verification: focused 83/83; npm 587/587 plus typecheck and observations 3 files/0 problems; isolated combined sync/check rendered 168 Pi and 15 Vibe files with 189 Pi entries; explicit-pi and omitted-selector Pi manifests identical; unselected Vibe homes empty; Pi/.rig/extensions/overlay zero diff; git diff --check clean. Candidate evidence: request 2026-12-26T16:16:13.444Z to final review 2026-12-26T16:40:39.008Z = 24m25.564s; plan approval 16:30:41.568Z to final review = 9m57.440s. Assignments: 1 unique child session, 3 review assignments (plan, one correction, final diff), 0 implementers; initial reviews=2 and corrections=1, within the standard caps children=3/reviews=2/corrections=1. Child metadata reports 1,711,517 tokens and 16.6 minutes across those turns. Root listing reports 21,882,865 tokens session-wide, including earlier requests, so TASK-83-only root tokens are UNVERIFIED. Baseline context remains riglog median 75.153 min/333,555,554 tokens/231 children across 14 tasks and prior root 306 children/257 named reviewers versus 5 implementers; different work and uncontrolled windows mean no controlled speedup claim. AC5 comparison is recorded here. Host spawn enforcement and controlled live speedup remain UNVERIFIED.

Stopped: sensitive-path owner read is required before sync or commit. Options: approve the local TASK-83 commit after reading /tmp/task83-owner-read.md, /tmp/task83-sensitive.diff, and /tmp/task83-full.diff, or reject and leave the work uncommitted. Next: owner read and decision. No real-home sync or push is requested.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Implemented the Vibe-only focused budget path and check-plan validation, with sensitive-file refusal, mandatory plan and diff spec reviews, one delta correction, and no automatic side quests or notes-only reruns. Focused tests passed 83/83; full npm passed 587/587 plus typecheck and observations; isolated pi,vibe renders preserved all 168 Pi files and produced 15 Vibe files. Final spec-review was clean. Candidate reached review in 24m25.564s with one child session and three review assignments; this is not a controlled speedup claim. Owner read of sensitive vibe/HARNESS.md and the exact final manifest remains required before sync or commit. Host spawn enforcement and controlled live speedup remain UNVERIFIED. TASK-84 landed separately as 0fa4d1b.
<!-- SECTION:FINAL_SUMMARY:END -->
