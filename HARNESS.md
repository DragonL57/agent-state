# Harness work

Pending changes to this pi setup, and the decisions that would cost another session to settle again.

Delete an open item when it lands. A settled decision stays until it stops being true.

## Open

- **pi-side drift coverage is partial.** `check` compares `~/.pi/agent/AGENTS.md`, `HARNESS.md`, and the tracked `settings.json` keys, so a stale `~/.pi/agent/agents/*`, `prompts/*`, or `skills/*` passes. Fix: render each file and compare it.
- **`npm pack` ships `hosts/` but not `shared/`.** `package.json` `files` lists `hosts/` and no `shared/` directory, so a packed copy carries no contract to render against. The extension resolves the manager from the clone, not from the package, so neither entry is needed; decide whether the package is a clone or an extension before changing the list.
- **The installer-era kit copies at `agents/` and `skills/` are orphaned.** The dropped project installer was their only reader; `shared/agents/` and `shared/skills/` are the live sources, and `tools/state.py` renders from `shared/`. `tests/rig-ui-rules.test.mjs` still asserts the root `agents/` copies, and `package.json` ships both copies. Delete the root copies with the test's two-copy assertions, or name a consumer.

## Sensitive paths

A change touching one of these takes the user's own read:

- `hosts/**`: host-only settings, and the ignore rules that keep them untracked.
- `tools/state.py`: the secret scan and the `HOST_ONLY` list.
- `shared/AGENTS.md`: the Tier 0 protocol and the autonomy and git-hygiene clauses.

## Settled

- **The project installer was dropped on 2026-12-14.** Its upstream `DragonL57/rig` was deleted, so every remote install fetched a 404. Rebuilding it inside agent-state needed a root `AGENTS.md` kit template and `.agents/skills/`, which this repository does not have; `shared/AGENTS.md` is the pi contract for this owner's machines, not a project template. The one route is a clone plus `python3 -I tools/state.py sync`. `install.sh`, `check-update`, `harnesses.sh`, `models.sh`, `tests/test_install.sh`, and the dead `tools/rig-sync.sh` helper are gone.
- **`{{AGENT_STATE}}` resolves to the clone.** Playbooks, prompts, skills and `tools/state.py` live there, and every machine has it; the pi home holds rendered output only. A relative path in the contract resolves in the home that holds the contract for `HARNESS.md` and `skills/<name>/`, which are rendered there; `decisions/` lives in the clone, at `{{AGENT_STATE}}/decisions/`.
- **pi uses `/agent-state <verb>`, plus `/agent-state configure`.** The extension resolves each manager verb, runs `tools/state.py`, and shows the result; a shell runs `python3 -I <clone>/tools/state.py <verb>` against the same manager. `configure` connects `origin` when the clone has none, then syncs; a clone that already has `origin` stops without rendering.
- **The full contract goes to pi.** `shared/AGENTS.md` is rendered whole with `hosts/pi/AGENTS.append.md` appended; only `{{AGENT_STATE}}` is rewritten to the clone.
- **pi agents render unchanged.** `shared/agents/*.md` are copied to `~/.pi/agent/agents/` with only `{{AGENT_STATE}}` resolved; `model` and `thinking` pins stay as written.
- **Same verbs through the extension and the shell.** `pull`, `status`, `snapshot`, `push`, `sync`, `check`, `hosts`.
- **Public repository, by the owner's choice** after being told what the contract exposes.
