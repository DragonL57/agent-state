---
id: TASK-67
title: >-
  Speed up plan review by scoping spec-reviewer reads and adding a plan-review
  card
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-24T08:47:00Z'
updated_date: '2026-12-25T06:56:00Z'
labels: []
dependencies: []
references:
  - >-
    observations/20261223T190817Z-plan-review-spends-minutes-on-unconditional-universal-playbo.md
priority: high
ordinal: 64000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Blocked automatic-upgrade cluster from open observation 20261223T190817Z-plan-review-spends-minutes-on-unconditional-universal-playbo.md (task TASK-65). Evidence: plan-only spec review round 1 took 704.1s, 43 tool uses, 255.2k tokens (9 of 12 turns) against 59.2s, 6 tool uses, 28.0k tokens for the narrow correction check; review-wide spec 306.6s, test 356.8s, docs 172.9s, taste 172.2s. pi/agents/spec-reviewer.md requires docs.md, product.md, security.md, and performance.md plus reviewing.md before a plan-only review, and the plan-review brief sends the whole task instead of a short card. Proposed change: make the plan-only path read reviewing.md and only the playbooks the plan routes, keep the full universal read for diff reviews that touch those concerns; add a short plan-readiness card template to workflow step 1 and a Check: line to the plan review brief. Larger edit than the automatic-upgrade gate allows: needs the owner's read and a normal plan/review cycle.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 `pi/agents/spec-reviewer.md` plan-only path reads `reviewing.md` and only the playbooks the plan routes, with the plan-readiness card as its input; a diff review keeps the four universal playbook reads.
- [x] #2 .rig/playbooks/workflow.md step 1 defines a fenced plan-readiness card template of at most 12 lines with the named fields, and step 2 plus `.rig/playbooks/review.md` put the card and a `Check:` line in the plan-review brief template.
- [x] #3 tests/rig-graph.test.mjs pins the exact read line, scope sentence, card block and 12-line cap, brief lines, and workflow step 2 sentence.
- [x] #4 CHANGELOG.md [Unreleased] carries the ### TASK-67 entry.
- [x] #5 npm run check passes.
- [ ] #6 Observation 20261223T190817Z is resolved after the change commit and its resolution move is committed.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-67 plan: scope the plan-only spec review and add a plan-readiness card

## Context and interpretation

Open observation `20261223T190817Z-plan-review-spends-minutes-on-unconditional-universal-playbo.md` records that a spec review of a plan on TASK-65 round 1 took 704.1s across 43 tool uses and 255.2k tokens, against 59.2s, 6 tool uses, and 28.0k tokens for the narrow correction check. `pi/agents/spec-reviewer.md` required the four universal playbooks (`docs.md`, `product.md`, `security.md`, `performance.md`) plus `reviewing.md` on every review, including a plan review, and the plan-review brief carried the whole task rather than a short card. The ledger puts `plan` -> `plan-review` transitions at 102.5 minutes across 12 transitions (median 7.0, max 23.0), and `plan` -> `plan` rework at 45.0 minutes across 2.

In scope: (1) the plan-review path in `pi/agents/spec-reviewer.md` reads `reviewing.md` and only the playbooks the plan routes, while a diff review keeps the full universal read; (2) a plan-readiness card template with a 12-line cap in workflow step 1; (3) a `Plan-readiness card:` line and a `Check:` line in the review brief template, workflow step 2, and `review.md` step 2; (4) pinned tests, a decision record, a CHANGELOG entry, and resolving the observation after the commit.

Out of scope: changing `tools/riglog.py`, reviewer roles or budgets, `pi/AGENTS.md`, and the fan-out redesign tracked separately.

## Routed playbooks and skills

- `instruction-craft`: edit the agent and playbook wording with condition-first sentences.
- `agentic-system-design`: the change narrows the context a gate reads and keeps the reviewer role independent.
- `product.md`: changes the plan-review flow and the spec-reviewer AI agent's behavior; the product sketch is below.
- `performance.md`: the task changes a review latency path; the performance sketch is below.
- `docs.md`, `writing.md`: the changelog, decision record, and playbook records.
- `reviewing.md`: the reviewer contract and report format; the reviewer read stays unconditional.
- `testing.md`: one assertion set that fails before the edit and passes after.
- `parallel.md`: one unit; the agent rule, the card, the brief line, and their pins are one deliverable.

`security.md` is not routed by this task: it touches no authentication, authorization, secrets, untrusted input, network exposure, crypto, personal data, new dependency, or host exposure. The diff-review read path in `pi/agents/spec-reviewer.md` still names all four universal playbooks.

## Product sketch

- User and job: the orchestrator running a plan review wants a reliable verdict on the plan quickly enough to keep the run moving.
- Current workaround: the spec reviewer reads four universal playbooks plus `reviewing.md` and receives the whole task (TASK-65 round 1: 704.1s, 43 tool uses, 255.2k tokens).
- Smallest end-to-end outcome: a plan review reads `reviewing.md`, only the playbooks the plan routes, and a plan-readiness card of at most 12 lines, with a `Check:` line naming the plan gate result in the brief.
- Non-goals: no reviewer role change, no budget change, no runtime behavior change, no live timing run in this task.
- Success signal: the new pins show the plan-review read set, the card cap, and the brief fields; the next plan review's transcript is compared against the TASK-65 baseline.
- Failure path: a plan review still reads un-routed playbooks or the brief lacks the card or `Check:` line; the new test fails on the text, and a missed routed concern appears as a plan-review finding.

## Performance sketch

- Workload: one spec review of a Backlog task plan of TASK-67's size; the recorded baseline is TASK-65 round 1 in observation `20261223T190817Z`.
- Baseline: 704.1s wall, 43 tool uses, 255.2k tokens, 9 of 12 turns on TASK-65 round 1; the narrow correction check took 59.2s, 6 tool uses, 28.0k tokens. Source: TASK-65 ledger timings recorded in this host's ledger as observation `20261223T190817Z` Evidence lists them; the observation names no raw transcript command, so the baseline command is UNVERIFIED and not re-run here.
- Budget: structural target - a plan review reads `reviewing.md` plus only the routed playbooks and a card of at most 12 lines; the 12-line cap and the read set are asserted by tests now, and the wall-time reduction is not measured here.
- Hot path: the four unconditional playbook reads and the whole-task brief are the startup work before any finding: 4 distinct files, one read call each per review (4 calls), plus 1 review contract read; share per file is UNVERIFIED. On TASK-65 round 1 the whole review took 704.1s against 59.2s for the narrow correction check (9.1x).
- Order: structural first - remove un-routed reads on the plan-review path and bound the brief input with the card and `Check:` line; constant-factor wording changes wait until the read surface is cut.
- Scale: one plan only; at most eight active subagents per round (four baseline roles); no queue, pool, cache, or retry added; a 10x larger task still gets the same card cap and routed reads.
- Evidence: `node --test tests/rig-graph.test.mjs && npm run check`; the behavior check keeps the product, security, and performance tests passing on the diff-review `Read ` line; memory is not applicable.

Defaults recorded:

- Live timing is not measured in this task. Options: (a) compare the next plan review's transcript turns, tool uses, and tokens against the TASK-65 baseline (chosen; cost one transcript read; the claim stays unverified until then); (b) run a before-and-after pair on the old and new agent definitions (cost two extra 12-turn plan reviews and a throwaway rendered agent file); (c) measure nothing. The user can ask for (b) instead.
- Observation line 4, "Keep fan-out reviewers assigned by disjoint concern or file batch, not copies of the same check": `review.md` step 1 already bans launching every role and spawning a reviewer per unit, file, or finding, and assigns roles by concern; the over-400-line single-unit split path is the separate open observation `20261224T084730Z`. No new rule in TASK-67; archive the observation with a note naming that rule and the open follow-up. Alternative: add a sentence to `review.md` now, or file a duplicate observation.
- Keep the four universal playbook paths on the spec-reviewer `Read ` line so the product, security, and performance tests keep their contract pins, but make them conditional (`on a diff review`) and add the unconditional `reviewing.md` read and the plan-review routed read.
- Resolve observation `20261223T190817Z` after the change commit and commit the resolution move.

## Exact wording

- `pi/agents/spec-reviewer.md` description: `Read-only adversarial review of a diff or plan for scope.`
- `pi/agents/spec-reviewer.md` `Read ` line, one physical line: `Read `{{AGENT_STATE}}/.rig/playbooks/reviewing.md` before every review; on a diff review also read `{{AGENT_STATE}}/.rig/playbooks/docs.md`, `{{AGENT_STATE}}/.rig/playbooks/product.md`, `{{AGENT_STATE}}/.rig/playbooks/security.md`, and `{{AGENT_STATE}}/.rig/playbooks/performance.md`; on a plan review read the playbooks the plan routes and no other playbooks, and judge the supplied plan-readiness card.`
- `pi/agents/spec-reviewer.md` scope sentence: `For a plan review, judge the supplied plan-readiness card and the plan against S1, S2, and S4 and the routed checks S6, S7, and S8; there is no diff to trace.`
- `pi/agents/spec-reviewer.md` check preamble: `Then judge the diff, or the plan on a plan review, on the eight checks in scope.`
- `.rig/playbooks/workflow.md` step 1: `The plan carries a plan-readiness card of at most 12 lines as a fenced block at the start of its plan, one field per line:` followed by this fenced block (10 lines):
```text
Goal: <one sentence>
Scope: <what the change does>
Requirements: <acceptance criterion id and requirement>
Files: <each owned path: the change>
Units and waits: <unit IDs, waits, and the Fan-out line>
Routed playbooks: <playbook paths and skills>
Defaults: <open decision and chosen default>
Out of scope: <non-goals>
Risks: <unverified assumptions and known limits>
Checks: <done-when and routed check commands>
```
- `.rig/playbooks/workflow.md` step 2: `Send the plan-review brief through the template in `{{AGENT_STATE}}/.rig/playbooks/review.md`: it carries the plan's plan-readiness card and a `Check:` line naming the `check-plan` gate result (`gate skipped: no backlog/` when the repository has no `backlog/`), not the whole task.`
- `.rig/playbooks/review.md` step 2: `For a plan review, put the plan's plan-readiness card and a `Check:` line naming the `check-plan` gate result (`gate skipped: no backlog/` when the repository has no `backlog/`) in the brief, following the template below; do not paste the whole task.`
- `.rig/playbooks/review.md` brief template lines after `Task and specification:`: `Plan-readiness card: <the plan's card for a plan review; omitted for a diff review>` and `Check: <command> -> exit <code>: <result line>`.

## Files

- `pi/agents/spec-reviewer.md`: conditional read line, plan-review scope sentence, checks preamble and wording.
- `.rig/playbooks/workflow.md`: plan-readiness card template in step 1, card + `Check:` brief sentence in step 2.
- `.rig/playbooks/review.md`: `Plan-readiness card:` and `Check:` lines in the brief template and the plan-review brief sentence in step 2.
- `tests/rig-graph.test.mjs`: owner-scoped pins for the read line, scope sentence, card block and cap, brief lines, workflow step 2 sentence, and CHANGELOG entry.
- `tests/rig-product-rules.test.mjs`, `tests/rig-security-rules.test.mjs`, `tests/rig-performance-rules.test.mjs`: updated check preamble pin.
- `backlog/decisions/decision-16 - Scope-plan-review-reads-and-add-a-plan-readiness-card.md`: decision record.
- `CHANGELOG.md`: `### TASK-67` under `## [Unreleased]`.

### Graph

```rig-graph
U | files=pi/agents/spec-reviewer.md,.rig/playbooks/workflow.md,.rig/playbooks/review.md,tests/rig-graph.test.mjs,tests/rig-product-rules.test.mjs,tests/rig-security-rules.test.mjs,tests/rig-performance-rules.test.mjs,backlog/decisions/decision-16 - Scope-plan-review-reads-and-add-a-plan-readiness-card.md,CHANGELOG.md | waits=none | check=npm run check | isolation=shared | turns=20
```

Fan-out: one unit, because the agent reads, the card, the brief line, and their pins are one deliverable.

## Steps

1. Edit the tests first and watch the new pins fail.
2. Edit `pi/agents/spec-reviewer.md`: description, conditional read line, plan-review scope sentence, and diff/plan wording.
3. Edit `.rig/playbooks/workflow.md` step 1 with the card block and step 2 with the brief sentence.
4. Edit `.rig/playbooks/review.md` step 2 and the brief template with the two lines.
5. Add `backlog/decisions/decision-16` and the `### TASK-67` CHANGELOG entry.
6. Review the plan with `spec-reviewer` (plan review, 12 turns) before editing code; review the landed diff with the baseline `spec-reviewer` and `taste-reviewer` plus `docs-reviewer` (documented rule changed) and `test-reviewer` (tests changed); fix valid findings and run the correction checks.
7. Run `npm run check`; confirm the new assertions pass and the suite, typecheck, and observation check are clean.
8. Mark TASK-67 Done, commit with the TASK-67 code, resolve the observation with `observe.py resolve ... --status done --archive`, commit the resolution move, and run `observe.py check`.

Done when: node --test tests/rig-graph.test.mjs && npm run check
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Review round 1 (working diff, one batch under the 400-line cap; four reviewers launched in one message):
- spec-reviewer: changes needed; 127.0s, 24 tool uses, 9/20 turns. Must-fix: the plan Baseline line claimed observation 20261223T190817Z cites a transcript path and raw command it does not; the plan now records the TASK-65 ledger timings and marks the baseline command UNVERIFIED. User decision: live timing deferred; default (a) applied (claim stays UNVERIFIED). Minor: none.
- docs-reviewer: changes needed; 137.2s, 19 tool uses, 9/20 turns. Must-fix: (1) "Then judge the diff on eight checks." contradicted the plan-review scope; now "Then judge the diff, or the plan on a plan review, on the eight checks in scope." with the product, security, and performance pins updated; (2) no decision record; added backlog/decisions/decision-16. Minors fixed: diff/plan wording across spec-reviewer.md, the gate-skipped no-backlog clause in both brief sentences, one term "plan review".
- taste-reviewer: clean; 72.6s, 14 tool uses, 5/20 turns. Minors fixed: checks preamble wording, Read-line "no other playbooks", card Scope field, CHANGELOG behavior wording, tests split per owning file.
- test-reviewer: clean; 146.9s, 21 tool uses, 8/20 turns. Minors fixed: tests split and sliced to step 1, step 2, and the Brief template; card fields asserted by name prefixes and the 12-line cap; CHANGELOG token test added. User decision: speed claim wording; default (a) applied, CHANGELOG states live timing is unmeasured and the claim stays UNVERIFIED.
Correction checks (8 turns each, one message): spec-reviewer clean (48.0s, 11 tool uses), docs-reviewer clean (24.2s, 11 tool uses), test-reviewer clean (78.8s, 14 tool uses), taste-reviewer clean (65.7s, 14 tool uses). Minor fixes after the checks: S7 reads "Check the change against security.md" with the security pin updated, the card regex anchors to the card sentence, and the task plan exact wording is synced to the landed text and ASCII-only.
Plan review timing (old universal read path): round 1 157.9s, 20 tool uses, 74.4k tokens, 6 turns; round 2 176.5s, 40 tool uses, 114.3k tokens, 12 turns. Verification: node --test tests/rig-graph.test.mjs 17/17 pass; npm run check exit 0: 453 tests pass, tsc clean, observations 3 files 0 problems; python3 -I tools/riglog.py check-plan TASK-67 exit 0.
Phases: plan -> plan-review -> plan -> plan-review -> proceed -> review -> verify
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Scoped the spec-reviewer plan-review read path and added a bounded plan-readiness card to plan reviews. `pi/agents/spec-reviewer.md` reads `reviewing.md` before every review; a diff review keeps the four universal playbook reads (`docs.md`, `product.md`, `security.md`, `performance.md`), while a plan review reads only the playbooks the plan routes and judges the supplied plan-readiness card against S1, S2, S4, and the routed S6-S8 checks with no diff to trace. The checks preamble and closing line cover a diff or a plan, and S7 reads "Check the change against `security.md`". `.rig/playbooks/workflow.md` step 1 defines the 12-line, ten-field card template; step 2, `.rig/playbooks/review.md` step 2, and the Brief template carry the card and a `Check:` line with the `check-plan` gate result (or `gate skipped: no backlog/`). Added `backlog/decisions/decision-16` and the `### TASK-67` CHANGELOG entry. Tests pin the read line, scope sentence, checks preamble, card fields and cap, brief lines, workflow step 2 sentence, and CHANGELOG entry, and the product/security/performance pins track the new preamble.

Plan review: round 1 spec-reviewer changes needed (4 must-fix; plan revised with exact wording, fenced card template, product and performance sketches); round 2 clean. Implementation review: spec-reviewer changes needed (1 must-fix: the plan Baseline line claimed an observation transcript command that did not exist; fixed), docs-reviewer changes needed (2 must-fix: diff-only check sentence and missing decision record; fixed), taste-reviewer clean with 5 minors fixed, test-reviewer clean with 3 minors fixed and default (a) applied to the CHANGELOG wording. Correction checks: all four reviewers clean. Remaining correction minors (S7 wording, card regex anchor, plan exact-wording sync and ASCII) applied after. Verification: `node --test tests/rig-graph.test.mjs` 17/17 pass; `npm run check` exit 0 (453 tests pass, tsc clean, observations 3 files 0 problems); `python3 -I tools/riglog.py check-plan TASK-67` exit 0; `git diff --check` exit 0. Observation 20261223T190817Z resolved after the change commit. Not covered: live review timing is not measured; the speed claim stays UNVERIFIED until a plan review runs with the new read set.
<!-- SECTION:FINAL_SUMMARY:END -->
