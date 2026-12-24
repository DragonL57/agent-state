+++
title = "Final-round plan-review must-fix has no recorded next step under the cap"
date = 2026-12-24
targets = ["playbook:workflow"]
kind = "gap"
status = "done"
task = "TASK-66"
resolution = "workflow step 2 and the loop-budget line now record the second-round path: apply the reviewer's must-fix in the plan, mark plan-review with --status ok and a note that the two-round budget forbids a third verdict round, while a second fail mark reaches the cap; tests/rig-graph.test.mjs pins both sentences (commit 536b823). (commit 536b823)"
resolved = 2026-12-24
+++

## What happened

TASK-66 plan review round 1 returned six must-fix findings, so the run re-entered step 1 and marked `plan-review --status fail`. The round-2 correction check of the revised plan returned one must-fix (the fail-cap stop payload was undefined) and three minors. `.rig/playbooks/workflow.md` says a must-fix verdict re-enters step 1 for at most two rounds and "reaching the cap stops at a stop condition in `AGENTS.md`", and `tools/riglog.py next` treats two fail marks as the cap, while step 2 says to fix what reviewers find and continue without a user gate. The orchestrator applied the one-sentence fix and the minors in the plan, recorded `plan-review --status ok` with a note that no third review round ran under the two-round budget, and continued.

## The generalizable rule

At the final budgeted round, a correction-check must-fix has no recorded next step: applying it in the plan with a note and no further review round is what happened, but the playbook and `next` read as if the cap stops.

## Proposed change

One line in `.rig/playbooks/workflow.md` step 2: at the second round, apply the reviewer's must-fix in the plan with a note recording that no further review round runs under the two-round budget, and record `plan-review` ok; a third verdict round is what the cap forbids.

## Evidence

- TASK-66 ledger: plan -> plan-review(fail) -> plan -> plan-review(ok) -> proceed; ledger mark at 2026-12-24T07:24:04Z records the round-2 corrections.
- TASK-66 plan review round 2 report (spec-reviewer, 236.2s, Turns 6/8): changes needed, one must-fix on the fail-cap stop payload.
- `.rig/playbooks/workflow.md` "The run graph" loop budget and step 2; `tools/riglog.py` `base_next_state` fail-count cap.
