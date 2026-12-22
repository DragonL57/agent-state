---
name: browser-sessions
description: Claims a free chrome-devtools MCP instance and drives a real browser page. Use when a task needs a browser, a rendered page, a check of computed styles, geometry, contrast, DOM state or network calls, or a screenshot the user asked for.
---

# Browser sessions (chrome-devtools MCP)

## Claim an instance

Before the first browser call, run this:

```bash
for p in pi-1 pi-2 pi-3; do
  if pgrep -f "[c]hrome .*--user-data-dir=$HOME/.cache/chrome-devtools-mcp/$p( |$)" >/dev/null; then echo "$p busy"; else echo "$p free"; fi
done
```

Instances: `chrome-devtools` -> `pi-1` (proxy `mcp__chrome_devtools`), `chrome-devtools-2` -> `pi-2` (proxy `mcp__chrome_devtools_2`), `chrome-devtools-3` -> `pi-3` (proxy `mcp__chrome_devtools_3`).

Claim the first free instance.

Call a proxy as `mcp__chrome_devtools({ tool: "evaluate_script", args: { ... } })`; the tools inside are the server's own names, such as `evaluate_script` and `list_network_requests`. On a cold cache, or when the proxy is not in the tool list yet, call `mcp({ server: "chrome-devtools" })` first to connect and load the server's metadata, then call through the gateway as `mcp({ tool: "evaluate_script", args: { ... } })`. The other instances use the matching server name (`chrome-devtools-2`, `chrome-devtools-3`) and proxy suffix.

## Do not

- When a profile already has a live Chrome, do not reuse that instance: the second server joins that process and both sessions drive the same tabs.
- Do not close, navigate, or reuse a page another session opened.
- Do not run parallel Pi sessions on one instance; one instance per session.
- Do not treat a `chrome-devtools-mcp` server process as a busy profile: another tool or an idle session can hold a server on the same user-data-dir with no browser running. Match the Chrome browser binary.
- Do not point Pi at the Command Code profiles (`chrome-profile`, `cc-2`, `cc-3`) or the Claude profiles (`claude-1` to `claude-3`); those belong to those tools.
- When verifying a rendered UI, do not use a Playwright script; load the chrome-devtools MCP and drive the real page with `evaluate_script` for computed styles, geometry, contrast, and DOM state, and `list_network_requests` for the calls behind it.
- Do not take a screenshot to check your own work; use one only when the user asks for it.
- Do not keep a second browser driver in a repo unless it is a repeatable numeric gate that runs without a person; such a gate measures computed values, not pixels.
