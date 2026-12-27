# agent-rig (single Pi extension)

One tracked Pi extension that replaces the separately installed custom hooks and early-compaction extension.

## Install

In `~/.pi/agent/settings.json`, set `extensions` to:

```json
["/home/thelong/Projects/agent-state/extensions/agent-rig/index.ts", "-builtin:mcp", "-builtin:codemode", "-builtin:tool-search"]
```

No copies inside `~/.pi/agent/extensions/` are required. On first load the extension seeds `~/.pi/agent/extensions/pi-better-compaction/config.json` from `config/pi-better-compaction.json` if that file is absent (the npm `@lll9p/pi-better-compaction` package reads it from there). `compactionModel` is `null`, so fallback compaction and background precompute inherit the active session model.

## What it contains

- `hooks.ts`: runtime hooks from `framework/harness.md` on `before_agent_start`, `tool_call`, `tool_result`, and `agent_before_settle`. Rules: `edit-mismatch`, `missing-path`, `recover-truncated-write`, `green-checkpoint`, `use-edit-tools`, `offload-large-output`, `shell-output-compact`, `limit-command-time`, `verify-after-edit`, `blocked-check-finish`, `diff-hygiene`, `bash-guard`, `bash-style`, `block-root-traversal`.
- Activation fails closed via `RIG_MODE=active|silent|off|observe`, `RIG_RULES`, `RIG_STATE_DIR`. `observe` injects zero bytes, holds no finish, and logs JSONL opportunities. Command `/rig-workflow`.
- `compact/`: `rig-compact` early and mid-run compaction (default 30% of context window, native threshold override, precomputed background summaries). Config paths live at `~/.pi/agent/rig-compact.json` and `~/.pi/agent/rig-compact-native.json`. Command `/rig-compact status|default|30%|250k|off|global ...`.
- `guard.ts` + `redact.ts`: fail-closed `bash -n` check on stdin plus one zero-dependency shell parser for destructive commands, root traversal, redirect targets, heredocs, `eval`, and `find -exec`. `bash-guard` and `block-root-traversal` are owner-gate safety rules; `bash-style` is a tunable cheap-model correction. Safety denials always block; style refusals are bounded at 5 per session and 1 per unresolved state, with one note on exhaustion. `RIG_SHELLCHECK=1` opts into a ShellCheck `--severity=error` gate (fails closed if ShellCheck is missing). Aliases and dynamic command names remain outside the parser; use OS containment.
- `cone.ts`: deterministic, zero-model-call review brief from the working-tree diff (tracked and untracked) plus 1-hop untouched imported signatures and caller/wrapper signatures, bounded at 55 cone lines, 400 files, and 256 KiB with secret redaction and "Choose 0 to 3" abstention wording. Command `/rig-review-brief`.
- `index.ts`: composes the hook and compaction modules and imports the cone brief, seeds the compaction client config, and adds `/rig-status` and `/rig-review-brief`.
- `check.mjs`: 22-group stubbed-loader check: `node --experimental-strip-types check.mjs`.

Third-party packages (`@tintinweb/pi-subagents`, `@lll9p/pi-better-compaction`, `pi-hashline-edit-pro`, etc.) stay in `settings.json` `packages`; they are upstream npm packages, not custom extension code.

## Trust boundary

Pi executes `extensions/agent-rig/index.ts` directly from this checkout with the owner's privileges. Any change to these files is host-process code on the next Pi load; keep this repository owner-controlled.

## Verification

```bash
tsc -p tsconfig.json   # strict typecheck against Pi 1.12.0 types
node --experimental-strip-types check.mjs
pi --verbose --list-models deepseek-v4.1-flash
```
