# Rendering: the pi home

This document owns the render map, token rewrite, settings merge, drift coverage, clone guard, hermetic tests, and troubleshooting. Command boundaries are in `docs/design.md`; safety checks are in `docs/security.md`.

Playbooks under `.rig/playbooks/` are read in place and are not rendered; `{{AGENT_STATE}}` in them names the clone root. Never edit a rendered file in the home; edit sources in the clone and run sync.

The clone renders one pi home, `~/.pi/agent` by default. Run these commands from the clone after changing `shared/`, `hosts/pi/`, `HARNESS.md`, or the manager.

```bash
root="${AGENT_STATE_DIR:-$HOME/agent-state}"   # set AGENT_STATE_DIR if the clone lives elsewhere
python3 -I "$root/tools/state.py" sync
python3 -I "$root/tools/state.py" check
python3 -I "$root/tools/state.py" status
python3 -I "$root/tools/state.py" hosts
```

Inside pi, the same verbs run as `/agent-state sync`, `/agent-state check`, `/agent-state status`, and `/agent-state hosts`. `/agent-state configure <clone-url>` adds `origin` to an existing clone when it is missing, then runs `sync`; a clone that already has `origin` reports it and stops without rendering.

## What renders where

| Home path | Source | Rule |
| --- | --- | --- |
| `~/.pi/agent/AGENTS.md` | `shared/AGENTS.md`, then `hosts/pi/AGENTS.append.md` | Token resolved in both; append text is added below the contract when present. |
| `~/.pi/agent/HARNESS.md` | `HARNESS.md` | Token resolved. Deleted from the home when the clone has no `HARNESS.md`. |
| `~/.pi/agent/agents/<name>.md` | `shared/agents/*.md` | Each file written with the token resolved. |
| `~/.pi/agent/prompts/<name>.md` | `shared/prompts/*.md` | Each file written with the token resolved. |
| `~/.pi/agent/skills/<name>/` | `shared/skills/<dir>/` | Directory copied recursively; `.md`, `.sh`, and `.py` files then have the token resolved. |
| `~/.pi/agent/settings.json` | `hosts/pi/settings.json` | Merged per the rules below. |

A missing source is skipped and does not count. `sync` prints `Rendered N files into: pi.` A file removed from `shared/agents/`, `shared/prompts/`, or `shared/skills/` stays in the home; only `HARNESS.md` is removed when its source disappears.

## Token rewrite

`{{AGENT_STATE}}` resolves to the clone root in:

- `AGENTS.md` and `hosts/pi/AGENTS.append.md`
- `HARNESS.md`
- `agents/*.md` and `prompts/*.md`
- `.md`, `.sh`, and `.py` files under the copied `skills/` tree
- the tracked `hosts/pi/settings.json` text before it is parsed

Relative paths in a rendered file resolve in the home for the files rendered there (`HARNESS.md`, `skills/<name>/`). `decisions/` lives in the clone at `{{AGENT_STATE}}/decisions/`.

The clone root is `AGENT_STATE_DIR` when set, otherwise the parent of `tools/state.py` for the manager. The pi extension resolves `AGENT_STATE_DIR`, then `PI_STATE_DIR`, then `PI_CODING_AGENT_DIR`, then `~/agent-state`. The pi home is `AGENT_PI_HOME` when set, otherwise `~/.pi/agent`. Both paths are resolved, so `~`, `..`, and symlinks are followed.
The manager requires the clone root to be a Git worktree containing `tools/state.py` or `shared/`; otherwise it asks for `AGENT_STATE_DIR` or a clone from the default remote.

## Settings merge

`sync` reads `hosts/pi/settings.json`, resolves `{{AGENT_STATE}}` in its text, and parses it as a JSON object. A missing tracked subset is skipped and writes nothing. A missing home `settings.json` starts from `{}`.

- `packages` and `extensions` are additive arrays. Entries already in the home stay, and tracked entries the home lacks are appended in order.
- Every other tracked key replaces that key in the home file.
- Keys absent from the tracked subset stay as the home has them, including `defaultProvider`, `defaultModel`, `defaultThinkingLevel`, `lastChangelogVersion`, and `extensionChangelogVersions`.

The merge refuses, with one error line and no write, when either file cannot be read, is not valid JSON, is not a JSON object, or when an additive key is not a JSON array on either side. The home file is left byte-for-byte unchanged on any refusal. When the merged object equals the home object, nothing is written.

Drift uses the same merge as a probe: a missing tracked entry in an additive list or a changed non-additive tracked key reports `settings.json` as stale. Host-local keys and extra entries in `packages` or `extensions` are not drift.

## Drift coverage

`check`, `status`, and `drift()` check:

- `AGENTS.md` against the contract render.
- `HARNESS.md` against the resolved clone file, including a missing home copy and an orphan home copy when the clone has no `HARNESS.md`.
- `settings.json` against the tracked merge probe.

Known partial scope: rendered `agents/`, `prompts/`, and `skills/` files are not checked. A hand edit there, or a removed source whose old file remains in the home, passes `check` and `status`. `HARNESS.md` under Open records this gap. Run `sync` after changing those sources, then `check`.

`sync` writes the home. `check` and `status` are read-only and never touch Git.

## Clone inside the home

The clone root may not equal the resolved pi home or sit under it. The guard fails with:

```text
The clone at <root> sits inside the home it renders (<home>). Clone beside the home (for example ~/agent-state) and point AGENT_STATE_DIR there.
```

`sync` and `pull` exit 1 with that error; `pull` performs its Git fast-forward before the render guard runs. `status` prints `cannot render: <error>` beside the Git summary, and `check` prints `agent-state: <error>` and exits 1. Clone beside the home, for example `~/agent-state`, and set `AGENT_STATE_DIR` when the clone lives elsewhere. The check runs on resolved paths, so a symlinked home or a `..` in `AGENT_PI_HOME` cannot hide the nesting.

## Hermetic test and check

Set `AGENT_PI_HOME` to a temporary directory and `AGENT_STATE_TEST=1` to make the guard explicit. With `AGENT_STATE_TEST=1` and no `AGENT_PI_HOME`, the manager exits 1 with `AGENT_PI_HOME must be set when AGENT_STATE_TEST=1` before writing anything. `AGENT_STATE_DIR` points at the clone under test.

```bash
root="$PWD"
home="$(mktemp -d)"
AGENT_STATE_TEST=1 AGENT_PI_HOME="$home" python3 -I "$root/tools/state.py" sync
AGENT_STATE_TEST=1 AGENT_PI_HOME="$home" python3 -I "$root/tools/state.py" check
find "$home" -maxdepth 2 -type f | sort
rm -rf "$home"
```

The test suite uses the same pattern: `node --test tests/state.test.mjs` spawns the manager with temp clone and pi-home directories and sets `AGENT_STATE_TEST=1` where the guard is under test.

## Troubleshooting

- `AGENT_PI_HOME must be set when AGENT_STATE_TEST=1`: export a temporary `AGENT_PI_HOME` or unset `AGENT_STATE_TEST`.
- `The clone at ... sits inside the home it renders`: move the clone beside the pi home and point `AGENT_STATE_DIR` at it.
- `agent-state: the pi copy at <path> is stale. Run agent-state sync.`: run `sync`. When the stale path is `settings.json`, also fix any error the next `check` names.
- `<path> is not valid JSON`, `<path> is not a JSON object`, `<path> cannot be read`, or `settings.json \`<key>\` is not a JSON array`: fix the named file (`~/.pi/agent/settings.json` or the tracked subset). The renderer leaves the home file as it was.
- `not an agent-state checkout`: set `AGENT_STATE_DIR` to the clone root or clone `DragonL57/agent-state` beside the home.
- `check` stays silent after a hand edit under `~/.pi/agent/agents/`, `prompts/`, or `skills/`: that tree is outside drift coverage. Run `sync`.
- `agent-state: this checkout is N commit(s) behind origin`: run `/agent-state pull` or `python3 -I "$root/tools/state.py" pull` from a clean tree.
- `hosts` prints `origin: not set`: add a remote with `/agent-state configure <clone-url>` or `git remote add origin <url>`.
