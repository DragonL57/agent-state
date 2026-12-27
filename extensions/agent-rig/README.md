# agent-rig (single Pi extension)

One tracked Pi extension that replaces the separately installed custom hooks and early-compaction extension.

## Install

In `~/.pi/agent/settings.json`, set `extensions` to:

```json
["/home/thelong/coding/agent-state/extensions/agent-rig/index.ts", "-builtin:mcp", "-builtin:codemode", "-builtin:tool-search"]
```

No copies inside `~/.pi/agent/extensions/` are required. On first load the extension seeds `~/.pi/agent/extensions/pi-better-compaction/config.json` from `config/pi-better-compaction.json` if that file is absent (the npm `@lll9p/pi-better-compaction` package reads it from there).

## What it contains

- `hooks.ts`: runtime hooks from `framework/harness.md`: `before_agent_start`, `tool_call` (bash timeout in seconds), `tool_result` (`edit-mismatch`, `missing-path`, `recover-truncated-write`, `green-checkpoint`, `offload-large-output`, `shell-output-compact`), `agent_before_settle` (`verify-after-edit`, `blocked-check-finish`, `diff-hygiene`). Fail-closed activation via `LEAN_HARNESS_MODE=active|silent|off|observe`, `LEAN_HARNESS_RULES`, `LEAN_HARNESS_STATE_DIR`. `observe` injects zero bytes, holds no finish, and logs rule opportunities as JSONL in the state directory for the measurement loop. Command `/lean-harness-status`.
- `compact/`: `pi-compact-at` early and mid-run compaction (default 30% of context window, native threshold override, precomputed background summaries). Config paths remain `~/.pi/agent/pi-compact-at.json` and `~/.pi/agent/pi-compact-at-native.json`. Command `/compact-at status|default|30%|250k|off|global ...`.
- `cone.ts`: deterministic, zero-model-call review brief from the working-tree diff (tracked and untracked) plus 1-hop untouched imported signatures and caller/wrapper signatures, bounded at 55 cone lines, 400 files, and 256 KiB with secret redaction and "Choose 0 to 3" abstention wording. Command `/rig-review-brief`.
- `index.ts`: composes the hook and compaction modules and imports the cone brief, seeds the compaction client config, and adds `/rig-status` and `/rig-review-brief`.
- `check.mjs`: 16-group stubbed-loader check: `node --experimental-strip-types check.mjs`.

Third-party packages (`@tintinweb/pi-subagents`, `@lll9p/pi-better-compaction`, `pi-hashline-edit-pro`, etc.) stay in `settings.json` `packages`; they are upstream npm packages, not custom extension code.

## Trust boundary

Pi executes `extensions/agent-rig/index.ts` directly from this checkout with the owner's privileges. Any change to these files is host-process code on the next Pi load; keep this repository owner-controlled.

## Verification

```bash
tsc -p tsconfig.json   # strict typecheck against Pi 1.12.0 types
node --experimental-strip-types check.mjs
pi --verbose --list-models deepseek-v4.1-flash
```
