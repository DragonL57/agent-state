---
updated_date: '2026-12-22T13:05:00Z'
id: decision-3
title: Keep the pi tool surface lean and run ready tasks as feature streams
date: '2026-12-21T08:04:52Z'
status: accepted
---
## Context

<!-- SECTION:CONTEXT:BEGIN -->
Every pi request carries every tool schema, including deferred MCP tools and helper tools that no role uses: the measured baseline was 101 tools, 151,643 tool characters, and a 173,580-character mock request body. The parallel flow also used fixed five-slice waves with a review barrier, so independent Backlog tasks serialized even when their files did not collide.
<!-- SECTION:CONTEXT:END -->

## Decision

<!-- SECTION:DECISION:BEGIN -->
- **The launcher owns one unset-only env default pair.** The tracked `pi/bin/pi` is a copy of the pi 1.10.0 managed launcher that sets `MCP_DIRECT_TOOLS=__none__` and `PI_BG_FEATURES=process` only when unset, then exports both. Explicit values, including an empty value, win. MCP stays reachable through the `mcp` gateway and `mcp__<server>` proxies; background work keeps the process tools.
- **Tracked pi configuration is rendered and drift-checked.** `pi/settings.json` appends `-builtin:codemode` and `-builtin:tool-search`. `pi/subagents.json` sets compact tool descriptions, disables workflows, and caps concurrency at 8. `pi/pi-permissions.jsonc` denies `powershell`, `edit`, `find`, and `ls`, because `pi-permission-system` otherwise re-exposes every non-denied tool at agent start. `tools/state.py` validates both JSON merges and reads the launcher and policy before writing, rejects malformed or mis-shaped JSON before touching the home, renders the launcher with mode 0755, and renders the policy as text with comments kept. Root `settings.json`, `subagents.json`, and `pi-permissions.jsonc` stay host-only, while `pi/**` is trackable because `.gitignore` anchors `/bin/` to the clone root and ignores the root policy.
- **Roles drop tool packages, not hook extensions.** Agent frontmatter keeps hook-only extensions loaded and excludes `pi-mcp-adapter`, `pi-background-tasks`, `rpiv-todo`, `builtin:codemode`, and `builtin:tool-search` from read-only roles and `fallback-runner`; the implementer keeps `pi-hashline-edit-pro`; `uiux-reviewer` keeps `pi-mcp-adapter`, uses `mcp__*`, and excludes the other tool packages. `browser-sessions` documents proxy calls and the cold-cache `mcp({ server })` fallback.
- **A feature stream is one ready Backlog task.** Streams run together when their files are disjoint and each owns a branch, worktree, or workspace plus its own check and review. Superseded in part by decision-7: the unit replaces the slice, the cap is eight active subagents by default counting implementers and reviewers, shared-checkout writers run in parallel when their files are disjoint, temporary Agent worktrees need no go-ahead, and persistent worktrees and workspaces keep the go-ahead.
- **Review lands per unit or stream, not per wave.** Superseded in part by decision-7: a landed unit or stream is reviewed while others run; a batch gets one review round only when its combined diff stays within `reviewing.md` E1's 400-line cap, the brief names each stream's revision and tree, and the round returns one verdict per stream or tree under A5's one approval per tree; an over-cap round splits into under-cap batches launched concurrently, a batch that cannot start stays `Unverified` until its own round, and never approve one tree from another tree's review.
- **One reproducible measurement.** `tools/measure_surface.py` runs a mock OpenAI-completions server against a throwaway pi home rendered only from tracked files through `tools/state.py`, symlinks only existing `install`, `npm`, and `git` runtime directories, reads no host config, and prints tool count, tool characters, message characters, and body characters without modifying the home; host-local MCP servers stay outside the number.
<!-- SECTION:DECISION:END -->

## Alternatives
<!-- SECTION:ALTERNATIVES:BEGIN -->

- **Keep deferred MCP tools and per-request helper tools in every prompt.** Rejected: the 64 deferred MCP schemas and built-in helpers cost 114,458 tool characters in the measured baseline, and the gateway or a namespace proxy reaches the same servers with one small tool call. Chosen instead: the tracked launcher defaults `MCP_DIRECT_TOOLS=__none__` while keeping an explicit value available.
- **Delete the packages that provide unused tools.** Rejected: `pi-background-tasks`, `pi-mcp-adapter`, `pi-hashline-edit-pro`, and `rpiv-todo` each serve a role or foreground task, and removing a package loses its hook extensions. Chosen instead: disable built-in helpers in tracked settings and exclude tool-bearing extensions per role while keeping hooks.
- **Give every stream its own checkout with no cap.** Rejected: a shared checkout has one writer, and unbounded subagents oversubscribe the machine and the review loop. Chosen instead: streams own branches, worktrees, or workspaces, a shared-checkout stream runs alone, and the cap counts implementers plus reviewers with a higher ceiling only under explicit isolation and go-ahead.
- **Keep fixed waves because they are simple.** Rejected: waves wait for the slowest slice and block each review behind the next batch even when tasks touch disjoint files. Chosen instead: dependency-aware feature streams with per-stream reviews and a single batch round only within the 400-line cap.

<!-- SECTION:ALTERNATIVES:END -->
## Consequences

<!-- SECTION:CONSEQUENCES:BEGIN -->
- The tracked-only measured request falls from 101 tools, 151,643 tool characters, and a 173,580-character body to 21 tools, 35,034 tool characters, 15,163 message characters, and a 50,345-character body (including the Exa `websearch` tool from TASK-49); host-local MCP servers are outside the count. A caller can restore direct MCP tools, fusion/delegate/attested features, or workflows with an explicit env value or a local config edit.
- MCP calls use the gateway (`mcp({ tool, args })`) or a namespace proxy (`mcp__<server>({ tool, args })`); a cold or unconnected proxy uses `mcp({ server: "chrome-devtools" })` first. Deferred per-tool schemas no longer ride in every request.
- A new tool-bearing extension stays out of a role until that role's frontmatter excludes it or names the tool it needs. Hook-only extensions keep loading in every role. Without the tracked permission policy, the four denied built-ins return at every agent start even though `defaultTools` excludes them.
- Concurrent units and streams need disjoint files; shared-checkout writers run at most five in one checkout with no git command; over-cap review batches launch concurrently, and a batch that cannot start stays `Unverified` until its own round.
- The tracked launcher is a copy of the pi 1.10.0 managed launcher. On a pi upgrade, copy the new launcher over `pi/bin/pi` and keep the two env defaults; drift checks its text and execute bit.
- `tests/rig-token-surface.test.mjs` pins the launcher, config, role scopes, browser proxy instructions, and stream wording; `tests/state.test.mjs` pins render, drift, atomic JSON refusal, policy refusal, gitignore, executable mode, and `render_pi`; `tests/measure-surface.test.mjs` pins the tracked-only throwaway home.
<!-- SECTION:CONSEQUENCES:END -->
