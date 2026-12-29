# Run the workflow

Use this document to run work from intake to hand off. The design model is in [design.md](design.md). The role charters are in [roles.md](roles.md).

The flow is lean by default: use the fewest agents and model calls that clear the exit check. Numbers in [heuristics.md](heuristics.md) are experience starting points, not caps.

## See the work as a computation graph

- Node: one step. It runs once per pass and writes one artifact.
- Edge: the transition between two nodes.
- Gate: a command or read-back whose result chooses the edge. When the gate fails, return to the node that owns the fix.
- Loop: an edge that re-enters an earlier node. Name its stop condition before you run it.
- Stop: a named condition that ends the run and names the next action.

Draw the graph before you run it. Name each node, edge, gate, loop, and stop.

## Keep the default lean

- Write the change in the main session. Delegate only when the scope splits into parts that independent owners finish in parallel, and name the files each delegate owns.
- For playbook triggers see [playbooks/README.md](playbooks/README.md); for fan-out bounds see [heuristics.md](heuristics.md).
- Prefer the fewest agents and model calls that clear the exit check. Each delegate, reviewer, and correction adds one more call and one more read ramp.
- Finish in as few passes as the evidence allows: one short plan, one build, one review round on the whole diff, one fix pass, one verify, one hand off.
- Split the work only when separate ownership makes progress faster or safer. Do not split a change or a review because it looks large; diff size is not a gate.
- When a step uses more than one agent, say why in one line.
- Stop at a named stop condition, not at a number. When the work plateaus, name it and stop.

## The flow

Run these nodes in order: Resume, Plan, Build, Review, Verify, Hand off. Each node writes one artifact. A failed gate returns to the node that owns the fix.

### Resume

- Input: the task record and the repository state.
- Output: a confirmed starting point.
- Read the task record, the recent history, and the working tree state.
- Leave changes you did not make alone. Report them.
- Check: you can name the next node and its artifact.
- Failure branch: stop when the task record contradicts the repository.

### Plan

- Input: the confirmed starting point and its Backlog task record when `backlog/config.yml` exists; see [Backlog owns the work](#backlog-owns-the-work).
- Output: one short plan. It names the files, the change in each, the check, the defaults, and the stop conditions.
- Name every file the change touches before the first edit.
- Load the playbooks whose trigger fires from [playbooks/README.md](playbooks/README.md) before drafting, and name them in the plan. See [playbooks/plan.md](playbooks/plan.md).
- Name the check that proves the task done before the implementation.
- Write decisions as rows in the decision table, each with a recommended default. See [design.md](design.md).
- Send the plan to a reviewer only when the change touches a trust boundary, changes a public contract, or the owner asks for a plan review. Otherwise build from the plan without a plan-review round.
- Check: every acceptance criterion maps to a command or read-back.
- Failure branch: return to Resume when the task record is wrong.

### Build

- Input: the plan.
- Output: the changed files and the check result.
- When the work ships behavior, write the failing check before the implementation.
- Run the check after the last edit.
- Check: the plan's check passes.
- Failure branch: fix the defect and rerun the check. Return to Plan only when the plan itself is wrong.

### Review

- Input: the whole diff and the plan.
- Output: reviewer findings and the orchestrator's decision on each.
- Launch every reviewer for the diff in one message. Pick a reviewer only when the change touches what that role protects. See [roles.md](roles.md).
- Load the reviewer's routed playbook bound in [playbooks/review.md](playbooks/review.md).
- Give the reviewer the whole diff plus the affected callers, wrappers, and signature headers outside the diff. A reviewer that sees only the diff cannot verify an untouched sibling caller. See [harness.md](harness.md).
- One review round covers the whole diff at any size. Do not split the diff by line count.
- Give every must-fix (a finding that blocks acceptance) an outcome: fixed, or rejected with a checkable reason.
- Check: every finding has a recorded decision.
- Failure branch: apply the accepted must-fix in one fix pass and rerun the affected check. Return to Build only when a fix changes behavior the check must prove.

### Verify

- Input: the reviewed diff.
- Output: the check evidence and a met-or-unmet line per criterion.
- Run the checks the plan names. Report the real output, including failures.
- A check counts only when it ran on the current revision. A blocked, skipped, or substituted check is not a pass; name the blocked command and its remedy. See [harness.md](harness.md).
- Check: the plan's exit check passes.
- Failure branch: a plan defect returns to Plan. A build defect returns to Build.

### Hand off

- Input: the verified diff and the evidence.
- Output: the task record with the final summary and the evidence.
- Write the record where the next session will find it.
- Check: a fresh reader can resume from the record alone.

## Stop conditions

Stop only at a named condition. Name the obstacle, the options, and the exact next action.

- When a user-only answer with no safe default blocks the next edit, stop and ask one numbered batch with a recommendation per question.
- When the next action is irreversible, sensitive, or touches a third party, stop for the owner.
- When a blocking rule stops the work, report the rule and the values that triggered it.
- When repeated attempts fail the same exit check, name the plateau and stop.

While an answer is pending, continue independent work.

## Backlog owns the work

When the repository has `backlog/config.yml`, Backlog is the authority for code changes and commit codes. This section is the single home for that rule; other documents link here and carry no fallback.

- Before the first edit, create or open one task file under `backlog/tasks/task-<n> - <Title>.md` per deliverable, not per step. Give it frontmatter `id: <prefix>-<n>` and `status: In Progress`, a description, and numbered acceptance criteria. Derive `<n>` as one above the maximum of frontmatter `id:` values and anchored `<prefix>-<n>` subjects in `git log --format=%s -n 200`; `backlog/config.yml` owns `<prefix>`. `extensions/agent-rig/backlog.ts` implements derivation and task-file validation.
- Name the code in the plan, the todo list, the CHANGELOG entry, and the local commit subject `<task-code> <type>: <summary>`. The `backlog-guard` runtime rule blocks a commit whose subject lacks a matching task file.
- At Hand off, tick the acceptance criteria with evidence, write the final summary, set `status: Done`, and land one local commit under that code. Do not skip the commit for lack of a code: derive or create the task instead.
- Review findings on a delivered change reopen that same task, not a new code: apply the fixes, update its acceptance evidence and final summary, and land them under the same `<prefix>-<n>` subject. Create a new task only for a distinct deliverable or owner-requested new scope.
- TASK-95 and TASK-96 are historical pre-fix exceptions with commits but no task files; strict enforcement applies to commits after TASK-97.
