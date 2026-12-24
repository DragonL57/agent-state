---
id: TASK-66
title: Enforce the run graph on riglog marks and record skipped nodes
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-24T07:12:00Z'
updated_date: '2026-12-24T08:48:00Z'
labels: []
dependencies: []
priority: high
ordinal: 63000
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 riglog.py mark enforces the successor table, fail returns, read-through stop resume, first-mark note rule, skip mechanics with the recovery ban, and status restriction; next returns the owning-node marks after a failed verify and the resume mark after stop.
- [x] #2 tests/riglog.test.mjs covers every legal transition, each skip case accepted and rejected, recovery ban, bootstrap, stop read-through, verify-fail output, legacy unit read, and removed flags; npm run check exits 0.
- [x] #3 workflow.md, README.md, CHANGELOG.md, and decision-14 (with ## Alternatives) describe the enforced transitions, skip cases, verify-fail return, phase-chain handoff, and Resume fallback.
- [x] #4 tests/rig-graph.test.mjs pins the new workflow, README, and decision text and python3 -I tools/riglog.py check-plan TASK-66 exits 0.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
### Scope

TASK-66 enforces the run graph in `tools/riglog.py mark`, records nodes that do not apply with `--skip`, gives a failed verify a recordable return to its owning node, drops the write-only `--unit` mark option while still reading legacy records that carry `unit`, and documents what a session does when the host-local ledger has no marks for a task.

Out of scope: order linting of historical ledger lines in `riglog.py check`; a verify-fail round cap (the `AGENTS.md` plateau rule stands); a tracked or synced ledger; changes to `check-plan` or the unit graph.

### Contract

Phases in fixed order: `plan`, `plan-review`, `proceed`, `invariants`, `dispatch`, `review`, `verify`, `handoff`, `commit`. `stop` is a pause mark.

- **Successors.** Normal successors: `plan` -> `plan-review` -> `proceed` -> `invariants` -> `dispatch` -> `review` -> `verify` -> `handoff` -> `commit`. `commit` has no successor; a task at `commit` takes no further mark.
- **Fail returns.** A failed `plan-review` returns to `plan`; a failed `review` returns to `dispatch`; a failed `verify` returns to one of `plan`, `invariants`, or `dispatch`, the owning node. After a failed verify, the run re-enters that owning node and reaches `verify` again through `review`.
- **Stop reads through.** `mark stop` is legal after any phase except `commit` and is not legal as a second consecutive stop. The transition check and `next` read through any trailing `stop` marks to the marks before them, so a stopped task resumes at the mark its pre-stop state reaches. `next` prints that resume mark command (or the owning-node marks for a failed verify) on the stopped line. A stop after a fail cap keeps the cap stopped payload (`mark: null`, the failed phase, and the cap reason) plus the stop note; its human line names the cap reason and prints no mark command.
- **First mark.** On a task with no marks on this host, the first mark is `plan`, or `stop`. Any other phase before `commit` is accepted as a first mark only with a non-empty `--note` naming the task's recorded phase chain, which is how a session resumes a task recorded on another host.
- **Skip rule.** `--skip <phase,phase>` on `mark` lists the exact phases passed over between the normal next phase and the requested phase, in chain order. Only these four phases are skippable, each with one case: `plan-review` and `review` for the single-file exemption in `AGENTS.md`, `invariants` when the change ships no code, and `dispatch` when the main session writes the change itself (no delegated implementer). `--skip` requires a non-empty `--note`. Skipping is rejected on a first mark, on a fail return, on `stop`, and while a fail return is unresolved.
- **Recovery ban.** A fail return is unresolved from a `fail` mark on `plan-review`, `review`, or `verify` until that same phase records without `fail`. While any fail return is unresolved, `mark` rejects `--skip`.
- **Status.** `--status ok` and `--status fail` are accepted only on `plan-review`, `review`, and `verify`. Omitting `--status` writes no `status` key; a present `fail` status marks a must-fix verdict or a failed verify.
- **Record shape.** A new record carries `schema`, `event`, `ts`, `phase`, `task`, and optional `status`, `note`, `skipped`. It never carries `unit`. Read-side validation still accepts a legacy record with a non-empty string `unit` so old ledgers keep working; `--unit` is removed from `mark`.
- **Skipped shape.** A record with a skip carries `skipped`: a non-empty list of distinct phases drawn from the four skippable phases, in chain order. `check` reports any other `skipped` shape as a line problem.
- **Rejections.** A rejected transition exits 2, appends nothing, and names every allowed next phase (or that the task is done at `commit`), plus the `next --task` pointer. A corrupt ledger also exits 2 without appending.
- **`next` output.** `--json` keeps its current key set. A failed verify returns `failed: true`, `mark: null`, the three branch names, and a human line naming the owning-node mark commands and that review runs again before verify. A `stop` payload reports the resume node with `state: "stopped"`, its `mark` and `phase`, and the stop note; the human line prints the resume mark command.

### Units and steps

Unit U owns every changed file; one behavior carries its code, tests, and docs in one agent.

1. `tools/riglog.py`: add the ordered phase list, the skippable set, the fail-return table, and the read-through-stop and recovery helpers; keep `unit` accepted only on read-side validation and drop it from new records and from `cmd_mark`; add `--skip` and the transition check to `cmd_mark`, fixing first-mark, fail-return, recovery, stop, and commit cases; restrict `--status` to the three status phases and omit `status` when not passed; update `next_state` and `cmd_next` for the verify-fail payload, the read-through-stop stopped payload, and the human lines; update the module docstring.
2. `tests/riglog.test.mjs`: update existing cases: the mark record test at `:282` drops `--unit` and `--status ok` on `plan`; the `--unit` test at `:321` becomes a legacy-record read test plus `--unit` rejection; the sequential `plan` then `commit` test at `:1247` uses a legal pair; the every-phase walk at `:1272` follows the graph and covers stop resume; the trailing-newline test at `:2170` writes only the `plan` line from `sampleLedger()`, appends `plan-review`, and asserts both phases; the `next` state cases at `:1330` and `:1509` pin the new verify-fail payload and human line; the stopped-line test at `:1624` pins the resume command; the strict-field test at `:2113` covers `skipped` and legacy `unit`. Add cases for every legal transition, each skip case accepted and rejected (gap mismatch, non-skippable phase, missing note, first mark, fail return, recovery), bootstrap first mark with and without a note, stop read-through and consecutive stop, commit terminal, multi-branch rejection messages, and status key omission.
3. `.rig/playbooks/workflow.md`: in `## The run graph`, change the no-skip sentence to defer to the run graph's skip cases, and add the enforced-transition sentence, the four skip cases with `--skip` syntax, the verify-fail owning-node return, the recovery ban, the stop read-through resume rule, and the first-mark note rule; in step 3 point a single-file exempt mark at the run graph rule; in step 8 append the recorded phase chain from `riglog.py graph --task <TASK-id> --json` to the task notes as `Phases: <phase> -> ...`; in `## Resume` add the fallback when the ledger has no marks for the task and the notes carry a `Phases:` line: the session reads the last phase in that chain and records the phase after it with `--note <chain>`, and treats a chain ending at `commit` as done with no mark.
4. `README.md`: name enforced transitions, `--skip`, and the read-through resume in the run graph description and scheduler bullet; keep the layout row and diagram labels intact.
5. `backlog/decisions/decision-14 - Enforce-run-graph-transitions-in-riglog-marks-with-recorded-skips.md`: fill `## Context`, `## Decision`, `## Alternatives`, and `## Consequences` with the TASK-66 choice, the alternatives (order-free marks, historical lint in `check`, tracked ledger, permissive skips), and the consequences.
6. `CHANGELOG.md`: add a `### TASK-66` entry under `[Unreleased]`.
7. `tests/rig-graph.test.mjs`: update the workflow and README pins for the new text and pin the skip cases, recovery ban, verify-fail return, stop resume rule, first-mark note rule, phase-chain handoff, Resume fallback, and the decision-14 `## Alternatives` heading.

### Checks and defaults

- Default: a rejected transition lists every allowed phase; a terminal `commit` says the task is done.
- Default: historical ledger lines are not rewritten; enforcement applies at the next `mark`, and legacy `unit` records stay readable.
- Default: a skip without `--note` is rejected, because a skipped node with no recorded reason hides the decision.

Done when: npm run check && python3 -I tools/riglog.py check-plan TASK-66 && python3 -I tools/riglog.py next --task TASK-66

### Graph

```rig-graph
U | files=tools/riglog.py,tests/riglog.test.mjs,.rig/playbooks/workflow.md,README.md,CHANGELOG.md,tests/rig-graph.test.mjs,backlog/decisions/decision-14 - Enforce-run-graph-transitions-in-riglog-marks-with-recorded-skips.md | waits=none | check=npm run check | isolation=shared | turns=50
```

Fan-out: one unit, because one behavior's code, tests, and docs stay in one agent
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Review round 1 (6 reviewers launched in one message; working diff 1312 changed lines, over the 400-line cap, split into batch A behavior+docs and batch B tests):
- spec-reviewer (behavior+docs): changes needed; 632.3s, Turns 14/20, timed-out commands none. Must-fix: (1) Resume chain ending at handoff maps to commit which first-mark rule rejects; (2) rejected transition from a stopped state advertises --skip targets the same message rejects. User decision: keep skip ban from stopped state (default applied). Minors none.
- taste-reviewer (tools/riglog.py): clean; 217.2s, Turns 7/20. Minors: validate_mark complexity 31; allowed_next_text complexity 12; phrase_list duplicates branches_phrase; parse_skip_list duplicates skipped_problems.
- docs-reviewer: changes needed; 407.7s, Turns 10/20. Must-fix: same Resume chain defect; decision-14 changes decision-13 behavior without naming it superseded. Minor: step 8 names graph --json without saying to join the marks phases.
- test-reviewer (tests): changes needed; 600.0s, Turns 17/20. Must-fix: recovery-ban coverage only verify and lift untested; --status ok rejection untested; stopped verify-fail human line untested. Minors: consecutive-stop read-through case missing; slow 1719ms skip test.
- spec-reviewer (tests): clean; 575.9s, Turns 16/20. Minors: status check order pin; stop after every pre-commit phase; stopped verify-fail human line.
- taste-reviewer (tests): clean provisional (over-cap batch); 229.9s, Turns 10/20. Minors: 124-line multi-document pin test; duplicated decision/changelog pin blocks; duplicate workflow phrase pin; hand-built chain repeated; two duplicate tests.
All must-fix returned to the implementer. No model substitutions.

## Review round 2 (correction checks)

Correction checks sent to the three reviewers that raised must-fix after the round-2 implementer fix pass:
- spec-reviewer (behavior+docs): clean; 122.8s, Turns 5/8, timed-out commands none.
- docs-reviewer: clean; 85.0s, Turns 7/8, one minor: decision-14 Context attributed a skip rule to decision-13 that it lacks; fixed. Timed-out commands none.
- test-reviewer: clean; 204.3s, Turns 8/8, no findings; noted a residual low-risk gap (`mark review --status fail` acceptance and recovery ban while a review fail is unresolved not directly asserted); fixed with one compact test in a follow-up implementer pass. Timed-out commands none.

Round-1 findings outcome (6 distinct must-fix across three reviewers, all fixed; 16 minors, all fixed; one user decision, skip ban from a stopped state kept as the default):
- Fixed: Resume chain bootstrap for a chain ending at `handoff` (`commit` allowed as a first mark with a non-empty `--note`; bare `commit` rejected; `next` reports done); allowed-next text now shares the skip-ban predicate with `validate_mark`; decision-14 names superseded decision-13 and decision-13 is marked `superseded` through the Backlog CLI; step 8 and README name the `marks` join for the `Phases:` chain; recovery-ban coverage for plan-review, review, and verify with the lift; `--status ok` and `fail` rejected on non-verdict phases and `ok` accepted on all three; stopped verify-fail human line; `[plan, stop, stop]` read-through; stop after every pre-commit phase loop; slow skip test split; duplicate tests merged; `PHASES`/`chainRecords`/`assertDecision`/`changelogEntry` helpers; `validate_mark` split into guard helpers, `allowed_next_text` simplified, `phrase_list` replaces `branches_phrase`, skip-shape validation unified in `skip_shape_problem`.
- Round-2 follow-up implementer pass: 158.9s, 25 tool uses; decision-14 attribution fix and the `review` fail status/recovery test.

Model substitutions: none. No reviewer or agent ran under fallback. Review round 1 launched six reviewers in one message; the working diff was over the 400-line review cap (1312 changed lines, then 1400+), split into batch A (behavior+docs) and batch B (tests) by concern because TASK-66 is one unit; reviewers read every line of their scoped batch.

## Verification

- `npm run check` -> exit 0: 441 tests pass, 0 fail; `tsc --noEmit` clean; `observe.py check` reports 1 file, 0 problems.
- `node --test tests/riglog.test.mjs` -> exit 0: 54 pass, 0 fail.
- `node --test tests/rig-graph.test.mjs` -> exit 0: 13 pass, 0 fail.
- `python3 -I tools/riglog.py check-plan TASK-66` -> exit 0.
- `python3 -I tools/riglog.py next --task TASK-66` -> exit 0: next step 8 Hand off the session state.
- `git diff --check` -> clean.
- `python3 -I tools/state.py check` -> exit 1 naming stale rendered copies in the pi home (`uiux-reviewer.md`, `mcp-adapter.json`, `skills/agent-state/SKILL.md`, `skills/browser-sessions/`); no `pi/` file is changed by TASK-66 and `.rig/playbooks/` is read in place, so this is pre-existing host drift, left alone and reported.

Done when clauses: `npm run check` met; `check-plan TASK-66` met; `next --task TASK-66` exit 0 met. Not covered: no UI, browser, performance claim, or `tools/state.py` behavior; historical out-of-order ledger lines on this host are not rewritten and `riglog.py check` stays schema-only.

Phases: plan -> plan-review -> plan -> plan-review -> proceed -> invariants -> dispatch -> review -> dispatch -> review -> verify
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
`tools/riglog.py mark` now enforces the run graph at write time: fixed phase order with `commit` terminal, owning-node fail returns (`plan-review` to `plan`, `review` to `dispatch`, failed `verify` to `plan`, `invariants`, or `dispatch` with review rerun before verify), read-through trailing `stop` marks with a resume command, a consecutive-stop ban, a first-mark rule (`plan`/`stop`, or any chain phase including `commit` with a non-empty `--note`), `--skip` for the four named skip cases with a non-empty `--note` and an unresolved-fail recovery ban, `--status` restricted to the three verdict phases, legacy `unit` read-side validation with `--unit` removed, `skipped` shape validation, and exit 2 without appending on any rejection or corrupt ledger.

`tools/riglog.py next` keeps its JSON key set, reports a failed verify with `failed: true`, `mark: null`, the three owning-node mark commands and the review rerun, and reports a stopped task with its resume node and mark, keeping a cap-reached payload plus the stop note.

`.rig/playbooks/workflow.md` (run graph, Resume fallback, steps 3, 7, 8), `README.md`, `CHANGELOG.md`, `backlog/decisions/decision-14`, and superseded `decision-13` document and pin the rules; `tests/riglog.test.mjs` (54 tests) and `tests/rig-graph.test.mjs` (13 tests) cover the transitions, skips, recovery, stop, status, legacy records, human lines, and doc pins. Verified with 441 passing tests, clean typecheck, 0 observation problems, and `check-plan TASK-66` exit 0.
<!-- SECTION:FINAL_SUMMARY:END -->
