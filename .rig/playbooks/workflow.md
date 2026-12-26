# Workflow

Use this playbook to plan, delegate, and close implementation. The orchestrator's role and delegation rules are in `AGENTS.md`.

Paths written as `{{AGENT_STATE}}/...` in this playbook and other playbooks name the clone root; these files are read in place, not rendered. Role cards compile their rules through includes, so subagents read only the repository's own `AGENTS.md` when present and their brief.

Every step that applies runs. A change above the single-file exemption takes plan review and the review step; a single-file change under the exemption takes no reviewer, unless the security route sends it to `security-reviewer` on the security checklist, and still writes the plan, starting from its defaults when it has 2+ steps. A change whose review step did not run is reported as a defect in the run.

## The scope-locked run graph

Use this graph for every new plan. At plan approval, run `python3 -I "$AGENT_STATE_DIR/tools/riglog.py" mark plan-review --task <TASK-id> --status ok --lock-scope` from the repository root. The schema-2 `scope` hash covers canonical Implementation Plan content and AC numbers/text. Line endings, trailing whitespace, final newlines, and AC checkbox state are normalized; frontmatter, status, notes, and final summary are excluded. Every later `mark` and `next` recomputes the hash. A missing task or scope mismatch exits 2 and appends nothing. Checking ACs and writing the final summary therefore cannot block `commit`.

Treat any schema-2 mark as a lock on the whole task. Count every fail mark in its history across `plan-review`, `build`, `review`, and `verify` toward one global correction budget of two. Accept `--status ok|fail` on those four phases after lock. Record the second fail and make `next` report the cap stop. Reject every later non-stop mark, including a third fail, without appending. Reject `--lock-scope` when the historical count is already two. Marks without `--status fail` spend no budget. Record optional, duplicate, minor, and out-of-scope findings as nonblocking notes without a fail mark or a new Backlog task.

Keep normal successors `plan` -> `plan-review` -> `build` -> `review` -> `verify` -> `commit`. After lock, return failed `build` to `build`; return failed `review` and failed `verify` only to `build`, then run `review` again. A failed `verify` returns only to `build`, never to `plan`. Reject a post-lock `plan-review` fail and direct the owner to `mark stop --terminal`. Disable every `--skip` edge after lock. Create no graph edge to a Backlog task; new scope requires an explicit owner-requested new task.

Keep `commit` terminal. Disable automatic stop read-through for locked tasks. Use `mark stop --terminal` for plan/scope defects and other owner-declared terminal stops; this is the only locked mark allowed after a hash mismatch. Never resume terminal or cap stops. Resume a generic stop only through the owner command `mark <pending-phase> --resume --note "Owner resume: <reason>"`, preserving the same hash and global count. Keep automatic read-through and the per-node budgets below only for legacy schema-1-only tasks.

## The run graph

For a task with any schema-2 mark, this section is legacy reference only; use `## The scope-locked run graph`. Schema-1-only tasks retain the prior transitions and read-through below. The workflow is a directed graph. Resume is the entry node and writes no mark. One node is each numbered step 1 through 6, in fixed order; no node is merged or added, and a node is skipped only through one of the two skip cases in this section, including the single-file exemption in `AGENTS.md`. Each node runs once per pass and writes its artifact and its mark. A skipped node does not run and is recorded in the `skipped` field of the mark that passes over it. A budgeted loop edge (plan review to plan, review must-fix to build) re-enters only its owning node within its two-round budget; the observation upgrade to policy stops at two failed fix attempts. A gate failure return repeats only to fix the failed check. Every gate is a command or read-back whose output is the edge: a failed check returns to the node that owns the fix.

The branch edges are:

- Step 1 (plan) check-plan gate: passes to step 2, or returns to step 1.
- Step 2 (plan-review): a must-fix verdict returns to step 1, or proceeds to step 3.
- Step 3 (build) implementer-check gate through the build-review pipeline: passes to step 4, or a failed check returns to step 3.
- Step 4 (review): a must-fix verdict returns to step 3 and resumes the unit's implementer session, or proceeds to step 5.
- Step 5 (verify): a failed check returns to step 1 on a plan defect or the step 3 node on a build defect, or proceeds to step 6.
- Step 6 (commit): finishes the run.

`tools/riglog.py mark` enforces this graph at write time: the normal successors run `plan` -> `plan-review` -> `build` -> `review` -> `verify` -> `commit`, and `commit` has no successor. A fail return on `plan-review` marks `plan`; a fail return on `review` marks `build`; a failed `verify` returns to one of its owning nodes, `plan` or `build`, and after the fix the run reaches `review` again through `build` before `verify`. A rejected mark exits 2, appends nothing, names every allowed next phase or that the task is done at `commit`, and points at `next --task <TASK-id>`. `--status ok` and `--status fail` are accepted only on `plan-review`, `review`, and `verify`; omitting `--status` writes no `status` key. Stored legacy marks stay readable by `check` and `report`; `mark` accepts current phases and `stop` only. A task whose last stored mark is a legacy phase advances into the current chain: `proceed`, `invariants`, or `dispatch` to `build`, and `handoff` to `commit`, with no `--skip`.

`--skip <phase,phase>` on `mark` lists the exact phases passed over between the normal next phase and the requested phase, in chain order, and requires a non-empty `--note`; the record stores them in `skipped`. The two skip cases are `plan-review` for the single-file exemption in `AGENTS.md` and `review` for the single-file exemption in `AGENTS.md`. `--skip` is rejected on a first mark, on a fail return, on `stop`, from a stopped state, and while any fail return is unresolved. A fail return is unresolved from a `fail` mark on `plan-review`, `review`, or `verify` until that same phase records without `fail`; while any fail return is unresolved, `mark` rejects `--skip` and names the unresolved phase.

`mark stop` is legal after any phase except `commit` and is not legal as a second consecutive `stop`; the transition check and `next` read trailing `stop` marks through to the marks before them, so a stopped task resumes at the mark its pre-stop state reaches, and `next` prints that resume mark command or the owning-node marks after a failed verify on the stopped line. A stop after a fail cap keeps the cap stopped payload and adds the stop note, and its human line prints no mark command. On a task with no marks on this host, the first mark is `plan`, or `stop`; any other phase in the chain, including `commit`, is a first mark only with a non-empty `--note` naming the task's recorded phase chain.

Where the repository has `backlog/`, at a stop condition in `AGENTS.md`, record the obstacle, options, and next action in the task notes with `backlog task edit <id> --append-notes "Stopped: <obstacle>; options: <choices>; next: <action>"` before `mark stop --task <TASK-id>`.

When the repository has `backlog/`, step 1 completes only when `python3 -I "$AGENT_STATE_DIR/tools/riglog.py" check-plan <TASK-id>` exits 0. Without `backlog/`, step 1 keeps the plan and its `### Graph` block in the task note and skips the gate.

Each node writes one ledger mark with `python3 -I "$AGENT_STATE_DIR/tools/riglog.py" mark <phase> --task <TASK-id>`: `plan` for step 1, `plan-review` for step 2, `build` for step 3, `review` for step 4, `verify` for step 5, `commit` for step 6, and `stop` at a stop condition.

`python3 -I "$AGENT_STATE_DIR/tools/riglog.py" next --task <TASK-id>` prints the next node from the task marks and reads only; it writes no ledger line.

Three loop edges carry a budget:

- Plan review to plan: a must-fix verdict re-enters step 1 for at most two rounds; at the second round apply the must-fix and record `plan-review` with `--status ok` per step 2, while a second fail mark reaches the cap and stops at a stop condition in `AGENTS.md`.
- Review must-fix to implementer: a must-fix verdict re-enters step 3 for at most two rounds and resumes the unit's implementer session; the correction check resumes the raising reviewer's session with only the delta; reaching the cap stops at a stop condition in `AGENTS.md`.
- Observation upgrade to policy: the automatic upgrade pass in `{{AGENT_STATE}}/.rig/playbooks/observations.md` stops at two failed fix attempts on the same edit, as that playbook states.

## Roles

The workers `implementer`, `scout`, `planner`, `plan-critic`, and `review-coordinator`, and the reviewers `spec-reviewer`, `taste-reviewer`, `test-reviewer`, `docs-reviewer`, `uiux-reviewer`, `security-reviewer`, and `performance-reviewer`, are defined in the harness's agent directories. The implementer is the only editing role. Each card compiles its rules through includes and reads only the repository's own `AGENTS.md` when present and its brief. Each specialist runs the model in its agent definition, or the session model when it names none. A fallback launches the failed role with an explicit model override and reports the substitution as a defect; `fallback-runner` is removed. The work you do yourself is not the review step.

## Resume

For a schema-2 locked task, use the explicit `--resume` rule in `## The scope-locked run graph`; terminal and cap stops require a new owner-requested task. The read-through fallback below applies only to a legacy schema-1-only task. At the start of a session, when the repository has `backlog/`, run `backlog instructions overview` and read the open Backlog task including handoff notes in its notes and final summary. Run `python3 -I "$AGENT_STATE_DIR/tools/observe.py" brief` (when `AGENT_STATE_DIR` is unset, use the clone path the contract names). Verify the state with `git status -sb`, `git log --oneline -5`, the referenced Backlog tasks, and the checks they name. Leave changes you did not make alone and report them. Read open observations and run any ready automatic upgrade under `{{AGENT_STATE}}/.rig/playbooks/observations.md` before starting new work; after a rendered instruction changes, run sync and start a fresh session or reload before relying on it. When the repository has `backlog/`, run `python3 -I "$AGENT_STATE_DIR/tools/riglog.py" next --task <TASK-id>` to print the next node from the task's ledger marks. When the host-local ledger has no marks for the task and its notes carry a `Phases:` line, read the last phase in that chain; when it is `stop`, read through trailing stops to the phase before and take its successor; record the phase after the last phase with `--note <chain>`; treat a chain ending at `commit` as done, with no mark.

After `/reload` or compaction, finish the playbook reads that Delegation requires first, then run `todo list` before anything else and close it out: `completed` for work that is done, `delete` for abandoned work, `clear` when the whole list belongs to a finished job; only then create the new plan. Keep fewer than 8 open tasks; before `todo create`, when 8 or more tasks are `pending` or `in_progress`, close them out first. Never use `delete` to hide failed or blocked work. Before ending a turn, close every todo as `completed`, or `blocked` with a one-sentence reason; leave no `in_progress` task. When working code is the deliverable, do not deliver only a plan.

## Steps

For schema-2 locked tasks, use `## The scope-locked run graph` for every fail return and budget in these steps. Step wording that names separate two-round budgets, a verify return to `plan`, or automatic resume is legacy schema-1-only guidance.

1. **Write the plan.** Write it before the first edit; reading, searching, and running read-only commands to write it is expected. Confirm the working directory and the branch before the first edit.

   The plan names what changes, in which files, the steps with their checks, the exit condition as a command whose success settles it (`Done when: <command>`, a read-back for a document), a default for each open decision, the sketch each routed playbook defines, and what is out of scope.

   The plan carries a plan-readiness card of at most 12 lines as a fenced block at the start of its plan, one field per line:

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

   When the project has a knowledge file, read it before the plan, as the `project-knowledge` skill says.

   Run the information sweep before drafting: read the task entry, relevant repository files, git status and recent history, and open observations; resolve every unknown a repository read, command, or public source can settle; record every user-only unknown with a recommended default. Do not ask a question a command can answer. Run the command, and report the result. When the sweep spans two or more independent areas, fan it out with the saved `plan-swarm` workflow: compute the task id, shared context, 2 to 4 `areas` (`{id, question, paths}`), one `units` entry per disjoint-file unit (`{id, files, waits, focus}`), and 2 to 4 `lenses`, then invoke `plan-swarm` by name through `SubagentWorkflow` with those args. The workflow runs one read-only `scout` per area, one read-only `planner` per unit, one `planner` for synthesis, and one `plan-critic` per lens; it validates args, schedules the phases, and returns drafts and critiques, and it never marks the plan approved. Read the files that decide the plan yourself and verify each draft against the repository; write the merged plan, its card, and its graph yourself. The drafting brief follows `{{AGENT_STATE}}/.rig/playbooks/parallel.md`; the plan's decisions stay with the orchestrator. When a task is difficult, mature, or controversial, plan, execute, and verify it like any other.

   - **Route the task.** Read the playbook for each condition that matches, and include its sketch when the playbook defines one:
     - product scope, a user flow, or a new or changed AI feature: `{{AGENT_STATE}}/.rig/playbooks/product.md`;
     - new modules, public interfaces, or types that cross a module boundary: `{{AGENT_STATE}}/.rig/playbooks/design.md`;
     - a new or changed module, service, dependency, persistent store, cross-module contract, or LLM feature: `{{AGENT_STATE}}/.rig/playbooks/architecture.md`;
     - a screen, component, layout, style, interface copy, or flow: `{{AGENT_STATE}}/.rig/playbooks/ui.md`;
     - documented behavior, a recorded choice, or a falsified hypothesis: `{{AGENT_STATE}}/.rig/playbooks/docs.md`; any document, playbook, prompt, or multi-line commit message: `{{AGENT_STATE}}/.rig/playbooks/writing.md`;
     - a bug fix or a failure whose cause is unknown: `{{AGENT_STATE}}/.rig/playbooks/debugging.md`;
     - shipping code or tests: `{{AGENT_STATE}}/.rig/playbooks/testing.md`;
     - any work that writes two or more files, or several ready Backlog tasks: `{{AGENT_STATE}}/.rig/playbooks/parallel.md`;
     - a unit that runs a server, database, or other stack, or a task that changes workspaces: `{{AGENT_STATE}}/.rig/playbooks/workspaces.md`;
     - a change that touches authentication, authorization, secrets, untrusted input, network exposure, crypto, personal data, or a new dependency, hardens or exposes a host, or is a security fix: `{{AGENT_STATE}}/.rig/playbooks/security.md`;
     - a change to a request path, loop, query, index, cache, batch, concurrency limit, benchmark, startup or bundle step, or a latency, memory, or scale limit, or a performance claim: `{{AGENT_STATE}}/.rig/playbooks/performance.md`;
     - editing any instruction file: load the `instruction-craft` skill before drafting the wording;
     - changing this harness or another agentic system: its workflow, decision routing, agent roles, context handoff, autonomy boundaries, guardrails, review loop, or learning loop: load the `agentic-system-design` skill;
     - the user asks whether something works in the running app, or the change touches a feature in the target app's feature map: load the `verify-app` skill; when `verify/features.tsv` or `verify/drive.py` is absent, the plan adds them to the change.

   A run that asks for a grant goes through the gate first: does a check exist that can fail? Does one command print a number that improves? Both yes picks the loop shape (`{{AGENT_STATE}}/.rig/playbooks/loop.md`); a check with no number picks this plan-build-review flow; no check means no unattended run, and the plan is built with the user present. The plan records the shape and, for a granted run, the judge files (tests, the metric script, fixtures, data, the exit command) as read-only for the run, the budget (time, tries, kill limit per try), and the stop conditions. Enforce the budget outside the agent. A loop run also names the metric command and the may-change list.

   Under a grant, proceed through reversible steps without asking; do the step, and write its row to the decision trail. Keep going after the first implementation lands to a stop condition or completion, and do not relax the exit condition to call a run done; report an unfinished run with the evidence that blocks it. When a plateau hits (`AGENTS.md`), change the approach. Write the decision trail as `{{AGENT_STATE}}/.rig/playbooks/loop.md` says; a loop try follows that playbook.

   Where the repository has `backlog/`, reuse an open task that covers the work or create one with `backlog task create "<title>" --plain`, then start it with `backlog task edit <id> -s "In Progress" -a @thelong`, record the plan with `backlog task edit <id> --plan "<steps>"`, and record the acceptance criteria with `--ac`. Then run `todo list` and `todo create` for the session steps; reuse an open todo that covers the work and create one only for work the list does not have. Record the assumptions and defaults in the plan. Use grilling when the user asks for it or when a user-only answer with no safe default blocks the plan; ask the whole frontier in one round with a recommended answer per question. When `command -v backlog` fails, install it with `npm i -g --prefix ~/.local backlog.md`, confirm `~/.local/bin` is on PATH, and run `backlog instructions overview` at the start of each conversation; read `task-creation`, `task-execution`, or `task-finalization` before the matching action, use `backlog <command> --help` for an unfamiliar command, and edit tasks only through the CLI.

   Plan as a graph. Write it in three passes, in this order, in the shape `{{AGENT_STATE}}/.rig/playbooks/parallel.md` shows:

   - **Name the files before the steps.** List each changed file with what changes in it. Put two steps that need the same file into one unit, whatever the file is: code, a shared test helper, a registry, a fixture, or a document. A docs-only change is a unit of its own.
   - **Group into units by file set.** A unit is the smallest self-contained deliverable: one behavior with its code, tests, and docs in one agent. A piece every unit needs (a constant, a type, an enum, a helper, a fixture, a schema) is its own first unit. One Backlog task can fan out into several units. Name each unit's owned files, check command, isolation (shared checkout, worktree, or workspace), turn budget, and the unit it waits for, if any.
   - **Write the steps inside each unit.** A step names one file and one edit. A unit's steps run in the order the unit lists its files.

   End the plan with its `Fan-out:` line, in the form `Fan-out: F first; A, B, C after F in one message`. When no unit waits, write `Fan-out: A, B, C in one message`. When the work does not split, write `Fan-out: one unit, because <the one file or key>`. When two or more ready units run serially, the line names why in one clause.

   The plan carries the mandatory `### Graph` block below, and step 1 runs the check-plan gate stated in `## The run graph`. The `Fan-out:` line sits after the closing fence, outside the fenced `rig-graph` block.

   `python3 -I "$AGENT_STATE_DIR/tools/riglog.py" mark plan --task <TASK-id>`

2. **Review the plan.** Send the plan to `spec-reviewer` before any code exists, except for a single-file change under the exemption. Send it to `taste-reviewer` when the plan carries an architecture sketch or a code-shape choice the user will see. Send it to `uiux-reviewer` when the plan touches anything `{{AGENT_STATE}}/.rig/playbooks/review.md` step 1 gives that reviewer. Send it to `security-reviewer` only when the plan routes `{{AGENT_STATE}}/.rig/playbooks/security.md`, and to `performance-reviewer` only when the plan routes `{{AGENT_STATE}}/.rig/playbooks/performance.md`. Set the budget from `{{AGENT_STATE}}/.rig/playbooks/review.md` step 3. Fix what they find and continue without a user approval gate; report what you rejected and why in the final report. Send the plan-review brief through the template in `{{AGENT_STATE}}/.rig/playbooks/review.md`: it carries the plan's plan-readiness card and a `Check:` line naming the `check-plan` gate result (`gate skipped: no backlog/` when the repository has no `backlog/`), not the whole task.

   When a must-fix verdict returns the work to step 1, add `--status fail` to the mark command; at the second round, apply the reviewer's must-fix in the plan, then mark `plan-review` with `--status ok` and a note that the two-round budget forbids a third verdict round.

   `python3 -I "$AGENT_STATE_DIR/tools/riglog.py" mark plan-review --task <TASK-id>`

3. **Build units with tests first.** Build on the reviewed plan. Apply each plan default and each reviewer's user decision with a safe default, record the choice in the task notes, and continue. When a user-only answer with no safe default blocks the next edit, ask the whole set once in one numbered message with a recommended answer per question, and stop only for that answer. Where no stop condition in `AGENTS.md` holds, do not wait at a checkpoint; start the build.

   For shipping code, write the invariants as failing tests and watch them fail, following `{{AGENT_STATE}}/.rig/playbooks/testing.md`; every implementer also works test-first. When a check fails for a reason the plan does not name, follow `{{AGENT_STATE}}/.rig/playbooks/debugging.md`. The failing tests are the verified first edit that proves the approach.

   Hand off to the implementer for a delegated change. Give it the reviewed plan; a map of the relevant files and what matters in each; the routed sketches; rejected approaches and why; the landed first edit and its verification; the remaining steps and their checks. Spawn every ready unit of a task and every ready feature stream in one message, following `{{AGENT_STATE}}/.rig/playbooks/parallel.md`; name each unit's owned files, isolation, and turn budget in the brief. A serial single implementer is the exception the plan justifies in one clause.

   Run `{{AGENT_STATE}}/.rig/playbooks/parallel.md` when several Backlog tasks are ready, and start feature streams for the ready tasks within the active-subagent cap in `AGENTS.md`.

   When several shared-checkout units are ready, compute the wait-ordered waves from the validated `### Graph` and invoke the saved `build-review` workflow by name through `SubagentWorkflow` with `{task, plan, waves}`. Each wave runs one test-first `implementer` per ready unit, launches the unit's routed reviewers in parallel only when its check passes, and gives two or more reports to one `review-coordinator` for consolidation only. Pass only shared-checkout units to the workflow; a worktree or workspace unit runs with named `Agent` calls and its isolation. If the workflow fails or returns a null child, record the failure in the task notes, fall back to named `Agent` calls with the same briefs, and report the substitution as a defect in the run's report.

   When a stream needs a running stack, name every workspace the batch needs in the current-turn go-ahead request, create its workspace before spawning the implementer, commit step 3's failing tests on the workspace branch, and put the workspace path, URL, and check command in the brief, following `{{AGENT_STATE}}/.rig/playbooks/workspaces.md`.

   `python3 -I "$AGENT_STATE_DIR/tools/riglog.py" mark build --task <TASK-id>`

4. **Review.** Use `{{AGENT_STATE}}/.rig/playbooks/review.md`. Review each landed unit or stream while others keep running; launch every reviewer of a round in one message, and launch under-cap split batches concurrently, per `{{AGENT_STATE}}/.rig/playbooks/review.md`. A single stream takes its own round; a batch takes one round only when its combined diff stays within the 400-line cap, with one verdict per stream or tree. A diff review above the single-file exemption always routes `spec-reviewer` and `taste-reviewer`, plus `uiux-reviewer` for a user-visible surface, `security-reviewer` for the security route, `performance-reviewer` only when the plan routes `{{AGENT_STATE}}/.rig/playbooks/performance.md`, `test-reviewer` for shipping behavior, and `docs-reviewer` for a documented rule. The build-review pipeline's unit reports are the corpus; when two or more reports cover one unit, `review-coordinator` consolidates duplicates, conflicts, findings, and coverage only and returns no verdict; the orchestrator computes the verdict and states the decision. Judge every finding and give each must-fix an outcome. When a must-fix returns the work to step 3, resume the unit's implementer session with the accepted finding, and resume the raising reviewer's session for the correction check with only the delta and the new revision, per `{{AGENT_STATE}}/.rig/playbooks/review.md`; re-brief a fresh agent only when resume cannot run and report the fallback. When a reviewer cannot launch or complete, launch the failed role with an explicit model override and report the substitution as a defect; no fallback role card exists.

   When a must-fix verdict returns the work to step 3, add `--status fail` to the mark command.

   `python3 -I "$AGENT_STATE_DIR/tools/riglog.py" mark review --task <TASK-id>`

5. **Verify and stop.** Read the diff, run proportionate checks, and trace the affected path when needed. Run the build, lint, typecheck, and test checks the repository documents or the change needs. When one is missing or disabled, follow `{{AGENT_STATE}}/.rig/playbooks/testing.md`. When the plan routes `{{AGENT_STATE}}/.rig/playbooks/performance.md`, run its performance check and report the before and after numbers with the interval or spread and the memory reading; report a claim with no such measurement as unverified. Report the real output, a failure included. For a fan-out, run the global baseline check over the whole changed set before the combined-tree check, following `{{AGENT_STATE}}/.rig/playbooks/parallel.md`. When the plan has a `Done when` line, mark each clause of it met or not met against the check output, and end the report with one line naming what the checks did not cover. When the user asks whether a feature works in the running app, load the `verify-app` skill. When a check fails for a reason the plan does not name, follow `{{AGENT_STATE}}/.rig/playbooks/debugging.md`. A loop run verifies once, at the end, on the best kept commit (`{{AGENT_STATE}}/.rig/playbooks/loop.md`). Run a check; do not sit through it. Do not wait out a long real period (timer, cron, timeout, retry backoff) to prove it works: copy the artifact with a short period, or read the scheduler's computed next elapse, then delete the copy. A test that would block for minutes is a test to redesign. Once current criteria and checks pass, remove dispensable work and stop. Run a command in the foreground with `bash` when the next step needs its output; use `bg_run` with `timeoutSeconds` 600, or 7200 for a server or watcher, when it can hang. Do not start a `fusion_*` workflow unless the user asks for a multi-model workflow. Before reporting done, use `bg_kill` to stop any running server, watcher, or other task you started. When a task fails, times out, or is killed, report its real terminal state. Group related files or guesses into one child; every child spends tokens.

   When a verify check fails and the work returns to its owning node, add `--status fail` to the mark command. After a failed verify mark, re-enter its owning node, `plan` or `build`, fix the defect (a step 1 plan defect or a step 3 build defect), and reach `review` again before recording `verify`; see `## The run graph`.

   `python3 -I "$AGENT_STATE_DIR/tools/riglog.py" mark verify --task <TASK-id>`

6. **Hand off and commit once.** Hand off the session state where the next session will find it: the task notes, which hold the plan, acceptance criteria, verification evidence, and final summary. Do this once the change is verified. Where the repository has `backlog/`, check each met criterion with `backlog task edit <id> --check-ac <n>`, append the verification evidence with `--append-notes`, and write the final summary with `--final-summary`. Append the recorded phase chain to the task notes as `Phases: <phase> -> ...`, joining the `phase` values of the `marks` array in order from `python3 -I "$AGENT_STATE_DIR/tools/riglog.py" graph --task <TASK-id> --json`.

   After the spec is done, reviewed, and verified, run the retrospective and automatic upgrade gate in `{{AGENT_STATE}}/.rig/playbooks/observations.md`: fix in this change any correction or stale line that is within scope; write one open observation for each lesson the change does not fix. Run `python3 -I "$AGENT_STATE_DIR/tools/observe.py" brief` (when it is unset, use the clone path the contract names) and note when `review due: yes`. Update the project knowledge file in the same commit when the work changed how the project works, as the `project-knowledge` skill says. Where the repository has `backlog/`, mark the task done with `backlog task edit <id> -s "Done"`. Land the work as one local commit without asking, made with `git commit` or `agent-state snapshot`; push, merge, or another gated git action stays on the user's explicit go-ahead. Work on a workspace branch commits there per `{{AGENT_STATE}}/.rig/playbooks/workspaces.md`. An automatic upgrade also commits its resolution moves, as `{{AGENT_STATE}}/.rig/playbooks/observations.md` says. After that commit, unless this change is itself an automatic upgrade, run the automatic upgrade pass in `{{AGENT_STATE}}/.rig/playbooks/observations.md` for the clearest open observation the gate allows, or drain the queue when `brief` reported `review due: yes`. Report `observations: none` when no entry was written or resolved; otherwise name each entered or resolved observation.

   `python3 -I "$AGENT_STATE_DIR/tools/riglog.py" mark commit --task <TASK-id>`
