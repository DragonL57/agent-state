---
id: decision-13
title: Derive the next workflow node from marks and lint plan readiness
date: '2026-12-23T18:18:00Z'
status: superseded
---
## Context

The ledger records a mark for each workflow node, but nothing derived the next node from those marks, so each session read the workflow by hand. The plan gate also accepted an empty `Done when:` line or a plan with an open `TBD`, `TODO`, `FIXME`, or `???` in prose. TASK-65 adds `riglog.py next` to print the next node from the task marks and lint plan readiness before plan review.

## Decision

- `tools/riglog.py next --task <TASK-id>` reads the task marks sorted by timestamp and prints the next step, phase, title, and mark command; it writes no ledger line. It checks the plan readiness lint only while the next step is step 1 or step 2, so a later plan edit does not turn `next` into a plan gate.
- The next state follows the last mark: no marks goes to step 1 `plan`; `plan` to step 2 `plan-review`; a non-fail `plan-review` to step 3 `proceed`; `proceed` to step 4 `invariants`; `invariants` to step 5 `dispatch`; `dispatch` to step 6 `review`; a non-fail `review` to step 7 `verify`; `verify` passes to step 8 `handoff`; `handoff` to step 9 `commit`; and `commit` finishes the run. A `stop` mark reports the stop with its note.
- A must-fix `plan-review` or `review` re-enters step 1 or step 5 once under its two-round budget and stops at the cap on the second fail mark. A failed `verify` reports its branches: step 1 plan defect, step 4 invariant defect, and step 5 implementer defect. A `--status fail` on any other phase is ignored for routing.
- The readiness lint slices the plan section, extracts `Done when:`, strips surrounding backticks, and requires a non-empty value that is not a lone angle-bracket placeholder. Outside fenced code blocks and inline code spans it rejects whole-word `TBD`, `TODO`, `FIXME`, and `???`; a token quoted in backticks is allowed.
- `next` prints the human line `TASK-<n>: next step <step> <title>; record: python3 -I <script> mark <phase> --task TASK-<n>` on the next state, the done line after `commit`, the stopped line after `stop`, or the gate failure on stdout with each problem on stderr and exit 1. `--json` carries the same state in one payload with `task`, `state`, `step`, `phase`, `title`, `mark`, `failed`, `branches`, `reason`, `note`, and `problems`.

## Alternatives

- **Read the workflow prose by hand and derive the next node in the session.** Rejected: the same reading repeated every session, and an empty `Done when:` or an open placeholder passed the plan gate. Chosen instead: derive the next node and lint readiness from one read-only command.
- **Have `next` append or repair marks.** Rejected: routing that writes ledger lines would hide missing marks and double-record nodes. Chosen instead: `next` reads only and names the mark command to record.
- **Run the plan readiness lint on every `next` call.** Rejected: a plan edit after plan review is outside the plan gate. Chosen instead: run the lint only while the next step is step 1 or step 2.

## Consequences

- `tools/riglog.py` provides `next` with a human line, a `--json` payload, and exit codes 0, 1 for a plan gate, and 2 for a missing task, missing `backlog/tasks`, or corrupt ledger.
- `.rig/playbooks/workflow.md` names `riglog.py next` in Resume and the run graph, and steps 2 and 6 add `--status fail` to the mark command when a must-fix verdict returns the work; `README.md` names the command in the scheduler definition, the Resume row, and the `tools/riglog.py` layout row.
- Tests `tests/riglog.test.mjs` cover every state transition, fail caps, verify branches, stop with note, done after commit, the readiness lint, `--json` shape, and error exits; `tests/rig-graph.test.mjs` pins the README, workflow, decision-13, and changelog text.
- `CHANGELOG.md` carries the `TASK-65` entry, and `decision-13` records this choice.
