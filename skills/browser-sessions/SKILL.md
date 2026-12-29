---
name: browser-sessions
description: Drives one isolated chrome-devtools MCP browser per Pi session. Use when a task needs a browser, a rendered page, a check of computed styles, geometry, contrast, DOM state or network calls, or a screenshot the user asked for.
---

# Browser sessions (chrome-devtools MCP)

## Start a browser

The `chrome-devtools` server runs the launcher at `~/.pi/agent/skills/browser-sessions/assets/chrome-devtools-mcp.mjs`. Each Pi session gets its own isolated Chrome, so no claim is needed.

The launcher picks the target from the host: WSL opens Windows Chrome and native Linux opens native Linux Chrome. Set `PI_CHROME_TARGET=windows` or `PI_CHROME_TARGET=linux` to override the detected side for one session.

The launcher starts `chrome-devtools-mcp` with `--isolated`. Leave the server args empty: adding `--userDataDir` would share one profile and make a second session fail with the already-running error.

Call a proxy as `mcp__chrome_devtools({ tool: "evaluate_script", args: { ... } })`; the tools inside are the server's own names, such as `evaluate_script` and `list_network_requests`. On a cold cache, or when the proxy is not in the tool list yet, call `mcp({ server: "chrome-devtools" })` first to connect and load the server's metadata, then call through the gateway as `mcp({ tool: "evaluate_script", args: { ... } })`.

## Do not

- Do not close, navigate, or reuse a page another session opened.
- Do not point Pi at the Command Code profiles (`chrome-profile`, `cc-2`, `cc-3`) or the Claude profiles (`claude-1` to `claude-3`); those belong to those tools.
- When verifying a rendered UI, do not use a Playwright script; load the chrome-devtools MCP and drive the real page with `evaluate_script` for computed styles, geometry, contrast, and DOM state, and `list_network_requests` for the calls behind it.
- Do not take a screenshot to check your own work; use one only when the user asks for it.
- Do not keep a second browser driver in a repo unless it is a repeatable numeric gate that runs without a person; such a gate measures computed values, not pixels.
