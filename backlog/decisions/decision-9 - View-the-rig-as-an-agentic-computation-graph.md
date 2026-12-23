---
id: decision-9
title: View the rig as an agentic computation graph
date: '2026-12-23T05:18:00Z'
status: accepted
---
## Context

<!-- SECTION:CONTEXT:BEGIN -->
The rig stated its workflow as numbered prose steps, so the gates, failure branches, and rework loops were implicit. A reader could not see where a run re-enters an earlier step or how many times, and nothing checked that a task's plan listed disjoint unit files and a wait-consistent fan-out. The owner also could not see where wall time and tokens went across sessions and tasks: `observe.py brief` reports lessons only, and session transcripts and task notes had to be read by hand. TASK-60 adopts the graph view of the rig as an agentic computation graph, with Mermaid diagrams in `README.md`, strict node and edge rules in `.rig/playbooks/workflow.md`, a machine-checked `### Graph` plan block owned by `.rig/playbooks/parallel.md`, and a host-local run ledger in `tools/riglog.py`.
<!-- SECTION:CONTEXT:END -->

## Decision

<!-- SECTION:DECISION:BEGIN -->
- **The workflow is a fixed directed graph.** Resume is the entry node and writes no mark. The nodes are numbered steps 1 through 9 in fixed order. Each node runs once per pass and writes its artifact and its mark. No node is skipped, merged, or added except under the single-file exemption in `AGENTS.md`. Every gate is a command or read-back whose output is the edge, and a failed check returns to the node that owns the fix.
- **Mark phases cover every node.** `tools/riglog.py mark` accepts `plan`, `plan-review`, `proceed`, `invariants`, `dispatch`, `review`, `verify`, `handoff`, `commit`, and `stop`. Step 3 records `proceed` on the normal path and `stop` at a stop condition. Each mark is one JSON line with `schema: 1`, `event: "mark"`, a UTC timestamp, phase, and task, with optional unit, status, and note.
- **Loop edges carry fixed budgets.** The plan-review edge to step 1 gets at most two rounds. The review must-fix edge to the implementer at step 5 gets at most two rounds. The observation upgrade edge to policy stops at two failed fix attempts on the same edit, as `.rig/playbooks/observations.md` states. Reaching a cap stops at a stop condition in `AGENTS.md`.
- **The check-plan gate is scoped to repositories with `backlog/`.** Step 1 completes only when `python3 -I "$AGENT_STATE_DIR/tools/riglog.py" check-plan <TASK-id>` exits 0. Without `backlog/`, step 1 keeps the plan and its `### Graph` block in the task note and skips the gate.
- **The plan graph block is machine-readable.** The task's Implementation Plan carries `### Graph` with one fenced `rig-graph` block. Each nonblank line names one unit in the fixed key order `<ID> | files=<comma-separated paths> | waits=<none|comma-separated ids> | check=<command> | isolation=<shared|worktree|workspace> | turns=<positive int>`. A `Fan-out:` line follows the closing fence, outside the fenced `rig-graph` block, and lists every unit ID in a wait-consistent order, with a waited-on unit first; a single-unit plan may use the `Fan-out: one unit, because <the one file or key>` form from `.rig/playbooks/workflow.md` instead. Units own disjoint files, waits name only defined units or `none`, isolation is one of `shared`, `worktree`, or `workspace`, and a check value never contains ` | `. `.rig/playbooks/parallel.md` owns this format and `.rig/playbooks/workflow.md` owns the procedure.
- **The ledger is host-local and append-only.** `tools/riglog.py` uses only the Python standard library. It stores `events.jsonl` under `$RIG_LOG_DIR`, else `$XDG_STATE_HOME/rig/ledger`, else `~/.local/state/rig/ledger`. It reads pi session JSONL files without copying them and reports per-session and per-task speed figures from `report` and `brief`; `graph --task <TASK-id>` shows only that task's marks. There is no tracked aggregate and no rotation; deleting the ledger directory that `brief` shows resets the record.
- **`README.md` carries the concept and two Mermaid drawings.** The run graph is `flowchart TD` from Resume through steps 1 to 9 with the gates, the two-round rework edges, and the stop edge to the user. The policy graph is `flowchart LR` from ledger marks and observation records through the automatic upgrade gate to policy and back into the run.
<!-- SECTION:DECISION:END -->

## Alternatives

<!-- SECTION:ALTERNATIVES:BEGIN -->
- **Keep the prose workflow.** Rejected: gates and rework loops stayed implicit, and no check could verify a plan's disjoint files, waits, or fan-out order. Chosen instead: fixed nodes and edges, explicit budgets, and `check-plan` over a `rig-graph` block.
- **Track aggregate metrics in Git.** Rejected: session transcripts and ledger notes are host-local usage and project data, and a tracked aggregate would mix hosts and leak host-specific details into a public repository. Chosen instead: a host-local ledger and read-only session scans.
- **Add a dashboard or UI.** Rejected for this change: `report` and `brief` answer the owner's speed questions from the terminal, and a dashboard has no named user or decision it supports yet. Leave it out until a measured need calls for it.
<!-- SECTION:ALTERNATIVES:END -->

## Consequences

<!-- SECTION:CONSEQUENCES:BEGIN -->
- `README.md` introduces the graph terminology, the two Mermaid drawings, and the `tools/riglog.py` layout row with its commands, ledger paths, and deletion rule.
- `.rig/playbooks/workflow.md` carries the strict run graph, the mark phase list, the three loop budgets, the step 1 gate, and one mark command per node; `.rig/playbooks/parallel.md` owns the `### Graph` block format and its rules.
- `tools/riglog.py` provides `mark`, `check-plan`, `report`, `brief`, `graph`, and `check` with no new dependency; `report` and `brief` exit 0 on this host with real session and ledger values.
- The ledger stays host-local at the documented path, appends without rotation, and is reset by deleting the ledger directory; `tests/riglog.test.mjs` covers its rules and `tests/rig-graph.test.mjs` pins the diagrams and playbook text.
- `decision-9` records this choice and `CHANGELOG.md` carries the `TASK-60` entry; existing pinned playbook tests continue to pass.
<!-- SECTION:CONSEQUENCES:END -->
