---
id: TASK-51
title: Cut pi token surface and run feature streams in parallel
status: Done
assignee: []
created_date: '2026-12-21T07:40:05Z'
updated_date: '2026-12-21T08:36:49Z'
labels:
  - rig
  - performance
  - workflow
dependencies: []
priority: high
type: enhancement
ordinal: 49000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The rig burns tokens and time on every session: pi sends 101 tool schemas per request (151,643 JSON chars), every reviewer loads all extension tools, and the parallel flow serializes independent features into five-sized waves. Cut the default tool surface with measured config levers and let independent Backlog tasks run as concurrent feature streams reviewed in one batch.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Main pi requests expose the lean surface: launcher defaults MCP_DIRECT_TOOLS=__none__ and PI_BG_FEATURES=process when unset, tracked settings disable builtin codemode and tool-search, tracked subagents.json uses compact tool descriptions, disables SubagentWorkflow, and caps concurrency at 8; an explicit environment value still wins.
- [x] #2 tools/state.py renders hosts/pi/subagents.json and hosts/pi/bin/pi (mode 0755) with drift coverage, anchors .gitignore bin/ as /bin/, prevalidates all tracked and home JSON before any write, and refuses malformed or mis-shaped JSON without writing.
- [x] #3 Agent definitions keep hook extensions and exclude tool-bearing packages only: read-only reviewers exclude mcp-adapter, background-tasks, rpiv-todo, hashlin, and builtin helpers; implementer keeps hashlin; uiux-reviewer keeps mcp-adapter with mcp__* tools; browser-sessions documents proxy calls and cold-cache fallback.
- [x] #4 parallel.md, review.md, workflow.md, workspaces.md, and shared/AGENTS.md support concurrent independent feature streams: plan cap counts implementers and reviewers (default five, up to eight when every stream owns branch/worktree/workspace), shared-checkout streams run alone, one explicit current-turn go-ahead names every planned worktree/workspace while destroy keeps its own, landed streams review while others run, and batch review respects the 400-line cap with one verdict per tree.
- [x] #5 Docs, README, CHANGELOG, package files, and a Backlog decision record the token surface and stream flow; tests cover render, stable launcher behavior, config, agent scopes, and flow rules; npm run check passes and tools/measure_surface.py measures 28 tools / 40,255 tool chars / 56,220 body chars (including the Exa websearch tool) against the 101 / 152k / 174k baseline.
- [x] #6 The user reads the sensitive-path diff (hosts/**, tools/state.py, shared/AGENTS.md) before sync or commit, and the synced pi home passes state.py check.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-51 plan: cut pi token surface and run feature streams in parallel

## Context and interpretation

The rig is token-hungry and slow in two measurable places. First, pi 1.10.0 sends every tool schema in the API request: the current home exposes 101 tools (151,643 JSON chars, 173,580-char mock request body). The 64 deferred MCP tools are not free, and every role loads extension tools it never uses. Second, the parallel flow uses five-subagent waves that wait for review before starting independent work, so separate Backlog tasks serialize even when their files do not collide.

This task has two outcomes: a lean default pi tool surface delivered from tracked files, and concurrent feature streams where each ready Backlog task runs beside the others and a landed stream or batch takes one review round. Full contract trimming stays out of scope as the still-undone TASK-40; this plan edits `shared/AGENTS.md` only for the delegation and concurrency rules the stream flow needs.

## Product sketch

- **User and job**: the owner running pi on this machine wants cheaper, faster sessions and several features delivered in one session without manual wave coordination.
- **Current workaround**: run one Backlog task at a time, or split one task into five-slice waves and wait for each wave's review before starting the next, while paying for 101 tool definitions on every main request and 25 tools in each subagent.
- **Smallest end-to-end outcome**: a session starts with 27 tools and compact subagent descriptions, still reaches MCP through the `mcp` gateway or namespace proxies, and can plan several independent Backlog tasks as feature streams that run together and review in one round.
- **Non-goals**: trimming the whole contract (TASK-40), removing workspace or worktree approval gates, auto-merging branches, changing pi or package versions, fixing drift coverage for agents, prompts, and skills.
- **Success signal**: the repo's `tools/measure_surface.py` mock request drops from 101 tools / 151,643 tool chars / 173,580 body chars to about 27 / 37,185 / 53,122; subagent definitions load only the extensions their role needs; stream and batch review rules are in the playbooks and tests; `npm run check` passes after sync.
- **Failure path**: a missing MCP tool goes through `mcp` or the server namespace proxy documented in `browser-sessions`; an explicit non-empty `MCP_DIRECT_TOOLS` or `PI_BG_FEATURES` value wins over the launcher default; malformed or mis-shaped tracked JSON refuses `sync` before any write to the home; a missing role tool is fixed by naming the extension in that agent's frontmatter while keeping hook extensions loaded.

## Decisions and defaults

- **MCP direct tools**: the tracked launcher `~/.pi/agent/bin/pi` defaults `MCP_DIRECT_TOOLS=__none__` when unset and keeps any explicit value, including an empty one (`${VAR=default}` not `:-`). This removes 64 deferred MCP schemas from every request (`mcp` gateway plus `mcp__chrome_devtools`, `mcp__exa`, `mcp__llm_wiki` stay). Adapter JSON cannot remove deferred tools because the adapter registers them whatever `directTools` is set to.
- **Background features**: the same launcher defaults `PI_BG_FEATURES=process`, keeping `bg_run`, `bg_status`, `bg_logs`, and `bg_kill` while dropping `fusion_*`, delegate, and attested tools. The package stays installed so the foreground test/server workflow works; an explicit value still restores more features.
- **Built-in tool helpers**: tracked `hosts/pi/settings.json` appends `-builtin:codemode` and `-builtin:tool-search` to the additive `extensions` list, removing both tools from the default surface. `defaultTools` stays `["read", "bash", "write"]`; the additive extension list still adds tracked and installed extensions.
- **Subagent settings**: tracked `hosts/pi/subagents.json` holds `defaultMaxTurns: 20`, `toolDescriptionMode: "compact"`, `workflowsEnabled: false`, `maxConcurrent: 8`, and `maxConcurrentForeground: 8`. No `workflowToolExposure` key: with workflows disabled the tool is never registered. `maxConcurrent`/`maxConcurrentForeground` cap subagents outside the prose to the plan ceiling.
- **Role extensions**: keep hook extensions loaded (such as `pi-permission-system`) and drop only tool-bearing extensions. Read-only reviewers and `fallback-runner` keep the default extension set and exclude `pi-mcp-adapter`, `pi-background-tasks`, `rpiv-todo`, `pi-hashline-edit-pro`, `builtin:codemode`, and `builtin:tool-search`. The implementer excludes `pi-mcp-adapter`, `pi-background-tasks`, `rpiv-todo`, `builtin:codemode`, and `builtin:tool-search`, keeping `pi-hashline-edit-pro` for anchored edits and hook extensions. `uiux-reviewer` keeps `pi-mcp-adapter` and hooks, excludes the other tool packages and `builtin:tool-search`, and uses `tools: read, bash, mcp__*`.
- **Launcher provenance**: `hosts/pi/bin/pi` is a copy of the pi 1.10.0 managed launcher with the two env defaults added; its header and `docs/rendering.md` state the refresh rule (copy the new managed launcher on a pi upgrade and keep the defaults). Git stores mode `100755`, `sync` renders `0755`, and drift checks text and executable bit.
- **Tracked render paths**: `.gitignore` changes `bin/` to `/bin/` so the tracked `hosts/pi/bin/pi` is not ignored while the home's root `bin/` stays host-only. `tools/state.py` renders `subagents.json` with the settings merge rule minus additive keys and refuses malformed or mis-shaped JSON. `_render_pi` prevalidates and plans every tracked JSON merge before writing any file, so a malformed tracked or home JSON leaves the whole home unchanged. Missing sources are skipped, matching other renders.
- **Feature streams**: a feature stream is one ready Backlog task with its task code, branch or workspace, file set, check command, implementer, and review. Independent streams run at the same time; overlapping files merge into one stream or wait. A shared-checkout stream runs alone (no concurrent editing stream) because `agent-state snapshot` stages the whole tree; concurrent streams each own a branch/worktree or rig workspace. The plan's cap counts all active subagents (implementers and reviewers): default five, up to eight when every stream owns a branch or workspace and the plan names the number; reserve slots for the review round. Worktree creation and workspace create/destroy keep the user's explicit go-ahead in the current turn: ask once naming every worktree/workspace the batch needs, and keep destroy's own go-ahead. A landed worktree/workspace stream has its auto-committed `pi-agent-*` branch or workspace branch reviewed while others run; a batch whose combined diff fits reviewing.md E1's 400-line cap gets one review round with one brief, and each stream/tree gets its own verdict line under A5. A larger batch splits into rounds by stream or under-cap group.
- **Pinned wording**: keep the workflow headings, README step rows, review budget sentence, reviewing contract sentence, worktree paragraph, route lines, and test-pinned contract bullets. Update tests only for behavior this task changes.

## Files

- `.gitignore`: anchor the root `bin/` ignore as `/bin/`.
- `hosts/pi/bin/pi` (new, mode 0755): tracked pi 1.10.0 launcher copy with `MCP_DIRECT_TOOLS=__none__` and `PI_BG_FEATURES=process` unset-only defaults.
- `hosts/pi/subagents.json` (new): compact subagent settings, workflows off, concurrency cap 8.
- `hosts/pi/settings.json`: add `-builtin:codemode` and `-builtin:tool-search` to `extensions`.
- `tools/state.py`: split `_merge_json_sync` (validate/merge, no writes) from `_write_json_sync`; prevalidate all JSON in `_render_pi`; add `pi_subagents_sync` with known-key shape checks; render and drift-check `bin/pi` text and mode; keep `pi_settings_sync` behavior through the split.
- `shared/agents/implementer.md`, `spec-reviewer.md`, `taste-reviewer.md`, `test-reviewer.md`, `docs-reviewer.md`, `fallback-runner.md`, `uiux-reviewer.md`: extend `exclude_extensions` lists as above (uiux keeps `pi-mcp-adapter` and changes `tools` to `read, bash, mcp__*`).
- `shared/skills/browser-sessions/SKILL.md`: add the proxy call section, cold-cache fallback, and updated instance map names.
- `shared/skills/agent-state/SKILL.md`: update render sources, outputs, drift coverage, and do-not list for `subagents.json` and `bin/pi`.
- `.rig/playbooks/parallel.md`: feature streams, plan cap including reviewers, single shared-checkout stream rule, batch explicit current-turn go-ahead wording, combined-diff cap for batch review, per-tree verdicts; keep the worktree paragraph and workspace route.
- `.rig/playbooks/review.md`: stream/batch landing, 400-line cap and per-stream verdicts, concurrency cap reference, batch Revision template note.
- `.rig/playbooks/workflow.md`: route parallel.md in step 1; update step 5 spawning and workspace wording; update step 6 review to stream/batch.
- `.rig/playbooks/workspaces.md`: one current-turn request naming every planned workspace for batch creation; destroy keeps its own go-ahead.
- `shared/AGENTS.md`: delegation section defines feature streams, cap counting implementers and reviewers, concurrent streams own branch/workspace, one current-turn go-ahead, per-stream review while running, and batch review within E1 with one verdict per tree. Sensitive path: show the diff for the user's read.
- `tests/state.test.mjs`: add render/drift tests for `subagents.json` and `bin/pi`, malformed/mis-shaped JSON refusal leaving the whole home unchanged, executable-bit drift and sync repair, tracked launcher not ignored/stageable.
- `tests/rig-token-surface.test.mjs` (new): launcher default and explicit-override behavior with a fake managed pi release, tracked config values, agent frontmatter scopes, browser proxy wording, and stream/batch playbook rules.
- `tools/measure_surface.py` (new): reproducible local mock OpenAI-completions server plus temp pi agent home harness; prints tool count, tool chars, message chars, and body chars from the real request; no home files are modified.
- `docs/rendering.md`, `docs/security.md`, `docs/design.md`: render map, launcher provenance/mode, subagents merge, drift coverage, host-only `bin/` exception, tracked hosts additions, lean tool surface section.
- `README.md`: render description, pi setup note, directory tree, step 5 and step 6 rows.
- `CHANGELOG.md`: TASK-51 entry under `[Unreleased]`.
- `package.json`: add `tools/measure_surface.py` to `files`.
- `backlog/decisions/`: accepted decision for the tool-surface and stream choices via `backlog decision create`.
- `backlog/tasks/task-51 - ...`: task record, notes, verification, and final summary.

## Design sketch

### Call sites

```python
# tools/state.py
_merge_json_sync(tracked: Path, target: Path, root: Path, additive: tuple[str, ...], check=None) -> tuple[dict, dict] | None
_write_json_sync(target: Path, current: dict, merged: dict, mode: str = "write") -> str
pi_settings_sync(root: Path, home: Path, mode: str = "write") -> str
pi_subagents_sync(root: Path, home: Path, mode: str = "write") -> str
pi_launcher_text(root: Path) -> str | None
_render_pi(root: Path, home: Path, written: list[str]) -> None
drift(root: Path) -> Iterator[Path]
```

```json
// hosts/pi/subagents.json
{
  "defaultMaxTurns": 20,
  "toolDescriptionMode": "compact",
  "workflowsEnabled": false,
  "maxConcurrent": 8,
  "maxConcurrentForeground": 8
}
```

```sh
# hosts/pi/bin/pi (before exec)
: "${MCP_DIRECT_TOOLS=__none__}"
: "${PI_BG_FEATURES=process}"
export MCP_DIRECT_TOOLS PI_BG_FEATURES
```

### Data flow

`_render_pi` first calls `_merge_json_sync` for `settings.json` and `subagents.json`; this parses both tracked files, parses both home files, validates additive lists and the known subagents key types (`defaultMaxTurns` non-negative int, `maxConcurrent` and `maxConcurrentForeground` non-negative int, `toolDescriptionMode` string, `workflowsEnabled` bool), and returns `(current, merged)` plans without writing. Only after both plans succeed does `_render_pi` write agents/prompts/skills, contract, harness, then commit each JSON plan with `_write_json_sync`, then render the launcher with `0755`. A tracked or home JSON error thus leaves every home file unchanged. `pi_settings_sync` and `pi_subagents_sync` remain available for direct calls and probe mode. Drift compares the contract, harness, JSON plans, and launcher text plus execute bit; `check`, `status`, and `sync` report the new paths.

### Stream flow

A batch plan lists each stream's task code, branch or workspace, files, check, and waits. Ready streams and ready slices spawn in one message within the plan cap, counting implementers and reviewers. A shared-checkout stream runs alone; concurrent streams own branches/worktrees or workspaces. A landed worktree/workspace stream is reviewed while others run; a landed batch within the 400-line cap gets one review round whose brief maps each stream to its branch and revision and asks for one verdict per tree; a larger batch splits into under-cap rounds. Fixes follow the existing review loop; each task keeps its own commit.

## Steps

1. Write failing tests first in `tests/state.test.mjs` and `tests/rig-token-surface.test.mjs` for `.gitignore`, new renders/drift, atomic JSON refusal, launcher defaults/overrides, config values, agent scopes, browser proxies, and stream rules; run them and confirm they fail for missing behavior.
2. Add `hosts/pi/bin/pi`, `hosts/pi/subagents.json`; update `hosts/pi/settings.json` and `.gitignore`.
3. Update `tools/state.py` validation, prevalidated render, merge/drift, and launcher handling.
4. Update agent frontmatter, `shared/skills/browser-sessions/SKILL.md`, and `shared/skills/agent-state/SKILL.md`.
5. Rewrite `.rig/playbooks/parallel.md` stream sections; update `review.md`, `workflow.md`, `workspaces.md`, and the delegation section in `shared/AGENTS.md`.
6. Add `tools/measure_surface.py`; update `package.json`, `docs/rendering.md`, `docs/security.md`, `docs/design.md`, `README.md`, `CHANGELOG.md`; create the accepted Backlog decision.
7. Run `npm run check`, run `tools/measure_surface.py`, record evidence, show the sensitive diff for the user's read, sync the pi home, and rerun `python3 -I tools/state.py check` and `npm run check`.
8. Close the task with notes, final summary, and one local commit using TASK-51.

## Checks and slice

- Check per slice: `node --test tests/state.test.mjs tests/rig-token-surface.test.mjs` after edits, then `npm run check`.
- Done when: `npm run check` exits 0; `python3 -I tools/measure_surface.py` prints `tools 27` (or the measured count after config verification) with `tools_chars` under 38,000 and `body_chars` under 54,000 against the baseline 101 / 151,643 / 173,580; after the user's sensitive read and `sync`, `python3 -I tools/state.py check` exits 0.
- Slices: A only, because README.md, docs/design.md, CHANGELOG.md, and the Backlog task record carry both deliverables.

## Plan review fixes

- Spec reviewer must-fixes: anchor `.gitignore` `bin/`; prevalidate all tracked JSON before any write and test whole-home invariance; reject concurrent shared-checkout commits (concurrent streams own branch/worktree or workspace; shared checkout stream runs alone); replace plan-time go-ahead with explicit current-turn go-ahead naming every worktree/workspace, destroy keeps its own; name and build the reproducible surface measurement command; update `agent-state` skill and README/design tree.
- Taste reviewer must-fixes: keep hook extensions loaded by using exclude lists instead of `extensions: false`; align batch review with reviewing.md E1 400-line cap and A5 per-tree approval/verdict; define cap over all active subagents including reviewers and set pi-subagents concurrency config; keep shared checkout non-concurrent and define land separately for branch/workspace and shared checkout; add plan data-flow and helper signature details.
- Minor findings adopted: drop dead `workflowToolExposure`; record launcher provenance/refresh rule and executable mode; keep batch stream mapping inside Revision rather than a redundant template field; add `docs/security.md` and `shared/skills/agent-state/SKILL.md`; add cold-cache browser fallback.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Review trail (2026-12-21): plan review spec-reviewer changes needed (12 turns, 33 tool uses, 171.4k tokens, 228.9s), taste-reviewer changes needed (12 turns, 44 uses, 167.7k, 183.8s, hit limit); implementation review spec-reviewer clean (20-turn budget, 39 uses, 158.4k, 214.7s, hit limit), taste-reviewer changes needed (18 uses, 96.3k, 155.1s), docs-reviewer changes needed (28 uses, 128.2k, 232.1s), test-reviewer changes needed (16 uses, 91.5k, 206.3s); correction check spec-reviewer clean (8-turn budget, 6 turns, 12 uses, 46.9k, 67.9s), taste-reviewer clean (4 turns, 16 uses, 77.9k, 125.6s), docs-reviewer clean (6 turns, 8 uses, 26.1k, 25.0s), test-reviewer clean (8 turns, 13 uses, 50.0k, 120.9s). All must-fixes resolved; residual minors only.

Rebase integration: merged origin/main TASK-49 (Exa websearch extension) and TASK-50 (subagents inherit the session model); resolved CHANGELOG and hosts/pi/settings.json conflicts. Final merged state verified: 202 tests pass, typecheck clean, observations 0 problems; tools/measure_surface.py prints tools 28 / tool_chars 40255 / message_chars 15817 / body_chars 56220 against baseline 101 / 151643 / 21789 / 173580 (the TASK-49 websearch tool adds one tool and 3,070 tool/body characters over the pre-rebase measurement). state.py sync rendered 20 files and state.py check exits 0.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Cut the default pi request from 101 tools / 151,643 tool chars / 173,580 body chars to 28 tools / 40,255 tool chars / 56,220 body chars by tracking a pi launcher that defaults MCP_DIRECT_TOOLS=__none__ and PI_BG_FEATURES=process, disabling builtin codemode and tool-search, rendering a compact subagents.json with workflows off and concurrency 8, and excluding unused tool packages per role while keeping hooks. Replaced five-slice waves with feature streams in the contract and playbooks, including a counted implementer-and-reviewer cap (five default, up to eight with isolated branches or workspaces and a current-turn go-ahead), per-stream review while others run, and 400-line batch review with one verdict per tree. Added state.py render, drift, and JSON validation for subagents.json and bin/pi, tool-surface tests and measurement, docs, CHANGELOG, and decision-3. Verified 202 tests, typecheck, observations, sync/check, and the measured request.
<!-- SECTION:FINAL_SUMMARY:END -->
