---
name: agent-state
description: "Manages the Git-backed pi state: pull, status, snapshot, push, sync, check, hosts, the tracked/host-only split, and what the manager renders into the pi home. Use when a task touches AGENTS.md, skills, agents, prompts, playbooks, or the agent-state repository on pi."
---

# Agent state

One repository, `DragonL57/agent-state`, checked out on every machine and rendered into the pi home by one manager, `tools/state.py`. When `AGENT_STATE_DIR` is unset, the clone the script lives in is the default. Pi runs the manager through `/agent-state`, and a shell runs the same script as `python3 -I <clone>/tools/state.py <verb>`.

## The two halves

- **Shared and tracked.** `shared/` (`AGENTS.md`, `agents/`, `prompts/`, `skills/`) and `hosts/pi/` (`AGENTS.append.md`, `settings.json`, `subagents.json`, `pi-permissions.jsonc`, `bin/pi`) are the render sources. `HARNESS.md` is sourced at the clone root and rendered beside the contract; `{{AGENT_STATE}}/.rig/playbooks/` stay in the clone and are read from there. Everything here is maintained for pi only.
- **Host-only, never tracked.** Credentials and runtime state: `auth.json`, `trust.json`, `models-store.json`, `.env`, sessions, package caches, and the home's own `settings.json`, `subagents.json`, and `pi-permissions.jsonc`. `tools/state.py` refuses to stage any of them, and `.gitignore` hides most from `git status`. The tracked `hosts/pi/settings.json`, `hosts/pi/subagents.json`, `hosts/pi/pi-permissions.jsonc`, and `hosts/pi/bin/pi` are portable sources merged or rendered into the home; keep credentials out of them, since the repository is public.

## Daily workflow

1. When the machine may be behind, run `pull` before work.
2. After editing, run `snapshot chore: <what changed>`.
3. To publish, run `push`; another machine that wants the change runs `pull`.

No command commits and pushes together. `pull` is fast-forward only and refuses a dirty tree.

| Where | Run it | Also available |
|---|---|---|
| pi | `/agent-state pull` | `/agent-state status`, `snapshot <msg>`, `push`, `sync`, `check`, `hosts` |
| Shell | `python3 -I <clone>/tools/state.py <verb>` | `status`, `snapshot <msg>`, `push`, `sync`, `check`, `hosts` |

## What the renderer writes into the pi home

The renderer reads `shared/`, appends `hosts/pi/AGENTS.append.md` to `shared/AGENTS.md`, merges tracked `hosts/pi/settings.json` and `hosts/pi/subagents.json`, renders tracked `hosts/pi/bin/pi` and the `hosts/pi/pi-permissions.jsonc` policy, and writes into `~/.pi/agent` (override with `AGENT_PI_HOME`):

- **Contract.** `shared/AGENTS.md` becomes `~/.pi/agent/AGENTS.md`, with `{{AGENT_STATE}}` resolved to the clone and `hosts/pi/AGENTS.append.md` appended. `HARNESS.md` is copied beside it the same way; a copy left in the home is removed when the clone has none.
- **Agents and prompts.** `shared/agents/*.md` become `~/.pi/agent/agents/*.md` and `shared/prompts/*.md` become `~/.pi/agent/prompts/*.md`, with `{{AGENT_STATE}}` resolved to the clone.
- **Skills.** `shared/skills/*` are copied into `~/.pi/agent/skills/`, with `{{AGENT_STATE}}` resolved in their `.md`, `.sh`, and `.py` files.
- **Settings.** `hosts/pi/settings.json` is merged into `~/.pi/agent/settings.json`. Keys the subset names are written and other keys stay; `packages` and `extensions` are additive, keeping the home's entries and appending tracked ones missing from the home. A malformed or non-object file is refused, not replaced.
- **Subagents.** `hosts/pi/subagents.json` is merged into `~/.pi/agent/subagents.json`; tracked keys replace home keys, host-only keys survive, and known keys are shape-checked on both sides. A malformed or mis-shaped file is refused. The renderer validates both JSON files before writing any home file, so a refusal leaves the whole home unchanged.
- **Permissions.** `hosts/pi/pi-permissions.jsonc` is rendered as text to `~/.pi/agent/pi-permissions.jsonc` with the token resolved and comments kept; it is JSONC, not parsed or merged. A missing source is skipped and leaves an existing home copy untouched.
- **Launcher.** `hosts/pi/bin/pi` renders to `~/.pi/agent/bin/pi` with `{{AGENT_STATE}}` resolved and mode 0755. It is a copy of the pi 1.10.0 managed launcher that defaults `MCP_DIRECT_TOOLS=__none__` and `PI_BG_FEATURES=process` only when unset; an explicit value wins. On a pi upgrade, copy the new managed launcher over `hosts/pi/bin/pi` and keep those two defaults.
- **Checks.** `status` lists drifted rendered files beside the git summary; `check` prints one line per finding (behind origin or drifted), is silent when clean, and exits 1 on any finding. Drift covers the contract, `HARNESS.md`, `settings.json`, `subagents.json`, `pi-permissions.jsonc`, and `bin/pi` text and execute bit.
- **Measurement.** `python3 -I <clone>/tools/measure_surface.py` renders a throwaway pi home only from tracked files, symlinks only existing `install`, `npm`, and `git` runtime directories, and prints tool and character counts against the historical baseline without touching the home. Host-local MCP servers are outside that count.

## Do not

- Do not hand-edit a rendered file (`~/.pi/agent/AGENTS.md`, `~/.pi/agent/HARNESS.md`, `~/.pi/agent/agents/*`, `~/.pi/agent/prompts/*`, `~/.pi/agent/skills/*`, `~/.pi/agent/settings.json`, `~/.pi/agent/subagents.json`, `~/.pi/agent/pi-permissions.jsonc`, `~/.pi/agent/bin/pi`). Edit `shared/`, `hosts/pi/`, or `HARNESS.md` in the clone and run `sync`.
- Do not re-implement the manager's git steps in the session; run every verb through `/agent-state` or `python3 -I <clone>/tools/state.py <verb>`.
- Do not add a host-only file to `shared/`. A host-only file belongs only in the pi home; tracked pi additions belong under `hosts/pi/`.
- Do not commit `EXA_API_KEY`; set it in the login shell profile on each machine.
- The repository is public: every tracked file is world-readable. Put no credential, machine-identifying host path, or operational detail that would be a problem if indexed into a tracked file.
