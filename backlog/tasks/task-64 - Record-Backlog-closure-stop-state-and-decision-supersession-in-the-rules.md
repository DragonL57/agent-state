---
id: TASK-64
title: Record Backlog closure, stop state, and decision supersession in the rules
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-23T15:13:00Z'
updated_date: '2026-12-23T15:57:00Z'
labels: []
dependencies: []
priority: medium
type: docs
ordinal: 61000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
An audit of the rig's rules found four record-lifecycle gaps: the workflow never closes the Backlog task from plan through Done, a run stopped at a stop condition records only a ledger mark, accepted decisions have no supersession rule although decision-3 was edited to note a partial supersession, and the loop trail sits in {{AGENT_STATE}}/decisions/ beside the tracked backlog/decisions/ home. Fix all four in the playbooks and pin them with a regression test.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 workflow.md step 1 marks the Backlog task in progress and assigns it, step 8 checks met criteria with --check-ac, appends verification evidence with --append-notes, and writes the final summary with --final-summary, and step 9 marks the task Done before the commit.
- [x] #2 workflow.md step 3 records the stop obstacle, options, and next action in the task notes with --append-notes before mark stop.
- [x] #3 docs.md records the task code in a decision's Context, requires a new decision naming the one it supersedes, marks the old record superseded with backlog decision edit, and forbids rewriting the Decision section of an accepted record.
- [x] #4 loop.md and .gitignore use {{AGENT_STATE}}/loops/<slug>.tsv for the loop trail and ignore /loops/, leaving backlog/decisions/ as the only decisions home.
- [x] #5 tests/rig-records.test.mjs pins the four rules; CHANGELOG.md and a decision record document the change; npm run check passes.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-64 plan: record task closure, stop state, decision supersession, and the loop trail path

## Context and interpretation

The rules audit found four record-lifecycle gaps; the owner approved fixing items 1-4 and left items 5-6 (a receiver read-back rule and the missing mutation-statistic citation) out of this change.

In scope: the four rule edits, one regression test file, a changelog entry, and one decision record. Out of scope: items 5-6, a tutorial documentation mode, Backlog Definition of Done items, backfilling task codes into old decisions, and editing decision-3 (historical records stay untouched).

Defaults recorded:

- Assignee placeholder is `@your-name`, matching `backlog instructions task-execution`; the bracketed fields reuse the placeholder form step 1 and step 8 already carry.
- The stop note is one `--append-notes` value in the form "Stopped: <obstacle>; options: <choices>; next: <action>".
- The loop trail moves to `{{AGENT_STATE}}/loops/<slug>.tsv`; `/loops/` replaces `/decisions/` in `.gitignore`.
- Backlog's own guides keep the detailed procedure; the workflow names the commands and the moment only.
- Every new Backlog command in the workflow is scoped to "Where the repository has `backlog/`", matching line 75's existing scope so a no-backlog repository keeps the mark path without the CLI calls.

Plan-review round 2 verdict: clean with one minor, applied here. Plan-review round 1 corrections applied: W, D, and L get targeted checks so each passes on its own rule before the others land; test 1 asserts the step 8 phrases separately; the new Backlog commands are scoped to repositories with `backlog/`; the docs.md sentence forbids rewriting after the record is made; N adds the `## Alternatives` heading before filling it.

## Files

- `.rig/playbooks/workflow.md`: steps 1, 3, 8, and 9.
- `.rig/playbooks/docs.md`: one paragraph after the decision-creation paragraph.
- `.rig/playbooks/loop.md` and `.gitignore`: the trail path.
- `tests/rig-records.test.mjs`: new regression test.
- `CHANGELOG.md`: Unreleased entry for TASK-64.
- `backlog/decisions/decision-12 - Record-task-closure-stop-state-decision-supersession-and-the-loop-trail-path.md`: fill the created record and add the `## Alternatives` heading.

## Unit steps

### T — regression test (written by the orchestrator at step 4)

Write `tests/rig-records.test.mjs` with four tests, each reading the rule file and flattening whitespace the way `tests/rig-handoff.test.mjs` does. Name the tests so each targeted check below matches only its own:

- `the workflow marks the Backlog task in progress, finalizes it, and closes it`
- `workflow step 3 records the stop obstacle, options, and next action before mark stop`
- `docs.md supersedes an accepted decision instead of rewriting it`
- `the loop trail lives under loops and backlog decisions stays the only decisions home`

Test 1 asserts these exact phrases after whitespace flattening:

- workflow.md step 1: "then start it with `backlog task edit <id> -s "In Progress" -a @your-name`, record the plan with `backlog task edit <id> --plan "<steps>"`, and record the acceptance criteria with `--ac`."
- workflow.md step 8: check each met criterion with `backlog task edit <id> --check-ac <n>`; append the verification evidence with `--append-notes`; write the final summary with `--final-summary` (assert the three clauses as three separate substrings).
- workflow.md step 9: mark the task done with `backlog task edit <id> -s "Done"` — assert its index precedes the index of "Land the work as one local commit without asking" in the same step.

Test 2 asserts workflow.md step 3 contains: Where the repository has `backlog/`, record the obstacle, options, and next action in the task notes with `backlog task edit <id> --append-notes "Stopped: <obstacle>; options: <choices>; next: <action>"` before `mark stop`. — assert the append-notes phrase sits before the `mark stop --task` command in the same step.

Test 3 asserts docs.md contains these three sentences:

- Record the task code in the decision's Context.
- When a later decision changes an accepted decision, create a new decision naming the one it supersedes and mark the old record `backlog decision edit <id> -s superseded`.
- After a decision is recorded, do not rewrite its Decision section.

Test 4 asserts loop.md contains `{{AGENT_STATE}}/loops/<slug>.tsv` and does not contain `{{AGENT_STATE}}/decisions/`; `.gitignore` has a `/loops/` line and no `/decisions/` line.

Check: `node --test tests/rig-records.test.mjs` fails all four before the rule edits.

### W — workflow.md

- Step 1: replace "then record the plan with `backlog task edit <id> --plan "<steps>"` and the acceptance criteria with `--ac`" with "then start it with `backlog task edit <id> -s "In Progress" -a @your-name`, record the plan with `backlog task edit <id> --plan "<steps>"`, and record the acceptance criteria with `--ac`".
- Step 3: before "At a stop condition in `AGENTS.md`, record `mark stop` as the alternative:", add one sentence: "Where the repository has `backlog/`, record the obstacle, options, and next action in the task notes with `backlog task edit <id> --append-notes "Stopped: <obstacle>; options: <choices>; next: <action>"` before `mark stop`." Keep the existing "At a stop condition..." paragraph and command line unchanged.
- Step 8: append after "Do this once the change is verified.": "Where the repository has `backlog/`, check each met criterion with `backlog task edit <id> --check-ac <n>`, append the verification evidence with `--append-notes`, and write the final summary with `--final-summary`."
- Step 9: before "Land the work as one local commit without asking, made with `git commit` or `agent-state snapshot`;", add one sentence: "Where the repository has `backlog/`, mark the task done with `backlog task edit <id> -s "Done"`." Leave the rest of the step unchanged.

Check: `node --test --test-name-pattern "workflow" tests/rig-records.test.mjs`.

### D — docs.md

Add after the decision-creation paragraph:

Record the task code in the decision's Context. When a later decision changes an accepted decision, create a new decision naming the one it supersedes and mark the old record `backlog decision edit <id> -s superseded`. After a decision is recorded, do not rewrite its Decision section.

Check: `node --test --test-name-pattern "docs.md" tests/rig-records.test.mjs`.

### L — loop trail path

- `.rig/playbooks/loop.md` line 15: replace the token `{{AGENT_STATE}}/decisions/<slug>.tsv` with `{{AGENT_STATE}}/loops/<slug>.tsv` and keep every other word of the line.
- `.gitignore`: replace the `/decisions/` line with `/loops/`.

Check: `node --test --test-name-pattern "loop trail" tests/rig-records.test.mjs`.

### N — changelog and decision record

- `CHANGELOG.md` under `## [Unreleased]`, before the TASK-61 heading: a `### TASK-64 ...` heading with one bullet per changed file group (workflow, docs, loop and .gitignore, test and decision record).
- In `decision-12`: add the `## Alternatives` heading after `## Consequences`, then fill Context (TASK-64, the four gaps, decision-3's partial supersession note), Decision (the four rules, each one line), Consequences (tests pin them; Backlog guides keep the detailed procedure), and Alternatives (keep only upstream Backlog guidance; rewrite accepted decisions in place; keep the trail under decisions/; add a receiver read-back rule now).

Check: `npm run check`.

### Graph

```rig-graph
T | files=tests/rig-records.test.mjs | waits=none | check=node --test tests/rig-records.test.mjs | isolation=shared | turns=30
W | files=.rig/playbooks/workflow.md | waits=T | check=node --test --test-name-pattern "workflow" tests/rig-records.test.mjs | isolation=shared | turns=40
D | files=.rig/playbooks/docs.md | waits=T | check=node --test --test-name-pattern "docs.md" tests/rig-records.test.mjs | isolation=shared | turns=40
L | files=.rig/playbooks/loop.md,.gitignore | waits=T | check=node --test --test-name-pattern "loop trail" tests/rig-records.test.mjs | isolation=shared | turns=40
N | files=CHANGELOG.md,backlog/decisions/decision-12 - Record-task-closure-stop-state-decision-supersession-and-the-loop-trail-path.md | waits=W,D,L | check=npm run check | isolation=shared | turns=40
```

Fan-out: T first; W, D, L after T in one message; N after W, D, L in one message.

Done when: `npm run check`
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Launch baseline: HEAD c3fb948; pre-launch untracked files are TASK-64 task file, decision-12 record, and tests/rig-records.test.mjs. Plan review round 1 (spec-reviewer): changes needed, 1 must-fix (W/D/L checks each ran npm test over all four failing tests) and 4 minors (step 8 clauses; no-backlog scope; docs.md sentence scope; decision-12 Alternatives heading), all fixed in the plan. Round 2: clean with 1 minor (step 9 done clause placed before the commit clause and pinned by test 1), applied. Budget 12 turns each round, used 8 and 10. Dispatched units W, D, L in one message after the orchestrator wrote tests/rig-records.test.mjs (4 failing invariants, exit 1).

Review round 1 (one message, 4 reviewers, budget 20 turns each): spec-reviewer clean (19/20 turns, 6.1 min, no findings); taste-reviewer clean with 4 minor findings (9/20 turns, 4.6 min: @your-name placeholder, missing with in docs.md, unclear deferral reason, duplicate test fact in decision-12); docs-reviewer clean (20/20 turns, 3.0 min, no findings); test-reviewer clean with 4 minor findings (5/20 turns, 3.8 min: endsWith brittleness, commit-sentence anchor, narrow .gitignore check, missing scope-prefix assertions). No must-fix, no user decisions. All 8 minors accepted and fixed by one implementer (40/40 turns): @thelong handle in workflow/docs/CHANGELOG/decision/tests, with preposition, decision-12 wording and removed duplicate Decision bullet, stronger test assertions. No correction check required (no must-fix); verified after fixes with npm run check and check-plan. Timed-out commands: none.

Verification: npm run check exit 0 (393 tests pass, 0 fail, 0 skipped; tsc --noEmit clean; observations 0 files, 0 problems); node --test tests/rig-records.test.mjs exit 0 (4 pass, 0 fail); python3 -I tools/riglog.py check-plan TASK-64 exit 0; git diff --check clean. Done when: npm run check met. Checks did not cover: live review of a future session following the new workflow sentences (no runtime session exercised them); README workflow rows remain true because wording of steps 1/3/8/9 kept the same headings and added commands only.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added four record-lifecycle rules and pinned them with tests: workflow.md step 1 starts and assigns the Backlog task, step 3 writes the stop obstacle/options/next action to the task notes before mark stop, step 8 checks met criteria, appends verification evidence, and writes the final summary, and step 9 marks the task Done before the local commit (each scoped to repositories with backlog/); docs.md records the task code in a decision's Context, requires a new decision naming the one it supersedes with the old record marked superseded, and forbids rewriting a recorded Decision section; loop.md and .gitignore move the loop trail to loops/<slug>.tsv and ignore /loops/. Reviewers: spec clean, taste clean (4 minors fixed), docs clean, test clean (4 minors fixed). Verified npm run check exit 0 (393 pass), check-plan exit 0.
<!-- SECTION:FINAL_SUMMARY:END -->
