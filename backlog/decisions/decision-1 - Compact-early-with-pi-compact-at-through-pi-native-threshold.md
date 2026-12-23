---
updated_date: '2026-12-16T16:13:22Z'
title: Compact early with pi-compact-at through pi native threshold
id: decision-1
date: '2026-12-16T09:44:32Z'
status: accepted
---
## Context

<!-- SECTION:CONTEXT:BEGIN -->
Pi's built-in compaction waits until the context is nearly full, at `contextWindow - reserveTokens` with a default reserve of 16,384 tokens. The removed `pi-arnab-extensions` package compacted at a fixed limit and left `~/.pi/agent/pi-compact-at.json` holding `{"defaultLimit":250000}`. The owner wants early compaction in `agent-state`, set as a percentage of the active model's context window or a fixed token count, and wants it to fire mid-run at the threshold checkpoint instead of waiting for the run to settle. `@lll9p/pi-better-compaction` stays the summarization engine.
<!-- SECTION:CONTEXT:END -->

## Decision

<!-- SECTION:DECISION:BEGIN -->
- **Percent is used context.** `30%` means 30% of the active model's context window used; it is the built-in default when the config file names no value. Percent inputs accept 1 to 99 with optional decimals. Token inputs accept 50,000 to 10,000,000, and `off` disables.
- **50,000-token floor.** A resolved percent threshold is raised to 50,000 tokens when it would land lower. Pi's default `keepRecentTokens` is 20,000, and a compaction below the kept tail fails with "Nothing to compact". Status and threshold-setting notifications report the resolved token threshold so the floor is visible.
- **Drive pi's native threshold.** The extension writes `compaction.modelOverrides["<provider>/<id>"].reserveTokens` in host-local `~/.pi/agent/settings.json` with `reserveTokens = max(0, contextWindow - limit + 1)`, so pi's `contextTokens > contextWindow - reserveTokens` check fires at or above the limit, between tool batches or before the next assistant response, and the same run continues. It never calls `ctx.compact` mid-run because that aborts the active turn. A limit above the window sets reserve 0 and leaves only pi's overflow path. An invalid, zero, non-finite, or non-safe-integer window writes no override, restores any recorded prior value, and warns once.
- **Sidecar and restore.** `~/.pi/agent/pi-compact-at-native.json` records `{previous, applied}` per model. Writes take a lock on `<settings.json>.lock` with stale-lock reclaim, write the sidecar first, then settings, and roll back the sidecar on a settings write failure. `off` restores every recorded model only when the current value equals the applied value; an external edit is left untouched with a warning and its stale sidecar entry is dropped. Empty override and compaction containers are removed after restores, and unowned overrides warn and stay untouched. Malformed settings or sidecar files, or wrong JSON shapes, are refused without overwriting them.
- **Sync points and reload.** The override syncs on `session_start`, `model_select`, and `/compact-at` changes. Pi reloads settings on startup or `/reload`, so `/compact-at` changes reload immediately when the session is idle and the handler returns; when pi is busy they write the file and ask for `/reload` after the current run or compaction finishes. Until `/reload`, the previously loaded native threshold stays active and the settled fallback also applies. Session-start and model-change writes notify `/reload` with the same until-then behavior. A pending reload is cleared only when a successful `session_start` with reason `reload` runs, not merely because `reload()` returned. Status adds a `native:` line (`applied`, `pending /reload`, `off`, `unavailable`, or `unknown (read error)`). Per-session overrides stay host-local and are not tracked in `pi/settings.json`; project `.pi/settings.json` compaction settings remain project-owned and win.
- **Settled fallback and shared futility.** The settled fallback still triggers `ctx.compact` only on `agent_settled` when the context is idle, the run was not aborted, and no messages are queued. Native threshold compactions set the same awaiting state; a `turn_end` measurement with non-null usage counts two consecutive futile compactions, warns once, and cancels later native threshold compactions until the threshold or active model changes or usage drops below it. An aborted threshold compaction clears awaiting with no warning or count; a non-aborted failure warns once without counting.
- **Strict config and session choice.** The config file has one optional key, `default`, set to a threshold string or `off`; a missing file or `{}` means the built-in 30% default. Unknown keys, invalid values, non-objects, invalid JSON, and the legacy `defaultLimit` shape are rejected and left untouched with a warning until deleted or replaced. A session choice is `default`, `off`, or a threshold, persisted as a `pi-compact-at:choice` custom entry on the current branch and winning over the config.
- **Compaction model settings.** The summarization model and thinking level come from the host-local `@lll9p/pi-better-compaction` config; Backlog decision `decision-8` records the keys, this host's values, and the native Responses tradeoff.
- **Rejected alternatives.** Calling `ctx.compact` at a checkpoint aborts the active turn. Waiting only for `agent_settled` misses the owner's checkpoint requirement. Patching pi's internal settings manager is unsupported. Writing project `.pi/settings.json` is project-owned. Migrating the legacy `defaultLimit` key would keep two formats with unclear rounding for percent and `off`.
<!-- SECTION:DECISION:END -->

## Consequences

<!-- SECTION:CONSEQUENCES:BEGIN -->
- Context shrinks mid-run at the threshold and the same run continues, so long runs compact sooner instead of waiting for settle or pi's near-full default threshold.
- Pi reads settings at startup or `/reload`; a `/compact-at` change ends with a reload when idle or waits for `/reload` when busy, and a session-start or model-change write asks for `/reload` while the settled fallback also applies and the previously loaded threshold stays active until reload. Project `.pi/settings.json` compaction settings win over the host-local override.
- The sidecar is host-local state beside settings; external edits to the override are preserved with a warning, and malformed settings or sidecar files stop the extension from changing either file.
- Two futile threshold compactions cancel further native attempts and warn once until usage drops below the threshold or the threshold or active model changes. The 50,000-token floor can raise a percentage threshold on models with windows under 166,667 tokens; the resolved token number is shown.
- Session choices resume with the branch they were set on. The strict schema rejects old `{"defaultLimit":250000}` files until deleted or replaced.
- Tests in `tests/compact-at.test.mjs` cover threshold parsing and the floor, decision boundaries, config read and write, branch-only choice restore, command handling, native apply and restore with lock/error paths, external edits and unowned overrides, reload and status, invalid windows, fallback, and native futility/cancel/failure states.
<!-- SECTION:CONSEQUENCES:END -->

