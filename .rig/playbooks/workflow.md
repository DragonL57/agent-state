# Workflow

Use this playbook to plan, delegate, and close implementation. The orchestrator's role and delegation rules are in `AGENTS.md`.

Paths written as `{{AGENT_STATE}}/...` in this playbook and other playbooks name the clone root; these files are read in place, not rendered.

Every step that applies runs. A change above the single-file exemption takes plan review and the review step; a single-file change under the exemption takes no reviewer and still writes the plan, starting from its defaults when it has 2+ steps. A change whose review step did not run is reported as a defect in the run.

## Roles

The specialists `implementer`, `taste-reviewer`, `spec-reviewer`, `docs-reviewer`, `test-reviewer`, `uiux-reviewer`, and `fallback-runner` are defined in the harness's agent directories. The implementer is the only editing role. Each specialist runs the model in its agent definition, or the session model when it names none. Give `fallback-runner` an explicit model different from the writer's. On a harness without subagents, apply the roles through separate sessions or one agent adopting each role. When delegation is unavailable, name the spawn that failed, do the work yourself against the same definition, and report the missing spawn as a defect in the run. The work you do yourself is not the review step.

## Resume

At the start of a session, when the repository has `backlog/`, run `backlog instructions overview` and read the open Backlog task including handoff notes in its notes and final summary. Run `python3 -I "$AGENT_STATE_DIR/tools/observe.py" brief` (when `AGENT_STATE_DIR` is unset, use the clone path the contract names). Verify the state with `git status -sb`, `git log --oneline -5`, the referenced Backlog tasks, and the checks they name. Leave changes you did not make alone and report them. Read open observations and run any ready automatic upgrade under `{{AGENT_STATE}}/.rig/playbooks/observations.md` before starting new work; after a rendered instruction changes, run sync and start a fresh session or reload before relying on it.

## Steps

1. **Write the plan.** Write it before the first edit; reading, searching, and running read-only commands to write it is expected. Confirm the working directory and the branch before the first edit.

   The plan names what changes, in which files, the steps with their checks, the exit condition as a command whose success settles it (`Done when: <command>`, a read-back for a document), a default for each open decision, the sketch each routed playbook defines, and what is out of scope.

   When the project has a knowledge file, read it before the plan, as the `project-knowledge` skill says.

   Run the information sweep before drafting: read the task entry, relevant repository files, git status and recent history, and open observations; resolve every unknown a repository read, command, or public source can settle; record every user-only unknown with a recommended default.

   - **Route the task.** Read the playbook for each condition that matches, and include its sketch when the playbook defines one:
     - product scope, a user flow, or a new or changed AI feature: `{{AGENT_STATE}}/.rig/playbooks/product.md`;
     - new modules, public interfaces, or types that cross a module boundary: `{{AGENT_STATE}}/.rig/playbooks/design.md`;
     - a new or changed module, service, dependency, persistent store, cross-module contract, or LLM feature: `{{AGENT_STATE}}/.rig/playbooks/architecture.md`;
     - a screen, component, layout, style, interface copy, or flow: `{{AGENT_STATE}}/.rig/playbooks/ui.md`;
     - documented behavior, a recorded choice, or a falsified hypothesis: `{{AGENT_STATE}}/.rig/playbooks/docs.md`; any document, playbook, prompt, or multi-line commit message: `{{AGENT_STATE}}/.rig/playbooks/writing.md`;
     - a bug fix or a failure whose cause is unknown: `{{AGENT_STATE}}/.rig/playbooks/debugging.md`;
     - shipping code or tests: `{{AGENT_STATE}}/.rig/playbooks/testing.md`;
     - a slice that runs a server, database, or other stack, or a task that changes workspaces: `{{AGENT_STATE}}/.rig/playbooks/workspaces.md`;
     - editing any instruction file: load the `instruction-craft` skill before drafting the wording;
     - changing this harness or another agentic system: its workflow, decision routing, agent roles, context handoff, autonomy boundaries, guardrails, review loop, or learning loop: load the `agentic-system-design` skill;
     - the user asks whether something works in the running app, or the change touches a feature in the target app's feature map: load the `verify-app` skill; when `verify/features.tsv` or `verify/drive.py` is absent, the plan adds them to the change.

   A run that asks for a grant goes through the gate first: does a check exist that can fail? Does one command print a number that improves? Both yes picks the loop shape (`{{AGENT_STATE}}/.rig/playbooks/loop.md`); a check with no number picks this plan-build-review flow; no check means no unattended run, and the plan is built with the user present. The plan records the shape and, for a granted run, the judge files (tests, the metric script, fixtures, data, the exit command) as read-only for the run, the budget (time, tries, kill limit per try), and the stop conditions. A loop run also names the metric command and the may-change list.

   Where the repository has `backlog/`, reuse an open task that covers the work or create one with `backlog task create "<title>" --plain`, then record the plan with `backlog task edit <id> --plan "<steps>"` and the acceptance criteria with `--ac`. Then run `todo list` and `todo create` for the session steps; reuse an open todo that covers the work and create one only for work the list does not have. Record the assumptions and defaults in the plan. Use grilling when the user asks for it or when a user-only answer with no safe default blocks the plan; ask the whole frontier in one round with a recommended answer per question.

   Plan as a graph. Write it in three passes, in this order, in the shape `{{AGENT_STATE}}/.rig/playbooks/parallel.md` shows:

   - **Name the files before the steps.** List each changed file with what changes in it. Put two steps that need the same file into one slice, whatever the file is: code, a shared test helper, a registry, a fixture, or a document. A docs-only change is a slice of its own.
   - **Group into slices by file set.** A slice is the smallest set of files that delivers something checkable on its own. A piece every slice needs (a constant, a type, an enum, a helper, a fixture, a schema) is its own first slice. Name each slice's files, its check command, and the slice it waits for, if any.
   - **Write the steps inside each slice.** A step names one file and one edit. A slice's steps run in the order the slice lists its files.

   End the plan with its `Slices:` line, in the form `Slices: F; A, B, C after F`. When no slice waits for another, write `Slices: A, B, C in parallel`. When the work does not split, write `Slices: A only, because <the one file or key>`. Any of the three forms is a normal plan when it matches the slices above.
2. **Review the plan.** Send the plan to `spec-reviewer` before any code exists, except for a single-file change under the exemption. Send it to `taste-reviewer` when the plan carries an architecture sketch or a code-shape choice the user will see. Send it to `uiux-reviewer` when the plan touches anything `{{AGENT_STATE}}/.rig/playbooks/review.md` step 1 gives that reviewer. Set the budget from `{{AGENT_STATE}}/.rig/playbooks/review.md` step 3. Fix what they find and continue without a user approval gate; report what you rejected and why in the final report.
3. **Resolve blockers and proceed.** Build on the reviewed plan. Apply each plan default and each reviewer's user decision with a safe default, record the choice in the task notes, and continue. When a user-only answer with no safe default blocks the next edit, ask the whole set once in one numbered message with a recommended answer per question, and stop only for that answer. Where no stop condition in `AGENTS.md` holds, do not wait at a checkpoint; start the next step.
4. **Write the invariants as failing tests** for shipping code, and watch them fail, following `{{AGENT_STATE}}/.rig/playbooks/testing.md`. When a check fails for a reason the plan does not name, follow `{{AGENT_STATE}}/.rig/playbooks/debugging.md`.
5. **Hand off to the implementer** for a delegated change. The failing tests are the verified first edit that proves the approach. Give it the reviewed plan; a map of the relevant files and what matters in each; rejected approaches and why; the landed first edit and its verification; the remaining steps and their checks. Disjoint slices go to parallel implementers, following `{{AGENT_STATE}}/.rig/playbooks/parallel.md`; name the slice's files in the brief.

   Spawn the slices in waves as `{{AGENT_STATE}}/.rig/playbooks/parallel.md` says.

   When a slice needs a running stack, get the user's worktree go-ahead and create its workspace before spawning the implementer, commit step 4's failing tests on the workspace branch, and put the workspace path, URL, and check command in the brief, following `{{AGENT_STATE}}/.rig/playbooks/workspaces.md`.
6. **Review** each landed wave before the next code wave starts, using `{{AGENT_STATE}}/.rig/playbooks/review.md`. A wave takes one review round on its whole landed diff.
7. **Verify and stop.** Read the diff, run proportionate checks, and trace the affected path when needed. Run the build, lint, typecheck, and test checks the repository documents or the change needs. When one is missing or disabled, follow `{{AGENT_STATE}}/.rig/playbooks/testing.md`. Report the real output, a failure included. When the plan has a `Done when` line, mark each clause of it met or not met against the check output, and end the report with one line naming what the checks did not cover. When the user asks whether a feature works in the running app, load the `verify-app` skill. When a check fails for a reason the plan does not name, follow `{{AGENT_STATE}}/.rig/playbooks/debugging.md`. A loop run verifies once, at the end, on the best kept commit (`{{AGENT_STATE}}/.rig/playbooks/loop.md`). Run a check; do not sit through it. Do not wait out a long real period (timer, cron, timeout, retry backoff) to prove it works: copy the artifact with a short period, or read the scheduler's computed next elapse, then delete the copy. A test that would block for minutes is a test to redesign. Once current criteria and checks pass, remove dispensable work and stop.
8. **Hand off the session state** where the next session will find it: the task notes, which hold the plan, acceptance criteria, verification evidence, and final summary. Do this once the change is verified.
9. **Learn and commit once.** After the spec is done, reviewed, and verified, run the retrospective in `{{AGENT_STATE}}/.rig/playbooks/observations.md`: fix in this change any correction or stale line that is within scope; write one open observation for each lesson the change does not fix. Run `python3 -I "$AGENT_STATE_DIR/tools/observe.py" brief` (when it is unset, use the clone path the contract names) and note when `review due: yes`. Update the project knowledge file in the same commit when the work changed how the project works, as the `project-knowledge` skill says. Land the work as one local commit without asking, made with `git commit` or `agent-state snapshot`; push, merge, or another gated git action stays on the user's explicit go-ahead. Work on a workspace branch commits there per `{{AGENT_STATE}}/.rig/playbooks/workspaces.md`. An automatic upgrade also commits its resolution moves, as `{{AGENT_STATE}}/.rig/playbooks/observations.md` says. After that commit, unless this change is itself an automatic upgrade, run the automatic upgrade pass in `{{AGENT_STATE}}/.rig/playbooks/observations.md` for the clearest open observation the gate allows, or drain the queue when `brief` reported `review due: yes`. Report `observations: none` when no entry was written or resolved; otherwise name each entered or resolved observation.
