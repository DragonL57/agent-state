# Harness work

Pending changes to this pi setup, and the decisions that would cost another session to settle again.

Delete an open item when it lands. A settled decision stays until it stops being true.

## Open

No open items.

## Sensitive paths

A change touching one of these takes the user's own read:

- `pi/AGENTS.md`: the Tier 0 protocol and the autonomy and git-hygiene clauses.
- `pi/settings.json`, `pi/subagents.json`, `pi/pi-permissions.jsonc`: the tracked pi settings subsets and permission policy.
- `pi/bin/pi`: the tracked launcher and its env defaults.
- `tools/state.py`: the secret scan and the `HOST_ONLY` list.

## Settled

- **The source tree is `pi/` and the package is clone-first.** `pi/` mirrors `~/.pi/agent`; `shared/` and `hosts/pi/` are gone, the append file is folded into `pi/AGENTS.md`, and `info` replaces `hosts`. The package is private with no `files` or `pi` manifest; installation is a clone plus `python3 -I tools/state.py sync`, then restart or reload. `decision-5` records the choices.
- **The project installer was dropped on 2026-12-14.** Its upstream `DragonL57/rig` was deleted, so every remote install fetched a 404. Rebuilding it inside agent-state needed a root `AGENTS.md` kit template and `.agents/skills/`, which this repository does not have; `pi/AGENTS.md` is the pi contract for this owner's machines, not a project template. The one route is a clone plus `python3 -I tools/state.py sync`. `install.sh`, `check-update`, `harnesses.sh`, `models.sh`, `tests/test_install.sh`, and the dead `tools/rig-sync.sh` helper are gone.
- **`{{AGENT_STATE}}` resolves to the clone.** Playbooks, prompts, skills and `tools/state.py` live there, and every machine has it; the pi home holds rendered output only. A relative path in the contract resolves in the home that holds the contract for `HARNESS.md` and `skills/<name>/`, which are rendered there; `decisions/` lives in the clone, at `{{AGENT_STATE}}/backlog/decisions/`.
- **pi uses `/agent-state <verb>`, plus `/agent-state configure`.** The extension resolves each manager verb, runs `tools/state.py`, and shows the result; a shell runs `python3 -I <clone>/tools/state.py <verb>` against the same manager. `configure` connects `origin` when the clone has none, then syncs and reloads pi; a clone that already has `origin` stops without rendering.
- **The full contract goes to pi.** `pi/AGENTS.md` is rendered whole; includes such as `.rig/playbooks/core-rules.md` expand first, then `{{AGENT_STATE}}` is rewritten to the clone.
- **pi agent cards compile their rules.** `pi/agents/*.md` render to `~/.pi/agent/agents/` with their clone-relative include targets expanded and `{{AGENT_STATE}}` resolved; `model` and `thinking` pins stay as written. `pi/workflows/*.js` render to `~/.pi/agent/workflows/` the same way.
- **Same verbs through the extension and the shell.** `pull`, `status`, `snapshot`, `push`, `sync`, `check`, `info`.
- **Public repository, by the owner's choice** after being told what the contract exposes.
