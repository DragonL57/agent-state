# Parallel agents

Read this after `{{AGENT_STATE}}/.rig/playbooks/workflow.md` steps 1 and 5, when the plan splits into slices that touch no shared file.

For a small or short-lived project, give it one implementer at a time. Run agents in parallel only when the time they save is longer than the time they cost to set up and merge.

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

## Five at a time, then review

A wave is one group of up to five ready slices: put their `Agent` calls in one
message, wait for the wave to land, review it under `{{AGENT_STATE}}/.rig/playbooks/review.md`,
fix what the review finds, then spawn the next wave. The five-subagent ceiling
and the code/review rhythm are in `AGENTS.md`.

When more than five slices are ready, the first wave takes up to five ready
slices in the plan's order. The slices left behind wait for the review of the
wave ahead of them. A wave is closed once its `Agent` calls go out: a slice
that a landing unblocks waits for the next wave, and the review of a wave
covers every slice in it.

While a wave runs, the orchestrator reads the plan and prepares the checks
and the briefs for the review it will run next.

## The brief is the whole context

Give each agent the goal, the files it owns, and its check command in the brief;
step 5's brief covers the rest. Do not rely on context outside the brief: a
fresh agent knows only what its brief contains. Do not split a task into a
brief you cannot write.

Every implementer brief also states:

- You are not alone in this repo. Do not edit, revert, or reformat anything
  outside your files.
- Do not spawn agents yourself.
- Run at most two builds or tests at once.
- Stop the background jobs you started and delete your temp files before you
  finish.
- Reply in at most 15 lines with findings and file paths, and no raw logs.
- When the slice runs in a workspace, state its path, branch, URL, and check command.

## Foundations first, then parallel

Put the foundations in the working tree before the parallel slices start: one agent owns the enum every slice touches, the state machine, and the shared constants. Then assign each remaining agent files no other slice touches, including any shared test helper or fixture. When two agents would write the same file, branch, or key, split the target so each owns its part. Add coordination only when one shared writer is a real invariant.

When you change an API, keep its callers working.

## One checkout, disjoint files

Every code-only slice in the planning tree works in the same checkout. A slice in the shared checkout runs no git command. Nothing is committed until the work is done and reviewed.

Rules for the shared checkout:

- A slice never regenerates a shared artifact: a lockfile, codegen output, formatter output, or a snapshot. Hand install, codegen, format, and snapshot updates to one `implementer` after every slice lands.
- A slice's check covers its own files. When a check fails outside its file set, the slice reports that failure and leaves the file alone. The orchestrator re-runs that check after the neighbour lands.
- Before integrating, the orchestrator reads each slice with `git diff -- <its files>` and `git status --porcelain -- <its files>`.

## A slice on its own branch

When a code-only slice must merge as its own branch, or must start without the tree's uncommitted work, run it in a worktree. `Agent` takes `isolation: "worktree"` per call: ask for it on that slice and leave the others in the planning tree. Creating a worktree and merging its branch are git commands the user approves first.

The worktree starts from the default branch, with none of the planning tree's uncommitted work. Before spawning, the orchestrator commits workflow step 4's failing tests automatically; no user approval is needed for that local commit.

Integrate a worktree slice by its branch, never by `git status`. Read `git diff <its base> <its branch> -- <its files>`, and merge it after the slice's check passes and the user approves the merge.

## A runtime slice gets a workspace

When a slice runs a server, database, containers, or service-backed tests, give it a rig workspace following `{{AGENT_STATE}}/.rig/playbooks/workspaces.md` instead of the shared checkout or an `Agent` worktree. The orchestrator creates the workspace before spawning the implementer. A code-only slice stays in the shared checkout; a code-only branch uses `isolation: "worktree"`.

## Work no slice covers

Before integrating, check work no slice covers for a constant that disagrees across two slices, documentation describing deleted behavior, or a stub that stops the feature working end to end.

Hand any leftover work to an `implementer` and integrate: read each diff, run checks matched to each artifact's purpose, and trace one user path end to end. Run one integration pass under `{{AGENT_STATE}}/.rig/playbooks/review.md`.
