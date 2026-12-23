# Design

## One tree, one host

The repository is the source for one pi setup. `pi/` mirrors the pi home: the contract (`pi/AGENTS.md`), rig agents (`pi/agents/`), prompts (`pi/prompts/`), skills (`pi/skills/`), harness notes (`pi/HARNESS.md`), the tracked settings, subagents, and adapter subsets (`pi/settings.json`, `pi/subagents.json`, `pi/mcp-adapter.json`), the `pi/pi-permissions.jsonc` policy, and `pi/bin/pi`. The same relative path in `pi/` maps to the same path in `~/.pi/agent`, except the JSON merge for `settings.json`, `subagents.json`, and `mcp-adapter.json` and mode 0755 for `bin/pi`. `.rig/playbooks/` and `tools/state.py` stay in the clone.

`tools/state.py` renders one pi home from that tree. The pi extension in `extensions/pi-state/` is a thin command router: `/agent-state <verb>` runs `python3 -I <clone>/tools/state.py <verb> ...` and shows the result. All manager behavior lives in `tools/state.py`.

`extensions/pi-compact-at/` is the early-compaction pi extension. It decides when to compact from context usage against a threshold that is a percent of the active model window used (default 30%) or a fixed token count, floored at 50,000 tokens. Its `native.ts` writer sets `compaction.modelOverrides["<provider>/<id>"].reserveTokens` in the host-local `~/.pi/agent/settings.json` so pi's native compaction fires mid-run at the threshold and continues the run. A sidecar `~/.pi/agent/pi-compact-at-native.json` records previous and applied reserve values so `off` restores them, protects external edits with a warning, and refuses malformed settings or state. A settled `ctx.compact` fallback remains for runs without an active model or an unreloaded threshold, and the extension stops after two futile threshold compactions. It resets when the threshold or active model changes, or usage drops below the threshold. `@lll9p/pi-better-compaction` remains the summarizer on pi's normal compaction path; its model and thinking settings live in the host-local `~/.pi/agent/extensions/pi-better-compaction/config.json`, where this host uses `commandcode/deepseek/deepseek-v4.1-flash-fast` with `high` thinking and `responsesCompactApis` `[]` routes Responses APIs to the configured model, and `sync` does not create or prune the file. The global default lives in `~/.pi/agent/pi-compact-at.json` with a single `default` key, and session choices persist as `pi-compact-at:choice` custom entries on the current branch. Project `.pi/settings.json` compaction settings win over the host-local override. Background precompute runs one summary below the threshold in a band whose lead is `min(60,000, max(8,000, floor((limit - cycleStart) / 2)))` tokens, with `cycleStart` fixed at the first below-threshold usage after a reset. It calls pi 1.11.0's exported `compact()` with the model and thinking that `@lll9p/pi-better-compaction`'s configured-model fallback would use, or the session model and thinking when that path falls back to pi's default; the plan and held summary live only in controller memory, and the plan mirrors pi's unexported `prepareCompaction` and projected cut logic. The summary config comes from a read-only adapter pinned to better-compaction `0.7.4` parsing of the host-local config, and availability is off when that config enables native handling for `anthropic-messages` or an API listed in `responsesCompactApis`; the adapter is not a dependency and a config change requires a re-pin. On a completed `turn_end` at or above the threshold, a held summary is applied through pi 1.11.0's `turn_end` boundary draft (`CompactionEntryDraft`) appended after earlier handlers' entries when the branch and compaction lineage are unchanged, no context edits exist, the first kept entry is present, the summary is nonempty, and the projected post-swap context fits at or below `limit - lead`. Error or aborted turns, the pre-turn threshold check after an aborted response, and a large first prompt crossing before any assistant response skip the held summary and fall back to pi's normal synchronous compaction; manual and overflow compactions clear precompute state, a threshold fallback through `session_before_compact` invalidates held state without returning it, and a stale, failed, or unfit held summary falls back without cancelling. On `agent_settled` with `aborted: true`, the extension skips `observe` as a deliberate safe default so an aborted run does not start a billed background summary; observation waits for the next event. Completed summaries that are not ready and errors count toward a two-attempt per-cycle cap, and the failed status line falls back to pi's normal compaction and, after two failures, says retries pause until the next compaction, model change, or new session; lifecycle events, threshold, model, or compaction-enabled changes, compaction events, and branch switch, fork, or tree reset the controller. A draft-applied compaction emits only `entry_appended` and not `session_compact`, `compaction_start`, or `compaction_end`, so the extension's status transition and one info notification surface it, and the prompt cache prefix changes at the threshold as native compaction does. No precompute state persists across restarts, and unused background summaries are still billed. Tests prove zero summarizer calls at the boundary hook when a held summary applies; live latency is unverified. The rules are in Backlog decisions `decision-1`, `decision-8`, and `decision-10`.

`extensions/websearch/` adds the `websearch` tool and `/websearch on|off|status` command for Exa search at `https://api.exa.ai/search`, split into `core.ts` for key resolution, requests, and formatting and `index.ts` for the pi wiring. The Exa key is host-owned, from `EXA_API_KEY` or `exa.apiKey` in `~/.pi/agent/settings.json`, never tracked, and project settings are not consulted. The on/off choice lives in the session branch as a `websearch-state` custom entry.

## The clone is not a home

The repository is larger than the pi home: it carries tooling, tests, playbooks, and the source tree. It lives beside the home, never inside it.

Clone resolution for the manager and the pi extension, the pi home path, resolved-path handling, and the clone-inside-home guard are in `docs/rendering.md`.

Rendering treats the home's rendered files as derived output, not as a source: hand edits are lost on the next `sync`, and `check` reports them as drift before that. It still reads the home's JSON files to merge the tracked settings, subagents, and adapter subsets and scans the owned trees for orphan entries. Rendered text may name the clone, because the clone holds the playbooks, prompts, skills, and manager, and the token resolves to its actual path.

## `{{AGENT_STATE}}`

How `{{AGENT_STATE}}` resolves and where it is rewritten are in `docs/rendering.md`.

## The tracked settings subset

A machine's own `settings.json` holds credentials and runtime state, so a root `settings.json` stays host-only and `snapshot` refuses it; the tracked `pi/settings.json` is the subset that `sync` merges into `~/.pi/agent/settings.json`. The root `subagents.json` is host-only the same way, with its tracked subset at `pi/subagents.json`; `pi/bin/pi` renders to `~/.pi/agent/bin/pi` with mode 0755 as a copy of the pi 1.10.0 managed launcher with two unset-only env defaults. The tracked `pi/mcp-adapter.json` is the subset that `sync` merges into `~/.pi/agent/mcp-adapter.json`, preserving host-only entries and fields; the host-local `~/.pi/agent/mcp.json` server entries stay local and manual. The root `pi-permissions.jsonc` is host-only the same way, with its tracked policy at `pi/pi-permissions.jsonc` rendered as text with comments kept. See `docs/rendering.md` for the merge, additive keys, refusal behavior, and drift probe.

## Lean tool surface

- **Launcher defaults.** `pi/bin/pi` copies the pi 1.10.0 managed launcher and sets `MCP_DIRECT_TOOLS=__none__` and `PI_BG_FEATURES=process` only when unset, so an explicit caller value wins. MCP stays reachable through the `mcp` gateway and `mcp__<server>` proxies; background work keeps the process tools.
- **Tracked configuration.** `pi/settings.json` disables `builtin:codemode` and `builtin:tool-search`; `pi/subagents.json` uses compact tool descriptions, disables workflows, and caps concurrency at 8; `pi/mcp-adapter.json` sets the `chrome-devtools` adapter lifecycle to `lazy-keep-alive`; `pi/pi-permissions.jsonc` denies the four built-ins `defaultTools` excludes, because `pi-permission-system` otherwise re-exposes every non-denied tool at agent start. Role definitions keep hook extensions loaded and exclude tool packages they do not use.
- **Measurement.** `tools/measure_surface.py` runs a mock OpenAI-completions server against a throwaway pi home rendered only from tracked files through `tools/state.py`, symlinking only existing `install`, `npm`, and `git` runtime directories and reading no host config. It prints tool count, tool characters, message characters, and body characters without touching the home. The tracked tree lowers the measured request from the historical host baseline of 101 tools, 151,643 tool characters, and a 173,580-character body to 21 tools, 35,034 tool characters, and a 50,345-character body (message characters 15,163; including the Exa `websearch` tool). Host-local MCP servers are outside this count.

The choices are recorded in Backlog decision `decision-3`.

## Command boundaries

- `status` is read-only. It prints the tree summary (`clean` or `git status --short`), the upstream count when a tracking branch exists, and one `drifted (pi): <path>` line per drifted rendered file.
- `pull` requires a clean tree, runs `git pull --ff-only`, and renders the pi home.
- `sync` renders the pi home without touching Git.
- `check` prints findings and exits 1. It exits 0 and prints nothing when clean and outside a checkout, so a session hook can never block. Findings cover a checkout behind origin, stale rendered files, and render errors such as a clone inside the home or malformed JSON.
- `snapshot` validates, stages, and commits locally. It refuses tracked host-only files, invalid JSON or literal secrets in tracked JSON, and a code change with no Backlog task code in the commit message. Details are in `docs/security.md`.
- `push` checks tracked host-only files against the index and `HEAD`, then uploads existing commits. It never creates or changes a commit.
- `info` prints `state:  <root>`, `pi:     <home>`, and `origin: <url|not set>`. The old `hosts` verb is a usage error.

No command both commits and pushes. No lifecycle hook writes to Git or fetches into the user's checkout.

Rendering details are in `docs/rendering.md`; host-only paths, literal-secret checks, and task-code checks are in `docs/security.md`.

## Workspaces

`tools/workspace.py` manages one branch, one worktree, and one runtime namespace per task in a host-local registry. The procedure and adapter contract are in `{{AGENT_STATE}}/.rig/playbooks/workspaces.md`.

- **Owners**: `tools/workspace.py` owns the registry, lock, slug, port, and host allocation, worktree and branch lifecycle, state dir, logs, and adapter invocation. Git owns worktrees and branch refs. The project adapter owns every runtime resource: databases cloned from a template, containers, volumes, data dirs, routes, and health. The main checkout is read-only to the tool and closed to adapters.
- **Dependency direction**: the adapter depends on the documented `RIG_*` env contract and prints `URL=` and `CHECK=`; the rig depends only on the Python standard library, git, and the executable `.rig-env.sh`. No project or framework import crosses either way.
- **Stored facts**: registry entries live only in the host-local registry until `destroy` or `gc`; the worktree path and branch refs are git's; runtime state lives under `RIG_STATE_DIR` and is deleted by the rig only after adapter teardown and the containment check; logs live in the state dir and are removed with it on successful destroy. The registry is a host-local index, not a backup: deleting it leaves worktrees and adapter resources for manual cleanup.
- **Adapter boundary**: `.rig-env.sh` is optional; without it a workspace is a plain worktree. `.rig-env.json` declares host-global exclusive resources read from the base commit.
- **Boundary and alternatives**: `{{AGENT_STATE}}/.rig/playbooks/workspaces.md` states the enforced isolation boundary, and the workspace decision (`decision-2`) records the rejected simpler options and their costs.

## Why agent and playbook bodies stay together

Each rig agent body is shared verbatim in `pi/agents/` and rendered to pi with the token resolved. Agent bodies use `{{AGENT_STATE}}/.rig/playbooks/` references so they read from the clone in any repository.

## Why sessions are excluded

Pi session transcripts routinely embed source snippets, shell output, model responses, tool metadata, and images. Configuration sync and transcript archival have different privacy and retention requirements, so this repository handles configuration only.
