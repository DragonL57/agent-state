---
id: TASK-46
title: Make the rig straight-through, self-upgrading, and agentic-system aware
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-20T12:56:42Z'
updated_date: '2026-12-20T14:35:50Z'
labels: []
dependencies: []
priority: medium
type: docs
ordinal: 46000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The harness should run one task down one straight flow with no reversible-step approval checkpoints, gather information autonomously, resolve safe defaults, review plans without a user gate, learn from every session through a safe automatic upgrade lane, and ship stable verified code. Add an agentic-system-design skill and route it for harness and agentic-system changes.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 One straight flow: AGENTS.md, workflow.md, review.md, reviewing.md, implementer.md, parallel.md, and README.md remove plan-approval and reversible-step checkpoint stops, add an information sweep with one numbered question batch when no safe default exists, apply safe defaults to reviewer user decisions, double a reviewer budget once, and land verified work as one local commit; push, sensitive-path reads, and irreversible actions stay gated.
- [x] #2 Learning loop: .rig/playbooks/observations.md and observations/README.md define capture at the moment, the workflow step 9 and Resume retrospective, the automatic upgrade gate with evidence, scope, regression, review, commit, sync, and stop rules; shared/AGENTS.md and workflow.md link it.
- [x] #3 New shared/skills/agentic-system-design skill ships SKILL.md plus references/patterns.md and references/sources.md, names flow, decision rows, straight-through runs, context handoff, verification, irreversible guards, learning, audit, failure modes, and sources; workflow.md step 1 and shared/AGENTS.md Metaprompting route it, and instruction-craft points to it.
- [x] #4 Tests assert contract autonomy, workflow and README order, review defaults, observation loop, skill shape and routing, and updated routing/product checks; npm run check and git diff --check pass.
- [x] #5 CHANGELOG.md has a TASK-46 entry under [Unreleased]; the owner reads the shared/AGENTS.md diff; tools/state.py sync and env -u AGENT_STATE_DIR tools/state.py check pass; TASK-46 notes, checked ACs, and Done are recorded through Backlog, and one local commit lands the change without push.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-46 plan: straight-through autonomy, session learning, and agentic-system design

## Interpretation

The rig should run one task down one straight flow instead of stopping at approval checkpoints and scattered topic rules. A task gathers context, resolves what the repository, a command, or a public source can settle, writes and automatically reviews a plan, takes safe defaults for open decisions, builds, reviews, verifies, learns, and commits locally. The user is asked in one numbered set for user-only information only when no safe default exists, and the run stops only at the explicit stop conditions. Every session feeds the observation store; a clear, safe lesson becomes an automatic verified upgrade, and the next session starts from the upgraded rig.

The request also adds an `agentic-system-design` skill for the shape of an agentic system: flow, decision routing, roles, handoffs, context, guardrails, verification, and self-improvement. `instruction-craft` keeps owning the sentence, placement, and skill layout.

"Stable code" means: failing tests first where behavior is testable; a plan exit command; automatic plan and diff review; checks and the observation check pass; no open must-fix; automatic upgrades limited to one rule or one focused check, with a regression test, normal review, and local commit; never widen a check or add a task-specific shortcut to make an upgrade pass. Push, sensitive-path reads, and irreversible actions stay gated.

## Baseline and dependency

1. TASK-44 is committed and pushed; the working tree is clean.
2. TASK-45 is landed and committed, and `tests/rig-routing.test.mjs` exists. This is a hard gate: do not start TASK-46 until TASK-44 and TASK-45 are committed and the tree is clean. This plan starts from TASK-45's token paths, its `Resume` section, its workflow step 1 route list, its two-row tool table, its reviewer contract read, its `observations.md` fix order, its docs authority split, and `tests/rig-routing.test.mjs`.
3. If TASK-45 wording differs when it lands, adapt the target text and the Slice D exact assertion strings without dropping any rule in this plan.
4. `shared/AGENTS.md` is on the sensitive-path list in `HARNESS.md`; the owner reads its diff before sync or commit.
5. TASK-46 changes instructions, docs, observation documentation, tests, and the changelog only. It changes no runtime code under `tools/` or `extensions/`.

## Design decisions

### One stop list

The single home is `shared/AGENTS.md` under `# Workflow`:

`Stop only at a stop condition: a user-only answer with no safe default, a gated action (an irreversible or sensitive action, or a Git hygiene gate), a blocking rule, or a budget or plateau stop. At a stop, name the obstacle, the options, and the exact next action.`

The workflow, review playbook, and README point to that list and add no new approval checkpoints. The sensitive-path read in `HARNESS.md` remains its own gate.

### Information sweep

The contract has the rule; `workflow.md` step 1 has the procedure. Read the project knowledge file, task entry, relevant repository files, git state and recent history, and open observations before planning. Resolve every unknown a repository read, command, or public source can settle. Record a recommended default for each user-only unknown. A safe default proceeds and is listed in the final report; only a blocking user-only question with no safe default is asked, once, as one numbered set with a recommendation per question. `grilling` is for a blocking decision frontier or when the user asks for it.

### Product sketch

- **User and job:** the owner runs coding tasks through this harness; the job is to take a task from request to a reviewed, verified local commit without losing context or stopping at avoidable checkpoints.
- **Current workaround:** stop at plan approval, ask the user for each reviewer `user decision`, and review observations by hand.
- **Smallest end-to-end outcome:** one task runs plan, automatic review, build, diff review, verification, learning capture, and local commit straight through; a clear, safe observation upgrades the rig automatically through the same checks.
- **Non-goals:** product UI, runtime hooks or observation CLI changes, automatic push or merge, and edits to TASK-44 or TASK-45.
- **Observable success signal:** a representative session asks nothing for plan approval or a reversible step; `workflow.md` steps 3 and 9 and `.rig/playbooks/observations.md` carry the target text; `npm run check` passes; after sync a fresh session sees the `agentic-system-design` skill.
- **Failure path:** a blocking user-only question with no safe default stops once with one numbered question set; an unsafe or sensitive observation stays open with a Backlog task and owner read; an unsettled must-fix or failed check stops and reports the exact obstacle; no silent approval, push, or weakened check.

### Straight-through gates

- Plan review is automatic; no user approval gate before the first edit.
- A reviewer's `user decision` is settled by applying the plan default, or the conservative option when the plan names none; record the choice and what the user could say instead; stop only when the choice is irreversible or has no safe default.
- A reviewer's turn-budget increase doubles the budget once and is reported; a second increase on the same review is a budget stop.
- A valid must-fix is fixed; one that cannot be settled is a stop condition, and the change is not kept with an open must-fix.
- A verified change lands as one local commit without asking once the task code, changelog, and task record are ready. Push, pull, fetch, merge, rebase, destructive git, and other Git hygiene gates, plus sensitive-path sync or commit, remain gated.
- Unexpected changes to a file being edited stay untouched and are reported; that is a blocking-rule stop.

### Learning loop

The procedure lives in `.rig/playbooks/observations.md`; the contract has one summary rule; workflow Resume and step 9 point to the playbook.

- Capture a correction, failed check, repeated workflow, or stale rule at the moment it appears unless the same change fixes it.
- Run a retrospective at workflow step 9 in every session.
- Run one automatic upgrade pass after the main task commit at step 9, and at session start in Resume; one cluster per pass unless `brief` reports a full review due. An automatic upgrade ends after its own commit, resolution, and observation check, and starts no second upgrade pass.
- Apply a cluster only when the evidence is an explicit user correction, a failing check, the same gap twice, or a reviewer must-fix with a reproducible cause. A single unverified opinion stays open.
- The safe lane edits a source outside the sensitive-path list in `HARNESS.md`, changes no runtime behavior, and is one rule line, one focused check, or one small edit that deletes or merges before adding.
- Every upgrade runs through the normal workflow: plan, reviewers, a regression check or routing assertion that fails before and passes after, `npm run check`, one local commit and, for an automatic upgrade, its resolution commit, resolution with the commit hash, and the observation check. Sync and state check run when a rendered source changes.
- A sensitive path, a larger change, a missing check, a contract change, or two failed attempts on the same edit becomes a Backlog task and a stop for the owner's read; never widen a check or add a task-specific or benchmark-specific shortcut to force an upgrade.

## Slices

Slices: A, B, C, D in parallel. Each slice owns a disjoint file set.

- **Slice A**: `shared/AGENTS.md`, `.rig/playbooks/workflow.md`, `.rig/playbooks/review.md`, `.rig/playbooks/reviewing.md`, `shared/agents/implementer.md`, `.rig/playbooks/parallel.md`, `README.md`.
- **Slice B**: `shared/skills/agentic-system-design/SKILL.md`, `shared/skills/agentic-system-design/references/patterns.md`, `shared/skills/agentic-system-design/references/sources.md`, `shared/skills/instruction-craft/SKILL.md`.
- **Slice C**: `.rig/playbooks/observations.md`, `observations/README.md`.
- **Slice D**: `tests/rig-autonomy.test.mjs`, `tests/rig-routing.test.mjs`, `tests/rig-product-rules.test.mjs`, `CHANGELOG.md`.

## Slice A: straight-through rules

### `shared/AGENTS.md` (post-TASK-45 text)

1. In the Operating Protocol, replace:

```
- Execute first, report after, once the plan is written and approved.
- The git-hygiene and destructive-command clarifications below, a turn-budget
  increase, the plan approval, and a checkpoint a playbook requires are the ONLY
  places where checking with the user is allowed. Keep each to one terse
  question, then act on the answer. Asking is not refusing. An autonomy grant
  below removes the plan approval and the per-step question for the work it
  names, and it leaves the irreversible set alone.
```

with:

```
- Execute first, report after, once the plan is written and reviewed.
- The stop conditions in `# Workflow` and the gated actions in `# Git
  hygiene` are the ONLY reasons to wait for the user. Keep each to one terse
  question or one numbered question set, then act on the answer. Asking is not
  refusing.
```

2. In `# Workflow`, keep TASK-45's Resume/playbook-read bullet and replace TASK-45's plan bullet with these three bullets in this order:

```
- Gather before asking. Read the project knowledge file, the task entry,
  relevant repository files, `git status` and recent history, and open
  observations before planning. Resolve an unknown from the repository, a
  command, or a public source when one can settle it. When only the user can
  answer, record a recommended default. A safe default proceeds without
  waiting; when the next edit depends on a user-only answer with no safe
  default, ask the whole set once in one numbered message, one recommendation
  per question, and stop only for that answer. Record each assumption, default,
  and answer in the plan or task notes.
- Do not start work before the plan exists: for a request with 2+ steps, write
  the plan; a change above the single-file exemption sends it to the plan
  reviewers `{{AGENT_STATE}}/.rig/playbooks/workflow.md` step 2 names before
  the first edit. Start from the plan's defaults and continue without a user
  approval gate. The procedure and the plan's contents are in
  `{{AGENT_STATE}}/.rig/playbooks/workflow.md` step 1.
- Stop only at a stop condition: a user-only answer with no safe default, a
  gated action (an irreversible or sensitive action, or a Git hygiene gate), a
  blocking rule, or a budget or plateau stop. At a stop, name the obstacle, the
  options, and the exact next action.
```

Keep the knowledge-file, single-file, delegation, report, todo, and other workflow bullets unchanged.

3. Replace the whole `## Autonomy grant` section (ending before `## Delegation`) with:

```
## Autonomy grant

Autonomous work is the default for a task plan, reviewed or under the single-file
exemption: proceed
through reversible steps without asking. Apply the plan default, or the
conservative option when the plan names none, to a reviewer's user decision;
record the choice and what the user could say instead, and continue. Raise a
reviewer's turn budget when a review needs more turns and report the new number
with the run's report. Ask a question only at a stop condition in `# Workflow`.

One sentence in the user's message names the work and grants a longer run.
"run it overnight", "don't stop", "land it", and "be fully autonomous" all
count. The grant covers the work it names, every step that finishes it, the
repos it names plus the clone and the harness home, and a write outside them.
Where a playbook or a skill asks, a grant answers.

- Before a granted run starts, the gate in
  `{{AGENT_STATE}}/.rig/playbooks/workflow.md` step 1 picks the shape: one
  command printing a number selects the loop
  (`{{AGENT_STATE}}/.rig/playbooks/loop.md`), a check with no number picks the
  plan flow, and no check that can fail means no unattended run. The grant is
  permission; the verifier decides what the permission can be spent on.
- Write the budget in the plan (time, tries, kill limit per try) and the stop
  conditions, and enforce the budget outside the agent.
- Once the first implementation lands, keep going to a stop condition or
  completion: no checkpoint pulls the run toward an early stop. Do not stop on
  a plateau. Change the approach, and keep the exit condition. Three approaches
  that fail the same exit condition is a plateau.
- Under a grant, do not ask before a reversible step. Do the step, and write its
  row to the decision trail.
- Local Git actions Git hygiene allows need no grant. The trail records each
  branch the run commits on.
- Do not ask a question a command can answer. Run the command, and report the
  result.
- Do not relax the exit condition to call the run done. Report the run
  unfinished, with the evidence that blocks it.
- Stop and report when the next step cannot be undone: `git push`, a
  force-push, a merge or rebase onto a shared branch, destructive git
  (`reset --hard`, `clean`, `checkout -- <path>`, `amend`), deleting data git
  cannot restore, or a message to a third party.
```

4. In `# Git hygiene`, replace the two opening bullets (TASK-45's snapshot bullet and the git-write bullet) with:

```
- A verified change lands as one local commit at the end of the completed task
  without asking, made with `git commit` or `agent-state snapshot`, where the
  next session will find it. Use the task code and changelog rule below. Local
  `git branch`, `git checkout`, `git switch`, and `git stash` on changes this
  session made take no approval. Push, pull, fetch, merge, rebase, cherry-pick,
  revert, reset, restore, worktree, remote, clean, rm, and tag remain on the
  user's explicit go-ahead in the current turn, except that a loop run may
  `git reset --keep` to its last kept commit on its own loop branch
  (`{{AGENT_STATE}}/.rig/playbooks/loop.md`). Read-only commands (`status`,
  `log`, `diff`, `show`, `blame`, `config --get`) stay fine. `git clean -ndx`
  (dry-run, keep `-n`) stays read-only.
- A change that touches a path on the sensitive-path list in `HARNESS.md` waits
  for the user's own read before sync or commit.
```

Replace the task-code bullet with:

```
- Task code not given: read it from the project's task tracker, as that
  project's `AGENTS.md` describes, or use GitHub via `issue://`. NEVER invent or
  guess a code. When no tracker gives one, skip the local commit and report it.
  A repo with `backlog/` uses that task's id (`TASK-1`).
```

Also replace the final Git hygiene bullet, from `Do not keep working when unexpected changes appear in a file you are editing.` through `"Editing constraints")`, with:

```
- Do not keep working when unexpected changes appear in a file you are editing.
  Stop at the blocking-rule stop condition in `# Workflow`, leave that file
  alone, and report what changed.
```

Keep the push/ship/land/commit, changelog, revert-but-not-user-changes, and destructive-git bullets unchanged.

5. In `# Metaprompting and self-repair`, after TASK-45's numbered list and existing bullets, add:

```
- After every completed task, run the retrospective and automatic upgrade gate
  in `{{AGENT_STATE}}/.rig/playbooks/observations.md`. Write one observation
  for each correction, failed check, repeated workflow, or stale rule the
  change does not fix, at the moment it appears.
- Apply an automatic upgrade through the normal workflow without asking: one
  rule or one focused check outside the sensitive-path list in `HARNESS.md`, a
  regression check, the required reviewers, `npm run check`, one local commit
  for the upgrade and one commit for the resolution moves, sync and
  `state.py check` when a rendered source changes, and the observation check
  always. A sensitive-path or larger change becomes a Backlog task and stops
  for the owner's read.
- Before changing the shape of this rig or another agentic system, load the
  `agentic-system-design` skill. Load `instruction-craft` for the wording.
```

### `.rig/playbooks/workflow.md`

1. In `## Resume`, append: `Read open observations and run any ready automatic upgrade under `{{AGENT_STATE}}/.rig/playbooks/observations.md` before starting new work; after a rendered instruction changes, run sync and start a fresh session or reload before relying on it.`
2. In step 1, after the knowledge-file sentence `When the project has a knowledge file, read it before the plan, as the `project-knowledge` skill says.` (or its TASK-45 equivalent if that sentence was moved), add: `Run the information sweep before drafting: read the task entry, relevant repository files, git status and recent history, and open observations; resolve every unknown a repository read, command, or public source can settle; record every user-only unknown with a recommended default.`
3. Replace step 1's grilling sentence (`Use grilling when the user asks or when an unresolved product choice that belongs to the user blocks the plan.`) with: `Record the assumptions and defaults in the plan. Use grilling when the user asks for it or when a user-only answer with no safe default blocks the plan; ask the whole frontier in one round with a recommended answer per question.`
4. In TASK-45's step 1 route list, after the `instruction-craft` bullet, add:

```
     - changing this harness or another agentic system: its workflow, decision routing, agent roles, context handoff, autonomy boundaries, guardrails, review loop, or learning loop: load the `agentic-system-design` skill;
```

5. In step 2, replace TASK-45's closing sentence `Fix what they find, and tell the user what you rejected and why.` with: `Fix what they find and continue without a user approval gate; report what you rejected and why in the final report.`
6. Replace step 3 (the approval step and its second paragraph) with:

```
3. **Resolve blockers and proceed.** Build on the reviewed plan. Apply each plan default and each reviewer's user decision with a safe default, record the choice in the task notes, and continue. When a user-only answer with no safe default blocks the next edit, ask the whole set once in one numbered message with a recommended answer per question, and stop only for that answer. Where no stop condition in `AGENTS.md` holds, do not wait at a checkpoint; start the next step.
```

7. In step 5, change `Give it the approved plan` to `Give it the reviewed plan`.
8. Replace step 9 with:

```
9. **Learn and commit once.** After the spec is done, reviewed, and verified, run the retrospective in `{{AGENT_STATE}}/.rig/playbooks/observations.md`: fix in this change any correction or stale line that is within scope; write one open observation for each lesson the change does not fix. Run `python3 -I "$AGENT_STATE_DIR/tools/observe.py" brief` (when it is unset, use the clone path the contract names) and note when `review due: yes`. Update the project knowledge file in the same commit when the work changed how the project works, as the `project-knowledge` skill says. Land the work as one local commit without asking, made with `git commit` or `agent-state snapshot`; push, merge, or another gated git action stays on the user's explicit go-ahead. An automatic upgrade also commits its resolution moves, as `{{AGENT_STATE}}/.rig/playbooks/observations.md` says. After that commit, unless this change is itself an automatic upgrade, run the automatic upgrade pass in `{{AGENT_STATE}}/.rig/playbooks/observations.md` for the clearest open observation the gate allows, or drain the queue when `brief` reported `review due: yes`. Report `observations: none` when no entry was written or resolved; otherwise name each entered or resolved observation.
```

10. Replace the workflow opening sentence `A single-file change under the exemption takes no reviewer and still writes the plan and gets the user's approval when it has 2+ steps.` with `A single-file change under the exemption takes no reviewer and still writes the plan, starting from its defaults when it has 2+ steps.`

### `.rig/playbooks/review.md`

1. In step 3, replace `For an increase, ask the user with a decision-changing question and the extra turns requested.` with `For an increase, double the budget once and report the new number with the run's report; a second increase on the same review is a budget stop.`
2. In step 4, replace the user-choice and must-fix segment (from `Ask the user only for a remaining product, scope, or risk choice.` through `as `AGENTS.md` says.`) with: `For every user decision, apply the plan default, or the conservative option when the plan names none, record the choice and what the user could say instead in the task notes, and continue. Stop only at a stop condition in AGENTS.md; put its options and costs in one message. Give every must-fix an explicit outcome; fix it, or stop and report the blocking finding without keeping a valid must-fix unresolved.`

### `.rig/playbooks/reviewing.md`

1. In the `user decision` bullet, replace `State the options and what each one adds or costs, and leave the choice to the user.` with `State the options, what each one adds or costs, and your recommended default; the orchestrator applies a safe default and stops only at a stop condition in AGENTS.md.`
2. Replace `Minor findings and user decisions alone leave the verdict clean; the orchestrator settles user decisions with the user.` with `Minor findings and user decisions alone leave the verdict clean; the orchestrator applies a safe default and records it, or stops only at a stop condition in AGENTS.md.`
3. Replace the Approve bullet beginning `Admit a change that fails a `must-fix` only` with: `Do not keep a change with an open `must-fix`; report the blocking finding and stop at the stop condition in AGENTS.md.`
4. In the Report format `user decision` row, replace `<the options and what each one adds or costs>` with `<the options, what each one adds or costs, and your recommended default>`.

### `shared/agents/implementer.md`

Replace `Implements an approved plan` in the frontmatter and `Run the checks named in the approved plan` with `reviewed plan`; also replace `the approved plan routes` in item 1 with `the reviewed plan routes`. Replace the final sentence (`When a check fails and the fix is not clear within the plan's scope, report the failure and wait for direction.`) with: `When a check fails, follow `{{AGENT_STATE}}/.rig/playbooks/debugging.md`. When the fix is outside the plan's scope, stop the slice, report the failing command and its output, and name the smallest plan change or decision you need; the orchestrator decides whether the task stops.`

### `.rig/playbooks/parallel.md`

In the worktree paragraph (line 82), replace the last sentence (`Before spawning, the orchestrator commits workflow step 4's failing tests, which needs the user's approval.`) with: `Before spawning, the orchestrator commits workflow step 4's failing tests automatically; no user approval is needed for that local commit.`

### `README.md` (post-TASK-45 table)

1. Add `agentic-system-design` to the skills list in the `Skills` table row, between `agent-state` and `apple-design`.
2. In the observation store row, add one clause: `workflow step 9 and session startup in Resume apply safe automatic upgrades through the normal review and check gate.`
3. In the workflow table:
   - Row `Resume`: add `Read open observations and run a ready automatic upgrade.`
   - Keep row `1. Plan`'s TASK-45 routing sentence intact; remove any remaining `Get the user's approval` clause from it.
   - Row `3. Get the user's approval` becomes cells: `3. Resolve blockers and proceed` | `Apply plan defaults and reviewer user decisions with a safe default; ask one numbered batch for user-only answers that have no safe default, and stop only at a stop condition in AGENTS.md.` | `A proceeding task with recorded choices, or one answered user-question batch.`
   - Row `9. Commit once` becomes cells: `9. Learn and commit once` | `Run the retrospective and automatic upgrade gate; resolve or enter observations; make one local commit without asking. Push, merge, and other gated git actions stay on the user's go-ahead.` | `One local commit, a task record, and either one observation or observations: none.`
   - In `The rig workflow` intro, add: `The workflow has no approval gate for reversible steps; its only stops are the stop conditions in shared/AGENTS.md under Workflow, and step 3 applies them.`
4. Do not change the playbook list or the TASK-45 row `2. Review the plan` routing. Keep README as orientation; the procedure stays in `workflow.md`.

## Slice B: agentic-system-design skill

Create the folder `shared/skills/agentic-system-design/` with three files. Write it under the `instruction-craft` rules: third-person description, constraint-form rules, one action per rule, condition first, no filler, no dated statement in `SKILL.md`, `SKILL.md` under 500 lines, references one level deep.

### `SKILL.md`

Frontmatter:

```
---
name: agentic-system-design
description: Designs, audits, or revises an agentic system: its workflow, decision routing, roles, handoffs, context budget, autonomy boundaries, guardrails, review loop, and self-improvement loop. Use when building or changing a harness, an agent workflow, a multi-agent topology, or the rig that runs agents; when work stalls, loops, drops context, or ships unverified results; or when deciding whether a step needs fixed control flow or model judgment.
---
```

Body starts with: `Load `instruction-craft` for the wording of a rule, prompt, or skill; use this skill to settle the system's shape first.`

Required `##` headings, in this order, with these rules:

1. `## Model the flow first` — name the entry trigger, exit check, actors, artifacts, and handoffs before writing rules; use a fixed sequence when the steps are known, and model judgment where input or next step varies; choose the simplest of prompt chain, routing, orchestrator-workers, or evaluator-optimizer that clears the verifier; every step has an input, an output, a check, and a failure branch.
2. `## Write decisions as rows` — put each decision in a row with moment, condition, owner, action, artifact, check, and failure branch; route at the step where the decision fires; one home per rule; every route has a caller and an output; a topic list with no moment is not a route; write numbered steps when order matters and bullets when it does not.
3. `## Run straight through` — keep one flow from intake to local commit; no user checkpoint for a reversible step; use plan defaults and the conservative option for open decisions; ask one numbered batch with recommendations only when no safe default exists; continue independent work while an answer is pending; stop only at a named stop condition; bound retries and name the plateau.
4. `## Gather context and hand off state` — run an information sweep over project knowledge, task record, repository, docs, git state, observations, and public sources; resolve machine-answerable unknowns before asking the user; persist state in task notes, plans, and decisions, not transcripts; give each fresh subagent the files, settled facts, rejected approaches, evidence, and check; keep rules where the step fires instead of relying on a summary.
5. `## Verify before calling done` — define done as a command or observable result; write failing tests first for shipping behavior; use deterministic checks for code and rubric checks for judgment; make an evaluator-optimizer loop stop at pass, budget, or repeated failure; require evidence for each claim; fix inside scope and report the exact gap outside it.
6. `## Guard the irreversible` — classify actions as read-only, local write, reversible, or irreversible; stop for irreversible, sensitive, or third-party actions; name the exact target and recovery; keep destructive actions out of autonomous loops; keep sensitive-path reads with the owner.
7. `## Make the system learn` — capture a correction, failed check, repeated workflow, or stale rule at the moment it appears; admit a lesson only from an explicit correction, a failing check, a repeated cluster, or a reproducible reviewer must-fix; turn one lesson into one rule line or one check, deleting or merging old text first; run a regression check and the normal review and check gate; commit atomically and record provenance; route a sensitive or larger change to a human-reviewed task; cap automatic upgrades per pass; re-evaluate on fresh or held-out cases, not the case that suggested the rule.
8. `## Audit a harness` — inventory agents, playbooks, skills, routes, gates, and checks; trace two or three real tasks through the flow; find missing routes, dead routes, duplicate rules, stops with no next action, loops with no exit, and state that does not survive a handoff; change the highest layer that can hold the fix; test the trigger and the outcome; prune a rule that does not change behavior.
9. `## Failure modes` — name at least: monolithic prompt, topic table with no moment, hidden branch in prose, approval on a reversible step, silent fallback, unbounded retry, rule resting on a summary, rule added from one anecdote, harness bloat, benchmark or evaluator gaming, and missing stop condition.
10. `## References` — link `references/patterns.md` and `references/sources.md` directly.

### `references/patterns.md`

Put the detail here, with a contents list at the top. Include:

- a decision-table template with columns `moment`, `condition`, `owner`, `action`, `artifact`, `check`, `on failure`;
- a flow-map template with `entry`, `artifacts`, `steps`, `handoffs`, `stop conditions`, `exit check`;
- an automatic-upgrade gate checklist matching the five `Automatic upgrade` gate bullets in `{{AGENT_STATE}}/.rig/playbooks/observations.md` (evidence, scope, sensitive path, regression check, one lesson);
- a fresh-agent brief template with scope, files, settled facts, rejected approaches, evidence, check, and budget;
- an eval/regression note: test the trigger, the outcome, and one held-out case; prefer deterministic checks for code; record failure cases from real sessions.

### `references/sources.md`

List sources with URLs and one-line takeaways; keep rules in `SKILL.md`. Include these confirmed sources:

- Anthropic, "Building effective agents" — `https://www.anthropic.com/research/building-effective-agents` (workflows vs agents; prompt chaining, routing, parallelization, orchestrator-workers, evaluator-optimizer).
- Anthropic, "Effective context engineering for AI agents" — `https://www.anthropic.com/research/effective-context-engineering-for-ai-agents` (context as a finite, curated resource; compaction and subagents).
- Anthropic, "Demystifying evals for AI agents" — `https://www.anthropic.com/research/demystifying-evals-for-ai-agents` (task harnesses, deterministic graders, transcript rubrics, regression suites).
- Anthropic, "Equipping agents for the real world with Agent Skills" — `https://www.anthropic.com/research/equipping-agents-for-the-real-world-with-agent-skills` (skill folder and progressive disclosure).
- HumanLayer, "12-Factor Agents" — `https://github.com/humanlayer/12-factor-agents` (own context and control flow; contact humans with tool calls; launch/pause/resume).
- Zhang et al., "Agentic Context Engineering" (ACE) — `https://arxiv.org/abs/2510.04618` (generator/reflector/curator; itemized delta updates; grow-and-refine).
- Shinn et al., "Reflexion" — `https://arxiv.org/abs/2303.11366` (verbal self-reflection in episodic memory; bounded memory).
- Zhou et al., "Self-Evolving Coding Agents" — `https://arxiv.org/abs/2608.03392` (evolution targets; feedback reliability, overfitting, reversibility, bloat, cost, generalization).
- Shah and Kathrotia, "Harnesses That Improve Themselves" — `https://arxiv.org/abs/2611.22299` (editable context, control, action interfaces, verification; diagnose/propose/validate/deploy; modular validated updates).
- Wang, "Verified Experience and Shared Skills for Safe, Speedy, Self-Evolving Coding Agents" — `https://arxiv.org/abs/2612.07455` (verified experiences; gated admission; lower model calls).
- "VERSE: Verified Self-Evolving Optimizer for Agent Harnesses" — `https://arxiv.org/abs/2610.02616` (execution-based verification; replay failures; track regressions).

### `shared/skills/instruction-craft/SKILL.md`

After the three-jobs intro, add: `When the problem is the shape of an agentic system rather than the sentence, load the `agentic-system-design` skill first and return here for the wording or skill layout.`

## Slice C: learning loop procedure

### `.rig/playbooks/observations.md`

Replace `.rig/playbooks/observations.md` with these sections. Leave `observations/README.md`'s attribution and privacy sections unchanged.

```
# Observations review

Run the observation loop at workflow step 9, at session start in Resume, and when the user asks. `observe.py brief` reports the open queue and whether a full review is due at 10 open entries or when the oldest entry is 14 days old. A clear, safe fix is handled at the next session start or task close without waiting for the threshold.

The commands use `$AGENT_STATE_DIR`; when it is unset, use the clone path the contract names.

## Capture at the moment

When the user corrects a turn, a check fails for a workflow reason, the same workflow repeats, or a rule turns stale, write one observation with `observe.py new` at the moment it appears unless the same change fixes it. Name the target, kind, title, task, and session. Put what happened, the generalizable rule, the proposed change, and the evidence in the body. Use `--local` for project-specific or private content. A correction fixed by a check or rule edit in the same change needs no file; the commit is the record.

## Drain the queue

1. Run `python3 -I "$AGENT_STATE_DIR/tools/observe.py" brief` and `python3 -I "$AGENT_STATE_DIR/tools/observe.py" list --open`.
2. Read every open body.
3. Cluster by target. Put a second example of the same rule as an `## Instance` under Evidence, not as another entry.
4. For each cluster choose the cheapest fix, in this order: a check that fails on the mistake; a rule line in an existing skill; a line in an existing playbook, agent, prompt, contract, or doc; a new skill. A new skill or a contract change becomes a Backlog task.
5. When a parked entry's condition is met, run `python3 -I "$AGENT_STATE_DIR/tools/observe.py" resolve <file> --status open`, then treat it in this review.

## Automatic upgrade

At workflow step 9 after the main task commit, and at session start in Resume, apply one cluster that passes every gate below. Do not wait for the user to approve a safe upgrade. A full queue drain handles every qualifying cluster when `brief` reported `review due: yes`; a full drain is one review pass over every qualifying cluster, not a second automatic pass.

Apply the cluster when all hold:

- Evidence is concrete: an explicit user correction, a failing check, the same gap twice, or a reviewer `must-fix` with a reproducible cause. A single unverified opinion stays open until a second instance or a failing check arrives.
- The change is one rule line, one focused check, or one small edit to an existing skill, playbook, agent, or doc, and it deletes or merges existing text before adding any.
- Every edited path is outside the sensitive-path list in `HARNESS.md`; no runtime behavior changes.
- A regression check or a routing assertion in `tests/rig-*.test.mjs` fails before the edit and passes after it.
- One lesson per change.

Run the normal workflow for the upgrade as its own change: plan, route the plan and diff to the reviewers `{{AGENT_STATE}}/.rig/playbooks/review.md` step 1 requires (a single-file change uses the exemption), run `npm run check`, keep tests, fixtures, and the metric honest (add or update the regression test or assertion for this lesson; do not weaken another check to pass), and land one local commit. When a rendered source changes, run `python3 -I "$AGENT_STATE_DIR/tools/state.py" sync` and `python3 -I "$AGENT_STATE_DIR/tools/state.py" check`, then start a fresh session or reload before relying on the changed instruction. Resolve each settled entry with its resolution and commit:

```bash
python3 -I "$AGENT_STATE_DIR/tools/observe.py" resolve <file> \
  --status done --note "<what landed>" --commit <sha> --archive
```

Commit the resolution moves and run `python3 -I "$AGENT_STATE_DIR/tools/observe.py" check`. Use `--status declined` or `--status superseded` with `--note <why>` and the same resolve command when the review rejects or replaces an entry. An automatic upgrade ends after its own commit, its resolution commit, and the observation check; it starts no second automatic upgrade pass.

When a cluster needs a sensitive path, a larger edit, a missing check that cannot be added safely, a contract change, or two failed fix attempts on the same edit, stop at the stop condition in `AGENTS.md`: create or update one Backlog task with the evidence and proposed change, leave the observation open, and report the exact next action. Do not widen a check, add a task-specific shortcut, or specialize a rule to one repository or benchmark to make an upgrade land.
```

### `observations/README.md`

Replace the `## Review` paragraph with:

`Run the loop at workflow step 9 and at session startup in Resume. It handles one clear, safe fix without waiting for a threshold; a full review is due at 10 open entries or when the oldest is 14 days old. `.rig/playbooks/observations.md` owns capture, the automatic upgrade gate, and resolution.`

Keep the file's capture, frontmatter, status, privacy, validation, and attribution sections unchanged.

## Slice D: tests and changelog

### `tests/rig-autonomy.test.mjs`

Add these tests, defining the same local helpers as the other `rig-*` tests (`read`, `flat`, `lineStarting`):

1. **Contract autonomy rules**: `shared/AGENTS.md` contains "Execute first, report after, once the plan is written and reviewed.", "Gather before asking.", "Stop only at a stop condition:", "Autonomous work is the default for a task plan, reviewed or under the single-file exemption", "A verified change lands as one local commit at the end of the completed task without asking", "Local Git actions Git hygiene allows need no grant.", and "Before changing the shape of this rig or another agentic system, load the"; it does not contain "get approval before the first edit", "An autonomy grant below removes the plan approval", "A verified change gets an", or "A verified change lands as one commit in this repository on the user's go-ahead, made with".
2. **Workflow and README order**: `workflow.md` contains `3. **Resolve blockers and proceed.**`, `9. **Learn and commit once.**`, `Run the information sweep before drafting:`, `starting from its defaults when it has 2+ steps`, the route bullet `changing this harness or another agentic system: its workflow, decision routing, agent roles, context handoff, autonomy boundaries, guardrails, review loop, or learning loop: load the `agentic-system-design` skill;`, and does not contain `Get the user's approval`, `gets the user's approval`, `Build nothing before the user approves the reviewed plan`, or `An autonomy grant covers this approval`. `README.md` has rows `| 3. Resolve blockers and proceed |` and `| 9. Learn and commit once |`, no row `| 3. Get the user's approval |`, does not contain `Get the user's approval`, and names `agentic-system-design` in the skills row.
3. **Review without checkpoints**: `review.md` contains `double the budget once` and `apply the plan default, or the conservative option when the plan names none`, and does not contain `Bring every such choice` or `ask the user with a decision-changing question`. `reviewing.md` does not contain `leave the choice to the user`, `settles user decisions with the user`, or `Admit a change that fails`, and contains `State the options, what each one adds or costs, and your recommended default` and `Do not keep a change with an open`. `implementer.md` names the debugging playbook and does not contain `approved plan`. In `parallel.md`, the worktree paragraph contains `no user approval is needed for that local commit` and not `needs the user's approval`.
4. **Observations loop**: `observations.md` contains the headings `## Capture at the moment`, `## Drain the queue`, and `## Automatic upgrade`; contains "A single unverified opinion stays open", "Every edited path is outside the sensitive-path list in `HARNESS.md`", "two failed fix attempts", "one local commit", "npm run check", and "An automatic upgrade ends after its own commit"; does not contain `## Work in a worktree` or `On approval, merge the branch to main`. `observations/README.md` contains `workflow step 9`, `Resume`, and `automatic upgrade`.
5. **Skill shape and routing**: `shared/skills/agentic-system-design/SKILL.md` exists, has the exact `description` from this plan, has the ten required headings in order, and is shorter than 500 lines. `references/patterns.md` and `references/sources.md` exist; `patterns.md` has a contents list and the decision-table columns; `sources.md` contains every URL listed under `references/sources.md` in this plan. `workflow.md`, `shared/AGENTS.md`, `shared/skills/instruction-craft/SKILL.md`, and `README.md` name `agentic-system-design`.
6. **Routing test mapping**: update `tests/rig-routing.test.mjs` headings/README row map to `3. **Resolve blockers and proceed.**`/`3. Resolve blockers and proceed` and `9. **Learn and commit once.**`/`9. Learn and commit once`, and add `agentic-system-design` to its reachability expectations.

Update `tests/rig-product-rules.test.mjs` only where TASK-46's step 1 or README row edits change an asserted string; keep every TASK-44 product rule assertion intact.

### `CHANGELOG.md`

Add under `[Unreleased]`:

```
### TASK-46 Make the rig straight-through, self-upgrading, and agentic-system aware

- The contract and workflow remove plan-approval and checkpoint stops for reversible steps, add an information sweep with one numbered user-question batch when no safe default exists, apply safe defaults for reviewer decisions, and land verified work as one local commit; push, other gated git actions, sensitive-path reads, and irreversible actions stay gated.
- `.rig/playbooks/observations.md` and `observations/README.md` define capture at the moment, the workflow step 9 retrospective, the automatic upgrade lane, and next-session draining through the existing observation CLI.
- New `agentic-system-design` skill covers workflow, decision routing, roles, context, guardrails, verification, and self-improvement; `workflow.md` routes it for harness and agentic-system changes and `instruction-craft` points to it.
- `tests/rig-autonomy.test.mjs` and the updated routing/product tests assert the autonomy, information, learning, skill, and workflow/README rules.
```

## Review and checks

1. After all slices land, run `npm run check` and `git diff --check`; both must pass. `npm run check` includes the new and existing tests, typecheck, and observation check.
2. Run these scoped catch-up greps:
   - `git grep -n 'Build nothing before the user approves' -- shared/AGENTS.md .rig/playbooks shared/agents shared/skills README.md docs` is empty.
   - `git grep -n "Get the user's approval" -- shared/AGENTS.md .rig/playbooks shared/agents shared/skills README.md docs` is empty.
   - `git grep -n "gets the user's approval" -- shared/AGENTS.md .rig/playbooks shared/agents shared/skills README.md docs` is empty.
   - `git grep -n 'plan approval' -- shared/AGENTS.md .rig/playbooks shared/agents shared/skills README.md` is empty.
   - `git grep -n 'Bring every such choice' -- .rig/playbooks/review.md` is empty.
   - `git grep -n 'Work in a worktree' -- .rig/playbooks/observations.md` is empty.
3. Review the whole landed diff with `spec-reviewer`, `taste-reviewer`, `docs-reviewer`, and `test-reviewer` in parallel, 20-turn budgets, with the shared-machine rules and the minimum turn budget. `uiux-reviewer` is not triggered because no screen, component, layout, style, interface copy, or flow changes. Fix every must-fix and valid minor, re-run checks, and send one 8-turn correction check only to the reviewers that raised must-fixes.
4. Present the `shared/AGENTS.md` diff to the owner for the sensitive-path read. Only after the owner reads and accepts it, run `python3 -I tools/state.py sync` and `env -u AGENT_STATE_DIR python3 -I tools/state.py check`; both must exit 0.
5. Record TASK-46 notes with slice results, reviewer verdicts, commands, and any waiver; check the five acceptance criteria only when each is proven; set TASK-46 Done through the Backlog CLI; commit the change locally once under the reviewed plan's one-commit policy and report the commit hash and any push left for the owner's go-ahead. Do not push.
6. Do not run TASK-46's new automatic upgrade pass on the existing local observation during TASK-46's own implementation. It is bootstrap evidence for the loop and is left untouched for the loop after TASK-46 lands.

## Done when

`npm run check` exits 0 and `env -u AGENT_STATE_DIR python3 -I tools/state.py check` exits 0 after the sensitive-path read, `git diff --check` exits 0, TASK-46 acceptance criteria 1-5 are checked, and the TASK-46 notes are updated.

## Out of scope

- Runtime code under `tools/` and `extensions/`, including any automatic session hook, observation schema or CLI change, drift coverage, and the `npm pack` files list.
- Automatic push, automatic merge to a shared branch, destructive git, deployment, or third-party messages.
- New playbooks, prompts, dependencies, or changes to `pi-compact-at`.
- Resolving the existing local observation during TASK-46's own implementation.
- Editing TASK-44 or TASK-45 uncommitted files.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
TASK-46 implementation notes

Slices landed:
- Slice A: shared/AGENTS.md, .rig/playbooks/{workflow,review,reviewing,parallel}.md, shared/agents/implementer.md, README.md. Removed plan-approval and reversible-step checkpoints; added the information sweep, safe defaults, doubled reviewer budget once, one local commit, sensitive-path gate, and agentic-system-design routing.
- Slice B: shared/skills/agentic-system-design/{SKILL.md,references/patterns.md,references/sources.md} and shared/skills/instruction-craft/SKILL.md. Skill has ten required headings, 100 lines, references and 11 source URLs with takeaways.
- Slice C: .rig/playbooks/observations.md and observations/README.md. Capture at the moment, drain queue, automatic upgrade lane, five gates, resolution commands, stop conditions, and next-session loop.
- Slice D: tests/rig-autonomy.test.mjs (new), tests/rig-routing.test.mjs (step 3/9 and skill mapping), CHANGELOG.md (TASK-46 entry). tests/rig-product-rules.test.mjs needed no change.
- Existing local observation left untouched as bootstrap evidence per plan.

Review wave (20-turn budgets):
- spec-reviewer: clean.
- taste-reviewer: clean.
- docs-reviewer: clean after follow-up confirmation; initial verdict was clean/provisional because the brief lacked the Existing evidence field.
- test-reviewer: clean.
- No must-fix was raised, so no correction check was needed. Valid minors were fixed: README step 2/9 outputs and step 9 commit-count wording, CHANGELOG test reference, full observe.py new command in observations.md, safe-default definition in shared/AGENTS.md, concrete rules in agentic-system-design/SKILL.md, and expanded tests for step 3/9, README rows, safe defaults, skill wording, and the observation CLI command.

Verification:
- `npm run check` exit 0: 158 tests pass, 0 fail; `tsc --noEmit` clean; `observations: 1 file(s), 0 problem(s)`.
- `git diff --check` exit 0.
- Catch-up greps for "Build nothing before the user approves", "Get the user's approval", "gets the user's approval", "plan approval", "Bring every such choice", and "Work in a worktree" were empty across the scoped files.
- Owner read the shared/AGENTS.md diff and replied "ok go / push too".
- `python3 -I tools/state.py sync` exited 0: Rendered 18 files into pi.
- `env -u AGENT_STATE_DIR python3 -I tools/state.py check` exited 0: state-check-passed.
- `git add`/`git commit` scope: TASK-46 files only; TASK-47 task file left untracked. One local commit; push performed after finalization because the owner explicitly said "push too".

Written by: implementer, 4 slices, 16 files. spec-reviewer: clean. taste-reviewer: clean. docs-reviewer: clean. test-reviewer: clean.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
TASK-46 is complete: the rig runs straight through reversible steps, gathers context before asking, applies safe defaults, lands verified work as one local commit, and defines a capture/review/automatic-upgrade learning loop. Added the agentic-system-design skill and routed it for harness and agentic-system changes. 158 tests pass; typecheck and observation check pass; sync rendered 18 pi files after the owner read shared/AGENTS.md. Pushed on the owner's explicit "push too" go-ahead.
<!-- SECTION:FINAL_SUMMARY:END -->
