---
id: TASK-69
title: Clarify second-round plan-review must-fix resolution
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-24T12:42:13Z'
updated_date: '2026-12-24T12:58:11Z'
labels: []
dependencies: []
priority: medium
type: docs
ordinal: 65000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Automatic upgrade from open observation 20261224T084730Z-final-round-plan-review-must-fix-has-no-recorded-next-step-u: at the second plan-review round, a must-fix verdict currently reads as a stop under the two-round budget even though the orchestrator applies the fix and continues. Record the second-round action in .rig/playbooks/workflow.md step 2 and pin it in tests/rig-graph.test.mjs.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 workflow.md step 2 records that at the second round the reviewer's must-fix is applied in the plan with a note and plan-review is marked ok, because the cap forbids a third verdict round.
- [x] #2 tests/rig-graph.test.mjs pins the new sentence, and it fails before the workflow edit and passes after.
- [x] #3 CHANGELOG.md [Unreleased] records the change under TASK-69 and npm run check passes.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-69 plan: clarify second-round plan-review must-fix resolution

## Context and interpretation

Open observation `observations/20261224T084730Z-final-round-plan-review-must-fix-has-no-recorded-next-step-u.md` records that a must-fix verdict at the second plan-review round has no stated next step: the run graph says reaching the cap stops, step 2 says to fix findings and continue, and `next` treats two fail marks as the cap. The same gap occurred twice (TASK-66 and TASK-68); the TASK-68 session stopped at the cap and needed the owner's go-ahead to apply the reviewer's one-line correction and continue. The observation's proposed change is one line in `.rig/playbooks/workflow.md` step 2: at the second round, apply the reviewer's must-fix in the plan with a note recording that no further review round runs under the two-round budget, and record `plan-review` ok, because a third verdict round is what the cap forbids.

In scope: `.rig/playbooks/workflow.md` step 2, `tests/rig-graph.test.mjs` regression assertion, `CHANGELOG.md` `[Unreleased]` entry, and the post-commit observation resolution move.

Out of scope: changing `tools/riglog.py`, `next`, the fail-cap tests, other playbooks or observations, and any rendered source.

## Routed playbooks and skills

- `instruction-craft`: merge the rule into the existing step 2 fail sentence, condition first, one action.
- `agentic-system-design`: the rule stays at the step where the verdict fires and records its artifact (`plan-review` ok) and failure branch.
- `docs.md`, `writing.md`: changelog and rule wording.
- `testing.md`: the new assertion fails before the workflow edit and passes after it.
- `parallel.md`: one unit; the rule sentence, its assertion, and the changelog line are one deliverable.
- `security.md`: not routed; no sensitive path, no runtime behavior change.

Defaults recorded:

- Keep the run-graph line "reaching the cap stops at a stop condition" unchanged because existing tests pin it; the new clause defines the second-round action that avoids reaching the stop.
- Resolve the observation after the change commit with `observe.py resolve ... --status done --archive`, then commit the resolution move.
- No decision record: one rule clarification with no alternative choice.

## Files

- `.rig/playbooks/workflow.md`: extend the step 2 must-fix rule sentence with the second-round action.
- `tests/rig-graph.test.mjs`: assert the new step 2 sentence.
- `CHANGELOG.md`: add the `### TASK-69 Clarify second-round plan-review must-fix resolution` entry under `## [Unreleased]`.

## Unit graph

### Graph

```rig-graph
U | files=.rig/playbooks/workflow.md,tests/rig-graph.test.mjs,CHANGELOG.md | waits=none | check=npm run check | isolation=shared | turns=20
```

Fan-out: one unit, because the rule sentence, its assertion, and the changelog line are one deliverable.

## Steps

1. Edit `tests/rig-graph.test.mjs`: add an assertion in the must-fix steps test requiring the new step 2 sentence; run `node --test tests/rig-graph.test.mjs` and watch it fail for the missing sentence.
2. Edit `.rig/playbooks/workflow.md` step 2: extend the existing fail rule sentence to read "When a must-fix verdict returns the work to step 1, add `--status fail` to the mark command; at the second round, apply the reviewer's must-fix in the plan with a note recording that no further review round runs under the two-round budget, and record `plan-review` ok, because a third verdict round is what the cap forbids."
3. Edit `CHANGELOG.md`: add the `### TASK-69` entry under `## [Unreleased]`.
4. Review the plan with `spec-reviewer` before implementing; review the landed diff with the reviewers `review.md` step 1 requires: baseline `spec-reviewer` and `taste-reviewer`, plus `docs-reviewer` because a documented rule changed and `test-reviewer` because tests changed.
5. Run `npm run check`; confirm the new assertion passes and the rest of the suite and observation check are clean.
6. Mark TASK-69 Done, commit the change with the `TASK-69` code, then resolve the observation with `python3 -I tools/observe.py resolve observations/20261224T084730Z-final-round-plan-review-must-fix-has-no-recorded-next-step-u.md --status done --note "<what landed>" --commit <sha> --archive`, commit the resolution move, and run `python3 -I tools/observe.py check`.

Done when: `node --test tests/rig-graph.test.mjs` exits 0 with the new sentence assertion, `npm run check` exits 0, `python3 -I tools/observe.py check` exits 0, and the observation file is archived with a done resolution naming the change commit.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Plan review round 1 (spec-reviewer, plan only): changes needed; 284.7s, 30 tool uses, 129.0k tokens, Turns: 8 of 12, timed-out commands: none. Must-fix: step 4 omitted docs-reviewer although the change edits a documented rule in .rig/playbooks/workflow.md - fixed by adding docs-reviewer alongside spec, taste, and test reviewers.

Automatic upgrade from open observation `20261224T084730Z-final-round-plan-review-must-fix-has-no-recorded-next-step-u`.

Plan review: round 1 spec-reviewer changes needed (284.7s, 30 tool uses, 129.0k tokens, Turns 8 of 12; must-fix: step 4 omitted docs-reviewer - fixed); round 2 correction check clean (71.0s, 17 tool uses, 35.9k tokens, Turns 5 of 8).

Implementation review (spec, taste, docs, test; budgets 20): spec-reviewer clean (57.5s, 13 tool uses, 30.2k tokens, Turns 3 of 20). taste-reviewer clean (98.6s, 21 tool uses, 52.2k tokens, Turns 6 of 20; minors: name `--status ok` and note placement explicitly, one name for the cap/budget - fixed). docs-reviewer clean (214.1s, 23 tool uses, 86.6k tokens, Turns 8 of 20; minors: loop-budget line ambiguity - fixed by naming the second-round action and the second-fail cap; note placement - fixed; decision question recorded here: decisions 9 and 13 still describe the cap path because a second fail mark still stops, and step 2 defines the second-round `--status ok` path that avoids a second fail mark, so no decision supersession is needed). test-reviewer clean (198.2s, 25 tool uses, 99.0k tokens, Turns 7 of 20). All reviewers were launched in one round; no model substitutions.

Verification: before the workflow edit, the new step-2 assertion failed (tests/rig-graph.test.mjs: 13 tests, 12 pass, 1 fail); after the edits it passed (13 pass, 0 fail). `npm run check` exit 0: 441 tests, 441 pass, 0 fail, typecheck clean, observations check 10 files 0 problems. `python3 -I tools/observe.py check` exit 0. `python3 -I tools/riglog.py check-plan TASK-69` exit 0. `git diff --check` exit 0. Done when clauses met; observation resolution follows the change commit.

Phases: plan -> plan-review -> plan -> plan-review -> proceed -> invariants -> review -> verify
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Clarified the second plan-review round in `.rig/playbooks/workflow.md` step 2: when a second-round must-fix arrives, apply it in the plan, then mark `plan-review` with `--status ok` and a note that the two-round budget forbids a third verdict round. The loop-budget line now names the same second-round action and says a second fail mark reaches the cap and stops. `tests/rig-graph.test.mjs` pins both sentences; the new step-2 assertion failed before the workflow edit and passed after it. `CHANGELOG.md` `[Unreleased]` records TASK-69.

Verification: `node --test tests/rig-graph.test.mjs` 13 pass; `npm run check` exit 0 (441 tests pass, typecheck clean, observations 10 files 0 problems); `observe.py check` exit 0; `check-plan TASK-69` exit 0; `git diff --check` exit 0. Automatic upgrade from observation `20261224T084730Z-final-round-plan-review-must-fix-has-no-recorded-next-step-u`; its resolution is committed after this change commit.
<!-- SECTION:FINAL_SUMMARY:END -->
