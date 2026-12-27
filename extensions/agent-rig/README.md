# agent-rig (single Pi extension)

One tracked Pi extension that replaces the separately installed custom hooks and early-compaction extension.

## Install

In `~/.pi/agent/settings.json`, set `extensions` to:

```json
["/home/thelong/coding/agent-state/extensions/agent-rig/index.ts", "-builtin:mcp", "-builtin:codemode", "-builtin:tool-search"]
```

No copies inside `~/.pi/agent/extensions/` are required. On first load the extension seeds `~/.pi/agent/extensions/pi-better-compaction/config.json` from `config/pi-better-compaction.json` if that file is absent (the npm `@lll9p/pi-better-compaction` package reads it from there).

## What it contains

- `hooks.ts`: runtime hooks from `framework/harness.md`: `before_agent_start`, `tool_call` (bash timeout in seconds), `tool_result` (`edit-mismatch`, `missing-path`, `recover-truncated-write`, `green-checkpoint`, `offload-large-output`, `shell-output-compact`), `agent_before_settle` (`verify-after-edit`, `blocked-check-finish`, `diff-hygiene`). Fail-closed activation via `LEAN_HARNESS_MODE=active|silent|off`, `LEAN_HARNESS_RULES`, `LEAN_HARNESS_STATE_DIR`. Command `/lean-harness-status`.
- `compact/`: `pi-compact-at` early and mid-run compaction (default 30% of context window, native threshold override, precomputed background summaries). Config paths remain `~/.pi/agent/pi-compact-at.json` and `~/.pi/agent/pi-compact-at-native.json`. Command `/compact-at status|default|30%|250k|off|global ...`.
- `index.ts`: composes both modules, seeds the compaction client config, and adds `/rig-status`.
- `check.mjs`: 14-group stubbed-loader check: `node --experimental-strip-types check.mjs`.

Third-party packages (`@tintinweb/pi-subagents`, `@lll9p/pi-better-compaction`, `pi-hashline-edit-pro`, etc.) stay in `settings.json` `packages`; they are upstream npm packages, not custom extension code.

## Trust boundary

Pi executes `extensions/agent-rig/index.ts` directly from this checkout with the owner's privileges. Any change to these files is host-process code on the next Pi load; keep this repository owner-controlled.

## Verification

```bash
tsc -p /tmp/agent-rig-tsconfig.json   # strict typecheck against Pi 1.12.0 types
node --experimental-strip-types check.mjs
pi --verbose --list-models deepseek-v4.1-flash
```
