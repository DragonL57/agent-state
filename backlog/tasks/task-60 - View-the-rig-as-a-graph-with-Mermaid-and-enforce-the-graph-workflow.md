---
id: TASK-60
title: View the rig as a graph with Mermaid and enforce the graph workflow
status: Done
assignee:
  - '@orchestrator'
created_date: '2026-12-23T05:03:00Z'
updated_date: '2026-12-23T07:17:00Z'
labels:
  - rig
  - workflow
  - documentation
dependencies: []
priority: high
type: enhancement
ordinal: 59000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Adopt the approved graph view of the rig: add the README graph concept with Mermaid diagrams, enforce a strict graph workflow and plan graph block in the playbooks, and add tools/riglog.py to record marks, validate the plan graph, and report session speed metrics from pi transcripts.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 README introduces the rig as an agentic computation graph with two Mermaid diagrams (run graph and policy graph), a short definition set, and a tools/riglog.py row in the layout.
- [x] #2 workflow.md carries the strict run graph: fixed nodes, gates with failure branches, loop edges with budgets, the check-plan gate at step 1, and one ledger mark per node; parallel.md owns the ### Graph rig-graph plan block format; existing pinned playbook text still passes.
- [x] #3 tools/riglog.py implements mark, check-plan, report, brief, graph, and check with tests in tests/riglog.test.mjs; report reads pi session JSONL metrics and ledger marks; ledger state stays host-local; no new dependency.
- [x] #4 tests/rig-graph.test.mjs pins the README diagrams and the workflow and parallel strict rules; npm run check passes; check-plan TASK-60 passes; report and brief run on this host; decision-9 and a CHANGELOG entry carry the task code; one local commit lands.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
## Intent
Adopt the graph view the owner approved on 2026-12-23 for TASK-60. README introduces the rig as an agentic computation graph with two Mermaid drawings. `.rig/playbooks/workflow.md` and `.rig/playbooks/parallel.md` make the graph the binding procedure: fixed nodes, gates, a machine-checked plan graph block, and ledger marks. `tools/riglog.py` records marks, validates the plan graph, and reports speed metrics read from pi session transcripts. Decision `decision-9` records the choice.

## Product sketch
- the user and the job they already do: the owner running pi coding sessions wants to see where wall time and tokens go across sessions and tasks.
- what they do now instead: read session transcripts and task notes by hand; `observe.py brief` reports lessons only, and no tool reports speed.
- the smallest end-to-end outcome this change delivers: `python3 -I tools/riglog.py report` and `brief` print real per-session and per-task numbers from this host's pi sessions and ledger marks, and `check-plan` gates the plan graph at workflow step 1.
- the non-goals: a dashboard or UI, tracked metric aggregates, live pi extension capture, the shared progress journal, ready-set dispatch, and threshold-triggered observations.
- the success signal: `report` and `brief` exit 0 on this host with real values; `check-plan TASK-60` exits 0; the strict workflow lines are pinned by tests; `npm run check` passes.
- the failure path: a malformed ledger line, malformed task file, absent `backlog/`, or a missing explicit `--sessions` directory exits with a named message (1 or 2); the check-plan gate applies only where `backlog/` exists.

## Security sketch
- trust boundary: CLI arguments from the local user; the task markdown under `backlog/tasks/`; pi session JSONL files; the ledger `events.jsonl`. Each is local input validated before use.
- protected asset: session transcripts (read-only, never copied into the ledger) and the host-local ledger including the optional free-text `--note`. No credential is read or written.
- sink: JSON written to the ledger and printed to stdout uses `json.dumps`. No shell, SQL, HTML, or network call; session text stays data.
- secret: none; the tool reads no environment credential and stores none.
- negative path: corrupt ledger line, malformed JSONL lines, malformed task file, oversized note above 4096 characters, unknown phase, and invalid CLI values exit 1 or 2 with a named message and no traceback. Ledger retention: host-local append-only with no rotation; delete the ledger directory shown by `brief` to reset the record.

## Interpretation and defaults
- README owns the concept and the two Mermaid diagrams. `.rig/playbooks/workflow.md` owns the strict procedure. `.rig/playbooks/parallel.md` owns the plan graph block format.
- `tools/riglog.py` is standard library only. Ledger state is host-local at `$RIG_LOG_DIR`, else `$XDG_STATE_HOME/rig/ledger`, else `~/.local/state/rig/ledger`; events file `events.jsonl`. Session JSONL files are read only. No tracked aggregate in this change.
- Sensitive paths stay untouched: pi/AGENTS.md, pi/settings.json, pi/subagents.json, pi/pi-permissions.jsonc, pi/bin/pi, tools/state.py.
- Scope is phase 0-1 of the approved design: `mark`, `check-plan`, `report`, `brief`, `graph`, `check`, and the workflow marks. Out of scope: pi extension live capture, shared journal, ready-set dispatch, threshold observations.
- Resume is the entry into the run graph and writes no mark. The numbered steps 1-9 are the nodes; step 3 marks `proceed` on its normal path and `stop` at a stop condition. Mark phases: `plan`, `plan-review`, `proceed`, `invariants`, `dispatch`, `review`, `verify`, `handoff`, `commit`, and `stop`.
- Loop budgets: the plan review edge re-enters step 1 at most two rounds; the review must-fix edge re-enters the implementer at most two rounds; the observation upgrade edge stops at two failed fix attempts as `.rig/playbooks/observations.md` says. Reaching a cap stops at a stop condition in AGENTS.md.
- The check-plan gate applies when the repository has `backlog/`; without `backlog/`, step 1 keeps the plan and its Graph block in the task note and skips the gate.
- `report` reads top-level sessions (no `parentSession` header) as sessions; child sessions are counted in `child_sessions` and excluded from the session count and median. Absent usage fields count as 0; a missing `durationMs` is skipped; a missing `subagent_type` groups as `unknown`; compactions count top-level `type: "compaction"` lines. `--limit` defaults to the last 20 top-level sessions by start time. Task count in `brief` is distinct `task` values in ledger marks. A missing ledger reads as empty for `report`, `brief`, `graph`, and `check`. A missing explicit `--sessions` directory exits 2; a missing default sessions directory is an empty state naming the path.
- Defaults recorded: `--note` limit 4096 characters; ledger deletion is removing the ledger directory (no `prune` subcommand); the Graph block uses `### Graph` with a fenced `rig-graph` block in the task's Implementation Plan.

### Graph
```rig-graph
A | files=README.md,.rig/playbooks/workflow.md,.rig/playbooks/parallel.md,tests/rig-graph.test.mjs,backlog/decisions/decision-9 - View-the-rig-as-an-agentic-computation-graph.md,CHANGELOG.md | waits=none | check=node --test tests/rig-graph.test.mjs | isolation=shared | turns=50
B | files=tools/riglog.py,tests/riglog.test.mjs | waits=none | check=node --test tests/riglog.test.mjs | isolation=shared | turns=50
```

Fan-out: A, B in one message.

## Unit A: graph docs, strict workflow, and pinning tests (implementer)
1. `README.md`: add `## The rig as a graph` between the "How the rig is put together" and "The rig workflow" sections. Two fenced `mermaid` blocks: the run graph (`flowchart TD` with Resume as the entry, steps 1-9 as nodes, the gates, the plan and review rework edges with their two-round budgets, and the stop edge to the user) and the policy graph (`flowchart LR` from ledger and observations through the automatic upgrade gate to the policy and back into the run). Short prose defines node, edge, gate, scheduler, and loop, says the drawings are Mermaid, and points to `.rig/playbooks/workflow.md` for the binding procedure. Keep the existing parts table, workflow rows and order, and layout block; add a `tools/riglog.py` row to the Repository layout block with the commands and the host-local ledger path and its deletion.
2. `.rig/playbooks/workflow.md`: add `## The run graph` before `## Roles`. State the strict rules: Resume is the entry and writes no mark; one node per numbered step in fixed order; each node runs once per pass and a loop edge re-enters only its owning node within its two-round budget; no node skipped, merged, or added except the single-file exemption in AGENTS.md; each node writes its artifact and its mark; every gate is a command or read-back whose output is the edge; a failed check returns to the node that owns the fix; step 3 records `proceed` on the normal path and `mark stop` at a stop condition; when the repository has `backlog/`, step 1 completes only when `python3 -I "$AGENT_STATE_DIR/tools/riglog.py" check-plan <TASK-id>` exits 0, and without `backlog/` the plan and Graph block stay in the task note without the gate. Give the node and edge line, the phases (`plan`, `plan-review`, `proceed`, `invariants`, `dispatch`, `review`, `verify`, `handoff`, `commit`, `stop`), and the three loop edges (plan review to plan, review must-fix to implementer, observation upgrade to policy) with their budgets. In step 1 add the mandatory `### Graph` block and the check-plan gate. End steps 1, 2, 3, 4, 5, 6, 7, 8, 9 with their `python3 -I "$AGENT_STATE_DIR/tools/riglog.py" mark <phase> --task <TASK-id>` line; step 3's normal path marks `proceed` and its stop path `stop`; the observation stop stays as `.rig/playbooks/observations.md` states. Preserve every phrase existing tests pin, including routes, Roles, and the numbered headings; use only token paths for playbook references.
3. `.rig/playbooks/parallel.md`: in "The plan that makes parallel work", replace the example Files/Units text block with the required `### Graph` block: one fenced `rig-graph` block, one line per unit in fixed order `<ID> | files=<comma-separated paths> | waits=<none|comma-separated ids> | check=<command> | isolation=<shared|worktree|workspace> | turns=<positive int>`, then the `Fan-out:` line listing every unit ID in a wait-consistent order (a waited-on unit first). Units own disjoint files; waits name only defined units or none; a `check` value never contains the substring ` | `. Keep every phrase tests pin.
4. Fill the CLI-created `backlog/decisions/decision-9 - View-the-rig-as-an-agentic-computation-graph.md` (created with `backlog decision create`, status accepted) in decision-7's section shape: context (TASK-60, the graph view), decision (node rules, mark phases, loop budgets, host-local ledger and deletion, `### Graph` format), alternatives (keep prose workflow; tracked aggregate metrics; add a dashboard), consequences.
5. Add `tests/rig-graph.test.mjs`: pin the README section and layout row, two or more fenced mermaid `flowchart` blocks with basic shape checks, the workflow graph section phrases (Resume writes no mark, once per pass, two-round budgets, check-plan gate and its no-backlog branch, each step's mark including `proceed`), the parallel block fields and rules, and the decision-9 file existence.
6. `CHANGELOG.md`: add a `### TASK-60 ...` entry under `[Unreleased]` covering README, playbooks, decision-9, tools/riglog.py, and tests.

## Unit B: run ledger tool (implementer)
1. `tools/riglog.py` (stdlib only, Python 3.11+):
   - Ledger dir: `$RIG_LOG_DIR`, else `$XDG_STATE_HOME/rig/ledger`, else `~/.local/state/rig/ledger`; events file `events.jsonl`. One JSON object per line via `json.dumps`: `schema: 1`, `event: "mark"`, `ts` UTC ISO-8601, `phase`, `task`; optional `unit`, `status`, `note`.
   - `mark <phase> --task TASK-N [--unit U] [--status ok|fail] [--note TEXT]`: phases `plan`, `plan-review`, `proceed`, `invariants`, `dispatch`, `review`, `verify`, `handoff`, `commit`, `stop`. Unknown phase or note over 4096 characters exits 2 naming the fix. Prints the recorded line.
   - `check-plan TASK-N`: CWD is the repo root; find the task file under `backlog/tasks/` whose frontmatter `id:` matches TASK-N; a missing `backlog/tasks` or task exits 2 naming it. Find the `### Graph` heading and the fenced `rig-graph` block under it. Parse each nonblank line as `<ID> | files=... | waits=... | check=... | isolation=... | turns=...` with the five keys in fixed order. Require at least one unit; ID is `[A-Z][A-Z0-9]*`; unique IDs; files nonempty comma-separated paths; waits `none` or comma-separated known IDs; waits acyclic; no file repeated across units; check nonempty and free of ` | `; isolation `shared`, `worktree`, or `workspace`; turns a positive integer; a `Fan-out: ` line containing every unit ID in an order consistent with waits. Exit 0 clean; otherwise one line per problem naming the unit and the fix, exit 1. Missing Graph or missing Fan-out fails.
   - `report [--json] [--sessions DIR] [--limit N]`: default sessions dir `~/.pi/agent/sessions/--<cwd without leading /, with / replaced by ->--`; an explicit `--sessions` directory that does not exist exits 2 naming it; a missing default directory is empty and names the path. Scan `*.jsonl` recursively. Sessions without a `parentSession` header are top-level: id, cwd, start, end, wall seconds, assistant turns, tool calls, tool seconds from toolResult `durationMs`, tokens (`input`, `output`, `cacheRead`, `cacheWrite`, `reasoning`, absent counts 0), cost from `usage.cost.total`, compactions, Agent toolCalls grouped by `arguments.subagent_type` with missing as `unknown`. Files with a `parentSession` header are children: counted in `child_sessions` and excluded from session count and median. `--limit` defaults to 20, last top-level sessions by start. Ledger marks grouped by task with phases in time order and elapsed `plan` to `commit`; a missing ledger is empty. Print a compact table; `--json` prints one object `{sessions, child_sessions, marks}`. Unparseable JSONL lines are skipped and counted. `report` never writes.
   - `brief [--json] [--sessions DIR]`: one line with mark count, session count over the last 14 days (top-level only), child session count, distinct task count, median session wall minutes, total tokens, total cost, and the ledger path. Exit 0 with zeros when empty or the default sessions path is missing.
   - `graph --task TASK-N [--json]`: print a fenced `mermaid` `flowchart LR` with one node per recorded mark in order and unit nodes from the task Graph block; `--json` prints `{units, edges, marks}`; missing ledger is empty; missing task exits 2.
   - `check`: validate every ledger line (schema, event, required fields, phase set, ISO timestamp) and report the line number on a problem; exit 1 on problems, otherwise `ledger: <N> event(s), 0 problem(s)`; a missing ledger is 0 events.
   - Operational errors print to stderr and exit 2 without tracebacks. The tool never touches git or the network, imports no third-party package, and writes no file except the ledger on `mark`.
2. `tests/riglog.test.mjs`: node:test spawning `python3 -I <absolute tools/riglog.py>` with cwd a temp repo and `RIG_LOG_DIR` under temp. Fixtures: a valid task file with the Graph block and Fan-out line; one top-level JSONL session with header, user message, assistant usage plus an Agent toolCall, a toolResult with `durationMs`, and a compaction; one child session with a `parentSession` header; a ledger line. Tests: mark then check passes; unknown phase fails; oversized note fails; `check-plan` passes and fails for each rule class (missing Graph, duplicate ID, invalid ID, empty files, missing key, reordered keys, unknown wait, cycle, shared file, bad isolation, zero turns, empty check, check with ` | `, missing Fan-out, Fan-out order contradicting waits); report `--json` returns the expected top-level values, excludes the child from sessions and counts it in `child_sessions`, and skips a bad line; explicit missing `--sessions` exits 2; existing empty dir returns zeros; brief exits 0; graph prints mermaid with a unit ID; check flags a corrupt ledger line with its line number and exits 1; missing ledger is empty.

## Verification and done
- Unit A check: `node --test tests/rig-graph.test.mjs`.
- Unit B check: `node --test tests/riglog.test.mjs`.
- Global: `npm run check` exits 0.
- `python3 -I tools/riglog.py check-plan TASK-60` exits 0 against this task's plan block.
- `python3 -I tools/riglog.py report` and `brief` exit 0 on this host with real values; `python3 -I tools/riglog.py check` reports 0 problems.
- `python3 -I tools/state.py check` exits 0.
- One local commit whose subject starts with `TASK-60`.

## Performance sketch (added in the review correction round)
- workload: `report` and `brief` scan the host pi session directory (91 JSONL files, about 60 MB at this revision, largest 7.1 MB) and the append-only ledger at `events.jsonl`.
- baseline: after streaming, `report --json` took 0.141 s and `brief` 0.142 s wall on this host on 2026-12-23; before streaming each session file was read whole into memory.
- budget: `report` and `brief` finish under 2 s at 10x the current session bytes, with memory bounded by the largest single line rather than total session bytes.
- hot path: the `parse_session_file` line loop over `*.jsonl` under `~/.pi/agent/sessions/--<slug>--/`, and the `read_ledger` line loop over `events.jsonl`.
- order: session scanning is O(total lines) once per `report` or `brief`; ledger scanning is O(events); no nested scan over sessions.
- scale limit: the ledger has no rotation by decision; `read_ledger` streams lines and keeps validated records in memory for report grouping (tens of MB at 100k events), with per-task indexing as the upgrade path if that becomes the bottleneck. Child session files stop after the header line.
- evidence: `time python3 -I tools/riglog.py report --json > /dev/null` and `brief`; `node --test tests/riglog.test.mjs` covers the streaming parser, a 21-session default-limit fixture, and degraded and child files.

## Clarifications applied after review
- Fan-out single-unit form: `Fan-out: one unit, because <...>` is accepted by `check-plan` when the plan has exactly one unit that waits on none, matching workflow.md's pinned sentence.
- `graph --task TASK-N` shows only that task's marks, ordered by timestamp, in both Mermaid and JSON.
- `brief` uses the 14-day window for all session metrics including the child count, and the human line labels the child count "in 14d"; `report --limit` limits the printed table while the median wall covers all top-level sessions.
- Token totals add `input`, `output`, `cacheRead`, and `cacheWrite` only; `reasoning` is kept in the per-session object but is not added on top of `output`.
- `mark --task` trims and requires `TASK-N`; `check` rejects unknown ledger fields and validates the optional `unit`, `status`, and `note` fields.
- The performance sketch above is part of this plan; `performance.md` was not routed before the correction round, and the streaming scan and measured evidence now close that gap.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
## Plan review — 2026-12-23

- spec-reviewer: changes needed; 5 must-fix, 3 minor, 1 user decision. Fixed in the plan: ### Graph heading unified; proceed and stop phases cover every node (Resume writes no mark); product sketch and security sketch added; decision-9 created through backlog decision create; JSONL defaults, --limit, task count, missing ledger, missing sessions dir defined; test invocation absolute path and parser failure cases extended.
- taste-reviewer: changes needed; 4 must-fix, 4 minor. Fixed: check-plan gate scoped to repositories with backlog/; each node runs once per pass and loop edges re-enter within a two-round budget; proceed phase; child sessions (parentSession) excluded from session count and median; default sessions dir formula drops the leading slash and missing explicit --sessions exits 2; ### Graph block replaces the Files/Units example; Fan-out line cross-checked against waits; check value forbids ' | '; ledger deletion path named in README.
- Defaults applied: two rounds per plan-review and review-must-fix loop; note limit 4096 characters; --limit 20 sessions; ledger deletion is rm of the ledger dir; no-backlog repos write the plan and Graph block in the task note without the check-plan gate.
- Review cost: plan-spec 10 of 12 turns, 12m20s; plan-taste 10 of 12 turns, 4m36s; timed-out commands: none.

## Review round 1 (implementation, batches under 400 changed lines, 20 turns each)
Plan review: spec-reviewer and taste-reviewer changes needed; must-fixes folded into the plan before code existed (### Graph heading, proceed/stop phases, loop budgets, backlog-scoped gate, child session exclusion, JSONL defaults, test invocation, performance/product/security sketches).

Implementation: units A (docs, workflow, parallel, decision-9, tests/rig-graph.test.mjs, CHANGELOG) and B (tools/riglog.py, tests/riglog.test.mjs) launched in one message in the shared checkout; checks passed before review.

Review batches: B1 docs (spec 12/20 turns ~10m, taste 7/20 ~4m, docs 9/20 ~4m), B2 tests/rig-graph.test.mjs (spec 11/20 ~12m, taste 8/20 ~4m, test 5/20 ~4m), B3 tools/riglog.py lines 1-340 (spec 8/20 ~8m, taste 12/20 ~6m), B4 lines 341-680 (spec 10/20 ~13m, taste 8/20 ~4m), B5 lines 681-1014 (spec 16/20 ~13m, taste 7/20 ~5m), B6 tests/riglog.test.mjs lines 1-400 (spec 9/20 ~6m, taste 8/20 ~7m, test 9/20 ~6m), B7 lines 401-782 (spec 8/20 ~11m, taste 11/20 ~5m, test 10/20 ~7m). Verdicts: B1 spec changes needed, B1 taste clean, B1 docs changes needed; B2 spec changes needed, B2 taste clean, B2 test changes needed; B3 spec changes needed, B3 taste clean; B4 spec changes needed, B4 taste clean; B5 spec changes needed, B5 taste changes needed; B6 spec changes needed, B6 taste clean, B6 test changes needed; B7 spec changes needed, B7 taste clean, B7 test changes needed. Timed-out commands: none; model substitutions: none.

Must-fix outcomes (all fixed):
- B1 spec: README verify-failure edge now routes to each owning node (S1/S4/S5) and G3 is named in workflow.md's branch list; loop-budget sentence scoped with gate-failure returns; step 3 places mark proceed after the normal-path sentence and mark stop as its alternative; layout row names the ledger directory chain holding events.jsonl. Also split the definition sentence, defined "one cluster", and renamed the policy node with the allowed-upgrade scope ("or focused check" added in the second correction round).
- B1 docs: README policy text and node now exclude contract changes (stop condition) and include a focused check; the pinned single-unit Fan-out form is documented as an exception in parallel.md/decision-9 and accepted by check-plan when one unit waits none; Fan-out is outside the fence.
- B2 spec/test: assertMermaidBlock parses every statement as a node or --> edge and rejects ->, ---, unquoted labels, dangling syntax, and unbalanced quotes/brackets; every run/policy edge, label, exact edge set, and per-edge budget sentence is pinned; parallel.md example is validated field by field against the rules (C waits F); each workflow step's mark set is compared exactly.
- B3 spec: read_ledger treats only FileNotFoundError as missing and raises named RiglogError for unreadable/non-regular paths; mark appends with a leading newline when the ledger lacks a trailing newline; validate_record validates optional fields, rejects unknown keys and non-int schema; --task trims and requires TASK-N; load_task reports OSError names; huge-digit turns return None.
- B4 spec: timestamp_of guards non-finite/out-of-range nested epoch ms; loads_strict rejects NaN/Infinity constants, is_number requires finite, json.dumps uses allow_nan=False; parse_positive_int catches ValueError; session files stream line-by-line and child files stop at the header; find_fanout takes the last line.
- B5 spec/taste: counted_tokens and brief totals sum input+output+cacheRead+cacheWrite only (reasoning stays per-session, not double-counted); missing default sessions dir names the path on JSON stderr; graph reuses parse_plan_graph and rejects invalid plans exit 2; report fixed-width columns, shared median_wall_minutes, brief derives BRIEF_DAYS and labels child count in 14d; timestamp fallback guarded with protocol comment.
- B6 spec/test: check-plan table adds missing fence, unterminated fence, empty block, self-wait, empty waits, empty waits segment, missing isolation, empty path segment, extra field, huge turns; tests add malformed task files, invalid CLI values, all ten phases, append ordering, workspace/multi-ID waits, single-unit fan-out.
- B7 spec/test: brief 14-day exclusion tested with old top-level and old child sessions; degraded session fields (absent usage, missing durationMs, missing subagent_type, two toolResults) tested; report/brief/graph on a corrupt ledger exit 2 with line and problem; check per-line messages cover task/non-object/blank/NaN/Infinity/optional fields/unknown key/schema 1.0; --limit default 20, negative/non-integer, and median over all top-level sessions tested; graph mark ordering, mark edges, and task scoping tested.

User decisions applied (recorded in plan "Clarifications applied after review" and decision-9): (a) graph --task scopes marks to that task, ordered by time, in Mermaid and JSON; (b) brief uses the 14-day window for all session metrics including child sessions, labelled "in 14d"; (c) report --limit limits the printed table while median wall covers all top-level sessions.

Plan appended: Performance sketch (workload: host pi sessions dir 91 JSONL files ~60 MB; baseline after streaming: report 0.141 s, brief 0.142 s single run on this host; budget: under 2 s at 10x bytes is a target not yet measured; hot path, order, scale limit, evidence) and the clarifications above.

## Correction rounds (8 turns each)
Correction wave 1/2: 14 checks sent only the delta to the reviewers that raised must-fix findings. Costs: b1-spec 8/8 ~2m clean; b1-docs 7/8 ~4m clean; b2-spec 6/8 ~4.5m clean; b2-test 8/8 ~6m clean; b3-spec 4/8 ~2m changes needed (new: mark --unit empty accepted); b4-spec 8/8 ~6.5m clean; b5-spec 8/8 ~2m clean; b5-taste 8/8 ~2m clean; b6-spec 7/8 ~3m clean; b6-test 6/8 ~5m changes needed (new: waits empty-segment branch untested); b7-spec 7/8 ~2.5m clean; b7-test 7/8 ~4m clean. Fixed new must-fixes and parser minors in a second correction: mark validates/trims --unit (empty/blank exits 2, ledger unchanged); check-plan tests cover waits=A,,B and missing isolation; parse_unit_line reports missing isolation instead of check-pipe; timestamp_of returns raw only when parsed; session files read binary line-by-line with per-line UTF-8 errors counted and child files stopping at the header; group_marks parses timestamps once; MIN_UTC used. Re-checks: b3-spec 5/8 ~2m clean; b6-test 7/8 ~3m clean. Timed-out commands: none; model substitutions: none.

Minor findings waived with reasons: cross-process concurrent mark probe/append race (marks are written sequentially by one local session in fixed workflow order; the single a+b handle removes same-process drift and no advisory lock is added); exact 14-day instant boundary mutation (a wall-clock equality test is flaky; 20-day-old exclusion, recent inclusion, and the BRIDGE_DAYS-derived label pin the window); timestampless child session absent from brief's 14-day count (it cannot be placed in the window; report counts all children); punctuation/plural and duplicate-check style pins in tests/riglog.test.mjs; B4 performance baseline is a single post-streaming run and the 10x budget remains an unmeasured target (recorded in the plan note).

## Verification
npm run check -> exit 0 (275 tests, tsc --noEmit clean, observe check 0 problems); node --test tests/rig-graph.test.mjs 8 pass; node --test tests/riglog.test.mjs 34 pass; python3 -I tools/riglog.py check-plan TASK-60 exit 0; check reports 0 events 0 problems; brief exits 0 with real host numbers (11 sessions in 14d, 100 child sessions in 14d, median 63.224 min, 140,829,864 tokens, cost 3.493893); report --json and graph --task TASK-60 exit 0; report/brief ~0.14 s each; sensitive paths untouched.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added the graph view of the rig and enforced it. README introduces the agentic computation graph with definitions and two Mermaid diagrams (run graph and policy graph) plus the riglog layout row; .rig/playbooks/workflow.md adds a strict run graph with branch edges, gate failure returns, two-round loop budgets, the backlog-scoped check-plan gate, and one ledger mark per step; .rig/playbooks/parallel.md owns the ### Graph rig-graph plan block format with the single-unit Fan-out exception; decision-9 records the choice; tools/riglog.py provides mark, check-plan, report, brief, graph, and check over a host-local events.jsonl ledger and read-only pi session JSONL streaming. Tests pin the docs/diagrams and cover the CLI, malformed input, strict ledger/JSON validation, session metrics, 14-day brief window, task-scoped ordered graph, and report median. Verified with npm run check (275 tests, tsc clean, observe 0 problems), check-plan TASK-60 exit 0, check 0 events, report/brief exit 0 on this host (~0.14 s), and two review rounds (18 first-round reviewers, 14 correction checks) with all must-fixes fixed and rechecked clean; one local commit. Follow-ups: the 10x-bytes performance budget is an unmeasured target; cross-process concurrent mark writes rely on the host-local sequential-mark workflow; a real Mermaid renderer was not installed, so diagram rendering is pinned by syntax/edge tests rather than a renderer.
<!-- SECTION:FINAL_SUMMARY:END -->
