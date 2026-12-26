# Run the workflow

Use this document to run work from intake to hand off. The design model is in [design.md](design.md). The role charters are in [roles.md](roles.md).

Loop budgets and other numbers live in [heuristics.md](heuristics.md). Treat them as starting points, not caps.

## See the work as a computation graph

- Node: one step. It runs once per pass and writes one artifact.
- Edge: the transition between two nodes.
- Gate: a command or read-back whose result chooses the edge. When the gate fails, return to the node that owns the fix.
- Loop: an edge that re-enters an earlier node. Give every loop a budget before you run it.
- Stop: a named condition that ends the run and names the next action.

Draw the graph before you run it. Name each node, edge, gate, loop, and stop.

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

- Input: the confirmed starting point.
- Output: the plan. It names files, units, checks, defaults, and stop conditions.
- Name the files before the steps.
- Group steps into units by file set. Give each unit disjoint files.
- Give each unit a check and a wait.
- Write decisions as rows in the decision table. See [design.md](design.md).
- Check: every acceptance criterion maps to a command or read-back.
- Failure branch: return to Resume when the task record is wrong.

### Build

- Input: the reviewed plan.
- Output: the changed files and each unit's check result.
- When the work ships behavior, write the failing check before the implementation.
- Run each unit's check after its last edit.
- Check: every unit check passes.
- Failure branch: fix inside the unit. Return to Plan when the plan itself is wrong.

### Review

- Input: the landed diff and the plan.
- Output: reviewer findings and the orchestrator's decision on each.
- Route reviewers by what the change touches. See [roles.md](roles.md).
- Give every must-fix (a finding that blocks acceptance) an outcome: fixed, or rejected with a checkable reason.
- Check: every finding has a recorded decision.
- Failure branch: a must-fix returns to Build. Resume the same worker when you can.

### Verify

- Input: the reviewed diff.
- Output: the check evidence and a met-or-unmet line per criterion.
- Run the checks the plan names. Report the real output, including failures.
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
- When a loop reaches its budget, stop and report.
- When repeated attempts fail the same exit check, name the plateau and stop.

While an answer is pending, continue independent work.

## Keep records optional

- Keep records as plain Markdown files when the project wants them.
- Do not require a tracker, a ledger script, or any other tool to run the flow.
- A task note, a plan file, and a decision record are enough.
- Skip a record when nothing will read it.
