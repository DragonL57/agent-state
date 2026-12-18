---
id: TASK-39
title: Keep project knowledge current and prune rules that stop paying
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-18T04:00:33Z'
updated_date: '2026-12-18T04:49:25Z'
labels: []
dependencies: []
priority: medium
type: feature
ordinal: 39000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Each project needs one compiled knowledge file read before the plan and updated in the same commit, so the next session does not re-derive it. Rules are a cost: when the model or harness changes, replay one doubtful rule and drop it when behavior does not change.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 New shared/skills/project-knowledge/SKILL.md defines the knowledge file convention: read before the plan, update in the same commit when the work changes how the project works, check stale claims at pickup
- [x] #2 Contract metaprompting adds the rule prune replay, and .rig/playbooks/prune.md defines it
- [x] #3 workflow.md step 1 reads the knowledge file when present and step 9 updates it
- [x] #4 README.md and CHANGELOG.md describe the change under the task code
- [x] #5 shared/AGENTS.md Workflow states the knowledge-file read and same-commit update rule
- [x] #6 rig-pickup checks the knowledge file's commands and paths at pickup
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-39 plan: project knowledge file and rule prune

## Intent
A project keeps its compiled facts in one tracked file: read before the plan, updated in the same commit, checked for stale claims at pickup. A rule is a cost: when the model or harness changes, replay one doubtful rule and drop it when behavior does not change.

## Interpretation and defaults
- Knowledge file: `docs/knowledge.md` in a project, one file, short headings, one entry per line; decisions carry a date; no secrets.
- Workflow step 1 reads it when present; step 9 updates it in the same commit when the work changes commands, architecture, gotchas, or decisions.
- New skill `project-knowledge` owns the convention and the stale check; its trigger is the flow step and a direct request about project facts.
- Prune: `.rig/playbooks/prune.md`; contract metaprompting gets the rule-decay bullet. Replay one rule against a recent task tree with and without it, compare events, remove when behavior does not change.

## Files
- `shared/skills/project-knowledge/SKILL.md` (new)
- `.rig/playbooks/prune.md` (new)
- `shared/AGENTS.md` (sensitive path, owner reads the diff): metaprompting bullet; knowledge line
- `.rig/playbooks/workflow.md`: step 1 read, step 9 update
- `README.md`, `CHANGELOG.md`

## Slices
Slices: A only, because shared/AGENTS.md and workflow.md also carry TASK-36 and TASK-37.

## Exit condition
Done when: the new skill and playbook are on disk and read back; `npm run check` passes; state.py sync then check exits 0.

## Plan review fixes
- Stale check lives in shared/skills/rig-pickup/SKILL.md (added to files).
- Knowledge home: a project that names one in README, AGENTS.md, HARNESS.md, or docs uses it; otherwise docs/knowledge.md plus a line in the project AGENTS.md. One home only.
- Prune replay: two worktrees from HEAD (rule kept in one, removed in the other), render each with AGENT_PI_HOME to its own scratch home plus copies of auth.json and models-store.json (deleted after), run the same original task prompt in each with pi --agent-dir <scratch home> --no-session --mode json -p, compare commands run, files changed, and result; drop only when both runs need the same steps and reach the same result; one rule per replay.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Verification: npm run check exit 0 (139 tests, typecheck, observations 0 problems); python3 -I tools/state.py sync then check exit 0; changed files read back; observations: none.
Review round: spec-reviewer 18/20 turns, 12 min, no timed-out commands: must-fix missing acceptance criteria for the shared/AGENTS.md knowledge rule and rig-pickup stale check added as AC #5 and #6; minor prune cleanup made unconditional and check-enforced rule moved into Procedure; fixed. taste-reviewer 14/20 turns, 4 min, clean: prune repetition removed, project-knowledge opening duplication removed, fixed. docs-reviewer 16/20 turns, 8 min: minor CHANGELOG entry now names the shared/AGENTS.md knowledge rule, fixed.
Correction checks: spec-reviewer 4/8 turns, 2 min, clean; docs-reviewer 2/8 turns, 1 min, clean. No timed-out commands.
Stop point: verified on disk, uncommitted on main at da79fbf; shared/AGENTS.md is a sensitive path needing the user read before commit; commit go-ahead pending.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
project-knowledge skill defines the single knowledge file and pickup stale check; prune.md defines the one-rule worktree replay; shared/AGENTS.md, workflow.md, rig-pickup, README, and CHANGELOG updated.
<!-- SECTION:FINAL_SUMMARY:END -->
