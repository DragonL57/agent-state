---
updated_date: '2026-12-23T15:24:58Z'
id: decision-11
title: One isolated chrome-devtools browser per Pi session with host-detected target
date: '2026-12-23T13:10:52Z'
status: accepted
---
## Context

<!-- SECTION:CONTEXT:BEGIN -->
Two Pi sessions that use the `chrome-devtools` MCP collided on one fixed Chrome profile because the host-local `~/.pi/agent/mcp.json` passed `--userDataDir=C:\Users\vmthe\AppData\Local\chrome-devtools-mcp\profile`. The second server failed with "The browser is already running ... Use --isolated to run multiple browser instances." The same host-local config hard-coded Windows node and Chrome paths, so a Pi session under WSL could open only Windows Chrome and a native Linux session could not use its own Chrome. TASK-63 replaces the fixed profile with a launcher that gives each Pi session one isolated browser and detects the host target. TASK-62 tracks the portable adapter subset at `pi/mcp-adapter.json`, which `sync` merges into `~/.pi/agent/mcp-adapter.json`, while `~/.pi/agent/mcp.json` stays host-local.
<!-- SECTION:CONTEXT:END -->

## Decision

<!-- SECTION:DECISION:BEGIN -->
- **Each session gets one isolated Chrome.** The `chrome-devtools` server runs the launcher at `~/.pi/agent/skills/browser-sessions/assets/chrome-devtools-mcp.mjs`, which starts `chrome-devtools-mcp` with `--headless=false`, `--isolated`, and `--executablePath=<chrome path>`. The launcher never passes `--userDataDir`, so each server process gets its own temporary Chrome profile and cleans it up on close. The old per-instance claims (`chrome-devtools-2`, `chrome-devtools-3`, `pi-1` to `pi-3`) are removed because isolation is automatic.
- **The host detects the browser target.** WSL opens Windows Chrome and native Linux opens native Linux Chrome. WSL detection is true when `WSL_DISTRO_NAME` is set or `/proc/version` contains `microsoft` case-insensitively. Discovery searches known Windows node, `chrome-devtools-mcp` entry, and Chrome paths under `/mnt/c` for WSL, and the node prefix, `$HOME/.local/lib/node_modules`, system module roots, the newest `$HOME/.npm/_npx` cache entry, PATH Chrome names, and fixed Chrome paths for Linux. Paths passed to the Windows node convert from `/mnt/<drive>/...` to `<DRIVE>:\...`.
- **`PI_CHROME_TARGET` overrides auto detection for one session.** The value is trimmed and case-folded: `windows` forces the Windows target, `linux` forces the native Linux target, and `auto` (the default) selects by WSL detection. Any other value throws an error naming `auto`, `windows`, and `linux`. The override reaches the server because the MCP child inherits the Pi process environment.
- **A missing tool names its action.** Each discovery failure throws an error naming the missing item, its searched locations, and one action, such as installing the package, installing Chrome, or switching `PI_CHROME_TARGET` where the other target can satisfy the request. No network install and no new dependency.
- **Host server config stays local; the adapter override is tracked.** The host-local `~/.pi/agent/mcp.json` entry points `chrome-devtools` at the rendered launcher with no `args` and stays host-local and manual, because its commands and `llm-wiki` entry are host-specific. The portable adapter-only `lifecycle: lazy-keep-alive` override is tracked in `pi/mcp-adapter.json` and `sync` merges it into `~/.pi/agent/mcp-adapter.json`, preserving host top-level keys, other `mcpServers` entries, and other fields on `chrome-devtools`; pi-mcp-adapter ignores adapter-only keys in Pi's `mcp.json`. The browser starts on the first browser call and lasts the Pi session. The server name stays `chrome-devtools` and the proxy stays `mcp__chrome_devtools`. The host-local `mcp.json` entry is applied on other hosts after sync.
<!-- SECTION:DECISION:END -->

## Consequences

<!-- SECTION:CONSEQUENCES:BEGIN -->
- `pi/skills/browser-sessions/SKILL.md` and `pi/agents/uiux-reviewer.md` describe one isolated browser per session, target routing, and `PI_CHROME_TARGET`; the old instance claim procedure is removed.
- `~/.pi/agent/mcp.json` points `chrome-devtools` at `~/.pi/agent/skills/browser-sessions/assets/chrome-devtools-mcp.mjs` with no `args` and stays host-local and manual; the tracked `pi/mcp-adapter.json` sets `mcpServers.chrome-devtools.lifecycle` to `lazy-keep-alive`, and `sync` merges it into `~/.pi/agent/mcp-adapter.json` while preserving host-only entries and fields, so the adapter override reaches other hosts after sync.
- `PI_CHROME_TARGET` overrides the detected target for one Pi session; a WSL session can request native Linux Chrome, and a native Linux session can request Windows Chrome when `/mnt/c` is available.
- Windows-native Pi, macOS, persistent profile reuse across sessions or restarts, a login or profile option, headless selection, Chrome channel selection, and automatic package installation are out of scope.
- `tests/chrome-devtools-mcp.test.mjs` covers target selection, path conversion, discovery order, isolation args, direct execution, and missing-tool errors; `tests/rig-token-surface.test.mjs` pins the skill and reviewer text.
- `decision-11` records this choice and `CHANGELOG.md` carries the `TASK-63` entry.
<!-- SECTION:CONSEQUENCES:END -->

## Alternatives

<!-- SECTION:ALTERNATIVES:BEGIN -->
- **Fixed profile slots (`chrome-devtools-2`, `chrome-devtools-3`, `pi-1` to `pi-3`).** Rejected: agents had to claim a free instance before the first browser call, which capped parallel sessions at three and was easy to skip. Chosen instead: `--isolated` per server process.
- **Persistent per-session profiles.** Rejected: reuse across sessions or restarts needs ownership and cleanup state that no current workflow consumes, and one shared profile directory still collides. Chosen instead: one temporary profile per server process.
- **A shell wrapper per machine.** Rejected: separate WSL and native Linux wrappers duplicate discovery logic and drift from the tracked source. Chosen instead: one Node ESM launcher under the browser-sessions skill that detects the host.
<!-- SECTION:ALTERNATIVES:END -->

