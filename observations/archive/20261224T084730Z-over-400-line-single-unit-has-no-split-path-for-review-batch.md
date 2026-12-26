+++
title = "Over-400-line single unit has no split path for review batches"
date = 2026-12-24
targets = ["playbook:review"]
kind = "gap"
status = "done"
task = "TASK-66"
resolution = "Added large-diff splitting, coverage, and provisional-verdict guidance in framework/verification.md through decision-20."
resolved = 2026-12-26
+++

## What happened

TASK-66 changed 1407 lines across one unit U (tools/riglog.py, tests, playbooks, README, CHANGELOG, decision). `.rig/playbooks/review.md` step 1 and `.rig/playbooks/reviewing.md` E1 cap a review round at 400 changed lines and say to split an over-cap diff into under-cap batches "by unit or stream". A single unit cannot be split by unit, so the orchestrator launched six reviewers in one message over two batches split by concern: batch A (tools/riglog.py plus the docs) and batch B (tests/riglog.test.mjs and tests/rig-graph.test.mjs). The test-reviewer marked its verdict provisional because its scoped diff was 1023 changed lines, above the 400-line cap, although it read every line.

## The generalizable rule

When one unit's diff exceeds the 400-line cap, the rule needs a split path that is not "by unit": split by file or concern into batches that each fit the cap, and say which split is unavailable and why.

## Proposed change

One line in `.rig/playbooks/review.md` step 1 and `.rig/playbooks/reviewing.md` E1: when a single unit exceeds the cap, split its files by concern into under-cap batches, each with its own verdict; a reviewer that reads an over-cap batch marks its verdict provisional.

## Evidence

- TASK-66 working diff at review round 1: 1312 changed lines, one unit U; `git diff --numstat` at review round 2: 1407 insertions.
- TASK-66 task notes, review round 1: six reviewers over batch A (behavior+docs) and batch B (tests).
- tests/rig-graph.test.mjs and tests/rig-graph.test.mjs review briefs: test batch 1023 changed lines; taste-tests verdict "clean (provisional)" and spec-tests "clean" with E1 noted as unverified.
