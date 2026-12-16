# Workflow

Use this playbook to plan, delegate, and close implementation. The orchestrator's role and delegation rules are in `AGENTS.md`.

Every step that applies runs. A change above the single-file exemption takes the review step. A change whose review step did not run is reported as a defect in the run.

## Roles

The specialists `implementer`, `taste-reviewer`, `spec-reviewer`, `docs-reviewer`, `test-reviewer`, `uiux-reviewer`, and `fallback-runner` are defined in the harness's agent directories. The implementer is the only editing role. Each specialist runs the model in its agent definition, or the session model when it names none. Give `fallback-runner` an explicit model different from the writer's. On a harness without subagents, apply the roles through separate sessions or one agent adopting each role. When delegation is unavailable, name the spawn that failed, do the work yourself against the same definition, and report the missing spawn as a defect in the run. The work you do yourself is not the review step.

## Steps

1. **Write the plan.** Write it before the first edit; reading, searching, and running read-only commands to write it is expected. Confirm the working directory and the branch before the first edit. The plan names what changes, in which files, the steps with their checks, the exit condition as a command whose success settles it (`Done when: <command>`, a read-back for a document), a default for each open decision, the sketch from `.rig/playbooks/design.md`, and what is out of scope. Where the repository has `backlog/`, reuse an open task that covers the work or create one with `backlog task create "<title>" --plain`, then record the plan with `backlog task edit <id> --plan "<steps>"` and the acceptance criteria with `--ac`. Then run `todo list` and `todo create` for the session steps; reuse an open todo that covers the work and create one only for work the list does not have. Use grilling when the user asks or when an unresolved product choice that belongs to the user blocks the plan.

   Plan as a graph. Write it in three passes, in this order, in the shape `.rig/playbooks/parallel.md` shows:

   - **Name the files before the steps.** List each changed file with what changes in it. Put two steps that need the same file into one slice, whatever the file is: code, a shared test helper, a registry, a fixture, or a document. A docs-only change is a slice of its own.
   - **Group into slices by file set.** A slice is the smallest set of files that delivers something checkable on its own. A piece every slice needs (a constant, a type, an enum, a helper, a fixture, a schema) is its own first slice. Name each slice's files, its check command, and the slice it waits for, if any.
   - **Write the steps inside each slice.** A step names one file and one edit. A slice's steps run in the order the slice lists its files.

   End the plan with its `Slices:` line, in the form `Slices: F; A, B, C after F`. When no slice waits for another, write `Slices: A, B, C in parallel`. When the work does not split, write `Slices: A only, because <the one file or key>`. Any of the three forms is a normal plan when it matches the slices above.
2. **Review the plan.** Send the plan to `spec-reviewer` before any code exists, and to `taste-reviewer` when the shape is a product choice the user will see. Send it to `uiux-reviewer` when the plan touches anything `review.md` step 1 gives that reviewer. Set the budget from `.rig/playbooks/review.md` step 3. Fix what they find, and tell the user what you rejected and why.
3. **Get the user's approval.** Build nothing before the user approves the reviewed plan. An autonomy grant covers this approval (`AGENTS.md`).
4. **Write the invariants as failing tests** for shipping code, and watch them fail, following `.rig/playbooks/testing.md`.
5. **Hand off to the implementer** for a delegated change. The failing tests are the verified first edit that proves the approach. Give it the approved plan; a map of the relevant files and what matters in each; rejected approaches and why; the landed first edit and its verification; the remaining steps and their checks. Disjoint slices go to parallel implementers, following `.rig/playbooks/parallel.md`; name the slice's files in the brief.

   Spawn the slices in waves as `.rig/playbooks/parallel.md` says.
6. **Review** each landed wave before the next code wave starts, using `.rig/playbooks/review.md`. A wave takes one review round on its whole landed diff.
7. **Verify and stop.** Read the diff, run proportionate checks, and trace the affected path when needed. Run the build, lint, typecheck, and test command the repo defines, and report the real output, a failure included. Run a check; do not sit through it. Do not wait out a long real period (timer, cron, timeout, retry backoff) to prove it works: copy the artifact with a short period, or read the scheduler's computed next elapse, then delete the copy. A test that would block for minutes is a test to redesign. Once current criteria and checks pass, remove dispensable work and stop.
8. **Hand off the session state** where the next session will find it: the task notes, plus the handoff this harness provides. Do this once the change is verified.
9. **Commit once.** After the spec is done and reviewed, make the single commit, or an `agent-state snapshot`, on the user's go-ahead. Before the commit, run `python3 -I "$AGENT_STATE_DIR/tools/observe.py" brief` (when it is unset, use the clone path the contract names). When this session produced a correction or a repeated workflow with no fix in this change, write one observation and name it in the report; otherwise report `observations: none`. If `brief` reports `review due: yes`, name the review in the report and point at `$AGENT_STATE_DIR/.rig/playbooks/observations.md`.
