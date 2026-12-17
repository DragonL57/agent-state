---
id: TASK-35
title: Trigger pi-compact-at mid-run through pi native compaction threshold
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-16T14:57:15Z'
updated_date: '2026-12-17T01:30:16Z'
labels: []
dependencies: []
priority: high
ordinal: 35000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The owner complained that early compaction only fires on agent_settled after the whole run finishes. Pi extensions cannot call ctx.compact() mid-run without aborting the active turn, but pi native auto-compaction runs between tool batches and before the next assistant response. pi-compact-at will manage pi compaction.modelOverrides for the active model so native compaction fires at the resolved threshold mid-run, while keeping better-compaction as summarizer and preserving the settle fallback and futility stop.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 pi-compact-at writes the active model compaction.modelOverrides reserveTokens matching the effective threshold so pi native auto-compaction fires mid-run at the threshold and continues the run
- [x] #2 Native threshold updates preserve unrelated settings, restore the prior override when off, refuse malformed settings or sidecar files, and `/compact-at` threshold changes apply through pi reload
- [x] #3 Mid-run and settle compaction share futility tracking: two futile native compactions cancel further threshold compactions and warn once, resets work, and the settle fallback still compacts when native settings are not active
- [x] #4 Tests cover native settings write/preserve/restore/error, command reload, session_start sync, and native futility cancellation; README, docs/design.md, CHANGELOG, and decision-1 are updated; npm run check and state.py sync/check pass; live pi settings receive the current-model override
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-35 plan: mid-run early compaction through pi's native threshold

## Intent

`pi-compact-at` compacts only on `agent_settled`, which fires after the entire run finishes. The owner wants compaction at the checkpoint as soon as the threshold is crossed. Pi extensions cannot request mid-run compaction with `ctx.compact()` without aborting the active turn. Pi's native auto-compaction runs between tool batches and before the next assistant response (`_compactBeforeNextAssistantResponse`/`_checkCompaction`), using the model's `compaction.reserveTokens` from settings. `pi-compact-at` will keep its threshold resolver and drive that native threshold for the active model, so pi compacts mid-run at the configured threshold and continues the run. `@lll9p/pi-better-compaction` remains the summarizer.

Working tree carries pending TASK-33, TASK-34, and removal edits; preserve them. TASK-34's inline `# Background work` minor docs wording is left untouched here.

## Interpretation and defaults

- Pi's auto-compaction triggers when `contextTokens > contextWindow - reserveTokens`. For a resolved threshold `limit`, set `reserveTokens = Math.max(0, contextWindow - limit + 1)`: when `limit <= contextWindow`, native fires at `contextTokens >= limit`; when `limit > contextWindow`, reserve is `0` and only pi's overflow path can reach it. Leave `enabled` and `keepRecentTokens` unchanged.
- Any invalid, zero, or non-finite model window — regardless of the threshold kind — or any case where `thresholdTokens` returns `null`, writes no override: restore that model's prior override if the sidecar records one, warn once, and let the settle fallback handle it. Tests cover both percent and token thresholds with an invalid window.
- `off` restores **every** model recorded in the sidecar before the reload, not only the active model. For each entry, restore `previous` only when the current settings value equals `applied`; if a host edited it externally, leave the host value, warn, and drop the stale sidecar entry. Empty override/compaction containers are removed only after all restores. Missing previous values serialize as JSON `null`.
- Native settings live in pi's `settings.json` under `compaction.modelOverrides["<provider>/<id>"].reserveTokens`. The sidecar type is:

```ts
interface NativeModelState { previous: number | null; applied: number; }
interface NativeState { models: Record<string, NativeModelState>; }
```

- A file lock on `<settings.json>.lock` (mkdir lock compatible with pi's `proper-lockfile`) guards both files' read-modify-write, with locking and rollback: write the sidecar first, then settings; if the settings write fails, restore the prior sidecar bytes (or delete it if absent) and report failure. If the sidecar has no entry for a model being applied, record an existing `reserveTokens` as `previous` (host value); if `off` finds no sidecar entry for a key it cannot safely restore, leave the value untouched and warn. Malformed settings JSON, malformed sidecar JSON, or wrong JSON shapes are refused with one warning and never overwritten. Unrelated settings and unrelated override fields are preserved.
- Settings writes happen on `session_start`, `/compact-at` changes, and `model_select`. A live `SettingsManager` reloads settings on startup or `/reload`, so command changes notify and `await ctx.reload()` for the active model; `session_start`/`model_select` writes notify to run `/reload` while the settle fallback still handles the current run. One sync helper computes the native outcome and one command helper emits copy that matches the action: e.g. `Session threshold set to 250k (resolved 250k on a 1M window). Reloading pi to apply mid-run compaction.`; when a write is pending reload: `pi-compact-at: wrote native compaction threshold for <provider>/<id>; run /reload to activate mid-run compaction (this run still compacts on settle).`; without an active model the existing `Applies at the next settled run.` copy stays. `/compact-at status` adds a `native:` line: `applied (reserve <N> for <key>)`, `pending /reload (file has <X>, needs <Y> for <key>)`, `unavailable (no active model)`, or the file-read error. The old ctx is invalid after `await ctx.reload()`; the handler returns immediately.
- One futility state machine: `session_before_compact` with `reason: "threshold"` sets `awaitingResult`; a `turn_end` progress check with non-null usage clears it and either increments `futile` above the threshold or resets below it; two futile compactions warn once and set `gaveUp`, and later native threshold compactions are cancelled by returning `{ cancel: true }` from `session_before_compact`. `session_compact_failed` with `reason: "threshold"` clears `awaitingResult` for every aborted/cancelled result (no warning, no futile count) and for non-aborted failures warns once without counting. The existing `agent_settled` fallback evaluates whenever usage is at or above the threshold and `gaveUp` is false, regardless of whether a native override has been written or reloaded; existing settle tests remain.
- Compaction inside one active tool call or one streaming assistant response is out of scope; pi's native checkpoint is between tool batches and before the next assistant response. Project-level `.pi/settings.json` overrides remain project-owned; the extension manages the global agent-dir settings only and README states that project compaction settings win.
- Native compaction settings are host-local; `hosts/pi/settings.json` stays unchanged because tracked sync would otherwise reset per-session choices. README, FAQ, and `docs/design.md` explain the host-local override, `/reload`, and project-override boundary.

## Files

- `extensions/pi-compact-at/config.ts`: export the existing JSON read-error helpers and one shared atomic-file write helper used by both `writeDefault` and `native.ts`; keep `writeDefault` behavior/messages unchanged; `native.ts` owns the lock around its settings/sidecar read-modify-write and calls that shared writer.
- `extensions/pi-compact-at/native.ts` (new): settings/sidecar paths from `getAgentDir()`, lock-compatible read-modify-write, apply/restore all models, rollback, malformed-file refusal, and typed result.
- `extensions/pi-compact-at/index.ts`: shared effective/native sync helpers, session_start/model_select writes, command sync + reload, status native line, native compaction event handlers, `turn_end` progress, settle fallback, updated module docstring and command copy.
- `tests/compact-at.test.mjs`: optional harness fields (`model`, `reload`) so existing tests stay isolated; tests for apply/preserve/restore-all/off/external-edit/deleted-sidecar/errors, command reload and status, session_start/model_select sync, invalid window, fallback with unreloaded override, and native futility/cancel/failure.
- `README.md`: update Early compaction "When it runs", host-local settings/override/lock and project-boundary notes, and the layout line to list `native.ts`.
- `docs/design.md`: update the compaction paragraph and native threshold/sidecar role.
- `CHANGELOG.md`: add `### TASK-35 ...` under `[Unreleased]` above TASK-34.
- `backlog/decisions/decision-1`: edit title (`Compact early with pi-compact-at through pi native threshold`) and Decision/Consequences/Alternatives via `backlog decision edit` to describe native mid-run threshold, no active-turn abort/interruption, restore semantics, and project-settings boundary.

## Sketch

```ts
export interface NativeModel { provider: string; id: string; contextWindow: number; }
export type NativeApplyResult =
  | { ok: true; changed: boolean; reserveTokens: number | null }
  | { ok: false; error: string };

export function nativeSettingsPath(agentDir?: string): string;
export function nativeStatePath(agentDir?: string): string;
export function applyNativeThreshold(model: NativeModel, threshold: Threshold | null): NativeApplyResult;
```

- `applyNativeThreshold` locks `settings.json`, reads/validates settings and sidecar, computes `reserveTokens`, and writes only `compaction.modelOverrides[key].reserveTokens` plus the sidecar; `null` restores all recorded models. Sidecar entry stores `{ previous, applied }`.
- `index.ts` handlers:
  - `session_before_compact`: threshold reason → `{ cancel: true }` when `gaveUp`, else `awaitingResult = true`.
  - `session_compact_failed`: threshold reason → clear awaiting for aborted/cancelled; warn for non-aborted failure.
  - `turn_end`: non-null usage progress check; updates futility/giveUp/reset.
  - `session_start` / `model_select`: sync native setting; notify `/reload` when changed.
  - `/compact-at` changing commands: sync native setting; notify accurate copy and `await ctx.reload()` when changed and reload is available; return immediately after reload.
  - `/compact-at status`: include native sync line.

## Slices and steps

Slices: S1 only, because the native writer, extension wiring, tests, and documentation are one small behavior change touching the same decision; splitting would add coordination cost and slow the owner's urgent fix.

1. Refactor `extensions/pi-compact-at/config.ts` shared helpers without changing tested messages; add `extensions/pi-compact-at/native.ts`.
2. Wire `extensions/pi-compact-at/index.ts`: native sync/status/command helpers, events, `turn_end` progress, fallback, docstring.
3. Update `tests/compact-at.test.mjs`: optional harness model/reload; add failing native tests before wiring where practical; update no-model tests only if needed to keep them isolated.
4. Update `README.md`, `docs/design.md`, `CHANGELOG.md`, and decision-1 via `backlog decision edit`.
5. Apply the live current-model override for `commandcode/deepseek/deepseek-v4.1-flash` (context 1M, default 20% → limit 200000, reserve 800001) using the new helper; verify live `settings.json` and sidecar.
6. Run `npm run check`, `python3 -I tools/state.py sync`, `python3 -I tools/state.py check`, inspect the diff, and leave TASK-35 In Progress until review/finalization. The live session needs `/reload` to load the new on-disk override.

## Review plan

Plan review: `spec-reviewer` for correctness against pi internals/native path, and `taste-reviewer` for design/copy/duplication. Later diff review: baseline `spec-reviewer`, `taste-reviewer`, plus `test-reviewer`, `docs-reviewer`, and `uiux-reviewer` (command notifications/reload flow). Budgets: 12 plan reviews, 20 ordinary, 30 uiux.

## Exit condition

Done when, after review/finalization:

```bash
npm run check && python3 -I tools/state.py sync && python3 -I tools/state.py check && grep -q 'TASK-35' CHANGELOG.md && grep -q 'reserveTokens' README.md && grep -q 'mid-run' docs/design.md && python3 -c 'import json; s=json.load(open("/home/thelong/.pi/agent/settings.json")); assert s["compaction"]["modelOverrides"]["commandcode/deepseek/deepseek-v4.1-flash"]["reserveTokens"] == 800001; st=json.load(open("/home/thelong/.pi/agent/pi-compact-at-native.json")); assert st["models"]["commandcode/deepseek/deepseek-v4.1-flash"] == {"previous": None, "applied": 800001}' && backlog task view TASK-35 --plain | grep -q 'Status: ✔ Done'
```

The live-settings assertion checks the on-disk file; the running session picks it up on `/reload`. The task has no sensitive repo paths; no commit or push.

## Out of scope

- Changing pi itself or `@lll9p/pi-better-compaction`.
- Compaction inside an active tool call or one streaming assistant response.
- Writing project `.pi/settings.json`; global-only behavior is documented, project settings win.
- Renaming or rewriting TASK-33's config schema beyond README/design updates.
- Commit or push.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
## Review results (2026-12-16)

Diff review round 1 (5 reviewers; ordinary budgets 20 turns, uiux 30; all completed, no timed-out commands):
- spec-reviewer: changes needed, 13 of 20 turns, ~10 min. Must-fix: validWindow accepted fractional/huge windows -> fixed with Number.isSafeInteger in core.ts and reserveTokensFor; lock lacked stale reclaim/ownership -> fixed with 10s stale removal and dev/ino release check; minors fixed: external-edit warning on apply, changed from settingsChanged, existing sidecar requires own models object.
- test-reviewer: changes needed, 10 of 20 turns. Must-fix: failure test did not pin awaiting clear -> fixed with immediate status assertions and 2 aborted + 2 non-aborted cycles; wrong JSON shapes untested -> table tests assert byte-identical files untouched; lock untested -> fresh-refusal and stale-reclaim tests; minors fixed: status branches, manual/overflow reasons, harness reload gating; rollback seam not extracted (optional minor).
- docs-reviewer: changes needed, 11 of 20 turns. Must-fix: README claimed off removes only containers it created -> fixed wording; minors fixed: unowned override caveat, config warning exception, unknown status state, decision floor overclaim.
- taste-reviewer: changes needed, 12 of 20 turns. Must-fix: futility key ignored model window -> fixed reset on model_select; off copy stated wrong action -> fixed threshold-aware copy; minors fixed: deleted ReloadableContext/hasReload, shared notifyAndReload, removed duplicate nativeModel precondition, extracted measureThreshold, shared validWindow, split globalStatusText/globalSourceText.
- uiux-reviewer: changes needed, 21 of 30 turns. Must-fix: native status pending accuracy -> added runtime pending tracker and actionable copy; busy reload -> idle-aware reloadSuffix; off copy; warning next steps; minors fixed: pending copy value/threshold, global copy, invalid hints, invalid-window fallback; post-reload confirmation re-emit and invalid no-usage resolved text left minor.

Correction checks (budget 8 turns each):
- spec-reviewer: clean, 3 turns, ~3 min.
- test-reviewer: clean, 5 turns, ~4 min; prior mutation probes (aborted failure awaiting, parseState validation, lock removal) each now fail 59/60.
- docs-reviewer: clean, 5 turns, ~3 min.
- taste-reviewer: clean, 5 turns, ~4 min.
- uiux-reviewer: changes needed, 6 turns, ~3 min. New must-fixes: pending/busy copy still said compaction waits for agent settle on off/threshold change -> copy now says the previously loaded native threshold stays active until /reload, and off with no model says Native threshold already clear; pending cleared unconditionally after ctx.reload() even if pi declined or failed reload -> cleared only by session_start with reason startup/reload, thrown reload warns and stays pending. Verified installed pi 1.10 AgentSession.isIdle includes !isCompacting and both context bindings use it; uiux retracted the manual-compaction premise.
- uiux-reviewer second correction: clean, 4 turns, ~2 min.

Final verification: npm run check -> 139 tests pass (63 in tests/compact-at.test.mjs), typecheck clean, observations 0/0; python3 -I tools/state.py sync rendered 21 files; state.py check exit 0; state.py hosts pi only; git diff --check clean; live settings reserve 800001 and sidecar previous null/applied 800001. Working tree remains uncommitted (no commit/push).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Drive pi-compact-at mid-run by writing compaction.modelOverrides.reserveTokens for the active model (reserve = max(0, window - limit + 1)), with a sidecar for previous/applied values, a stale-aware lock, preserve/restore/refuse rules, idle-aware reload and pending-reload tracking, shared futility handling with model-change resets, and updated docs, decision, and tests. Verified by npm run check (139 tests), typecheck, state.py sync/check/hosts, git diff --check, live settings reserve 800001, sidecar previous null/applied 800001, and all five reviewers clean after fixes. Running pi sessions need /reload to load the extension update.
<!-- SECTION:FINAL_SUMMARY:END -->
