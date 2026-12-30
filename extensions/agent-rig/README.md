# agent-rig (single Pi extension)

One tracked Pi extension that replaces the separately installed custom hooks and early-compaction extension.

## Install

In `~/.pi/agent/settings.json`, set `extensions` to:

```json
["/home/thelong/Projects/agent-state/extensions/agent-rig/index.ts", "-builtin:mcp", "-builtin:codemode", "-builtin:tool-search"]
```

No copies inside `~/.pi/agent/extensions/` are required. On first load the extension seeds `~/.pi/agent/rig-compact-summarizer.json` from `config/rig-compact-summarizer.json` if that file is absent. `compactionModel` is `null`, so fallback compaction and background precompute inherit the active session model through Pi's native summarizer.

## What it contains

- `hooks.ts`: runtime hooks from `framework/harness.md` on `before_agent_start`, `tool_call`, `tool_result`, `tool_execution_end`, `turn_end`, and `agent_before_settle`. Rules: `edit-mismatch`, `missing-path`, `recover-truncated-write`, `green-checkpoint`, `use-edit-tools`, `offload-large-output`, `shell-output-compact`, `limit-command-time`, `verify-after-edit`, `blocked-check-finish`, `diff-hygiene`, `bash-guard`, `bash-style`, `block-root-traversal`, `backlog-guard`, `plan-before-edit`, `plan-continuous`, `plan-turn-nudge`, `plan-finish-hold`, `control-guard`, `control-stall`, `control-event-log`.
- Activation fails closed via `RIG_MODE=active|silent|off|observe`, `RIG_RULES`, `RIG_STATE_DIR`. `observe` injects zero bytes, holds no finish, and logs JSONL opportunities. Command `/rig-workflow`.
- `control.ts` (TASK-99): code form of the state table in `framework/workflow.md` → "Control the loop". `control-guard` refuses illegal state moves and state-scoped tool calls (no editing while checking, no publishing before a check, no writes while waiting); `control-stall` emits `control-replan` after three identical failing check counts and `control-wait` after the second stall; `control-event-log` appends 0600 `events.jsonl` lines under `RIG_STATE_DIR` (`model_input` metadata only — no prompt text, `model_output` asks/duration/usage, `tool_result`, `tool_duration`, `owner_approval`) inside the lease lock; full field and redaction rules live in [framework/workflow.md](../../framework/workflow.md) → "Approval, event log, and lease" (TASK-100); a `lease.json` (guarded by a `lease.lock` directory) with an expiry keeps one process owning a job; `RIG_RESUME=1` restores state from the log on a new process, and a leftover `lease.lock` after a crash requires owner removal. `/rig-status` reports control state and event count. Host limits: `tool_call` does not cover `user_bash` or command handlers, `setActiveTools` does not hide `codemode` or deferred tools, and cross-process lease atomicity is not proven by the stubbed check.
- `compact/`: `rig-compact` early and mid-run compaction (default 30% of context window, native threshold override, precomputed background summaries). Config paths live at `~/.pi/agent/rig-compact.json`, `~/.pi/agent/rig-compact-native.json`, and `~/.pi/agent/rig-compact-summarizer.json`. Command `/rig-compact status|default|30%|250k|off|global ...`.
- `guard.ts` + `redact.ts`: fail-closed `bash -n` check on stdin plus one zero-dependency shell parser for destructive commands, root traversal, redirect targets, heredocs, `eval`, `find -exec`, and embedded interpreter scripts. `bash-guard` and `block-root-traversal` are owner-gate safety rules; `bash-style` is a tunable cheap-model correction. Safety denials always block; style refusals are bounded at 5 per session and 1 per unresolved state, with one note on exhaustion. `RIG_SHELLCHECK=1` opts into a ShellCheck `--severity=error` gate (fails closed if ShellCheck is missing). Aliases and dynamic command names remain outside the parser; use OS containment.
- `bash-complex` (TASK-98): safety verdict dispatched under `bash-guard` for script-like inline commands; refuses execution and directs the agent to write a script file, review it, then run that file.
- `backlog.ts` + `commitSubjects` in `guard.ts`: config-driven task-code derivation from `backlog/config.yml`, task-file validation, and token-based `git commit` subject parsing. `backlog-guard` is an uncapped owner-gate refusal that no-ops where `backlog/config.yml` is absent; [framework/workflow.md](../../framework/workflow.md) → "Backlog owns the work" owns the rule. `/rig-task-code` derives the next code via `pi.exec("git", ["log", "--format=%s", "-n", "200"])`.
- `cone.ts`: deterministic, zero-model-call review brief from the working-tree diff (tracked and untracked) plus 1-hop untouched imported signatures and caller/wrapper signatures, bounded at 55 cone lines, 400 files, and 256 KiB with secret redaction and "Choose 0 to 3" abstention wording. Command `/rig-review-brief`.
- `web-search.ts`: native `web_search` tool calling the Exa Search API (`https://api.exa.ai/search`, `type: auto`, `numResults: 10`, `contents.highlights: true`). Reads `EXA_API_KEY` from the environment, then `exa.apiKey` from `~/.pi/agent/settings.json`; never logs the key. Bounded at 20s timeout and 12,000 output characters; treats page content as untrusted data.
- `index.ts`: composes the hook, compaction, cone brief, and web-search modules, seeds the native summarizer config, and adds `/rig-status` and `/rig-review-brief`.
- `check.mjs`: 38-group stubbed-loader check: `node --experimental-strip-types check.mjs`.

The upstream compaction package `@lll9p/pi-better-compaction` is removed: Pi's native summarizer and the rig-owned `rig-compact-summarizer.json` replace it. The remaining 14 packages needed to replicate this Pi setup are inventoried with pinned versions, licenses, and roles in [extensions/index.json](../index.json); 9 install by source from npm/Git, and 5 come from the PI WEB locked release as host-runtime packages.

## Trust boundary

Pi executes `extensions/agent-rig/index.ts` directly from this checkout with the owner's privileges. Any change to these files is host-process code on the next Pi load; keep this repository owner-controlled.

## Verification

```bash
tsc -p tsconfig.json   # strict typecheck against Pi 1.12.0 types
node --experimental-strip-types check.mjs
pi --verbose --list-models deepseek-v4.1-flash
```

Live control-loop efficacy in a real Pi session, cross-process lease atomicity, and redaction of arbitrary secret shapes remain UNVERIFIED until a native load, one real task, and one failure case are recorded.
