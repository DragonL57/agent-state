---
id: TASK-65
title: Add riglog next action and plan readiness gate
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-23T18:18:00Z'
updated_date: '2026-12-23T19:10:00Z'
labels: []
dependencies: []
priority: high
type: feature
ordinal: 62000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A session still re-reads the workflow run graph to learn the next node, and check-plan validates only the graph shape, so a plan with placeholder text or no Done when command passes the gate. Add a read-only next command that derives the next node from the task ledger and strengthen check-plan to reject plan placeholders and require the exit condition.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 tools/riglog.py next --task <TASK-id> prints the next workflow node from the task marks, routes a failed plan-review or review to its owning node within the two-round cap, prints done after commit and stopped after stop, exits 1 when the plan gate fails, and supports --json.
- [x] #2 check-plan requires an Implementation Plan section with a non-empty Done when command/read-back and rejects whole-word TBD, TODO, FIXME, and ??? outside code spans and fenced blocks.
- [x] #3 Resume and the run graph in .rig/playbooks/workflow.md name riglog.py next, steps 2 and 6 record --status fail on a must-fix return, and README.md documents the next command.
- [x] #4 tests/riglog.test.mjs and tests/rig-graph.test.mjs pin the new behavior; CHANGELOG.md and a decision record document the change; npm run check passes.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-65 plan: derive the next workflow node and lint plan readiness

## Context and interpretation

The run graph in `.rig/playbooks/workflow.md` is recorded with `tools/riglog.py mark`, but a session still re-reads the playbook to learn which node comes next, and `check-plan` validates only unit graph shape. A task plan with placeholder prose or no `Done when:` line passes the step 1 gate. Add a read-only `next` command that derives the next node and its mark command from the task ledger marks, and extend `check-plan` with readiness checks for the plan's exit condition and placeholder tokens.

In scope: `tools/riglog.py`, `tests/riglog.test.mjs`, `tests/rig-graph.test.mjs`, `.rig/playbooks/workflow.md`, `README.md`, `CHANGELOG.md`, and `backlog/decisions/decision-13 - Derive-the-next-workflow-node-from-marks-and-lint-plan-readiness.md`.

Out of scope: changing graph edges or loop budgets, adding a `remediate` node, changing `tools/state.py` or any sensitive path, adding dependencies, and changing the observation queue.

Product sketch (`product.md`):

- User and job: the owner running a task session picks up the next workflow step without re-reading the playbook.
- What they do now instead: read the run graph and the last ledger marks by hand, or risk skipping a node.
- Smallest end-to-end outcome: `riglog.py next --task <id>` prints the next node, its title, and the mark command; `check-plan` rejects an incomplete plan before review.
- Non-goals: a dashboard, new graph edges, or automatic execution of the step.
- Success signal: a session runs `riglog.py next --task <id>` and gets the correct node for every phase and terminal state, observed by the command output and its tests.
- Failure path: the plan gate exits 1 with the `check-plan` problems; a missing task, missing backlog directory, or corrupt ledger exits 2 through `RiglogError` with no traceback.

Routed playbooks and skills:

- `product.md`: the sketch above.
- `docs.md`: fill `decision-13` Context, Decision, Alternatives, and Consequences; record the TASK-65 entry in `CHANGELOG.md`.
- `writing.md`: plain wording for the playbook, README, changelog, and decision.
- `testing.md`: the new tests fail before the code and assert the command contract, not internals.
- `parallel.md`: two disjoint units R and D; the failing-test edit at step 4 stays outside the unit graph.
- `instruction-craft`: each new workflow line names its moment and command; place rules where they fire.
- `agentic-system-design`: the new command is read-only, the plan gate fails closed, and each node has an input, output, check, and failure branch.

Defaults recorded:

- Plan section boundary: when `<!-- SECTION:PLAN:BEGIN -->` and `<!-- SECTION:PLAN:END -->` exist, slice between them, including nested headings; otherwise slice from the `## Implementation Plan` heading to the next level-2 `## ` heading or end of file. Both shapes have a test.
- `Done when:` is extracted from the raw plan section; strip surrounding backticks, then require a non-empty value that is not a lone angle-bracket placeholder. A missing section, missing line, empty value, or lone angle-bracket value fails.
- Readiness placeholder scan strips fenced code blocks and inline code spans first. Outside code, whole-word `TBD`, `TODO`, `FIXME`, and `???` are rejected. Quoting a token in backticks is allowed.
- `next` is read-only. It never appends a mark. Task marks are sorted by their ISO timestamp, as `graph` already does.
- `next` checks the plan gate only while the next step is step 1 or step 2; after the plan is reviewed, a later edit does not turn `next` into a plan gate.

### `next` state table

Last task mark, sorted by timestamp:

| Last mark | Next state |
| --- | --- |
| no marks | step 1 `plan`, mark `plan` |
| `plan` | step 2 `plan-review`, mark `plan-review` |
| `plan-review`, status not fail | step 3 `proceed`, mark `proceed` |
| `plan-review`, status fail, one fail mark | step 1 `plan`, mark `plan` |
| `plan-review`, status fail, two or more fail marks | stopped: plan-review cap |
| `proceed` | step 4 `invariants`, mark `invariants` |
| `invariants` | step 5 `dispatch`, mark `dispatch` |
| `dispatch` | step 6 `review`, mark `review` |
| `review`, status not fail | step 7 `verify`, mark `verify` |
| `review`, status fail, one fail mark | step 5 `dispatch`, mark `dispatch` |
| `review`, status fail, two or more fail marks | stopped: review cap |
| `verify`, status fail | step 7 `verify`, failed true, branches: step 1 plan defect, step 4 invariant defect, step 5 implementer defect |
| `verify`, status not fail | step 8 `handoff`, mark `handoff` |
| `handoff` | step 9 `commit`, mark `commit` |
| `commit` | done |
| `stop` | stopped, reason from the note if present |

A `--status fail` on any other phase is ignored for routing. The fail count is the number of marks for that phase with status fail across the task.

Human output and exit:

- next: `TASK-<n>: next step <step> <title>; record: python3 -I <script> mark <phase> --task TASK-<n>`. A failed verify adds `; verify failed: fix the owning node (step 1 plan defect, step 4 invariant defect, or step 5 implementer defect)`. Exit 0.
- done: `TASK-<n>: done at step 9 (commit marked).` Exit 0.
- stopped: `TASK-<n>: stopped; <reason>` plus `; note: <note>` when the note is non-empty. Exit 0.
- gate: human prints `TASK-<n>: plan gate fails; fix the plan and rerun check-plan TASK-<n>` to stdout and each problem to stderr; `--json` prints the JSON payload to stdout only. Exit 1 in both modes.
- Missing task, missing `backlog/tasks`, or corrupt ledger: `RiglogError`, exit 2, no traceback.

`--json` payload always carries these keys: `task` (string), `state` (`next`, `done`, `stopped`, or `gate`), `step` (integer), `phase` (string), `title` (string), `mark` (string or null), `failed` (boolean), `branches` (list of strings), `reason` (string), `note` (string), `problems` (list of strings). Empty values are `false`, `[]`, or `""`. For a gate state, `step` is 1, `phase` is `plan`, `title` is `Write the plan`, `mark` is `plan`, and `problems` lists the problems. For done, `step` is 9, `phase` is `commit`, `title` is `Learn and commit once`, and `mark` is null. For stopped, `step`, `phase`, `title`, and `mark` are the state where the cap or stop occurred, and `mark` is null.

## Files

- `tools/riglog.py`: add readiness helpers, `next_state`, `cmd_next`, parser wiring, and docstring.
- `tests/riglog.test.mjs`: fixture `Done when:` line, readiness lint tests, `next` state and JSON tests.
- `tests/rig-graph.test.mjs`: scheduler phrase, Resume and run graph references, status-fail rules, decision-13 sections, and TASK-65 changelog pin.
- `.rig/playbooks/workflow.md`: Resume, run graph, steps 2 and 6.
- `README.md`: scheduler line, workflow Resume row, layout row `next` command.
- `CHANGELOG.md`: `[Unreleased]` `### TASK-65` entry.
- `backlog/decisions/decision-13 - Derive-the-next-workflow-node-from-marks-and-lint-plan-readiness.md`: add the missing `## Alternatives` heading, then fill Context, Decision, Alternatives, Consequences.

## Unit steps

### Step 4 failing tests (orchestrator, outside the unit graph)

- `tests/riglog.test.mjs`: add `Done when: node --test tests/a.test.mjs` to the unmarked fixture; also test a marked plan section with nested `##` headings. Add readiness cases: missing `## Implementation Plan`; missing `Done when:`; empty `Done when:`; lone angle-bracket value; backticked command accepted; whole-word `TBD`, `TODO`, `FIXME`, and `???` rejected in prose; the same tokens accepted in inline code and fenced blocks. Add `next` cases: every phase transition in the state table, out-of-order timestamps, repeated marks, plan-review and review fail cap, verify fail branches, stop with note, done after commit, invalid plan exits 1, `--json` payload shape, missing task exits 2, corrupt ledger exits 2, and gate skipped after `plan-review`.
- `tests/rig-graph.test.mjs`: require README scheduler line to name `riglog.py next`, require workflow Resume and run graph to name `riglog.py next`, require steps 2 and 6 to name `--status fail`, require README Resume row and layout row `next` token, require decision-13 headings, and require the `[Unreleased]` section to carry `### TASK-65`.
- Run `node --test tests/riglog.test.mjs tests/rig-graph.test.mjs` and confirm the new checks fail before R and D land.

### R - riglog implementation unit

- `tools/riglog.py`: add `plan_section`, readiness helpers, `evaluate_plan` extension, `next_state`, `cmd_next`, parser wiring, and docstring.
- Complete `tests/riglog.test.mjs` only where the implementation reveals a missing case; do not weaken a check.
- Run `node --test tests/riglog.test.mjs`.

### D - docs and records unit

- `.rig/playbooks/workflow.md`: Resume names `riglog.py next`; run graph says it prints the next node from the ledger and reads only; step 2 adds `--status fail` to the existing mark command when a must-fix verdict returns the work to step 1; step 6 does the same when a must-fix verdict returns to step 5. Append after pinned sentences and keep one literal `mark <phase> --task <TASK-id>` per step so the existing phase pin stays true.
- `README.md`: scheduler definition names `riglog.py next`; workflow Resume row names the command; repository layout `tools/riglog.py` row lists `next`.
- `CHANGELOG.md`: `### TASK-65` entry under `[Unreleased]`.
- `backlog/decisions/decision-13 - Derive-the-next-workflow-node-from-marks-and-lint-plan-readiness.md`: add `## Alternatives` and fill all four sections with the task code in Context.
- Complete `tests/rig-graph.test.mjs` only where the docs reveal a missing pin; run `node --test tests/rig-graph.test.mjs`.

### Final verification (orchestrator, steps 7 and 8)

- Run `npm run check`, `python3 -I tools/riglog.py check-plan TASK-65`, `python3 -I tools/riglog.py next --task TASK-65 --json`, and `git diff --check`.
- Record evidence in task notes and final summary.

### Graph

```rig-graph
R | files=tools/riglog.py,tests/riglog.test.mjs | waits=none | check=node --test tests/riglog.test.mjs | isolation=shared | turns=50
D | files=.rig/playbooks/workflow.md,README.md,CHANGELOG.md,backlog/decisions/decision-13 - Derive-the-next-workflow-node-from-marks-and-lint-plan-readiness.md,tests/rig-graph.test.mjs | waits=none | check=node --test tests/rig-graph.test.mjs | isolation=shared | turns=40
```

Fan-out: R, D in one message.

Done when: npm run check && python3 -I tools/riglog.py check-plan TASK-65 && python3 -I tools/riglog.py next --task TASK-65 --json
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
## Review cost

Plan review, round 1 (spec-reviewer, plan only): changes needed; 704.1s (11.7 min), 43 tool uses, 255.2k tokens, Turns: 9 of 12, timed-out commands: none. Must-fix findings on the plan-section boundary (SECTION:PLAN markers vs `## Implementation Plan`, nested headings) and `Done when:` extraction (raw section, backticks, empty and lone angle-bracket values), plus minor test/wording findings. All fixed in the revised plan and re-applied to TASK-65.

Plan review, round 2 (spec-reviewer, correction check of the revised plan): clean; 59.2s (1.0 min), 6 tool uses, 28.0k tokens, Turns: 2 of 8, timed-out commands: none.

Implementation review, batch 1 (spec-reviewer: `tools/riglog.py`, `.rig/playbooks/workflow.md`, `README.md`, `CHANGELOG.md`): clean; 306.6s (5.1 min), 30 tool uses, 96.3k tokens, Turns: 10 of 16, timed-out commands: none. Minors: fenced `Done when:` example could be taken as the gate value (fixed in `tools/riglog.py`); `stop` note printed twice in the human line (fixed). All must-fix: none.

Implementation review, batch 2 (taste-reviewer: `tools/riglog.py`): clean; 172.2s (2.9 min), 22 tool uses, 59.2k tokens, Turns: 8 of 14, timed-out commands: none. Minors: verify branch literal duplicated (fixed, phrase now derived from `payload["branches"]`); phase order hand-synced across `PHASES`/`WORKFLOW_NODES`/`NEXT_PHASE` (waived: existing table style, behavior pinned by tests); task-mark sorting copied from `cmd_graph` (fixed, shared helper); `next_state` complexity 17 (waived: explicit state table, no complexity linter in repo). All must-fix: none.

Implementation review, batch 3 (test-reviewer: `tests/riglog.test.mjs`): changes needed; 356.8s (5.9 min), 28 tool uses, 90.7k tokens, Turns: 12 of 14, timed-out commands: none. Must-fix: add read-only ledger test, whole-word placeholder prose cases, step-2 plan gate test, and human done/stopped output assertions. All fixed in `tests/riglog.test.mjs`; minors on unmarked boundary, fenced example, mark-command regex, and redundant `writeTask` also fixed.

Implementation review, correction check (test-reviewer: `tests/riglog.test.mjs` delta): clean; 99.2s (1.7 min), 18 tool uses, 44.9k tokens, Turns: 5 of 8, timed-out commands: none. No must-fix or minor findings.

Implementation review, batch 4 (test-reviewer: `tests/rig-graph.test.mjs`): clean; 222.0s (3.7 min), 17 tool uses, 65.1k tokens, Turns: 8 of 10, timed-out commands: none. Minors: step 2/6 pins too exact (fixed, now step-scoped capability pins); CHANGELOG pin not scoped to the TASK-65 entry (fixed, entry body checked); decision-13 pin lacked section bodies (fixed, section-scoped phrases); duplicate workflow assertion removed. All must-fix: none.

Implementation review, batch 5 (docs-reviewer: `.rig/playbooks/workflow.md`, `README.md`, `CHANGELOG.md`, decision-13): clean; 172.9s (2.9 min), 21 tool uses, 64.2k tokens, Turns: 10 of 10, timed-out commands: none. Minors: workflow step 7 did not name `--status fail` on a failed verify check (fixed); decision-13 loop wording inconsistent (fixed); README duplicated the full command (fixed, short orientation only); conditional `--status fail` sentence followed its mark command (fixed, condition leads in steps 2, 6, 7); decision-13 mixes behavior and rationale authority (waived: a behavior specification home is outside TASK-65 scope and the plan plus pins carry the behavior). All must-fix: none.

Model substitutions: none. No reviewer or agent ran under fallback. All five implementation-review batches launched in one message; each verdict covers its named files, and together they cover every changed file.

## Verification

- `npm run check` -> exit 0: 427 tests pass, 0 fail; typecheck clean; observations 1 file, 0 problems.
- `node --test tests/riglog.test.mjs` -> exit 0: 42 pass, 0 fail.
- `node --test tests/rig-graph.test.mjs` -> exit 0: 11 pass, 0 fail.
- `python3 -I tools/riglog.py check-plan TASK-65` -> exit 0.
- `python3 -I tools/riglog.py next --task TASK-65 --json` -> exit 0: state `next`, step 6 `review`; human output prints the next step and mark command.
- `git diff --check` -> clean.

Done when clauses: `npm run check` met; `check-plan TASK-65` met; `next --task TASK-65 --json` met. Not covered: no UI or browser surface, no performance claim, no `tools/state.py` or rendered-instruction change; the observation file records the unresolved plan-review speed gap and `tools/observe.py check` reports 0 problems.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added `tools/riglog.py next --task <TASK-id>`: a read-only query that derives the next workflow node, human instruction, or `--json` payload from the task's ledger marks, routes failed `plan-review` and `review` marks back to their owning steps within the two-round cap, reports `done` after `commit` and `stopped` after `stop`, and gates the plan at steps 1-2 with exit 1 on failures.

Extended `riglog.py check-plan` readiness lint: requires an Implementation Plan section (SECTION:PLAN markers or `## Implementation Plan`), a non-empty `Done when:` value outside fenced blocks with surrounding backticks stripped, rejects lone angle-bracket placeholders, and rejects whole-word `TBD`, `TODO`, `FIXME`, and `???` outside fenced blocks and inline code spans.

Updated `.rig/playbooks/workflow.md` (Resume, run graph, steps 2, 6, and 7 record `--status fail` on must-fix or verify-fail returns), `README.md`, `CHANGELOG.md` (`### TASK-65`), `backlog/decisions/decision-13`, tests in `tests/riglog.test.mjs` and `tests/rig-graph.test.mjs`, and recorded one open observation on plan-review latency.

Verification: `npm run check` exit 0 (427 tests pass, typecheck clean, observations 1 file and 0 problems); `node --test tests/riglog.test.mjs` 42 pass; `node --test tests/rig-graph.test.mjs` 11 pass; `python3 -I tools/riglog.py check-plan TASK-65` exit 0; `python3 -I tools/riglog.py next --task TASK-65 --json` exit 0; `git diff --check` clean. Done when clauses all met. No performance claim, no UI surface, and no `tools/state.py` or rendered-instruction change.
<!-- SECTION:FINAL_SUMMARY:END -->
