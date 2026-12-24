---
id: decision-15
title: Allow background precompute with active context edits
date: '2026-12-24T13:24:12Z'
status: accepted
---
## Context

TASK-71 removes the raw-branch `context_edit` block from background precompute. The live session reported `precompute: idle (blocked: context edits on this branch)` at 281.58k tokens on a 300k threshold while its only raw `context_edit` (`5090722e`, target `45a41df0`, `replacement: null`) sat at raw index 571 and predated the latest compaction `0ed45934`. A probe reported `rawLength: 862`, `projectedLength: 30`, `rawEdits: ["5090722e"]`, `projectedEdits: []`, `planNow: false`, and `planWithoutEdit: true`. The raw branch check in `compaction-plan.ts` `planPrecompute` and `validateHeld`, in `precompute.ts` `hasContextEdits`, and in the `index.ts` `turn_end` guard blocked precompute forever after an edit was summarized away. The same check blocked each cycle after Pi's automatic recovery omission, even though the planner mirror already handled projected context edits.

Pi 1.11.0 checks active context edits through `projection.entries` (`agent-session.js:2670`) and applies projected omissions and replacements when it plans compaction. An active context edit is a `context_edit` entry present in `buildSessionProjection(branch).entries`: Pi's recovery omission from `_prepareRetry`/`_omitRecoveryAttempt` survives projection, while a raw edit before the newest compaction boundary is absent from projection and cannot change summarized or kept content.

decision-10 set the no-`context_edit` start condition and the held-summary context-edit check. This decision supersedes decision-10's context-edit clause, and decision-10 is marked superseded by decision-15.

## Decision

- **Projected active edit ids.** `compaction-plan.ts` extracts the ordered projected `context_edit` source ids with one internal helper `projectedContextEditIds(entries)` and compares two lists in order with one exported helper `sameActiveContextEditIds(a, b)`. Exported `activeContextEditIds(branch)` wraps `buildSessionProjection(branch).entries` with that extractor. `validateHeld` uses the extractor and comparator on the projection it already builds, and `precompute.ts` uses the branch helper and comparator. One extractor and one comparison own the rule.
- **Plan.** `Plan` records `activeContextEditIds: string[]` from the projected entries. `planPrecompute` allows active projected omissions and replacements through `buildSessionProjection` and the existing projected cut. A branch whose only edits precede the newest compaction boundary has an empty `activeContextEditIds` and plans normally.
- **Held summary and validation.** `HeldSummary` records `activeContextEditIds` copied from the plan. `validateHeld` builds the projection, keeps the nonempty-summary, lineage, raw summarized-id, first-kept-entry, and fit checks, and compares the held ordered ids with the current projected active edit ids. A mismatch returns stale with `context edits changed on this branch`. Omitted or replaced messages already enter the projection for current kept and system token counts.
- **Controller.** `precompute.ts` removes `hasContextEdits` raw-branch blocking from `observeIdle`, `observeFailed`, and `observeHeld`, and `settleResolved` stores `activeContextEditIds` on the held candidate. In `preparing`, `observe` compares `job.plan.activeContextEditIds` with `activeContextEditIds(input.branch)`; differing ordered ids abort the job and clear to idle, while the same edits stay preparing. In `take`'s `preparing` branch, the same comparison runs before awaiting `job.settled`; a mismatch aborts the job, clears to idle, and returns `undefined`, so no stale summary is awaited or applied at the threshold and no new summary call starts there when no `observe` ran after the edit; the in-flight background call may still be billed as README records. A held summary changed by new active edits fails validation on `observe` and `take` and falls back to Pi's normal compaction without applying or cancelling.
- **Status and wiring.** The idle `blocked: context edits on this branch` status row is removed, and every other status row, the two-attempt per-cycle cap, and all other precompute transitions and copy stay unchanged. The `branch.some((entry) => entry.type === "context_edit")` guard before `precomputer.take` in `turn_end` is removed because `take` and `validateHeld` own active-edit staleness. No config, UI, persistence, or dependency is added.

## Alternatives

- **Keep the blanket raw-branch block.** Rejected: a stale edit before the newest compaction permanently blocks precompute, and an automatic recovery omission loses precompute for the rest of the cycle.
- **Allow projected edits without id tracking.** Rejected: an edit during preparing or while a summary is held can leave a summary that no longer matches the projected context.
- **Allow only null omissions.** Rejected: replacement context edits also change projected context, and Pi treats both shapes as active context edits.
- **Block all active context edits.** Rejected: Pi's recovery omissions are routine, so blocking them removes precompute for any retry cycle.
- **Defer or reuse a stale held summary.** Rejected: a changed active edit set invalidates the summary's projected content; the fallback runs Pi's normal synchronous compaction and counts one failed attempt.

## Consequences

- Active projected context edits no longer block background precompute, and edits summarized away before the newest compaction boundary are ignored. A changed active projected edit id set makes a held summary stale, falls back to Pi's normal compaction without applying or cancelling, and counts one failed attempt toward the unchanged two-attempt cap. A new active edit during preparing aborts the job, including a threshold `take` with no intervening `observe`: no stale summary is awaited or applied at the threshold and no new summary call starts there, while the in-flight background call may still be billed as README records.
- `README.md` and `docs/design.md` record the projected active-edit rule and behavior, `README.md` and the `TASK-71` `CHANGELOG.md` entry record the removed `blocked: context edits on this branch` status line, and `tests/compaction-plan.test.mjs`, `tests/precompute.test.mjs`, and `tests/compact-at.test.mjs` cover stale pre-compaction edits, active omitted and replacement edits, changed ids during preparing, threshold `take` abort without observe, held and `take` staleness, status rows, and the harness boundary apply.
- This decision supersedes decision-10's context-edit clause (the raw-branch start block, the held context-edit check, and the `blocked: context edits on this branch` status row); the rest of decision-10 remains in force, and `backlog/decisions/decision-10` is marked superseded by `decision-15`.

