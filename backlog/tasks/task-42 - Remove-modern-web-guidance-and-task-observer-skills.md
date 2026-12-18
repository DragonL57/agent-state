---
id: TASK-42
title: Remove modern-web-guidance and task-observer skills
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-18T07:50:03Z'
updated_date: '2026-12-18T08:15:57Z'
labels: []
dependencies: []
priority: medium
type: chore
ordinal: 42000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Remove the modern-web-guidance skill from the tracked shared tree and its route, and delete the home-only task-observer orphan skill, per the user's skill review on 2026-12-18.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 shared/skills/modern-web-guidance is deleted including its gitignored INDEX.md and guides corpus; git grep for modern-web-guidance or task-observer outside CHANGELOG and backlog returns nothing
- [x] #2 .gitignore no longer holds the modern-web-guidance corpus block
- [x] #3 ~/.pi/agent/skills holds neither modern-web-guidance nor task-observer
- [x] #4 ~/.vibe holds no modern-web-guidance link and no task-observer skill or hook; its skill-observations data stays
- [x] #5 The gate command passes: npm run check, state.py check, the absence tests and the git grep
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
## Files
- Delete shared/skills/modern-web-guidance/ (tracked SKILL.md and sync.sh; gitignored INDEX.md and guides/).
- shared/skills/agent-state/SKILL.md: remove the fresh-clone sync.sh line.
- shared/AGENTS.md: remove the modern-web-guidance routing row.
- .gitignore: remove the corpus block.
- CHANGELOG.md: add the TASK-42 entry.
- ~/.pi/agent/skills: remove the modern-web-guidance and task-observer copies.
- ~/.vibe: unlink the modern-web-guidance symlink; remove the task-observer copy, hook, hooks.toml entry, and AGENTS.md routing row; keep the skill-observations data.

## Slices
- Single slice: all files form one removal and its checks run together.

## Steps
1. Tracked edits and CHANGELOG entry.
2. Home deletions and Vibe trace removal; run python3 -I tools/state.py sync.
3. Run the gate command.

## Done when
`npm run check && env -u AGENT_STATE_DIR python3 -I tools/state.py check && test ! -e shared/skills/modern-web-guidance && test ! -e ~/.pi/agent/skills/modern-web-guidance && test ! -e ~/.pi/agent/skills/task-observer && test ! -L ~/.vibe/skills/modern-web-guidance && test ! -e ~/.vibe/skills/task-observer && test ! -e ~/.vibe/hooks/task-observer-activation.sh && ! grep -n task-observer-activation ~/.vibe/hooks.toml && ! grep -n modern-web-guidance ~/.vibe/AGENTS.md && test -d ~/.vibe/task-observer/skill-observations && test -d ~/.pi/task-observer/skill-observations && ! git grep -nE "modern-web-guidance|task-observer" -- . ":!CHANGELOG.md" ":!backlog"`

Out of scope: rig-update, the rig-handoff/rig-pickup merge, the comment-rule edit, the instruction-craft workflow line, and deleting the task-observer observation data.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Implementation: deleted shared/skills/modern-web-guidance/ (SKILL.md, sync.sh, gitignored INDEX.md and guides/); removed the routing row in shared/AGENTS.md, the fresh-clone sync line in shared/skills/agent-state/SKILL.md, the .gitignore corpus block; added the CHANGELOG entry; removed ~/.pi/agent/skills/{modern-web-guidance,task-observer}; cleaned the stale ~/.vibe traces (symlink, task-observer copy, hook, hooks.toml block, AGENTS.md row); kept the task-observer observation data at ~/.vibe/task-observer/skill-observations (508K) and ~/.pi/task-observer/skill-observations (152K); ran state.py sync (21 files rendered).

Verification: npm run test 139 pass 0 fail; npm run typecheck clean; check:observations 1 file 0 problems; state.py check exits 0; full TASK-42 gate passed (absence tests, git grep outside CHANGELOG/backlog empty).

Reviews: plan spec-reviewer 9/12 turns 6.3 min, 1 must-fix fixed before build (missed ~/.vibe traces), 1 minor fixed; plan correction spec-reviewer 5/8 turns 3.8 min, 2 minors applied. Wave: spec-reviewer clean 8/20 turns 3.0 min, 1 minor fixed; taste-reviewer clean 5/20 turns 4.1 min, 4 minors fixed; docs-reviewer clean 6/20 turns 2.2 min, 1 minor fixed. No timed-out commands; no finding waived.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Removed the modern-web-guidance skill (tracked skill files, gitignored corpus, routing row, agent-state fresh-clone step, .gitignore block, rendered pi home copy, stale Vibe symlink and routing row) and task-observer (pi home copy, Vibe copy, hook, hooks.toml entry). Kept the task-observer observation data at ~/.vibe/task-observer/skill-observations and ~/.pi/task-observer/skill-observations. Verified with npm run check (139 pass, 0 fail; typecheck clean; observations 0 problems), state.py check, and the gate command. Reviews clean. Uncommitted on main, waiting for the commit go-ahead.
<!-- SECTION:FINAL_SUMMARY:END -->
