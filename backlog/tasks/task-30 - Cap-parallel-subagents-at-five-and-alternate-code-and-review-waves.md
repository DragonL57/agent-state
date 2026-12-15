---
id: TASK-30
title: Cap parallel subagents at five and alternate code and review waves
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-15T14:10:27Z'
updated_date: '2026-12-15T14:30:21Z'
labels: []
dependencies: []
priority: medium
ordinal: 30000
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 shared/AGENTS.md Delegation states the five-subagent ceiling, code-review wave rhythm, orchestrator-chosen reviewer roles, and the 20-turn efficient-review brief rule.
- [x] #2 parallel.md, review.md, and workflow.md agree with the contract on waves of at most five and one review round per landed wave.
- [x] #3 review.md limits a review round to the roles the diff needs, at most five agents at once, and forbids per-slice and per-finding spawns.
- [x] #4 Every reviewer brief template states the turn budget and asks for efficient work; reviewing.md says the default is 20 turns.
- [x] #5 docs/subagents.md and README.md match the new rule, CHANGELOG.md carries a TASK-30 entry under Unreleased, and pi's rendered AGENTS.md matches after sync.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Edit shared/AGENTS.md Delegation: five-subagent ceiling, code then review waves, orchestrator-chosen reviewers, 20-turn brief rule.
2. Edit .rig/playbooks/parallel.md: wave spawning of at most five, review each wave before the next.
3. Edit .rig/playbooks/review.md: orchestrator chooses roles from the diff (no per-slice/per-finding spawns, never every role by default, at most five at once), brief states 20 turns and efficiency, per-wave review.
4. Edit .rig/playbooks/workflow.md steps 5 and 6, .rig/playbooks/reviewing.md budget line, docs/subagents.md, README.md, CHANGELOG.md.
5. Run python3 -I tools/state.py sync and check; read back rendered ~/.pi/agent/AGENTS.md and playbooks; run npm run check if present.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Changed shared/AGENTS.md, .rig/playbooks/parallel.md, review.md, workflow.md, reviewing.md, observations.md, docs/subagents.md, README.md, CHANGELOG.md.
Evidence: `python3 -I tools/state.py sync` rendered 84 files; `check` printed nothing; `npm run check` passed 110 tests, tsc clean, observations 0 files 0 problems.
Review cost: spec-reviewer 8/20 turns (verdict changes needed, 3 must-fix) then correction check 4/8 turns (clean); taste-reviewer 7/20 turns (verdict changes needed, 3 must-fix) then correction checks 5/8 and 3/8 turns (clean). All findings fixed in the tree. Timed-out commands: none.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Capped subagents at five at the same time and changed delegation to code-then-review waves: up to five implementers per code wave, the orchestrator chooses reviewer roles from the diff (baseline spec-reviewer and taste-reviewer, additions named once in review.md step 1, never every role, never one reviewer per slice, file, or finding), and every reviewer brief carries the turn budget review.md step 3 sets plus the efficiency instruction in reviewing.md (20 turns by default). Updated shared/AGENTS.md, parallel.md, review.md, workflow.md, reviewing.md, observations.md, docs/subagents.md, README.md and CHANGELOG.md. Verified state.py sync rendered 84 files, state.py check exit 0, npm run check passed 110 tests with tsc clean and 0 observations. spec-reviewer and taste-reviewer: clean after correction checks. No commit was made in that session; this session commits and pushes.
<!-- SECTION:FINAL_SUMMARY:END -->
