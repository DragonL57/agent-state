---
id: decision-12
title: >-
  Record task closure, stop state, decision supersession, and the loop trail
  path
date: '2026-12-23T15:13:00Z'
status: accepted
---
## Context

TASK-64 addresses four record-lifecycle gaps found in an audit of the rig's rules. The workflow never closed the Backlog task: step 1 recorded a plan and acceptance criteria without starting or assigning the task, and steps 8 and 9 left the criteria unchecked and the task open. A run stopped at a stop condition recorded only a ledger mark, leaving the obstacle and the next action in chat. Accepted decisions had no supersession rule, and decision-3 carries an edited "Superseded in part by decision-7" note instead of a supersession record. The loop trail sat in `{{AGENT_STATE}}/decisions/<slug>.tsv` beside the tracked `backlog/decisions/`. Two other audit items, a receiver read-back rule and the missing mutation-statistic citation, were left out of scope.

## Decision

- `.rig/playbooks/workflow.md` step 1 starts the Backlog task with `backlog task edit <id> -s "In Progress" -a @thelong`; step 3 records the stop obstacle, options, and next action in the task notes with `--append-notes` before `mark stop`; step 8 checks each met criterion with `--check-ac <n>`, appends the verification evidence with `--append-notes`, and writes the final summary with `--final-summary`; step 9 marks the task done with `backlog task edit <id> -s "Done"` before the local commit. Each new Backlog command is scoped to repositories with `backlog/`.
- `.rig/playbooks/docs.md` records the task code in the decision's Context, requires a new decision naming the one it supersedes and the old record marked with `backlog decision edit <id> -s superseded`, and forbids rewriting the Decision section of a recorded decision.
- `.rig/playbooks/loop.md` puts the loop trail at `{{AGENT_STATE}}/loops/<slug>.tsv` and `.gitignore` ignores `/loops/`, leaving `backlog/decisions/` as the only `decisions` home.

## Consequences

- `tests/rig-records.test.mjs` pins the workflow closure commands, the stop note before `mark stop`, the supersession sentences, and the loop trail path and ignore line.
- Backlog's own guides keep the detailed procedure; the workflow names only the commands and the moment.
- A repository without `backlog/` keeps the `mark stop`/`mark proceed` path without the Backlog CLI calls.
- `backlog/decisions/decision-12` records this choice and `CHANGELOG.md` carries the `TASK-64` entry.

## Alternatives

- Keep only the upstream Backlog guidance. Rejected: a session following the workflow only would leave tasks open and stops in chat.
- Rewrite an accepted decision in place. Rejected: that erases the reasoning history.
- Keep the loop trail under `decisions/`. Rejected: two same-named directories, one untracked and one tracked.
- Add the receiver read-back rule now. Deferred: no measured need, and the published evidence is from human handoffs, not agent briefs.
