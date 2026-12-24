---
id: TASK-71
title: Allow background precompute with active context edits
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-24T13:07:27Z'
updated_date: '2026-12-24T14:43:34Z'
labels: []
dependencies: []
priority: medium
ordinal: 66000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The live session reported "precompute: idle (blocked: context edits on this branch)" at 281.58k tokens on a 300k threshold even though its only context_edit (5090722e, target 45a41df0) predates the latest compaction (0ed45934) and is absent from buildSessionProjection. The precompute controller and planner check the raw branch for any context_edit entry, so a summarized-away edit blocks precompute forever; the same check also blocks each cycle after an automatic recovery omission while the planner mirror already supports projected context edits and Pi uses projection.entries for its own context-edit check.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Background precompute plans, holds, and applies summaries when active context edits are present; edits before the newest compaction that the projection ignores do not block it; a change in the active projected context_edit ids invalidates a held summary and falls back without applying.
- [x] #2 A new active context edit during preparing aborts the background job, including when a completed turn calls take at or above the threshold with no intervening observe; a changed active edit set in a held summary makes take fall back without applying; /compact-at status has no context-edits block line.
- [x] #3 Tests cover stale pre-compaction edits (the live reproduction), active omitted and replacement edits, changed edit ids during preparing, preparing take at the threshold, held/take staleness, status lines, and the harness boundary apply; npm run check passes.
- [x] #4 README.md, docs/design.md, CHANGELOG.md, and accepted decision-15 record the projected active-edit rule, decision-15 names decision-10 as superseded, and decision-10 is marked superseded.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-71 plan: projected active context edits in background precompute

## Context and interpretation

The live session `/compact-at status` reports `precompute: idle (blocked: context edits on this branch)` at 281.58k tokens on a 300k threshold. The session branch has one raw `context_edit` entry, `5090722e` targeting assistant entry `45a41df0` with `replacement: null`, at raw index 571; the latest compaction entry `0ed45934` is later and `buildSessionProjection(branch)` contains no `context_edit` entries. A probe on the live branch reported `rawLength: 862`, `projectedLength: 30`, `rawEdits: ["5090722e"]`, `projectedEdits: []`, `planNow: false`, and `planWithoutEdit: true`.

The root cause is the raw branch check in three places: `compaction-plan.ts` `planPrecompute` and `validateHeld`, and `precompute.ts` `hasContextEdits` plus `index.ts`'s `turn_end` guard. Pi 1.11.0 itself checks active context edits through `projection.entries.some((entry) => entry.sourceEntry.type === "context_edit")` (`agent-session.js:2670`) and its compaction plan already applies projected omissions and replacements. `compaction-plan.ts` mirrors that projection handling, including recovery-omission cut behavior. Raw entries before the newest compaction boundary are inactive and cannot change the summarized or kept context. Active context edits are Pi's durable recovery omission from `_prepareRetry`/`_omitRecoveryAttempt`, so the current blanket block also loses background precompute for the rest of any cycle with one retry. The change allows precompute with active projected edits and invalidates only when the active edit id set changes between planning and completion or apply.

Interpretation: "active context edits" means `context_edit` entries present in `buildSessionProjection(branch).entries`. A context edit summarized away by the newest compaction is ignored. The summary of projected messages still uses the existing mirrored planner; this task only removes the blanket raw-branch rejection and adds bounded invalidation by active edit ids.

## Contract

- **Active edit ids.** In `compaction-plan.ts`, extract the ordered projected `context_edit` source ids in one internal helper `projectedContextEditIds(entries)` and one exported ordered-comparison helper `sameActiveContextEditIds(a, b)`. Export `activeContextEditIds(branch)` wrapping `buildSessionProjection(branch).entries` and the extractor. `validateHeld` uses the extractor and comparator on the projection it already builds, and `precompute.ts` uses the exported branch helper and comparator. One extractor and one comparison own the rule.
- **Plan.** `Plan` gains `activeContextEditIds: string[]` captured from the projected entries. `planPrecompute` stops rejecting branches for any raw `context_edit`; omitted and replacement edits flow through `buildSessionProjection` and the existing projected cut. A branch whose only edits precede the newest compaction boundary has an empty `activeContextEditIds` and plans normally.
- **Held summary and validation.** `HeldSummary` gains `activeContextEditIds: string[]` copied from the plan. `validateHeld` builds the projection, checks the summary is nonempty, compares `held.activeContextEditIds` with the current projected active edit ids in order via `sameActiveContextEditIds`, and returns stale with `context edits changed on this branch` on a mismatch. Existing lineage, raw summarized ids, first-kept-entry, and fit checks remain unchanged. Omitted or replaced messages already enter the projection for current kept and system token counts.
- **Controller.** Remove `hasContextEdits` raw-branch blocking from `observeIdle`, `observeFailed`, `observeHeld`, and the idle status line. `settleResolved` stores `activeContextEditIds` on the held candidate. In `preparing`, `observe` compares `job.plan.activeContextEditIds` with `activeContextEditIds(input.branch)`; abort and clear to idle only when the ordered ids differ, while staying preparing when the same edits still exist. In `take`'s `preparing` branch, compare `job.plan.activeContextEditIds` with `activeContextEditIds(input.branch)` before awaiting `job.settled`; on mismatch abort the job, clear to idle, and return undefined so no stale summary is awaited, applied, or billed at the threshold when no observe ran after the edit. A held summary changed by new active edits fails validation on observe/take and falls back to pi's normal compaction without applying or cancelling. Remove the idle `blocked: context edits on this branch` status line; every other status line and the two-attempt cap stay unchanged.
- **Wiring.** Remove the `branch.some((entry) => entry.type === "context_edit")` guard before `precomputer.take` in `turn_end`; `take` and `validateHeld` own active-edit staleness. No new config, UI, persistence, or dependency.

## Files and units

- **Unit C — code and tests.** Owns `extensions/pi-compact-at/compaction-plan.ts`, `extensions/pi-compact-at/precompute.ts`, `extensions/pi-compact-at/index.ts`, `tests/compaction-plan.test.mjs`, `tests/precompute.test.mjs`, and `tests/compact-at.test.mjs`. The orchestrator lands failing invariant tests in the unit-test files first; C completes implementation and coverage.
  1. `compaction-plan.ts`: add `activeContextEditIds` to `Plan` and `HeldSummary`, add the extractor and comparator helpers plus exported `activeContextEditIds`, remove both raw context-edit rejections, store plan ids, and compare held ids in `validateHeld` after projection.
  2. `precompute.ts`: import `activeContextEditIds` and `sameActiveContextEditIds`, drop `hasContextEdits`, add ids to the held candidate, compare ids in `observe` preparing and in `take` preparing before awaiting, remove the idle blocked row, and keep all other transitions and copy unchanged.
  3. `index.ts`: remove the `turn_end` raw context-edit guard.
  4. `tests/compaction-plan.test.mjs`: update held fixtures with `activeContextEditIds`; replace the context-edited rejection cases with active omission/replacement planning assertions, a stale-edit-before-compaction plan with empty ids, and validation ready/stale by id set.
  5. `tests/precompute.test.mjs`: replace the blocked context-edit tests with active-edit starts, stale pre-compaction edit start, preparing abort when ids change, preparing take-at-threshold abort without observe, held stale on changed ids, and status rows without the blocked line.
  6. `tests/compact-at.test.mjs`: replace the context-edit take guard test with changed-edit stale fallback and cover a held summary applying while an active edit existed at plan time.
- **Unit D — documentation and records.** Owns `README.md`, `docs/design.md`, `CHANGELOG.md`, the superseded `backlog/decisions/decision-10 - Background-precompute-for-pi-compact-at.md` metadata, and new `backlog/decisions/decision-15 - Allow-background-precompute-with-active-context-edits.md`. Runs in parallel with C on disjoint files.
  1. `README.md`: in the background precompute and command bullets, replace the no-context-edits rule with projected active edit ids, changed-ids staleness, pre-compaction edits ignored, and remove the `blocked: context edits on this branch` status copy; keep every other fact.
  2. `docs/design.md`: in the `pi-compact-at` paragraph, replace `no context edits exist` apply condition with matching active context-edit ids, mention projection and changed-edit staleness, and add `decision-15` to the decision list.
  3. `CHANGELOG.md`: add a `### TASK-71 Allow background precompute with active context edits` entry under `[Unreleased]` naming the projected active edit rule, stale-edit fix, tests, and superseded `decision-10`.
  4. Create `decision-15` via `backlog decision create "Allow background precompute with active context edits" -s accepted --plain`, fill Context, Decision, Alternatives, and Consequences by editing the created file, noting it supersedes the context-edit clause of `decision-10`; mark `decision-10` with `backlog decision edit decision-10 -s superseded --superseded-by decision-15`.

## Tests and checks

- Regression first: active context edit planning and validation, stale edit before the latest compaction, and controller start with both edit shapes. Watch them fail on the current code for the raw-block reason before C edits code.
- Boundary cases: empty edit list; exactly one active omitted edit; one active replacement edit whose projected content is summarized; multiple active edits in order; ids unchanged during preparing stays preparing; new id during preparing aborts; new id during preparing followed by threshold `take` with no intervening `observe` aborts before awaiting the job and returns undefined; new id while held makes `take` fall back with one failed-attempt count; stale edit before compaction with active edit empty; context edit changing only kept content makes held stale; changed edits after a new compaction already stale via lineage; newline/whitespace on empty summary unchanged.
- Wiring: `compact-at.test.mjs` held applies with a pre-existing active edit; appending a new edit after held returns undefined from completed `turn_end` without a summarizer call; status has no context-edit blocked line.
- Global check: `npm run check && git diff --check`; unit checks via `node --test tests/compaction-plan.test.mjs tests/precompute.test.mjs tests/compact-at.test.mjs`.

## Defaults and out of scope

- Default: mismatch invalidates held state as stale (one failed attempt) and returns undefined so Pi's normal synchronous compaction runs; no deferral or re-use of the old summary.
- Default: edits are compared by ordered projected source ids. Session entries are append-only and immutable, so ids identify effective edit changes without hashing content.
- Default: the `blocked: context edits on this branch` status copy is removed because no state emits it; the other status rows keep their order.
- Out of scope: changing Pi's `context_edit` semantics, replacing `compact()` prompts, adding precompute config toggles, live provider latency measurement, and any `pi/` rendered source, security scanner, or dependency change.

Done when: npm run check && python3 -I tools/riglog.py check-plan TASK-71 && python3 -I tools/riglog.py next --task TASK-71

### Graph

```rig-graph
C | files=extensions/pi-compact-at/compaction-plan.ts,extensions/pi-compact-at/precompute.ts,extensions/pi-compact-at/index.ts,tests/compaction-plan.test.mjs,tests/precompute.test.mjs,tests/compact-at.test.mjs | waits=none | check=npm run check | isolation=shared | turns=50
D | files=README.md,docs/design.md,CHANGELOG.md,backlog/decisions/decision-15 - Allow-background-precompute-with-active-context-edits.md | waits=none | check=git diff --check | isolation=shared | turns=30
```

Fan-out: C, D in one message
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Plan review round 1: spec-reviewer changes needed (take preparing comparison before await; task priority + behavior-level ACs), taste-reviewer clean (shared extractor/comparator and activeContextEditIds naming minor accepted). Round 2 correction check: spec-reviewer clean; budget 8 turns.

Invariants landed as failing tests in tests/compaction-plan.test.mjs and tests/precompute.test.mjs: 4 failures against raw context-edit blocking (omitted/replacement plan, stale edit before compaction, active edit start, take preparing abort without observe); baseline 53 tests in those two files with 49 pass, 4 fail for the missing behavior.

Unit C and D implemented in one shared-checkout wave. C: compaction-plan.ts, precompute.ts, index.ts, three test files; npm run check exit 0 447 tests pass, typecheck clean, 0 observation problems. D: README, docs/design, CHANGELOG, decision-15 created accepted, decision-10 marked superseded. Diff 342 insertions/61 deletions tracked plus new decision-15 and task-71.

Review round 1 (6 reviewers, 2 batches: A code+tests 381 lines, B docs/records 58 lines): spec-A clean; taste-A clean (2 minors: duplicated active-id comparison observe/take, abortPreparingJob vs invalidate overlap); test-A changes needed (must-fix: no observeFailed retry test with active edit; mutation probe showed old guard restored passes; minors: kept-message edit staleness, threshold take test not at threshold/harness preparing edit); uiux clean (README copy minors: Pi capitalization, bare take/observe, id set vs ordered list); spec-B clean (decision-15 billing overclaim, source attribution, docs/design supersession pointer); docs clean (same supersession pointer). Must-fix returned to dispatch; all valid minors accepted.

Review round 1 must-fix fixed and correction checks clean: test-reviewer clean (must-fix observeFailed active-edit retry test and harness test hardened after minor), spec-A clean, taste-A clean, uiux clean, spec-B clean, docs clean. Reviewers: 6 round-1 (spec-A 342.5s/10 turns, taste-A 195.5s/10, test-A 429.1s/10, uiux-A 256.2s/8, spec-B 490.2s/12, docs-B 102.1s/5); correction checks 6 (test 180.2s/6 then 229.9s/5 after test micro-fix, spec-A 148.9s/6, taste 495.8s/8, uiux 72.5s/8, spec-B 144.6s/7, docs 68.3s/4). All must-fix fixed; all valid minors fixed; only waived minor: docs/design/decision/CHANGELOG use Pi while README uses lowercase pi in changed copy, matching surrounding design/decision convention and not a misstatement. Model substitutions: none.

Verification: npm run check exit 0 (449 tests pass, tsc --noEmit clean, observation check 10 files 0 problems); git diff --check exit 0; python3 -I tools/state.py check exit 0; check-plan TASK-71 exit 0; next exit 0. Live session probe on current branch: rawEdits [5090722e], activeEdits [], planPrecompute ok true with activeContextEditIds [], statusLine 'precompute: idle (starts at 290.79k tokens)' (no context-edit block). Done when clauses: npm run check met; check-plan met; next exit 0 met. Not covered: live provider latency and window reload of the running session (patched extension takes effect on reload/new session).

Handoff evidence: AC1 active projected edits and pre-compaction ignored verified by tests/compaction-plan tests and live branch probe; AC2 preparing abort in observe/take and harness turn_end, changed held fallback, no blocked status verified by tests and live probe; AC3 449 tests pass under npm run check; AC4 README/docs/CHANGELOG/decision-15 accepted and decision-10 superseded by decision-15 verified by read-back and backlog decision list.

Phases: plan -> plan-review -> plan -> plan-review -> proceed -> invariants -> dispatch -> review -> dispatch -> review -> verify -> handoff

ID collision after pull: origin/main landed TASK-70 Add a project AGENTS.md at the repository root before this commit was pushed. backlog doctor renumbered this task from TASK-70 to TASK-71, and decision-15, CHANGELOG, and this record point to TASK-71. The rebased feature commit bce874c keeps its original TASK-70 subject from before the collision.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Fixed background precompute blocking on any raw context_edit. Precompute now plans with Pi's projected active context edits, ignores edits summarized away before the newest compaction boundary, records ordered active projected context-edit ids on Plan/HeldSummary, aborts a preparing job when those ids change (including a completed turn at the threshold with no intervening observe), makes a changed held summary stale to Pi's normal fallback, and removes the context-edit status block and turn_end raw guard. Updated README, docs/design, CHANGELOG, decision-15 (supersedes the context-edit clause of decision-10; decision-10 marked superseded), and tests. Verified npm run check exit 0 (449 tests, typecheck, observations), git diff --check, state.py check, and live branch probe. Live provider latency and reload of the running session not covered.
<!-- SECTION:FINAL_SUMMARY:END -->
