# Parallel agents

Read this after `{{AGENT_STATE}}/.rig/playbooks/workflow.md` steps 1 and 5, when several ready Backlog tasks can run as feature streams.

For a small or short-lived project, give it one implementer at a time. Run streams in parallel only when the time they save is longer than the time they cost to set up and merge.

## Feature streams

A feature stream is one ready Backlog task that runs its own plan, implementer, review, and verification on its own branch or workspace. A task waits when a dependency is not done, when another active stream writes one of its files, or when its reviewer has not closed the last must-fix. Streams that touch no shared file run at the same time.

The cap is the active-subagent cap in `AGENTS.md`. The cap counts implementers and reviewers together, and the orchestrator is not counted. The default cap is five active subagents. Raise it to up to eight only when every stream has its own branch or workspace, the work fits memory and CPU, and the user gave one explicit go-ahead in the current turn naming the extra worktrees or workspaces. When the count is at the cap, a finished implementer or reviewer frees a slot for the next ready stream; do not hold the batch for a barrier.

A shared-checkout stream runs alone: no other stream writes the shared checkout while it runs. A stream on its own branch or workspace runs beside it. When only one stream is ready, one implementer still owns its files and one review follows.

## The plan that makes parallel work

Example shape for the three passes in `{{AGENT_STATE}}/.rig/playbooks/workflow.md` step 1:

```text
Files
  src/enum.ts          +2 cases
  src/reader.ts        handles the two cases
  src/writer.ts        emits them
  tests/fixtures/r.ts  fixtures the reader needs
  tests/fixtures/w.ts  fixtures the writer needs
  docs/schema.md       the new cases

Slices
  F  foundation   src/enum.ts                          check: npm test
  A  read path    src/reader.ts, tests/fixtures/r.ts   waits: F
  B  write path   src/writer.ts, tests/fixtures/w.ts   waits: F
  C  docs         docs/schema.md                       waits: none

Slices: F, C; A, B after F.
```

Each ready task keeps its own plan and `Slices:` line. A batch is the set of ready tasks whose streams run together; it names each task's tree, files, and check before any spawn.

## Start a batch

1. Collect the ready Backlog tasks in plan order. A task is ready when its plan is reviewed, its dependencies are done, and its files overlap no active stream.
2. Give each task a tree: the shared checkout, a branch worktree, or a rig workspace following `{{AGENT_STATE}}/.rig/playbooks/workspaces.md`. Creating a worktree or workspace takes one explicit go-ahead in the current turn that names every planned one; destroy keeps its own go-ahead.
3. Put each stream's brief together before the first spawn, and start streams only while the active-subagent cap allows.
4. When a stream lands, review it under `{{AGENT_STATE}}/.rig/playbooks/review.md` while other streams keep running. Read every diff as it lands; a change still being written stays out of review.

## Pre-dispatch gate

Before spawning an implementer, the orchestrator checks the brief on three points:

- Atomicity: one deliverable that lands on its own, with no other active stream writing its files.
- Self-containment: the brief carries the goal, reviewed plan, owned files, verified first edit, check command, and acceptance criteria, so a fresh agent needs nothing outside it.
- Executable success criteria: each acceptance criterion maps to a command or read-back the implementer can run.

Every implementer ends its reply with this block after running the check on its last edit:

```text
Diff: <files changed, each with one-line behavior change>
Check: <command> -> exit <code>: <result line>
Criteria: <each acceptance criterion met, or the one unmet>
Risks: <unresolved risk or none>
```

The orchestrator compares the block with `git status --porcelain -- <stream files>` and `git diff -- <stream files>` (for a worktree stream, `git diff <its base> <its branch> -- <its files>`) and the recorded Check line before launching reviewers. A missing field, a check run before the last edit, or a mismatch returns the work to the implementer.

## The brief is the whole context

Give each agent the goal, the files it owns, and its check command in the brief; step 5's brief covers the rest. Do not rely on context outside the brief: a fresh agent knows only what its brief contains. Do not split a task into a brief you cannot write.

Every implementer brief also states:

- You are not alone in this repo. Do not edit, revert, or reformat anything outside your files.
- Do not spawn agents yourself.
- Run at most two builds or tests at once.
- Stop the background jobs you started and delete your temp files before you finish.
- Reply in at most 15 lines with findings and file paths, and no raw logs.
- When the stream runs in a workspace, state its path, branch, URL, and check command.

## Foundations first, then parallel

Put the foundations in the working tree before the parallel streams start: one agent owns the enum every stream touches, the state machine, and the shared constants. Then assign each remaining agent files no other stream touches, including any shared test helper or fixture. When two streams would write the same file, branch, or key, split the target so each owns its part, or run them one after the other. Add coordination only when one shared writer is a real invariant.

When you change an API, keep its callers working.

## One checkout, disjoint files

Every code-only stream in the shared checkout runs in that checkout. A stream in the shared checkout runs no git command. Nothing is committed until the work is done and reviewed. Only one shared-checkout stream runs at a time.

Rules for the shared checkout:

- A stream never regenerates a shared artifact: a lockfile, codegen output, formatter output, or a snapshot. Hand install, codegen, format, and snapshot updates to one `implementer` after every stream lands.
- A stream's check covers its own files. When a check fails outside its file set, the stream reports that failure and leaves the file alone. The orchestrator re-runs that check after the neighbour lands.
- Before integrating, the orchestrator reads each stream with `git diff -- <its files>` and `git status --porcelain -- <its files>`.

## A stream on its own branch

When a code-only stream must merge as its own branch, or must start without the tree's uncommitted work, run it in a worktree. `Agent` takes `isolation: "worktree"` per call: ask for it on that stream and leave the others in the planning tree. Creating a worktree and merging its branch are git commands the user approves first.

The worktree starts from the default branch, with none of the planning tree's uncommitted work. Before spawning, the orchestrator commits workflow step 4's failing tests automatically; no user approval is needed for that local commit.

Integrate a worktree stream by its branch, never by `git status`. Read `git diff <its base> <its branch> -- <its files>`, and merge it after the stream's check passes and the user approves the merge.

## A runtime stream gets a workspace

When a stream runs a server, database, containers, or service-backed tests, give it a rig workspace following `{{AGENT_STATE}}/.rig/playbooks/workspaces.md` instead of the shared checkout or an `Agent` worktree. Name every workspace the batch needs in the go-ahead request, create the workspaces before spawning the implementers, and put each workspace path, branch, URL, and check command in its brief. A code-only stream stays in the shared checkout; a code-only branch uses `isolation: "worktree"`.

## Reviewing landed streams

Review each landed stream as soon as it is ready, while the other streams keep running. When a batch's combined diff stays within the 400-line cap in `{{AGENT_STATE}}/.rig/playbooks/reviewing.md`, one review round may cover the batch, with one verdict per stream or tree and the brief naming each stream's revision and tree. Otherwise review each stream in its own round and leave the rest `Unverified` until their round. Never approve one tree from another tree's review. After each merge, run the combined-tree build and test before the next merge or the batch report; a failure returns to that stream's implementer.

## Work no stream covers

Before integrating, check work no stream covers for a constant that disagrees across two streams, documentation describing deleted behavior, or a stub that stops the feature working end to end.

Hand any leftover work to an `implementer` and integrate: read each diff, run checks matched to each artifact's purpose, and trace one user path end to end. Run one integration pass under `{{AGENT_STATE}}/.rig/playbooks/review.md`.
