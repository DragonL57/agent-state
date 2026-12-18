---
id: TASK-43
title: Remove skills not used by the workflow and legacy copies
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-18T08:52:55Z'
updated_date: '2026-12-18T10:16:07Z'
labels: []
dependencies: []
priority: medium
type: chore
ordinal: 43000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
After the skill audit, four installed skills are never named by the workflow instructions, and the root agents/ and skills/ directories are installer-era copies that survive with no reader. Removing them leaves only the skills the contract, playbooks, or agents route to, and one copy of each agent and skill.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 shared/skills holds exactly the seven workflow-used skills: agent-state, apple-design, browser-sessions, grilling, instruction-craft, project-knowledge, and verify-app
- [x] #2 The root agents/ and skills/ copies and the dead tests/test_review_bench.sh and tests/test_bench_timeout.py are deleted; package.json drops agents/ and skills/ and tests/rig-ui-rules.test.mjs asserts the shared agent copies only
- [x] #3 No tracked file outside CHANGELOG.md and backlog/ names rig-handoff, rig-pickup, rig-update, or skill-observer
- [x] #4 README.md, shared/skills/project-knowledge/SKILL.md, .rig/playbooks/workflow.md, and HARNESS.md no longer reference or describe the removed skills or legacy copies
- [x] #5 The pi home and stale Vibe home hold none of the four removed skills, and sync renders the seven kept skills into ~/.pi/agent/skills
- [x] #6 The Done when gate command passes, covering npm run check, state.py check, the exact skill sets, home absence, package.json, the deleted scripts, and the git grep
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
## Interpretation
A component is used by the workflow when shared/AGENTS.md, a .rig/playbooks/* file, or an agent definition loads it, routes to it, or names it as a step. A README-only mention does not count. Under that test, rig-handoff, rig-pickup, rig-update, and skill-observer are not used; the root agents/ and skills/ copies are installer-era duplicates; tests/test_review_bench.sh and tests/test_bench_timeout.py test bench/ scripts that no longer exist.

## Files
- Delete shared/skills/rig-handoff/, shared/skills/rig-pickup/, shared/skills/rig-update/, and shared/skills/skill-observer/.
- Delete the root legacy copies agents/ and skills/ (including skills/verify-app/assets/drive.py).
- Delete tests/test_review_bench.sh and tests/test_bench_timeout.py, whose bench/ inputs are gone and which npm test does not run.
- shared/skills/project-knowledge/SKILL.md: rewrite the frontmatter description, the "Check stale claims at pickup" heading, and its sentence without the rig-pickup skill or WHAT'S NEXT.
- .rig/playbooks/workflow.md: rewrite step 8 so the handoff is the task notes and final summary, with no "the handoff this harness provides".
- tests/rig-ui-rules.test.mjs: drop the two root-copy cases and keep the shared agent assertions.
- package.json: drop "agents/" and "skills/" from files.
- README.md: update the skills example (14), the session-state sentence (37), the pickup/handoff wrappers sentence (43), workflow table rows 1 and 7, the rig-update sentence (106), and the repository layout legacy lines (178-179).
- HARNESS.md: delete the open installer-era copies item.
- CHANGELOG.md: add the TASK-43 entry under [Unreleased], above the uncommitted TASK-42 entry.
- Outside the repo: delete ~/.pi/agent/skills/{rig-handoff,rig-pickup,rig-update,skill-observer} and the stale ~/.vibe/skills copies of the four; run python3 -I tools/state.py sync.
- The working tree already carries the uncommitted TASK-42 diff; leave it in place.

## Slices
Slices: A only, because the deletion, its references, and the checks form one change.

## Steps
1. Delete the four shared skill directories, the root agents/ and skills/ copies, and the two dead bench scripts.
2. Edit project-knowledge, workflow step 8, tests/rig-ui-rules.test.mjs, package.json, README, HARNESS, and CHANGELOG.
3. Delete the four rendered skill directories in ~/.pi/agent/skills and the four stale ~/.vibe/skills links or dirs; run python3 -I tools/state.py sync.
4. Run the gate command.

## Done when
npm run check && env -u AGENT_STATE_DIR python3 -I tools/state.py check && test "$(ls shared/skills | sort | tr '\n' ' ')" = "agent-state apple-design browser-sessions grilling instruction-craft project-knowledge verify-app " && for s in rig-handoff rig-pickup rig-update skill-observer; do test ! -e "shared/skills/$s" && test ! -e "$HOME/.pi/agent/skills/$s" && test ! -L "$HOME/.pi/agent/skills/$s" && test ! -e "$HOME/.vibe/skills/$s" && test ! -L "$HOME/.vibe/skills/$s"; done && for s in agent-state apple-design browser-sessions grilling instruction-craft project-knowledge verify-app; do test -d "$HOME/.pi/agent/skills/$s"; done && test "$(ls "$HOME/.pi/agent/skills" | wc -l)" -eq 7 && test ! -e agents && test ! -e skills && test ! -e tests/test_review_bench.sh && test ! -e tests/test_bench_timeout.py && ! grep -q '"agents/"' package.json && ! grep -q '"skills/"' package.json && ! git grep -nE 'rig-handoff|rig-pickup|rig-update|skill-observer' -- . ':!CHANGELOG.md' ':!backlog'

## Out of scope
- shared/prompts/duo.md (the explicit /duo slash command) stays; it is user-invoked, not a workflow step.
- TASK-41 (open session pickup) still names rig-pickup. Default: leave it untouched as a task snapshot and report it; alternatives are one Backlog edit to drop the stale lines or closing it.
- TASK-40 contract trim, the queued comment-rule edit in shared/AGENTS.md and agents/taste-reviewer.md, docs/, and any commit or push.
- skill-observer's detailed "When to log" criteria are dropped with the skill; workflow step 9 and observations/README.md keep the store and format. Alternative: fold that section into .rig/playbooks/observations.md before deleting.

## Sketch
No new structure: deletions plus rewritten project-knowledge lines, workflow step 8, README sentences and rows, package file list, test cases, HARNESS item, and a CHANGELOG entry.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Implemented the plan. Deleted shared/skills/{rig-handoff,rig-pickup,rig-update,skill-observer}, root agents/ and skills/, tests/test_review_bench.sh, tests/test_bench_timeout.py; removed the four rendered dirs in ~/.pi/agent/skills and stale ~/.vibe/skills links; ran state.py sync (17 files). Updated README.md, HARNESS.md, package.json, tests/rig-ui-rules.test.mjs, .rig/playbooks/workflow.md, shared/skills/project-knowledge/SKILL.md, and CHANGELOG.md. Gate passed: npm run check (139 pass, 0 fail, typecheck clean, observations 1 file 0 problems), state.py check exit 0, exact seven-skill sets in shared/skills and ~/.pi/agent/skills (count 7), four removed names absent in shared and both homes, root copies and bench scripts absent, package.json without agents/ or skills/, and git grep outside CHANGELOG/backlog empty. Reviews: spec clean (user decision TASK-41 left untouched per plan default); taste clean after fixing 3 wording minors in README.md and project-knowledge; docs clean; test clean.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Removed the four skills no workflow instruction names and the legacy root agents/ and skills/ copies plus dead bench scripts, leaving seven workflow-used skills in shared/skills and ~/.pi/agent/skills. Rewrote the affected README, HARNESS, workflow step 8, project-knowledge, package and test references. Verification: npm run check passes (139 tests, 0 fail, typecheck clean, 0 observation problems), state.py check exits 0, and the full Done when gate passed. Follow-ups: TASK-41 still names rig-pickup as a snapshot and was left untouched; TASK-42 and TASK-43 changes remain uncommitted pending user go-ahead.
<!-- SECTION:FINAL_SUMMARY:END -->
