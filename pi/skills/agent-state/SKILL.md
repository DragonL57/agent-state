---
name: agent-state
description: "Manages the Git-backed pi state: pull, status, snapshot, push, sync, check, info, the tracked/host-only split, and what the manager renders into the pi home. Use when a task touches AGENTS.md, skills, agents, prompts, playbooks, or the agent-state repository on pi."
---

# Agent state

One repository, `DragonL57/agent-state`, checked out on every machine and rendered into the pi home by one manager, `tools/state.py`. When `AGENT_STATE_DIR` is unset, the clone the script lives in is the default. Pi runs the manager through `/agent-state`, and a shell runs the same script as `python3 -I <clone>/tools/state.py <verb>`.

## The two halves

- **Tracked pi source.** `pi/` mirrors `~/.pi/agent`: `AGENTS.md`, `HARNESS.md`, `agents/`, `prompts/`, `skills/`, `workflows/`, `settings.json`, `subagents.json`, `mcp-adapter.json`, `pi-permissions.jsonc`, and `bin/pi` are the render sources. `{{AGENT_STATE}}/.rig/playbooks/` stay in the clone as source; agent cards and the contract compile their rules through include directives with clone-relative targets, and the saved workflows live in `pi/workflows/`. Everything here is maintained for pi only.
- **Host-only, never tracked.** Credentials and runtime state: `auth.json`, `trust.json`, `models-store.json`, `.env`, sessions, package caches, and the home's own `settings.json`, `subagents.json`, and `pi-permissions.jsonc`. `tools/state.py` refuses to stage any of them, and `.gitignore` hides most from `git status`. The tracked `pi/settings.json`, `pi/subagents.json`, `pi/mcp-adapter.json`, `pi/pi-permissions.jsonc`, and `pi/bin/pi` are merged or rendered into the home; keep credentials out of them, since the repository is public. The host-local `~/.pi/agent/mcp.json` server entries stay local and manual.

## Daily workflow

1. When the machine may be behind, run `pull` before work.
2. After editing, run `snapshot chore: <what changed>`.
3. To publish, run `push`; another machine that wants the change runs `pull`.

No command commits and pushes together. `pull` is fast-forward only and refuses a dirty tree.

| Where | Run it | Also available |
|---|---|---|
| pi | `/agent-state pull` | `/agent-state status`, `snapshot <msg>`, `push`, `sync`, `check`, `info` |
| Shell | `python3 -I <clone>/tools/state.py <verb>` | `status`, `snapshot <msg>`, `push`, `sync`, `check`, `info` |

`info` prints `state:`, `pi:`, and `origin:` lines; `hosts` is a usage error.

## What the renderer writes into the pi home

The renderer reads `pi/`, validates the whole plan before any write, expands include tokens in the text sources that support includes (opening `{{` immediately followed by `include: <clone-relative path>` and closing `}}`), merges tracked `pi/settings.json`, `pi/subagents.json`, and `pi/mcp-adapter.json`, renders tracked `pi/bin/pi` and the `pi/pi-permissions.jsonc` policy, and writes into `~/.pi/agent` (override with `AGENT_PI_HOME`):

The tracked `pi/settings.json`, `pi/subagents.json`, and `pi/mcp-adapter.json` JSON merge sources only rewrite `{{AGENT_STATE}}` and do not expand includes.

- **Contract and notes.** `pi/AGENTS.md` is required and becomes `~/.pi/agent/AGENTS.md` with its includes expanded and `{{AGENT_STATE}}` resolved to the clone. `pi/HARNESS.md` is copied beside it the same way; a missing source removes the home copy.
- **Agents and prompts.** `pi/agents/*.md` become self-contained `~/.pi/agent/agents/*.md` cards with their include rules compiled in, and `pi/prompts/*.md` become `~/.pi/agent/prompts/*.md`, with `{{AGENT_STATE}}` resolved to the clone and source modes kept. A rendered card names no playbook path and tells no subagent to read the harness contract; it reads only the repository's own `AGENTS.md` when present and its brief.
- **Workflows.** `pi/workflows/*.js` become `~/.pi/agent/workflows/*.js` with includes expanded, `{{AGENT_STATE}}` resolved, and source modes kept. `plan-swarm` and `build-review` are invoked by name through `SubagentWorkflow`; `pi/subagents.json` enables workflows with `workflowToolExposure: "skill"`.
- **Skills.** `pi/skills/<name>/**` is copied into `~/.pi/agent/skills/`, keeping each file's mode, expanding includes, and resolving `{{AGENT_STATE}}` in `.md`, `.sh`, `.py`, and `.js` files.
- **Owned trees.** `agents/`, `prompts/`, `skills/`, and `workflows/` in the home are renderer-owned. Removed sources, hand-placed files, and empty orphan directories are drift; `sync` rewrites or prunes them. Symlinks are never followed: a source symlink or symlinked owned tree or mapped parent aborts before any write; a leaf symlink is drift and `sync` unlinks it without touching its target.
- **Settings.** `pi/settings.json` is merged into `~/.pi/agent/settings.json`. Keys the subset names are written and other keys stay; `packages` and `extensions` are additive, keeping the home's entries and appending tracked ones missing from the home. A malformed or non-object file is refused, not replaced.
- **Subagents.** `pi/subagents.json` is merged into `~/.pi/agent/subagents.json`; tracked keys replace home keys, host-only keys survive, and known keys are shape-checked on both sides. A malformed or mis-shaped file is refused. The renderer validates all JSON merge files before writing any home file, so a refusal leaves the whole home unchanged.
- **Adapter.** `pi/mcp-adapter.json` is merged into `~/.pi/agent/mcp-adapter.json`. Tracked `mcpServers` entries update same-name servers field by field and add servers absent from the home; host top-level keys, other server entries, and other fields on a merged server stay. A missing source is skipped and leaves the home file untouched; a missing home file starts from `{}`. Malformed or mis-shaped JSON on either side is refused with one error line naming the file and `mcpServers` or the server, and the whole home stays unchanged. `~/.pi/agent/mcp.json` stays host-local and manual.
- **Permissions.** `pi/pi-permissions.jsonc` is rendered as text to `~/.pi/agent/pi-permissions.jsonc` with the token resolved and comments kept; it is JSONC, not parsed or merged. A missing source is skipped and leaves an existing home copy untouched.
- **Launcher.** `pi/bin/pi` renders to `~/.pi/agent/bin/pi` with `{{AGENT_STATE}}` resolved and mode 0755. It is a copy of the pi 1.10.0 managed launcher that defaults `MCP_DIRECT_TOOLS=__none__` and `PI_BG_FEATURES=process` only when unset; an explicit value wins. On a pi upgrade, copy the new managed launcher over `pi/bin/pi` and keep those two defaults. A missing source is skipped and leaves an existing home copy untouched.
- **Checks.** `status` lists drifted rendered files beside the git summary; `check` prints one line per finding (behind origin or drifted), is silent when clean, and exits 1 on any finding. Drift covers the contract, `HARNESS.md`, `settings.json`, `subagents.json`, `mcp-adapter.json`, `pi-permissions.jsonc`, `bin/pi` text and execute bit, and every expected entry and mode under `agents/`, `prompts/`, `skills/`, and `workflows/`, plus orphan files/symlinks and empty orphan directories.
- **Measurement.** `python3 -I <clone>/tools/measure_surface.py` renders a throwaway pi home only from tracked files, symlinks only existing `install`, `npm`, and `git` runtime directories, and prints tool and character counts against the historical baseline without touching the home. Host-local MCP servers are outside that count.

## Do not

- Do not hand-edit a rendered file (`~/.pi/agent/AGENTS.md`, `~/.pi/agent/HARNESS.md`, `~/.pi/agent/agents/*`, `~/.pi/agent/prompts/*`, `~/.pi/agent/skills/*`, `~/.pi/agent/workflows/*`, `~/.pi/agent/settings.json`, `~/.pi/agent/subagents.json`, `~/.pi/agent/mcp-adapter.json`, `~/.pi/agent/pi-permissions.jsonc`, `~/.pi/agent/bin/pi`). Edit `pi/` in the clone and run `sync`.
- Do not re-implement the manager's git steps in the session; run every verb through `/agent-state` or `python3 -I <clone>/tools/state.py <verb>`.
- Do not add a host-only file to `pi/`. A host-only file belongs only in the pi home; tracked pi additions belong under `pi/`.
- Do not commit `EXA_API_KEY`; set it in the login shell profile on each machine.
- The repository is public: every tracked file is world-readable. Put no credential, machine-identifying host path, or operational detail that would be a problem if indexed into a tracked file.
