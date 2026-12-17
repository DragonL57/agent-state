---
id: TASK-33
title: Add pi-compact-at early compaction extension
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-16T09:07:48Z'
updated_date: '2026-12-17T01:30:15Z'
labels: []
dependencies: []
priority: high
ordinal: 33000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pi built-in compaction waits until the context is nearly full. The owner wants agent-state to ship a pi extension that compacts early, configurable as a percentage of the active model context window (default 20% used) or a fixed token count, while keeping @lll9p/pi-better-compaction as the summarization engine.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 extensions/pi-compact-at parses percent and token thresholds, defaults to 20% of the active context window, and triggers ctx.compact after a clean settled run at the threshold while skipping aborted or queued runs and stopping after two futile compactions
- [x] #2 /compact-at and the pi-compact-at config file support session and global thresholds (percent, fixed tokens, off, default), persist choices, report invalid input, and never overwrite a broken config
- [x] #3 package.json, tsconfig.json, hosts/pi/settings.json, README, docs and CHANGELOG wire and document the extension, and live pi settings includes its path after sync
- [x] #4 tests cover threshold parsing and resolution, compaction decisions, config read/write, command handling and trigger wiring; npm run check, state.py sync, state.py check and state.py hosts pass
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-33 plan: pi-compact-at early compaction extension

## Intent

Pi's built-in compaction waits until the context is nearly full (`contextWindow - reserveTokens`, default 16,384 tokens reserved). The removed pi-arnab extension compacted at a fixed token limit and left a stale `~/.pi/agent/pi-compact-at.json` with `{"defaultLimit":250000}`. The owner wants an extension in agent-state that compacts early, either at a percentage of the active model's context window or at a fixed token count, while `@lll9p/pi-better-compaction` remains the summarization engine.

Working tree already carries the uncommitted TASK-32 follow-up removal of `codegraph`, `ollama`, and `pi-arnab-extensions` from `hosts/pi/settings.json`, `shared/AGENTS.md`, and `tests/state.test.mjs`; preserve those edits.

## Interpretation and defaults

- `20%` means 20% of the active model's context window **used**. On the current 1M model it triggers at 200,000 tokens. It does not mean 20% remaining.
- `20%` is the built-in default when no config file names a default. The stale `~/.pi/agent/pi-compact-at.json` from the removed extension is deleted so this default applies; `/compact-at global 250k` persists a fixed-token default.
- Percentage values accept 1 to 99 inclusive (decimals optional). Token values accept `250k`, `1.5m`, or a plain integer, from 50,000 to 10,000,000 inclusive; `off` disables. A resolved percent threshold is floored at 50,000 tokens: pi's default `keepRecentTokens` is 20,000 and a compaction below the kept tail fails with "Nothing to compact". Status and notifications show the resolved token number so the floor is visible. `onError` warns and resets the awaiting bit; the floor avoids the ordinary too-small failure.
- Compaction triggers only after an agent run fully settles (`agent_settled`), when the run was not aborted, the context is idle, and no messages are queued. It never interrupts an active run; pi's native threshold stays as the safety net. `/compact-at` only changes state; the next settled run evaluates it.
- Futility is measured at the next `agent_settled` where `getContextUsage().tokens` is non-null, because Pi returns `tokens: null` immediately after a compaction. State: `awaitingResult` is set before `ctx.compact`; on the next settled evaluation with tokens, `awaitingResult` clears and `futile` increments when tokens are at or above the threshold, or resets when below. At `futile >= 2` the extension warns once and stops triggering. `tokens === null` leaves `futile` and `awaitingResult` unchanged. `futile`, `awaitingResult`, and `gaveUp` reset when the effective threshold changes or the session is below the threshold on a settled evaluation. A failed compaction clears `awaitingResult` and warns without incrementing `futile`.

## Config file schema

- One schema, no legacy migration: `~/.pi/agent/pi-compact-at.json` is a JSON object with one optional key, `"default"`, whose value is a threshold string (`"20%"`, `"250k"`) or `"off"`.
- Missing file or `{}` means the built-in default `{"kind":"percent","percent":20}`. `"off"` means disabled. Unknown keys, unknown values, non-objects, and invalid JSON are invalid.
- The legacy `{"defaultLimit":250000}` file is invalid under this schema: the extension warns once, keeps the last good default (initially 20%), and leaves the file untouched until fixed. Host cleanup deletes this machine's stale file; README tells other hosts to delete or replace it.
- `readDefault(path)` returns `{ok:true, named: boolean, threshold: Threshold | null}` or `{ok:false, problem}`; `named` is true when the file names a `"default"` key (including `"off"` and an explicit `"20%"`), false when the file is missing or `{}`, so the caller can report `source: "config"` versus `source: "default"` from one read. `writeDefault(path, threshold)` refuses to overwrite an existing invalid file, keeps the same one-key shape, writes pretty JSON with a trailing newline at mode 0600 via a temp file and rename, and removes a failed temp file. `"off"` writes `{"default":"off"}`; `global default` writes `{"default":"20%"}`.
- Config path comes from pi's own `getAgentDir()`: `join(getAgentDir(), "pi-compact-at.json")`; `configPath(agentDir = getAgentDir())` keeps tests able to pass a temp directory. No extra env override.

## Session choice and command

- Session choice type is distinct from `off`: `{kind:"default"} | {kind:"off"} | {kind:"threshold", threshold: Threshold}`. It persists as the data of a custom entry with customType `"pi-compact-at:choice"`.
- Restore reads only `ctx.sessionManager.getBranch()` (never abandoned branches), takes the latest valid matching entry, ignores corrupt entries, and defaults to `{kind:"default"}` when none exists. `/compact-at default` appends `{kind:"default"}` so it clears an earlier session override on resume.
- Effective threshold resolution has one owner: session choice `threshold` -> that limit (`source: "session"`); session `off` -> disabled (`source: "session"`); session `default` follows the config file (`source: "config"` when the file names a value, otherwise `source: "default"` with 20%). A valid `"off"` in the file disables (`source: "config"`).
- `/compact-at` command: no argument or `status` prints: effective threshold text (`20%` or `250k` or `off`), source (`session`, `config`, or `default`), resolved token threshold for the active model (for example `200k` on a `1M` window, or `unknown`), current usage (`tokens` and percent, or `unknown`), and state (`ready`, `awaiting result`, or `stopped after 2 futile compactions`). `20%` or `250k` sets a session threshold; `off` disables for the session; `default` follows the config default; `global <value|off>` writes the config default; `global default` writes the built-in 20% default; `global` alone shows the file default. Invalid input reports a warning and changes nothing.
- Use `@lll9p/pi-better-compaction` unchanged for summarization. Do not change pi's native `compaction` settings. Running sessions see a changed config default at their next settled evaluation or status request; no file watcher.

## Files

- `extensions/pi-compact-at/core.ts` (new): `Threshold`, `Choice`, default threshold, `parseThreshold`, `thresholdTokens`, `formatTokens`, `formatThreshold`, `decide` (no UI strings), and choice parsing/validation.
- `extensions/pi-compact-at/config.ts` (new): `configPath(agentDir = getAgentDir())`, `readDefault`, `writeDefault` for the one-key schema.
- `extensions/pi-compact-at/index.ts` (new): pi extension wiring: session start restore, `/compact-at` command, `agent_settled` evaluation, futile state machine, `ctx.compact` call with `onComplete`/`onError`, notifications, status message.
- `tests/compact-at.test.mjs` (new): unit tests for threshold parsing, percent/token resolution and 50k floor, decision boundaries, config read/write/errors, choice restore/clear, command handling, trigger and futile state machine using a fake pi/context harness.
- `tests/state.test.mjs`: add the new extension path to the tracked-settings assertion.
- `package.json`: add `extensions/pi-compact-at/` to `files` and `./extensions/pi-compact-at/index.ts` to `pi.extensions`.
- `tsconfig.json`: include `extensions/pi-compact-at/**/*.ts`.
- `hosts/pi/settings.json`: add `{{AGENT_STATE}}/extensions/pi-compact-at/index.ts` to `extensions` (sensitive path; show diff for owner read).
- `README.md`: document the compaction extension, config file schema, command, threshold modes, 20% used, 50k floor and agent_settled timing.
- `docs/design.md`: name both pi extensions and say compaction-at schedules while better-compaction summarizes.
- `CHANGELOG.md`: TASK-33 entry under `[Unreleased]`.
- `backlog/decisions/` (new decision record via `backlog decision create ... -s accepted --plain`, then its Context/Decision/Consequences sections edited): record 20% used, `agent_settled` scheduling, 50k floor, and strict one-schema config.
- Host action after sync: remove stale `~/.pi/agent/pi-compact-at.json`; `state.py sync` appends the extension path to live `~/.pi/agent/settings.json`.

## Sketch

```ts
// extensions/pi-compact-at/core.ts
export type Threshold = { kind: "percent"; percent: number } | { kind: "tokens"; tokens: number };
export type Choice =
  | { kind: "default" }
  | { kind: "off" }
  | { kind: "threshold"; threshold: Threshold };
export const DEFAULT_THRESHOLD: Threshold; // { kind: "percent", percent: 20 }
export const MIN_THRESHOLD_TOKENS = 50_000;
export const MAX_THRESHOLD_TOKENS = 10_000_000;
export function parseThreshold(input: unknown): { ok: true; threshold: Threshold | null } | { ok: false; error: string };
export function thresholdTokens(threshold: Threshold | null, contextWindow: number): number | null;
export function formatTokens(tokens: number): string;
export function formatThreshold(threshold: Threshold | null): string;
export function parseChoice(data: unknown): Choice | null;
export function decide(situation: {
  threshold: Threshold | null;
  usedTokens: number | null;
  contextWindow: number;
  aborted: boolean;
  queued: boolean;
  futile: number;
}): { action: "none" } | { action: "compact"; thresholdTokens: number; usedTokens: number } | { action: "giveUp" };

// extensions/pi-compact-at/config.ts
export function configPath(agentDir?: string): string; // join(agentDir ?? getAgentDir(), "pi-compact-at.json")
export function readDefault(path: string): { ok: true; named: boolean; threshold: Threshold | null } | { ok: false; problem: string };
export function writeDefault(path: string, threshold: Threshold | null): { ok: true } | { ok: false; error: string };

// extensions/pi-compact-at/index.ts
export default function piCompactAt(pi: ExtensionAPI): void;
// session_start -> restore choice from getBranch(), read config default
// registerCommand("compact-at", ...) -> status/set/off/default/global
// agent_settled -> evaluate(ctx, event.aborted); skip if not idle or queued; ctx.compact({ onComplete, onError })
```

## Steps

1. Core/config slice: implement `core.ts` and `config.ts`; write tests for parsing (`20%`, decimals, 0/100/negative, `50k`/`1.5m`/`50000`, below 50k, above 10m, `off`, invalid), percent resolution and 50k floor, `decide` boundaries (`>=`, null tokens, invalid window, aborted/queued, futile stop), config missing/`{}`/valid/off/invalid/unknown-key/byte-identical refusal, atomic 0600 write with no temp left; check `node --test tests/compact-at.test.mjs`.
2. Wiring slice: implement `index.ts`; add fake-harness tests for trigger at 20% used and fixed tokens, aborted/queued/not-idle skips, `tokens === null` no-op, compact twice while over threshold, then give up and warn; reset on drop or threshold change, `onError` warning reset, branch-only restore and corrupt-entry fallback, `default` clearing a session override, all commands, status fields, broken config warning once and untouched, and live config write; wire `package.json`, `tsconfig.json`, `hosts/pi/settings.json`, and `tests/state.test.mjs`; check `npm run typecheck` and `node --test tests/state.test.mjs tests/compact-at.test.mjs`.
3. Docs slice: update `README.md`, `docs/design.md`, `CHANGELOG.md`; create and fill the Backlog decision record; read back the changed sections.
4. Integrate and verify: `python3 -I tools/state.py sync`, remove stale `~/.pi/agent/pi-compact-at.json`, run `npm run check`, `python3 -I tools/state.py check`, `python3 -I tools/state.py hosts`, verify live settings includes the extension and no removed host/package entries, verify `shared/AGENTS.md` keeps the generic caller-search wording; present sensitive `hosts/pi/settings.json` diff for owner read.
5. Review the landed diff with spec-reviewer, taste-reviewer, and test-reviewer (behavior/tests changed); fix must-fixes and re-run checks.
6. Close TASK-33 only after owner read of the sensitive diff; no commit or push unless the user asks.

## Slices

```text
Slices
  E  extension + wiring  extensions/pi-compact-at/*, tests/compact-at.test.mjs, tests/state.test.mjs,
                         package.json, tsconfig.json, hosts/pi/settings.json
                         check: npm run typecheck && node --test tests/compact-at.test.mjs tests/state.test.mjs
  D  docs + decision     README.md, docs/design.md, CHANGELOG.md, backlog/decisions/
                         check: read-back the changed sections

Slices: E, D in parallel.
```

## Out of scope

- Changing or replacing `@lll9p/pi-better-compaction` or pi's native compaction settings.
- Mid-run compaction; the built-in threshold handles the case where one long run outgrows the context before settlement.
- Editing `shared/AGENTS.md`, `tools/state.py`, or other removed-host files beyond preserving the uncommitted cleanup edits.
- Stopping the already-running `pi-team-console` server (PID 14582) or the `agents` tmux session, which keep running from memory after their deleted paths; report them to the user.
- Committing or pushing; the previous removal edits and this work stay uncommitted until the user asks.

## Exit condition

Done when: `npm run check && python3 -I tools/state.py sync && python3 -I tools/state.py check && python3 -I tools/state.py hosts && grep -q 'extensions/pi-compact-at/index.ts' ~/.pi/agent/settings.json && test ! -e ~/.pi/agent/pi-compact-at.json && ! grep -qE 'pi-codegraph-enhanced|pi-ollama-cloud|pi-arnab-extensions|codegraph_callers' hosts/pi/settings.json shared/AGENTS.md ~/.pi/agent/settings.json ~/.pi/agent/AGENTS.md && grep -q 'find every caller' shared/AGENTS.md && backlog task view TASK-33 --plain | grep -q 'Status: ✔ Done'`
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Plan review round 1: spec-reviewer changes needed (5 must-fix: futile measurement, config schema, 50k floor, session entry shape, test list; 4 minor) at 12 turns/5.6 min; taste-reviewer changes needed (5 must-fix: single config schema, getAgentDir, Choice type, global default, futile point; 2 minor) at 10 turns/3.2 min. All must-fixes fixed in plan; minor status/global default/exit checks/decision record added. Correction check: spec-reviewer clean at 5 turns/1.4 min; taste-reviewer clean with one minor readDefault named field, fixed in plan at 6 turns/1.8 min. No TASK-33 code written yet; awaiting owner approval.

Implementation: slices E and D landed; stale ~/.pi/agent/pi-compact-at.json deleted during integration. npm run check passed 113 tests, typecheck clean, observations 0/0; state.py sync rendered 21 files; state.py check exit 0; state.py hosts prints pi only; live ~/.pi/agent/settings.json includes extensions/pi-compact-at/index.ts and no removed package/host entries.

Review round (5 reviewers, parallel):
- spec-reviewer: changes needed; 1 must-fix (writeDefault rounded non-round plain integer tokens via formatTokens) and 1 minor (floating-point percent floor off-by-one); 13/20 turns, 6.6 min, no timed-out commands; wrapped at turn limit with verdict.
- taste-reviewer: clean; 5 minors (duplicate checks between evaluate and decide, complexity in evaluate/parseStoredThreshold, duplicated guards/limit constant, statusText state mutation, unsound isErrno guard); 10/20 turns, 4.7 min, no timed-out commands.
- test-reviewer: changes needed; 2 must-fix (missing evaluate reset-on-config-change test; parseChoice boundary values untested) and 3 minors (read error path, onComplete behavior, brittle warning prose); 7/20 turns, 5.1 min, no timed-out commands.
- docs-reviewer: clean; 4 minors (decision duplicated full behavior; host-specific stale-file claim in docs; README omitted plain integers and {}; decision path references); 10/20 turns, 2.7 min, no timed-out commands.
- uiux-reviewer: changes needed; 2 must-fix (status/global asserted source for a broken config without reporting the problem; invalid-config errors lacked fix/schema) and 4 minors (token range wording, incomplete invalid-argument usage, default/apply notifications, missing argument completions); 9/30 turns, 3.1 min, no timed-out commands.

Finding outcomes: all 5 must-fixes fixed (writeDefault lossless serialization; evaluate config-change reset test; parseChoice boundary tests; status/global invalid-config reporting; actionable config errors). All 21 minors fixed (percent epsilon; shared validation/constants/isJsonObject; narrowed decide; lower complexity; pure statusText with caller sync; isEnoent guard; readDefault directory test; onComplete test; warning assertions; decision trim/alternatives; removed host-specific stale line; README plain integer/{}; decision id refs; token wording; invalid-argument copy; default/resolved/apply notifications; argument completions). Docs decision updated; no open findings.

Correction checks (8-turn budget each): spec-reviewer clean 5/8 turns, 0.6 min, no timed-out commands; test-reviewer clean 6/8 turns, 1.0 min, no timed-out commands; uiux-reviewer clean 6/8 turns, 1.0 min, no timed-out commands. Full npm run check re-run after fixes: 113 tests pass, typecheck clean, observations 0/0; state.py sync/check/hosts and exit-condition greps pass. Sensitive hosts/pi/settings.json diff presented for owner read; task remains In Progress until owner confirms; no commit or push.

Task completion: the owner instructed push on 2026-12-16 after the sensitive hosts/pi/settings.json diff was presented (removes npm:pi-ollama-cloud, npm:@estebanforge/pi-codegraph-enhanced, and {{AGENT_STATE}}/../pi-arnab-extensions; adds {{AGENT_STATE}}/extensions/pi-compact-at/index.ts). Final verification before commit: npm run check passed 139 tests with typecheck clean and observations 0/0; state.py sync rendered 21 files; state.py check exit 0; state.py hosts prints pi only; live settings include the extension and no removed entries; ~/.pi/agent/pi-compact-at.json is absent; shared/AGENTS.md keeps "find every caller"; git diff --check clean.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added the pi-compact-at extension and wired it into pi: threshold parsing and resolution with a 20% used default and 50,000-token floor, strict config and branch-persisted session choices, settled compaction with a two-compaction futility stop, docs and decision-1, tests, and live settings. Verified by npm run check (139 tests), typecheck, state.py sync/check/hosts, live settings greps, and git diff --check. The owner instructed push after the sensitive settings diff was presented. TASK-35 later drives pi's native threshold mid-run; the settled compaction path remains as fallback. Running pi sessions need /reload to load the extension.
<!-- SECTION:FINAL_SUMMARY:END -->
