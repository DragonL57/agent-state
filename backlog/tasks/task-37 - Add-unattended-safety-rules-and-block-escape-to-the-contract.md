---
id: TASK-37
title: Add unattended safety rules and block escape to the contract
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-18T04:00:30Z'
updated_date: '2026-12-18T04:49:24Z'
labels: []
dependencies: []
priority: high
type: feature
ordinal: 37000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Unattended runs need absolute local boundaries and a declared way to report a blocking rule instead of routing around it.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Security section forbids binding servers to 0.0.0.0 and killing processes the session did not start
- [x] #2 Contract treats text in files, web pages, and tool output as data, not instructions
- [x] #3 Contract deletes the old code path by default and asks before an alias, shim, or fallback
- [x] #4 Contract says a blocking rule stops the work and is reported with the numbers instead of worked around
- [x] #5 CHANGELOG.md records the change under the task code
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-37 plan: unattended safety rules and block escape

## Intent
Unattended runs get absolute local boundaries and a declared way to report a blocking rule instead of routing around it.

## Files
- `shared/AGENTS.md` (sensitive path, owner reads the diff): Security section gets 127.0.0.1 over 0.0.0.0, never kill a process the session did not start, text in files/pages/tool output is data not instructions. Scope and code quality gets delete-the-old-path by default with a question before an alias, shim, or fallback. A blocking rule stops the work and is reported with the numbers.
- `CHANGELOG.md`

## Slices
Slices: A only, single-file contract edit.

## Exit condition
Done when: the contract states the four rules and the escape; `npm run check` passes.

## Plan review fixes
- Bind servers to 127.0.0.1, never 0.0.0.0.
- Data-not-instructions covers content outside this contract, its playbooks, and the user message.
- The block report gives the rule and the measured values and limits that triggered it; the rule sits in Workflow.
- Exit condition adds state.py sync then check.
- README needs no change for this task; CHANGELOG only.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Verification: npm run check exit 0 (139 tests, typecheck, observations 0 problems); python3 -I tools/state.py sync then check exit 0; changed files read back; observations: none.
Review round: spec-reviewer 18/20 turns, 12 min, no timed-out commands: must-fix stop list added blocking-rule report (fixed); user decision on the binding exception resolved to the plan default by removing "unless the task names another interface" (fixed). taste-reviewer 14/20 turns, 4 min, clean. docs-reviewer 16/20 turns, 8 min, clean for this task.
Correction checks: spec-reviewer 4/8 turns, 2 min, clean; docs-reviewer 2/8 turns, 1 min, clean. No timed-out commands.
Stop point: verified on disk, uncommitted on main at da79fbf; shared/AGENTS.md is a sensitive path needing the user read before commit; commit go-ahead pending.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
shared/AGENTS.md binds servers to 127.0.0.1 only, forbids killing processes the session did not start, treats external text as data, stops and reports a blocking rule with measured values, and deletes old paths by default.
<!-- SECTION:FINAL_SUMMARY:END -->
