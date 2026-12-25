# Rendering: the pi home

This document owns the render map, token rewrite, settings and adapter merge, drift coverage, clone guard, hermetic tests, and troubleshooting. It also owns the missing-source, orphan-prune, and symlink rules. Command boundaries are in `docs/design.md`; safety checks are in `docs/security.md`.

Playbooks under `.rig/playbooks/` are not rendered as home files; tracked sources can compile their text in through includes (see Include expansion), and `{{AGENT_STATE}}` in them names the clone root. Never edit a rendered file in the home; edit sources in `pi/` in the clone and run sync.

The clone renders one pi home, `~/.pi/agent` by default. Run these commands from the clone after changing files under `pi/` or the manager.

```bash
root="${AGENT_STATE_DIR:-$HOME/agent-state}"   # set AGENT_STATE_DIR if the clone lives elsewhere
python3 -I "$root/tools/state.py" sync
python3 -I "$root/tools/state.py" check
python3 -I "$root/tools/state.py" status
python3 -I "$root/tools/state.py" info
```

Inside pi, the same verbs run as `/agent-state sync`, `/agent-state check`, `/agent-state status`, and `/agent-state info`. `/agent-state configure <clone-url>` adds `origin` to an existing clone when it is missing, then runs `sync` and reloads pi; a clone that already has `origin` reports it and stops without rendering.

## What renders where

| Home path | Source in the clone | Rule |
| --- | --- | --- |
| `~/.pi/agent/AGENTS.md` | `pi/AGENTS.md` | Includes expanded and token resolved; required. A missing source is an error before any write. |
| `~/.pi/agent/HARNESS.md` | `pi/HARNESS.md` | Includes expanded and token resolved. When the source is absent, a home copy or symlink is drift and `sync` removes it. |
| `~/.pi/agent/agents/<name>.md` | `pi/agents/*.md` | Each top-level `.md` file is written with includes expanded, the token resolved, and its source mode. Other entries in `pi/agents/` are ignored. |
| `~/.pi/agent/prompts/<name>.md` | `pi/prompts/*.md` | Same rule as `agents/`. |
| `~/.pi/agent/workflows/<name>.js` | `pi/workflows/*.js` | Each top-level `.js` file is written as text with includes expanded, the token resolved, and its source mode. Other entries in `pi/workflows/` are ignored. |
| `~/.pi/agent/skills/<name>/**` | `pi/skills/<name>/**` | Every file is copied; `.md`, `.sh`, `.py`, and `.js` files have includes expanded and the token resolved; each file keeps its source mode. Top-level files directly under `pi/skills/` are ignored. |
| `~/.pi/agent/settings.json` | `pi/settings.json` | Merged per the rules below; a missing source is skipped. |
| `~/.pi/agent/subagents.json` | `pi/subagents.json` | Merged per the subagents rules below; a missing source is skipped. |
| `~/.pi/agent/mcp-adapter.json` | `pi/mcp-adapter.json` | Merged per the adapter rules below; a missing source is skipped. |
| `~/.pi/agent/bin/pi` | `pi/bin/pi` | Includes expanded and token resolved; written executable (0755). Copy of the pi 1.10.0 managed launcher with two unset-only env defaults; on a pi upgrade, copy the new managed launcher over `pi/bin/pi` and keep the defaults. A missing source is skipped. |
| `~/.pi/agent/pi-permissions.jsonc` | `pi/pi-permissions.jsonc` | Includes expanded and token resolved; copied as text with comments kept. A missing source is skipped. |

## Missing sources and owned trees

- `pi/AGENTS.md` is required. A missing `pi/AGENTS.md` is an error before any write.
- Removed when the source is absent: `pi/HARNESS.md` and any file under `pi/agents/`, `pi/prompts/`, `pi/workflows/`, or `pi/skills/`. The home copy or symlink is drift, and `sync` removes it. A missing source tree removes its whole home tree.
- Skipped when the source is absent: `pi/settings.json`, `pi/subagents.json`, `pi/mcp-adapter.json`, `pi/pi-permissions.jsonc`, and `pi/bin/pi`. The home is left untouched and nothing is reported as drift.
- `agents/`, `prompts/`, `workflows/`, and `skills/` in the home are renderer-owned trees that hold rendered output only. A hand-placed file there is drift and `sync` removes it.
- Owned-tree files keep their source mode; a mode difference is drift and `sync` restores it. The launcher always expects mode 0755.

`sync` prints `Rendered N files into: pi.`

## Include expansion

Include expansion applies to the sources that support it: `pi/AGENTS.md`, `pi/HARNESS.md`, `pi/agents/*.md`, `pi/prompts/*.md`, `pi/workflows/*.js`, `.md`, `.sh`, `.py`, and `.js` files under `pi/skills/`, `pi/bin/pi`, and `pi/pi-permissions.jsonc`. Those sources are read by one reader that expands `{{include: <clone-relative path>}}` tokens before the token rewrite. The target is a path from the clone root and must be a tracked regular file in git: not a `.git` path, not a host-only path, and not untracked. Includes may nest. The reader refuses, with one error line and no home write, an absolute path, a `..` path component, a `.git` path component, a host-only path (such as `.env`), an untracked target, a symlink anywhere on the target path, a missing target, a target that is not a regular file, and an include cycle. Prefix text around the token is kept; an included file contributes its own expanded text.

## Token rewrite

`{{AGENT_STATE}}` resolves to the clone root in:

- `pi/AGENTS.md` and `pi/HARNESS.md`
- `pi/agents/*.md`, `pi/prompts/*.md`, and `pi/workflows/*.js`
- `.md`, `.sh`, `.py`, and `.js` files under `pi/skills/`
- the tracked `pi/settings.json`, `pi/subagents.json`, and `pi/mcp-adapter.json` JSON sources before they are parsed or written, and the `pi/pi-permissions.jsonc` policy and `pi/bin/pi` launcher text before they are written

For those include-supporting sources, include expansion runs first, so `{{AGENT_STATE}}` inside an included file resolves and nested `{{include: ...}}` tokens expand too. The tracked `pi/settings.json`, `pi/subagents.json`, and `pi/mcp-adapter.json` JSON merge sources are token-rewrite-only: they rewrite `{{AGENT_STATE}}` and do not expand includes.

Relative paths in a rendered file resolve in the home for the files rendered there (`HARNESS.md`, `skills/<name>/`). `decisions/` lives in the clone at `{{AGENT_STATE}}/backlog/decisions/`.

The clone root is `AGENT_STATE_DIR` when set, otherwise the parent of `tools/state.py` for the manager. The pi extension resolves `AGENT_STATE_DIR`, then `PI_STATE_DIR`, then `PI_CODING_AGENT_DIR`, then `~/agent-state`. The pi home is `AGENT_PI_HOME` when set, otherwise `~/.pi/agent`. Both paths are resolved, so `~`, `..`, and symlinks are followed.

The manager requires the clone root to be a Git worktree containing `tools/state.py` or `pi/`; otherwise it asks for `AGENT_STATE_DIR` or a clone from the default remote.

## Settings merge

`sync` reads `pi/settings.json`, resolves `{{AGENT_STATE}}` in its text, and parses it as a JSON object. A missing tracked subset is skipped and writes nothing. A missing home `settings.json` starts from `{}`.

- `packages` and `extensions` are additive arrays. Entries already in the home stay, and tracked entries the home lacks are appended in order.
- Every other tracked key replaces that key in the home file.
- Keys absent from the tracked subset stay as the home has them, including `defaultProvider`, `defaultModel`, `defaultThinkingLevel`, `lastChangelogVersion`, and `extensionChangelogVersions`.

The merge refuses, with one error line and no write, when either file cannot be read, is not valid JSON, is not a JSON object, or when an additive key is not a JSON array on either side. The home file is left byte-for-byte unchanged on any refusal. When the merged object equals the home object, nothing is written.

Drift uses the same merge as a probe: a missing tracked entry in an additive list or a changed non-additive tracked key reports `settings.json` as stale. Host-local keys and extra entries in `packages` or `extensions` are not drift. A symlink at the home `settings.json` is drift and `sync` unlinks the link and writes the merged file without touching its target.

## Adapter merge

`sync` reads `pi/mcp-adapter.json`, resolves `{{AGENT_STATE}}` in its text, and parses it as a JSON object. A missing tracked subset is skipped and writes nothing. A missing home `mcp-adapter.json` starts from `{}`, and a missing home `mcpServers` starts from `{}` inside the new object.

- Top-level keys other than `mcpServers` replace the home key when the tracked subset names them, matching the settings merge. Host top-level keys the subset does not name, such as `settings`, `imports`, `claudePlugins`, and `scriptTools`, stay as the home has them.
- Under `mcpServers`, server entries merge field by field: a tracked server entry updates a same-name home entry field by field and adds a server absent from the home; servers the tracked subset omits stay untouched, and fields it omits on a merged server stay untouched. Each merged server entry is a new object copied from the home entry, never a mutation of the home object. Nested objects inside a server field are replaced as a whole field.
- Known shapes are checked when present on either side: `mcpServers` must be a JSON object, and every server entry must be a JSON object. A home file without `mcpServers` is valid and starts `mcpServers` from `{}`.

The merge refuses malformed JSON, a non-object file, a non-object `mcpServers`, or a non-object server entry on either side with one error line naming the file and the field or server, and writes no home file. The renderer validates the tracked subset and the home file before writing any home file, so a refusal leaves the whole home unchanged.

Drift uses the same merge as a probe: a missing tracked entry, or a changed tracked field on a server, reports `mcp-adapter.json` as stale. Host-only top-level keys, other server entries, and other fields on a merged server are not drift. A symlink at the home `mcp-adapter.json` is drift and `sync` unlinks the link and writes the merged regular file without touching its target. The host-local `~/.pi/agent/mcp.json` server entries stay local and manual; `sync` does not render or merge that file.

## Subagents and launcher merge

`sync` reads `pi/subagents.json`, resolves `{{AGENT_STATE}}` in its text, and parses it as a JSON object. A missing tracked subset is skipped and writes nothing. A missing home `subagents.json` starts from `{}`. Tracked keys replace home keys and host-only keys such as `outputTranscript` stay. Known keys are shape-checked on both sides: `defaultMaxTurns` and `maxConcurrentForeground` are non-negative integers, `maxConcurrent` is a positive integer, `toolDescriptionMode` is a string, `workflowsEnabled` is a JSON boolean, and `workflowToolExposure` is one of `inline`, `skill`, or `deferred`. The merge refuses malformed or mis-shaped JSON with one error line and no write. A symlink at the home `subagents.json` is drift and `sync` unlinks the link and writes the merged file without touching its target.

`render_plan` reads every tracked source, validates all JSON merges, shape-checks subagents and the adapter, reads the launcher and the permission policy, and checks the home's mapped parents and owned trees before `sync` writes any home file. A malformed source, wrong shape, unreadable file, missing required `pi/AGENTS.md`, refused include, source symlink, or symlinked owned home tree or mapped parent aborts with one error line and leaves the whole home unchanged, including rendered `AGENTS.md`, `HARNESS.md`, agents, prompts, workflows, and skills.

`pi/bin/pi` is rendered with the token resolved and mode `0755`. It is a copy of the pi 1.10.0 managed launcher with `MCP_DIRECT_TOOLS=__none__` and `PI_BG_FEATURES=process` set only when unset, so an explicit caller value wins. On a pi upgrade, copy the new managed launcher over `pi/bin/pi` and keep those two defaults; the tracked file's header records the same rule. `sync` repairs a missing execute bit, and drift checks both the text and the bit. A missing tracked launcher source is skipped and leaves an existing home file untouched; it is not drift.

`pi/pi-permissions.jsonc` is rendered as text to `~/.pi/agent/pi-permissions.jsonc` with the token resolved and comments kept; it is JSONC, not parsed or merged. A missing tracked source is skipped, leaves an existing home copy untouched, and is not drift.

## Drift coverage

`check`, `status`, and `drift()` check:

- `AGENTS.md` against the `pi/AGENTS.md` render.
- `HARNESS.md` against `pi/HARNESS.md`, including a missing home copy and an orphan home copy or symlink when the source is absent.
- every rendered `settings.json`, `subagents.json`, and `mcp-adapter.json` merge against the home files.
- `pi-permissions.jsonc` against the tracked policy text.
- `bin/pi` against the tracked launcher text and its execute bit.
- every expected entry under the rendered `agents/`, `prompts/`, `workflows/`, and `skills/` trees, including its include-expanded, token-expanded content and source mode.

Under the owned trees, drift also reports orphan files and symlinks at their absolute home paths, plus any empty orphan directory as an absolute path with a trailing `/`. An empty owned-tree root with no source tree is an orphan directory; a missing expected home directory is also reported with a trailing `/` so `sync` creates it. An unexpected directory with entries is reported through its orphan entries. A symlink at a mapped leaf is drift. Report paths are sorted and deduplicated; file and symlink paths are absolute home paths, and directory paths end in `/`.

`sync` removes orphan entries and unexpected directories in those trees, creates missing expected directories, writes the expected entries, and never follows a symlink.

## Symlinks

Symlinks are never followed. A symlink at any source path component under `pi/` (a mapped file, a parent directory such as `pi/bin`, an owned tree root, any entry inside `pi/agents/`, `pi/prompts/`, `pi/workflows/`, or `pi/skills/`, or a symlink on an include target path), a symlinked owned home tree (`~/.pi/agent/agents`, `prompts`, `workflows`, or `skills`), a symlinked expected directory inside a home tree, or a symlinked mapped parent directory aborts validation with one error line and no home write. A symlink at a mapped leaf such as `~/.pi/agent/AGENTS.md`, `~/.pi/agent/skills/<name>/<file>`, `settings.json`, `subagents.json`, or `mcp-adapter.json`, and an unexpected symlink anywhere inside an owned tree, is drift. `sync` unlinks the link itself and writes the expected regular entry, or leaves nothing when the entry is an orphan; the link's target is never changed.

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
- `agent-state: the pi copy at <path> is stale. Run agent-state sync.`: run `sync`. For `settings.json`, `subagents.json`, or `mcp-adapter.json`, fix any error the next `check` names; for `bin/pi`, `sync` restores mode 0755; for `pi-permissions.jsonc`, `sync` restores the tracked policy; for a path under `agents/`, `prompts/`, `workflows/`, or `skills/`, `sync` rewrites the entry, replaces a leaf symlink, or removes the orphan.
- `<path> is not valid JSON`, `<path> is not a JSON object`, `<path> cannot be read`, or `settings.json \`<key>\` is not a JSON array`: fix the named file (`~/.pi/agent/settings.json`, `~/.pi/agent/subagents.json`, `~/.pi/agent/mcp-adapter.json`, or the tracked subset under `pi/`). The renderer validates the whole plan before writing and leaves the whole home as it was.
- `subagents.json \`<key>\` must be ...`: fix the named tracked or home subagents file; known keys are shape-checked, and the whole home is left unchanged. `workflowToolExposure` must be `inline`, `skill`, or `deferred`.
- `... includes ...`: fix the named source file or include target. Includes must be clone-relative tracked regular files with no `..`, no `.git` component, no host-only path, no symlink on the path, no missing or untracked target, and no cycle; `sync` refuses before any write.
- An error naming `mcp-adapter.json` and `mcpServers` or a server name: fix the named tracked or home adapter file; `mcpServers` and every server entry must be JSON objects, and the whole home is left unchanged.
- `<path> is missing. The pi contract is required.`: restore `pi/AGENTS.md` in the clone; `sync` refuses before any write while it is missing.
- `agent-state: <path> is a symlink...`: a source symlink or a symlinked owned home tree or mapped parent directory blocks the render. Replace the source entry with a real file or directory, or remove the home symlink; a symlink at a leaf (including `settings.json`, `subagents.json`, and `mcp-adapter.json`) or an unexpected symlink inside an owned tree is drift and `sync` unlinks it without touching its target.
- `not an agent-state checkout`: set `AGENT_STATE_DIR` to the clone root or clone `DragonL57/agent-state` beside the home.
- `agent-state: this checkout is N commit(s) behind origin`: run `/agent-state pull` or `python3 -I "$root/tools/state.py" pull` from a clean tree.
- `info` prints `origin: not set`: add a remote with `/agent-state configure <clone-url>` or `git remote add origin <url>`.
- A hand-placed file under `~/.pi/agent/agents/`, `prompts/`, `workflows/`, or `skills/` disappears after `sync`: those trees are renderer-owned. Keep local files outside them.
