---
id: TASK-100
title: Extend the control event log for five-part evaluation
status: Completed
assignee: []
created_date: '2026-12-30T15:00:00Z'
updated_date: '2026-12-30T15:00:00Z'
labels: []
dependencies: []
ordinal: 100000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Close gap #1 from the five-job Modulator review: extend `extensions/agent-rig/control.ts` so the append-only event log carries what the model saw (fail-closed bounded prompt metadata), what it asked for (turn-end asks), tool duration and usage/cost where Pi provides them, and monotonic `seq` appends protected by the lease lock with 0600 file creation. Wire the new events in `hooks.ts`, prove them in `check.mjs` group 38, and align the documentation and evidence boundary. No raw prompts or secrets enter the log.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 `control.ts` appends `model_input`, `model_output`, `tool_duration`, and `owner_approval` lines in addition to `tool_result`, carrying fail-closed prompt metadata (`promptChars`, `systemPromptChars`, `promptHash` — no prompt text), bounded redacted turn asks, `durationMs`, and `usage` (tokens and cost) where the host supplies them; no raw prompt or secret is stored.
- [x] #2 `control.ts` creates `events.jsonl` with mode `0600` and performs every append inside the lease lock, re-syncing `seq` from the log under that lock so concurrent processes cannot emit duplicate sequence numbers; failure to acquire the lock raises an explicit error instead of silently losing an event.
- [x] #3 `hooks.ts` wires `model_input` at `before_agent_start`, `model_output` at `turn_end`, tool `durationMs` from `tool_execution_end`, and `usage` from `tool_result` into `ControlLoop`, gated by `control-event-log` and inactive under `RIG_MODE=observe` or `silent`.
- [x] #4 `check.mjs` adds group 38 proving the new event types, redaction of secret-bearing prompts, bounded fields, tool duration and usage capture, file mode `0600`, torn-tail recovery, and monotonic sequence under a second `ControlLoop`; `node --experimental-strip-types check.mjs`, `cd extensions/agent-rig && ../../node_modules/.bin/tsc -p tsconfig.json`, `node tools/sync-host.mjs --check`, and `git diff --check` pass on the current revision.
- [x] #5 `framework/workflow.md` → "Approval, event log, and lease" is the sole canonical home for the event-log fields, redaction ceiling, and `UNVERIFIED` gaps (full prompt replay, cross-process lease atomicity, arbitrary-secret redaction); `framework/verification.md`, `framework/harness.md`, `extensions/agent-rig/README.md`, `~/.pi/agent/HARNESS.md`, and `CHANGELOG.md` under `[Unreleased]` carry `TASK-100` with their scoped mapping, implementation, or record and link to that home.
<!-- SECTION:AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Loaded playbooks: `research.md`, `plan.md`, `review.md`. Verified Pi 1.12.0 event fields from `dist/core/extensions/types.d.ts` and `@earendil-works/pi-ai/dist/types.d.ts`: `BeforeAgentStartUserEvent.prompt` and `systemPrompt`; `TurnEndEvent.turnIndex`, `message` (AssistantMessage with `provider`, `model`, `usage`, `content`); `ToolExecutionEndEvent.durationMs`; `ToolResultEventBase.usage`; `Usage` has `input`, `output`, `cacheRead`, `cacheWrite`, `totalTokens`, and `cost.total` / `cost.totalFromProvider`. Independent plan review decisions: no prompt text in the log (fail-closed `promptChars`/`systemPromptChars`/`promptHash` only); `appendEvent` is never called inside a `withLeaseLock` callback, and seq resync is seq/eventCount-only so logged snapshots never overwrite live state; `workflow.md` is the sole canonical home for log fields and redaction ceiling; `tool_result` precedes `tool_execution_end` on Pi, so tool duration is a separate `tool_duration` event; handlers tolerate missing `prompt`/`systemPrompt` and `messageType: "custom"`, and narrow `TurnEndEvent.message` to `role === "assistant"`; `events.jsonl` permissions are tightened to 0600 on both fresh and pre-existing permissive files. Whole-diff review fixes: backward scan for the last valid JSON line so a torn tail never resets `seq` or `RIG_RESUME=1` state, newline prefix before append after a torn tail, numeric-only `normalizeUsage`, no control-event-log writes under `RIG_MODE=silent`, group 38 assertions for field bounds, torn tail, observe `tool_result`, and silent mode.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
`control.ts` now logs `model_input` (length/hash metadata only), `model_output` (bounded redacted asks, duration, normalized usage), `tool_result` usage, `tool_duration`, and `owner_approval` to a 0600 `events.jsonl` appended under the `lease.lock` mutex with monotonic `seq` and torn-tail recovery; `hooks.ts` wires the Pi 1.12.0 events and stays inert under `observe` and `silent`. `framework/workflow.md` → "Approval, event log, and lease" owns the schema, redaction ceiling, and `UNVERIFIED` gaps; `check.mjs` has 38 groups. Checks run and actual results: `node --experimental-strip-types check.mjs` -> `agent-rig: 38 groups passed`; `cd extensions/agent-rig && ../../node_modules/.bin/tsc -p tsconfig.json` -> clean (`TSC_OK`); `node tools/sync-host.mjs --check` -> `153 managed, 153 match, 0 missing, 0 stale, 0 unknown`; `git diff --check` -> clean (`DIFF_CHECK_OK`); link and section-anchor audits -> `broken links: []`, `section-link mismatches: []`. Host skills synced with backup in `/home/thelong/Projects/pi-setup-backups/2026-12-30-task100-skill-sync`. Run `/reload` for the extension changes. Full prompt replay, cross-process lease atomicity beyond the directory mutex, and arbitrary-secret redaction in bounded asks remain `UNVERIFIED`.
<!-- SECTION:FINAL_SUMMARY:END -->
