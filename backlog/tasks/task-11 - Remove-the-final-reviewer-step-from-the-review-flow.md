---
id: TASK-11
title: Remove the final-reviewer step from the review flow
status: Done
assignee:
  - '@omp'
created_date: '2026-12-13T14:53:58Z'
updated_date: '2026-12-13T15:11:22Z'
labels: []
dependencies: []
priority: medium
ordinal: 11000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The review flow schedules final-reviewer on large changes, end-to-end risk, and every sensitive path, and the final pass costs 40 turns. The owner wants the step gone. The agent definition stays available like fallback-runner; no model pinning or installer change.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 review.md no longer schedules final-reviewer and sends correction deltas only to the reviewers that raised them
- [x] #2 shared/AGENTS.md drops the deep-review bullet, the final-reviewer add clause, and the final-reviewer correction recipient
- [x] #3 HARNESS.md's sensitive-path rule requires the user's own read, not final-reviewer
- [x] #4 Both copies of docs-reviewer and uiux-reviewer stop referencing final-reviewer
- [x] #5 workflow.md drops the deep-review clause and the CHANGELOG records the removal under [Unreleased]
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
## Files

- `rig/.rig/playbooks/review.md`: drop the `final-reviewer` bullet, the deep-review sentence, "40 for final review" from the budget line, "and `final-reviewer`" from the correction delta, the final-review sentence, and the "docs before final" ordering. Step 1 keeps "the user reads a sensitive-path change" and "keep each reviewer to its role".
- `rig/.rig/playbooks/reviewing.md`: A3 names the reviewers a documented rule and a behavior change add, and says the user reads a sensitive-path change.
- `shared/AGENTS.md`: drop the deep-review bullet; the correction delta goes to the reviewers that raised it; the add-reviewer bullet keeps `test-reviewer` and `docs-reviewer` only.
- `HARNESS.md`: the sensitive-path rule takes the user's own read.
- `rig/agents/docs-reviewer.md` and `shared/agents/docs-reviewer.md`: the description and body drop "before final review".
- `rig/agents/uiux-reviewer.md` and `shared/agents/uiux-reviewer.md`: drop the `final-reviewer` ownership clause.
- `rig/.rig/playbooks/workflow.md`: step 6 reviews without "the deep review".
- `CHANGELOG.md`: `[Unreleased]` under TASK-11.

## Decisions and defaults

- The step goes; the agent definition and its model pinning stay, available like `fallback-runner`. Deleting the role would also edit `rig/models.sh`, `rig/install.sh` and about 40 assertions in `rig/tests/test_install.sh`; that is a separate deletion.
- The kept agent owns F1/F2/F3 for a manual launch; a standard run no longer traces the end-to-end user path. The owner removed the step, so no other reviewer absorbs it.
- This change touches `shared/AGENTS.md`. By the rule being removed it would owe `final-reviewer`; the owner removed that step, so it runs spec, taste and docs instead, and the user reads the diff.

## Steps

1. Edit `review.md`, `reviewing.md`, `AGENTS.md`, `HARNESS.md`, `workflow.md`; check: read back.
2. Edit the four agent copies; check: the shared and rig bodies match after the token prefix.
3. Add the changelog entry; check: read back.
4. Run the scoped greps below.

## Scope

Out of scope: deleting the agent, its model pins, installer text and test assertions; the host renders.

Done when: `git grep -n -E 'final-reviewer|final review|deep review' -- rig/.rig/playbooks/review.md rig/.rig/playbooks/reviewing.md shared/AGENTS.md HARNESS.md rig/agents/docs-reviewer.md shared/agents/docs-reviewer.md rig/agents/uiux-reviewer.md shared/agents/uiux-reviewer.md` prints nothing; `git grep -n 'final-reviewer' -- rig/.rig/playbooks/workflow.md CHANGELOG.md` prints only the workflow specialist list and the changelog entries; and a read-back shows `review.md` step 1 carrying the user's sensitive-path read.

Slices: B only (one rule restated in prose).
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Plan review (spec-reviewer, 7 of 12 turns): 2 must-fix, 1 minor, 1 user decision. Accepted: reviewing.md A3 and the user's sensitive-path read stay in review.md step 1; the exit condition is two scoped greps instead of a repo-wide one. The user decision resolves to the plan default: the kept agent owns its scopes for manual launches; a standard run drops the end-to-end trace.

Review cost, TASK-11. Plan review: 7 of 12 turns, 7m08s, no timed-out commands. spec-reviewer: 13 of 20 turns, 5m54s, no timed-out commands; clean, 2 minor (the HARNESS.md pointer in review.md; this note). taste-reviewer: 12 of 20 turns, 3m30s, no timed-out commands; clean, 1 minor (the same pointer). docs-reviewer: 15 of 20 turns, 4m35s, no timed-out commands; clean, 1 minor (the same pointer). Landed: review.md step 1 now reads "The user reads a change touching a path on the sensitive-path list in HARNESS.md."
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Removed the final-reviewer step from the flow. review.md no longer schedules it, a correction delta goes only to the reviewers that raised it, and the deep-review trigger, the 40-turn budget, the final-pass sentence and the docs-before-final ordering are gone. reviewing.md A3 matches; shared/AGENTS.md drops the deep-review bullet and the final-reviewer add clause; HARNESS.md's sensitive-path rule takes the user's own read, and review.md step 1 names the list; both docs-reviewer copies drop the ordering sentence and description clause; both uiux-reviewer copies drop the final-reviewer ownership clause; workflow.md step 6 and the changelog follow. The agent definition and its model pinning stay available like fallback-runner. Verified: the scoped grep for final-reviewer, final review and deep review over the eight prose paths is empty; the only remaining markdown hits are the workflow specialist roster, the TASK-11 entry and the released 0.1.0 entry; git diff --check clean; agent-copy parity holds. Uncommitted; the user's read of shared/AGENTS.md and HARNESS.md is pending. Reviews: spec 13/20 clean, taste 12/20 clean, docs 15/20 clean; all minors fixed and the deltas clean. No final-reviewer: this change removed the step.
<!-- SECTION:FINAL_SUMMARY:END -->
