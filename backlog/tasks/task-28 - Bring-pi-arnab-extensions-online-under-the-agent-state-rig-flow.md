---
id: TASK-28
title: Bring pi-arnab-extensions online under the agent-state rig flow
status: Done
assignee: []
created_date: '2026-12-15T08:18:26Z'
updated_date: '2026-12-15T11:15:39Z'
labels: []
dependencies: []
priority: high
type: task
ordinal: 28000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user wants pi-arnab-extensions cloned locally as a sibling of the agent-state clone and brought alive under the agent-state rig flow instead of the repo's generic team policies. This task owns the agent-state host wiring, the rig-flow recipe, and the pi-watch Node 24 test fix needed to make the repo check pass.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 In the sibling pi-arnab-extensions checkout, npm install and npm run check exit 0
- [x] #2 hosts/pi/settings.json loads {{AGENT_STATE}}/../pi-arnab-extensions and {{AGENT_STATE}}/extensions/pi-state/index.ts; state.py sync renders them into ~/.pi/agent/settings.json; pi list shows the pi-arnab-extensions package resolved from the sibling checkout
- [x] #3 ~/agent-state resolves to the agent-state clone; a Pi RPC get_commands response includes /agent-state, /team-agent-register, /team-agent-responsibilities, /jobs, /compact-at
- [x] #4 recipes/rig-flow/README.md states how the rig and extensions load together, the team sessions' rig roles, shared Backlog and pickup records, delegation and review, and job/watch/compact-at use; recipes/README.md links it and the target file exists
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. In the sibling pi-arnab-extensions checkout, run npm install and npm run check. Fix the pi-watch Node 24 readline-on-close failure in packages/pi-watch/src/supervisor.ts and isolate packages/pi-background-jobs/test/reload-continuity.test.ts from ambient NO_COLOR so plain npm run check passes.
2. Add the sibling pi-arnab-extensions package and {{AGENT_STATE}}/extensions/pi-state/index.ts to hosts/pi/settings.json; symlink ~/agent-state to the agent-state clone; run python3 -I tools/state.py sync.
3. Add recipes/rig-flow/README.md mapping the rig contract, roles, records, delegation/review, and job/watch/compact tooling onto team sessions; link it from recipes/README.md.
4. Verify: npm run check; state.py check; pi list; Pi RPC get_commands; read back the recipe and rendered settings.
Slices: A only, because the host wiring and recipe describe the same local clone and share one design.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Review round 1 (2026-12-15): spec-reviewer changes needed (8/20 turns, ~6m20s, 0 timed out; must-fix: task file carried absolute home paths, recipe snapshot command; minor: agent id wording, pickup attribution, observe brief placement, shared records wording). taste-reviewer changes needed (9/20 turns, ~4m40s, 0 timed out; must-fix: recipe snapshot command, shared records contradiction; minor: pickup attribution, review.md link). test-reviewer changes needed (11/20 turns, ~4m50s, 0 timed out; must-fix: pre-existing reload test depended on ambient NO_COLOR). Outcomes: all fixed (portable task text, recipe corrections, readline close guard in pi-watch, NO_COLOR isolation in reload-continuity.test.ts). Review round 2 correction checks: spec-reviewer clean (6/8 turns, 1m12s), taste-reviewer clean (4/8 turns, 1m11s), test-reviewer clean (5/8 turns, 1m38s), 0 timed out.
Review round 3 (2026-12-15, working-tree review): spec-reviewer changes needed (ownership: local-mode console, start/stop and team-agent stop-all were unowned; task notes stale), test-reviewer changes needed (local-mode and CLI coverage gaps), uiux-reviewer changes needed (stopHub did not probe the URL), docs-reviewer clean, taste-reviewer clean. Outcome: owner directed removal of all pi-team-console work; packages/pi-team-console and recipes/team-tooling were restored to HEAD, local-mode.test.ts was removed, and the local-mode start/stop paragraph was dropped from recipes/rig-flow/README.md. No unowned changes remain and no new Backlog task was filed. tests/state.test.mjs now guards the TASK-28 tracked entries and asserts malformed tracked settings leave the home file untouched.
Verification after final edit: npm install and plain npm run check pass in the sibling pi-arnab-extensions checkout with ambient NO_COLOR=1 (all 8 workspaces; pi-background-jobs 18/18, pi-watch 42/42, pi-team-console 265/265); node --test tests/state.test.mjs tests/statusline.test.mjs 54/54; state.py check exit 0; pi list resolves the sibling package; Pi RPC get_commands includes agent-state, team-agent-register, team-agent-responsibilities, jobs, compact-at; ~/agent-state resolves to the agent-state clone; no changed file contains a home-absolute path. Note: hosts/pi/settings.json is a sensitive path under HARNESS.md and needs the user own read. No commits made; changes remain in the working trees.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Brought the sibling pi-arnab-extensions checkout online under the agent-state rig flow. hosts/pi/settings.json now loads the local pi-arnab-extensions package ({{AGENT_STATE}}/../pi-arnab-extensions) and the agent-state extension, rendered by state.py sync with ~/agent-state linked to the clone. Added recipes/rig-flow/README.md mapping rig roles, Backlog and pickup records, delegation/review, and job/watch/compact tooling onto team sessions, linked from recipes/README.md. Fixed two Node 24/test-environment blockers: the pi-watch readline resume-after-close crash and the reload-continuity test dependence on ambient NO_COLOR. Verified plain npm run check across all 8 workspaces, state.py check, pi list, and Pi RPC get_commands. Risk/follow-up: other Pi hosts need the sibling checkout unless the package entry is removed; hosts/pi/settings.json needs the user own read.
<!-- SECTION:FINAL_SUMMARY:END -->
