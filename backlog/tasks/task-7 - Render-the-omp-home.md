---
id: TASK-7
title: Render the omp home
status: Done
assignee: []
created_date: '2026-12-12T04:00:00Z'
updated_date: '2026-12-13T06:02:02Z'
labels: []
dependencies: []
ordinal: 7000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
oh-my-pi (`omp`) is the fourth host. `sync` renders `~/.omp/agent/AGENTS.md` from the shared contract plus `hosts/omp/AGENTS.append.md`, copies `HARNESS.md` beside it, writes each shared agent to `~/.omp/agent/agents/<name>.md`, copies `shared/prompts/` to `~/.omp/agent/prompts/` (omp turns each file name into a slash command), and symlinks every shared skill except the pi-only ones into `~/.omp/agent/skills/`.

omp reads agent Markdown with pi's frontmatter shape, so only the tool names change: `find` and `ls` become `glob` (omp's `find` is semantic code search), `codemode` becomes `eval`, and `websearch` becomes `web_search`. `thinking:` becomes `thinking-level:`, the pi-only `exclude_extensions:` and `extensions:` keys are dropped, and `model:` is dropped as the Claude and Vibe renderers drop it, so an omp subagent inherits the session's model instead of a pi model id omp may not have.

omp's `config.yml` (YAML settings, providers, approvals) and `mcp.json` stay host-only: no renderer writes them, and `HOST_ONLY` refuses them at snapshot time. The renderer refuses the shapes omp drops or reserves: an agent with no description, and the reserved names `main` and `sub`. `check` reports an omp contract or agent that drifted. `AGENT_OMP_HOME` overrides the home, and `config.json` may list `omp`.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 `sync` with `omp` configured writes `~/.omp/agent/AGENTS.md`, `HARNESS.md`, `agents/*.md`, `prompts/*.md`, and `skills/`
- [x] #2 A rendered omp agent carries omp tool names, `thinking-level`, and no `model:`, `exclude_extensions:`, or `extensions:`
- [x] #3 `check` names a hand-edited omp contract or agent file
- [x] #4 A machine that configures only `omp` renders no `~/.pi/agent`, `~/.claude` or `~/.vibe`
- [x] #5 An agent with no description, and one named `main`, are refused instead of half-rendered
- [x] #6 omp's `config.yml` and `mcp.json` are host-only: never rendered, never trackable
- [x] #7 `npm run check` passes
<!-- AC:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
omp is the fourth rendered host: sync writes ~/.omp/agent/AGENTS.md (the shared contract plus hosts/omp/AGENTS.append.md), HARNESS.md, agents/*.md with omp tool names and thinking-level, prompts/*.md, and the shared skill links. The renderer refuses an agent with no description and the reserved names main and sub; omp config.yml and mcp.json stay host-only; check reports contract, agent, and skill drift. Verified earlier: sync rendered 21 files, check exited 0, state tests 40/40. Uncommitted: hosts/omp/, tools/state.py, config.json, tests, docs wait for the commit.
<!-- SECTION:FINAL_SUMMARY:END -->
