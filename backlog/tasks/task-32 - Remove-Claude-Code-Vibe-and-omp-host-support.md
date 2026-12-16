---
id: TASK-32
title: Remove Claude Code, Vibe and omp host support
status: Done
assignee: []
created_date: '2026-12-16T07:18:02Z'
updated_date: '2026-12-16T08:50:07Z'
labels: []
dependencies: []
priority: high
ordinal: 32000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The rig should run on pi only. Drop every Claude Code, Vibe and omp adapter, renderer, plugin, statusline, extension, host config and documentation claim while preserving all pi functionality and the uncommitted TASK-31 instruction trim.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 tools/state.py renders, syncs, checks and reports pi only; pi contract append, settings merge, agents, prompts, skills, HARNESS.md, snapshot, pull, status and check behavior stay intact
- [x] #2 tests/state.test.mjs covers pi only and npm run check passes with no removed-host test files
- [x] #3 README, HARNESS.md, docs, shared instructions and CHANGELOG state the pi-only setup and no live doc claims support for removed hosts
- [x] #4 No live Claude Code, Vibe or omp support remains in hosts, plugin, statusline, promptimize, translate.ts, config.json, state.py, extensions/pi-state, package.json or .gitignore
- [x] #5 state.py sync renders the pi home, check exits 0, hosts prints only pi, and removed-host residual grep and hermetic check pass
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Snapshot: HEAD 422b391 plus the uncommitted TASK-31 instruction-trimming changes; preserve those changes and build on top. Confirm branch main and dirty tree before editing.

Goal: remove Claude Code, Vibe, and omp host support from agent-state. Keep every pi feature: pi contract with hosts/pi/AGENTS.append.md, pi settings merge, agents, prompts, skills, HARNESS.md, snapshot/secret/task-code rules, pull/status/snapshot/push/sync/check/hosts.

Slices:
S1 core manager and its tests: tools/state.py; tests/state.test.mjs; delete config.json; edit extensions/pi-state/core.ts and index.ts (live /agent-state command description plus comments, not comments only). In tools/state.py rewrite the module docstring and CLI description pi-only; trim HOST_ONLY to pi and repo-generic entries (keep .env, auth.json, trust.json, models-store.json, settings.json, sessions/, npm/, git/, bin/, node_modules/, caches, observations/local/, downloads/, .last-cleanup; remove Claude projects/plugins/todos/history/shell-snapshots/file-history/backups/statsig/debug/ide/paste-cache/session-env, Vibe config.toml/hooks.toml/trusted_folders/vibehistory/cache.toml/logs/locks/shell-tool/worktrees/skills-registry-cache/connector caches, omp config.yml/mcp.json/profiles). Remove CLAUDE/VIBE/OMP paths, claude_agent, vibe_agent, _toml_string, _toml constants/maps, omp_agent, claude_settings_sync, _render_claude/_render_vibe/_render_omp, VIBE/OMP/CLAUDE tool maps, DROPPED_TOOLS, VIBE_MARKER/VIBE_MAX_INSTRUCTION_CHARS/TOML_FORBIDDEN, STATUSLINE/STATUSLINE_SOURCE and output-styles rendering, multi-host config/AGENT_STATE_HOSTS selection. Delete every now-unused helper and constant: _frontmatter, PI_ONLY_SKILLS, _link_skill, _drift_agents, _drift_skills, _drift_harness if only pi can use it (keep what pi drift needs). Delete one-key host indirection: no HOST_HOMES, DEFAULT_HOSTS, RENDERERS, _require_host, _hosts, always-pi loops; bind one pi home via pi_home() reading AGENT_PI_HOME, call the pi renderer directly from sync/pull, make drift yield paths, keep AGENT_STATE_TEST guard requiring AGENT_PI_HOME. Keep the `hosts` verb printing state path, hosts: pi, pi home, origin. Rewrite tests/state.test.mjs to pi-only coverage: fixture with hosts/pi and shared pieces; drop Claude/Vibe/omp rendering/config/statusline/translation tests; keep snapshot/push/secret/task-code/observation/settings/HARNESS/drift/status/hosts/pull/check/clone-inside-home tests, including drifted file beside git summary, template of host-only file trackable, hosts default output, and rendered file target-exists check for pi. Check: node --test tests/state.test.mjs && npm run typecheck.
S2 remove host assets and package wiring: delete .claude-plugin/marketplace.json, plugin/, hosts/claude/, hosts/vibe/, hosts/omp/, shared/statusline/, extensions/promptimize/, extensions/pi-state/translate.ts, tests/hook.test.mjs, tests/statusline.test.mjs, tests/translate.test.mjs; edit package.json description/keywords/files to pi only (remove plugin, .claude-plugin, promptimize), .gitignore remove only Claude/Vibe/omp host-specific blocks while keeping `/decisions/` and shared tail rules, rewrite the settings.json comment to name only hosts/pi/settings.json. Check: node --test tests/*.test.mjs.
S3 instruction files pi-only: shared/skills/agent-state/SKILL.md rewrite to pi-only commands/renderer/two-halves; shared/AGENTS.md agent-state tool-routing row and any host-support claims; .rig/playbooks/parallel.md remove the Claude Code worktree.baseRef sentence and keep the pi rule; edit shared/agents/uiux-reviewer.md and its shipped mirror agents/uiux-reviewer.md only where host paths appear (root agent copy is a named S3 exception to the orphan rule, pinned by rig-ui test); keep browser-sessions Claude profile note (D3). Check: node --test tests/rig-ui-rules.test.mjs and read-back shared/skills/agent-state/SKILL.md.
S4 README, HARNESS, CHANGELOG: README.md rewrite as pi-only rig with pi setup/render rules, layout, development guards and history, dropping the docs/subagents.md reference; HARNESS.md rewrite pi-only open items and settled decisions, preserve the Sensitive paths section unchanged, keep live pi open items (pi-side drift coverage, npm pack ships hosts but not shared, root agents/skills orphans), drop removed host notes; CHANGELOG.md add TASK-32 entry under Unreleased above TASK-31. Check: read-back each file + git diff --check + grep for live removed-host claims.
S5 docs pi-only: delete docs/subagents.md (Claude Code parallel-work guide that duplicates playbooks; README drops the reference in S4); rewrite docs/design.md pi-only (one tree one host, resolution, settings, commands, rendering guarantees); rewrite docs/rendering.md pi-only render/check runbook (drop the dated four-host audit history and host-specific commands); edit docs/security.md host-local list to pi/repo-generic entries. Check: read-back docs/*.md + git diff --check + grep for live support claims.
S6 integration and close: after Wave 2 lands run npm run check, python3 -I tools/state.py sync (updates live ~/.pi/agent as the intended pi sync), python3 -I tools/state.py check, python3 -I tools/state.py hosts, inspect rendered pi home, run hermetic sync/check with a temporary AGENT_PI_HOME, run a whole-tree residual grep over in-scope paths for removed-host terms (allowing D3 third-party paths and historical Backlog/CHANGELOG entries), verify TASK-31 uncommitted changes are still intact via git status/diff, update TASK-32 notes, check ACs, mark Done, report uncommitted state.

Waves: Wave 1 = S1 only (core behavior and tests land before docs and deletions reference it). Wave 2 = S2, S3, S4, S5 in parallel (disjoint files, max four subagents). Wave 3 = S6 orchestrator integration/verify/finalize.

Reviews: the orchestrator chooses reviewers from each diff (review.md step 1). Baseline spec-reviewer and taste-reviewer each landed wave; add docs-reviewer for Wave 2 docs/instructions; plan test-reviewer for Wave 1's behavior and rewritten test suite; the owner performs the required read for sensitive-path changes (tools/state.py, hosts/**, shared/AGENTS.md, HARNESS.md sensitive paths) before closing. Each wave is reviewed before the next; where a slice exceeds E1 400 changed lines, split review into named <=400-line subsets and keep the round under five agents.

Open decisions and defaults:
D1 Home cleanup: leave existing rendered files under ~/.claude, ~/.vibe, and ~/.omp untouched; do not delete user home data. Report which leftover files exist; owner may request cleanup separately.
D2 Config: delete tracked config.json and AGENT_STATE_HOSTS support; single pi host is the manager behavior. Keep the `hosts` verb printing state, hosts: pi, pi home, origin.
D3 Third-party skill docs: leave upstream skill material (shared/skills/apple-design/README.md, apple-design GEMINI.md/.cursorrules, instruction-craft CLAUDE.md examples, browser-sessions Claude profile note) untouched; remove host-support claims, paths, setup, and renderer/plugin wiring owned by agent-state.
D4 Orphans: keep root agents/ and skills/ copies out of scope except the named S3 mirror agents/uiux-reviewer.md; keep tests/test_review_bench.sh out of scope, not host support.
D5 Git: leave all changes uncommitted unless the user asks; no commit or push.
D6 docs/subagents.md: delete; rules live in the playbooks, README drops the reference. docs/rendering.md: rewrite as the pi-only render/check runbook, dropping the historical four-host audit.

Out of scope: TASK-31 existing uncommitted changes (preserved), historical Backlog tasks and old CHANGELOG entries, existing ~/.claude/~/.vibe/~/.omp home files, third-party skill content (D3), root agents/skills orphans (D4), unrelated observation/bench tooling.

Sketch: state.py today binds SHARED, PI, CLAUDE, VIBE, OMP; each renderer/agent translator and drift branch is host-specific. Remove all but PI and SHARED; pi renderer stays identical (contract+append, HARNESS, agents, prompts, skills copy, settings merge). State check/status/sync lose host registry/loops and report pi only. Tests become a single temp AGENT_PI_HOME fixture. Host dirs, plugin, statusline, promptimize, and translate.ts are deleted; package/config/gitignore/docs/instructions stop advertising or referencing them.

Exit condition: Done when `npm run check && npm run typecheck && python3 -I tools/state.py sync && python3 -I tools/state.py check && python3 -I tools/state.py hosts && backlog task view TASK-32 --plain | grep -q "Status: ✔ Done"` succeeds, `hosts` prints only pi, and the S6 residual-reference grep and hermetic check pass.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Wave 1 S1 landed: pi-only tools/state.py, tests/state.test.mjs, extensions/pi-state/core.ts and index.ts; deleted config.json. Implementer spawn failed with API 429, so the orchestrator wrote the slice (defect recorded).
Wave 1 reviews: spec-reviewer changes needed (missing task priority) -> fixed with Priority: High -> correction clean (4 turns, 33s); taste-reviewer clean (9 turns, 3.3 min); test-reviewer changes needed (token rewrite and removed-host-home ignore coverage) -> fixed -> correction clean (4 turns, 117s). Wall clock: 3.7 min spec, 3.3 min taste, 2.8 min test; no timed-out commands. Defect: first reviewer launch stopped externally at 63s before output; rerun succeeded.
Wave 2 S2-S5 landed with four implementers: host assets and wiring deleted; package.json and .gitignore pi-only; shared instructions, README, HARNESS, CHANGELOG, and docs rewritten pi-only; docs/subagents.md deleted. S3 implementer hit its 22-turn limit while wrapping up; all named files landed and were verified.
Wave 2 reviews: spec-reviewer clean (12 turns, 3.5 min); docs-reviewer clean (7 turns, 4.6 min); taste-reviewer changes needed (configure behavior drift across docs vs extension) -> fixed -> correction clean (5 turns, 50s). Docs minors fixed too (configure stop, AGENT_STATE_TEST guard scope, HARNESS root-copy wording, SKILL HARNESS sourcing, .gitignore /cache/ and root /settings.json). No timed-out commands.
Wave 3 verification: npm run check 76 tests pass, typecheck clean, observations 0 files 0 problems; python3 -I tools/state.py sync rendered 21 files into the live pi home; check exit 0; hosts prints state, hosts: pi, pi home, origin; hermetic temp AGENT_PI_HOME sync rendered 22 files and check exit 0; removed paths all absent; residual word-boundary grep hits only allowed items (D3 third-party skill text, historical and TASK-32 CHANGELOG entries, tests/state.test.mjs negative assertions, out-of-scope test_review_bench, mistral model provider names, pi package names in hosts/pi/settings.json); TASK-31 uncommitted changes intact; HEAD remains 422b391 with no commits; working tree dirty with 84 status entries.
Sensitive-path owner read pending before closing TASK-32: tools/state.py, deleted hosts files, shared/AGENTS.md S3 rows.

Update: owner confirmed reading the sensitive-path diff and asked to push. All five acceptance criteria verified and checked.

Commit-time fix in tools/state.py (single-file exemption, 4 lines): inspect_json now skips a tracked JSON file that was deleted from the working tree, so snapshot can commit the removed host assets. Verified with node --test tests/state.test.mjs 29 pass and the snapshot itself.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
TASK-32 removed Claude Code, Vibe and omp support and left pi as the only host. tools/state.py and tests/state.test.mjs now render, sync, check and report the pi home from shared/ plus hosts/pi/; the pi contract append, settings merge, agents, prompts, skills, HARNESS.md, snapshot, pull, status and check behavior are preserved. Deleted removed host assets and wiring, config.json and docs/subagents.md; rewrote package.json, .gitignore, README, HARNESS, CHANGELOG, docs and shared instructions pi-only. Verification: npm run check 76 tests pass, typecheck clean, observations 0 files and 0 problems; sync rendered the live pi home and check exited 0; hosts prints only pi; hermetic sync/check passed; residual grep hits only allowed exceptions.
<!-- SECTION:FINAL_SUMMARY:END -->
