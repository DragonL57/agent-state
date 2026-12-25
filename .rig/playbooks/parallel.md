# Parallel agents

Read this at plan time (workflow step 1) for any work that writes two or more files, and at workflow steps 3 and 4 for build and review. It owns units, the fan-out default, isolation, the brief, global verification, tail handling, and batched review. Same-file regions, worktree unit integration, and the merge queue are TASK-74; until then units own disjoint files.

## The fan-out default

When a task or batch has two or more units that write disjoint files, spawn one agent per unit in one message. A single serial implementer is the exception the plan justifies in one clause. Four moments carry the work:

- Recon via plan-swarm scouts: during plan drafting (workflow step 1), when the sweep spans two or more independent areas, the orchestrator passes 2 to 4 areas to the saved `plan-swarm` workflow through `SubagentWorkflow`; the workflow runs one read-only `scout` agent per area in one message, with each area's question and paths. An inline fallback spawns 2 to 4 read-only `scout` agents in one message with that brief. Read-only recon needs no isolation and no go-ahead.
- Drafts via planners: `plan-swarm` runs one read-only `planner` per disjoint-file unit from a shared settled-facts brief with its unit's owned files, then one `planner` synthesizes the merged plan, and 2 to 4 `plan-critic` agents critique it by lens. A unit draft is one `planner` call; an inline fallback spawns one `planner` per unit in one message. The orchestrator verifies each draft against the repository and writes the only accepted plan, card, and graph.
- Build waves via build-review: after the plan, compute the wait-ordered waves from the validated `### Graph` and invoke the saved `build-review` workflow through `SubagentWorkflow` with `{task, plan, waves}`. Each wave runs one test-first `implementer` per ready shared-checkout unit; graph turns values budget named Agent calls; saved build-review children use defaultMaxTurns: 40 because agent() has no per-call turns option; workflow args reject turns and unknown fields. Pass only shared-checkout units; a worktree or workspace unit runs with named `Agent` calls and its isolation.
- Review corpus and coordinator: the build-review pipeline launches a passing unit's routed reviewers in parallel (the review playbook owns the roles and budgets) and runs one `review-coordinator` when a unit has two or more reports. The coordinator consolidates duplicates, conflicts, findings, and coverage only and returns no verdict; the orchestrator computes the verdict and states the decision.

A saved workflow failure or a null child is recorded in the task notes and falls back to named `Agent` calls with the same briefs, reporting the substitution as a defect. The scripts pass the shared context and unit brief inline and never ask a child to read a playbook.

A feature stream is one ready Backlog task that runs its own plan, units, review, and verification on its own branch, worktree, or workspace. A task waits when a dependency is not done, when another active unit or stream writes one of its files, or when its reviewer has not closed the last must-fix. Work in two or more active streams that touch no shared file runs at the same time.

## Units

A unit is the smallest self-contained deliverable: one behavior with its code, tests, and docs in one agent. Do not split one behavior's code and tests across two agents. One Backlog task can fan out into several units; a Backlog task per unit is not required. A unit names its owned files, check command, isolation, turn budget, and the unit it waits for.

## Foundations first, then parallel

Put the foundations in the working tree before the parallel units start: one unit or the orchestrator owns the enum every unit touches, the state machine, the shared constants, and any shared test helper or fixture. Dependent units name the foundation unit in their wait. When two units would write the same file, branch, or key, split the target so each owns its part, or run them one after the other. Add coordination only when one shared writer is a real invariant.

When you change an API, keep its callers working.

## Isolation ladder

Pick the cheapest rung that fits the unit:

- Read-only work: no isolation, no go-ahead.
- Shared-checkout writers own disjoint files, spawn at most five in one checkout, run no git command, and regenerate no shared artifact: lockfile, codegen output, formatter output, snapshot, or shared test helper. Each check covers the unit's own files; a failure outside them is reported and left alone. The orchestrator commits only after the wave lands.
- Worktree units spawn with `Agent(isolation: "worktree")`. The tool creates a temporary worktree at `HEAD` and removes it on completion; commits land on a `pi-agent-*` branch. The temporary tree needs no user go-ahead. Use it when the unit runs git, needs an isolated check, or the checkout already holds five writers.
- Runtime units: a server, database, containers, or service-backed tests use a rig workspace, following `{{AGENT_STATE}}/.rig/playbooks/workspaces.md`.

## Cap and concurrency

Count implementers and reviewers together. The cap is eight active subagents by default, matching the tracked `maxConcurrent: 8`; five is the recommended start when the split is uncertain. Launch every ready unit of a wave in one message and let the harness queue the rest. A finished agent frees a slot. Raising the cap above eight takes a user go-ahead and a matching `maxConcurrent` change.

The saved workflow run cap is `max(1, min(16, cores - 2))` for one workflow run, independent of the eight-slot session pool; a workflow still launches one child per list item and never past the fixed arg bounds.

Persistent worktrees (`git worktree add`) and rig workspace create keep the user's go-ahead: one explicit current-turn go-ahead names every planned worktree or workspace, and destroy keeps its own go-ahead; `git worktree remove` follows the same rule.

## The brief is the whole context

Give each agent the goal, the files it owns, and its check command in the brief; step 3's brief covers the rest. Do not rely on context outside the brief: a fresh agent knows only what its brief contains. Do not split a task into a brief you cannot write. Put the brief on a durable path inside the repo or the workspace, and when it points at `/tmp`, repeat the essentials in the prompt.

Every drafting brief names the task, the routed playbooks and their sketches, the settled facts, the rejected approaches, the unit's owned files, the plan template, and the plan-readiness card fields; the draft returns only its unit's steps, and the orchestrator owns the plan, card, and graph. The saved workflows pass the shared context and unit brief inline; the cards carry the rules, and no child reads a playbook.

Resume the same agent for a must-fix or a correction check, passing only the accepted finding or the delta and the current revision; when a resume cannot run, such as a worktree unit whose temporary tree the tool removed, brief a fresh agent with the full brief and report the fallback.

Every unit brief also carries the owned file list, the invariants, the anti-goals and banned patterns, the check command, and the reply fields. A reference example is labelled "example of quality, not a template to copy"; the unit learns from its quality and chooses its own form.

Every implementer brief also states:

- You are not alone in this repo. Do not edit, revert, or reformat anything outside your files.
- Do not spawn agents yourself.
- Run at most two builds or tests at once.
- Stop the background jobs you started and delete your temp files before you finish.
- Reply in at most 15 lines with findings and file paths, and no raw logs.
- When the unit runs in a workspace or worktree, state its path and branch, the check command, and the URL when it serves one.

## The pre-dispatch gate

Before spawning an implementer, the orchestrator checks the brief on three points:

- Atomicity: one deliverable that lands on its own, with no other active stream writing its files.
- Self-containment: the brief carries the goal, reviewed plan, owned files, verified first edit, check command, and acceptance criteria, so a fresh agent needs nothing outside it.
- Executable success criteria: each acceptance criterion maps to a command or read-back the implementer can run.

Before launch, the orchestrator captures the baseline: the launch commit SHA, or a sha256 manifest of each owned file plus the pre-launch `git status --porcelain` listing.

Every implementer ends its reply with this block after running the check on its last edit:

```text
Diff: <files changed, each with one-line behavior change>
Check: <command> -> exit <code>: <result line>
Criteria: <each acceptance criterion met, or the one unmet>
Risks: <unresolved risk or none>
```

The orchestrator compares the block with the owned files against that baseline and the recorded Check line before launching reviewers. A missing field, a check run before the last edit, or a mismatch returns the work to the implementer.

## Verify the fan-out globally

Per-unit checks report counts; the orchestrator runs one global check after every shared-checkout writer in the wave settles. Compare the whole changed set with the baseline: assert every immutable region exactly, allow only the expected mutable changes, and check the flag criteria below.

Flag a changed immutable region, a changed unowned file, a count or structure mismatch, a banned string, a duplicate, and a missing or extra word. Inspect every flag plus samples; a count drop in a deliberately rewritten region is a suspect to investigate.

When a unit makes a judgment call, the unit reports the call and its evidence; the orchestrator verifies the call because a structural check cannot judge meaning.

## Handle the tail

Launch all units of a wave in one message and do not poll while they run. When the wave settles, check the missing ids, read the full output file of any truncated notification, then wait for the notification, resume or steer the straggler, or finish its unit with a deterministic script. One straggler does not block validating the finished units. A worktree straggler is recovered from its branch and outputs with `git apply`, not by `resume`.

Prefer per-file atomic edits or idempotent scripts. When a unit stops at its turn limit, apply its valid outputs instead of rerunning the batch; a resume gets a fresh turn budget. Record each agent id and its output path.

## A stream on its own branch

Worktree units follow the isolation ladder above. Before worktree units spawn, the orchestrator commits the session's foundation and verified first edit by owned path so `HEAD` is the launch base, and records the launch commit; no user approval is needed for that local commit. It commits no file the user changed and spawns no worktree unit that depends on uncommitted user changes.

After a worktree unit finishes, check that `git diff --name-only <launch>..<branch>` lists only owned files and report every extra file. Apply the owned files with `git diff <launch> <branch> -- <owned files> | git apply`; merge, cherry-pick, and push stay on the user's go-ahead. Integrate a worktree unit by its branch, never by `git status`.

## A runtime stream gets a workspace

When a stream runs a server, database, containers, or service-backed tests, give it a rig workspace following `{{AGENT_STATE}}/.rig/playbooks/workspaces.md` instead of the shared checkout or a worktree. Name every workspace the batch needs in one go-ahead request, create the workspaces before spawning the implementers, and put each workspace path, branch, URL, and check command in its brief. A code-only unit stays in the shared checkout or a worktree.

## Start a batch

1. Collect the ready Backlog tasks in plan order. A task is ready when its plan is reviewed, its dependencies are done, and its files overlap no active stream.
2. Give each stream its tree: the shared checkout, a worktree, or a rig workspace following `{{AGENT_STATE}}/.rig/playbooks/workspaces.md`. Creating a persistent worktree or workspace takes one explicit go-ahead in the current turn that names every planned one; destroy keeps its own go-ahead.
3. Put each stream's brief together before the first spawn, and launch the whole wave in one message; the harness queues units past the active-subagent cap.
4. When a unit or stream lands, review it under `{{AGENT_STATE}}/.rig/playbooks/review.md` while other units and streams keep running. Read every diff as it lands; a change still being written stays out of review. The build-review workflow gathers the unit's reports; the orchestrator judges every finding and states the verdict.

## Reviewing landed streams

Review each landed unit or stream as soon as it is ready, while the others keep running. A batch whose combined diff stays within the 400-line cap in `{{AGENT_STATE}}/.rig/playbooks/reviewing.md` gets one review round launched in one message, with one verdict per stream or tree and the brief naming each stream's revision and tree. When the batch is over the 400-line cap, split the diff into under-cap batches by unit and launch every batch's reviewers in the same message; mark a batch that cannot start within the active-subagent cap `Unverified` until its own round. When two or more reports cover one unit, one `review-coordinator` consolidates findings and coverage only; it returns no verdict. Never approve one tree from another tree's review.

After each merge, run the combined-tree build and test before the next merge or the batch report; a failure returns to that stream's implementer.

## Work no stream covers

Before integrating, check work no stream covers for a constant that disagrees across two units, documentation describing deleted behavior, or a stub that stops the feature working end to end.

Hand any leftover work to an `implementer` and integrate: read each diff, run checks matched to each artifact's purpose, and trace one user path end to end. Run one integration pass under `{{AGENT_STATE}}/.rig/playbooks/review.md`.

## The plan that makes parallel work

The plan keeps the three passes from workflow step 1 and carries the unit graph under a `### Graph` heading and one fenced `rig-graph` block. Each nonblank line is one unit in the fixed key order:

```text
<ID> | files=<comma-separated paths> | waits=<none|comma-separated ids> | check=<command> | isolation=<shared|worktree|workspace> | turns=<positive int>
```

Short example:

```rig-graph
F | files=src/enum.ts | waits=none | check=npm test | isolation=shared | turns=50
A | files=src/reader.ts,tests/fixtures/r.ts | waits=F | check=npm test | isolation=worktree | turns=50
B | files=src/writer.ts,tests/fixtures/w.ts | waits=F | check=npm test | isolation=worktree | turns=50
C | files=docs/schema.md | waits=F | check=npm test | isolation=shared | turns=30
```

Fan-out: F first; A, B, C after F in one message.

The `Fan-out:` line follows the closing fence, outside the fenced `rig-graph` block. It lists every unit ID in a wait-consistent order, with a waited-on unit first; a single-unit plan may use the `Fan-out: one unit, because <the one file or key>` form from workflow step 1 instead. Units own disjoint files, waits name only defined units or none, isolation is one of `shared`, `worktree`, or `workspace`, and a check value never contains ` | `. The orchestrator computes the wait-ordered waves from this graph for `build-review`; the script carries no scheduler or dependency parser, and the orchestrator passes only the shared-checkout units.

Each ready task keeps its own plan and `Fan-out:` line. A batch is the set of ready tasks whose streams run together; it names each task's tree, files, and check before any spawn.
