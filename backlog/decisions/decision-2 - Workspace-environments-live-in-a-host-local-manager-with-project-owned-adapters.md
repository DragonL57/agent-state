---
id: decision-2
title: >-
  Workspace environments live in a host-local manager with project-owned
  adapters
date: '2026-12-20T15:32:56Z'
status: accepted
---
## Context

<!-- SECTION:CONTEXT:BEGIN -->
<!-- SECTION:CONTEXT:END -->
Parallel agent slices on one personal computer collide on ports, databases, caches, and shared staging tunnels even when each slice has its own git worktree. A shared checkout, hand-picked ports, or a tunnel to a shared staging database lets two slices overwrite the same runtime. The owner wants many features developed in parallel, one branch per task, with isolation the rig enforces instead of trusting each agent.

## Decision

<!-- SECTION:DECISION:BEGIN -->
- **One workspace owns one task environment.** A workspace is one branch, one git worktree at a distinct path, one allocated port block, one host, one state dir, and one registry entry. A separate rig CLI, `tools/workspace.py`, creates, lists, checks, destroys, and garbage-collects workspaces. `tools/state.py`, the pi extension, and `shared/AGENTS.md` stay unchanged.
- **Project-owned adapter, rig-owned allocation.** The rig knows no framework. A project opts in with an executable `.rig-env.sh` at its root; without one a workspace is a plain worktree. The rig invokes the adapter directly with `setup`, `status`, or `teardown` in the workspace, passing the documented `RIG_*` environment, creating the private state dir, logging every verb, enforcing timeouts, and parsing `URL=` and `CHECK=`. The project adapter owns databases, containers, volumes, and health; the rig owns registry, paths, ports, hosts, branch lifecycle, and exclusive locks.
- **Host-local locked registry.** `workspaces.json` is never tracked. Its root is `RIG_WORKSPACE_STATE`, else `$XDG_STATE_HOME/rig`, else `~/.local/state/rig`. Every write runs inside one locked transaction that loads, validates, mutates, and atomically replaces the file; reads take a validated snapshot. Malformed JSON, an unknown version, or a bad field fails closed naming the path without rewriting it. The registry is host-local state and an index, not a backup of worktrees or runtime resources.
- **Host-wide allocation.** Port blocks are 100 wide across all projects in the registry, 20000 to 64900, first free; host and workspace path include a canonical project id derived from the repository root; state dirs sit under the per-project state root. The default cap is 3 live entries per project, counting every state including `creating` and `failed`, overridable with `RIG_MAX_WORKSPACES`. Slugs are bounded lowercase kebab names; branches default to the slug, must pass git ref validation and not be checked out or existing; base resolves to a commit SHA. One branch per task carries its task code by convention.
- **Exclusive resources are host-global.** An optional `.rig-env.json` read from the base commit declares `{"exclusive": ["name", ...]}`. Unknown keys, wrong types, or empty names fail create before any worktree. A create whose names are held by any entry in any project is refused naming the holder's project root and slug; removal frees the names. The adopter owns locking the actual resource behind the name.
- **Failure and teardown are recoverable.** States are `creating`, `ready`, `worktree`, and `failed`. A setup failure keeps the worktree, branch, and a `failed` entry, writes setup and teardown logs, prints the log path, and recovers with `destroy <slug> --force --delete-branch` then create. Destroy validates the state-dir guard and branch safety early, refuses dirty worktrees, missing worktrees, missing adapters, and `creating` entries without `--force` where specified, runs idempotent adapter teardown before worktree removal, records `teardown_done` so later stages are independently retryable, removes the branch only with `--delete-branch` when merged into main `HEAD` or equal to its base SHA, and removes a missing worktree without force once teardown is done. `--force` never deletes an unvalidated branch, an outside path, or silently drops adapter teardown warnings. `gc` destroys only merged, clean, `ready` or `worktree` entries in the current project.
- **Enforced boundary and honest limit.** The rig enforces ownership and allocation: one worktree, branch, path, port block, host, and state dir per entry host-wide, host-global exclusive locks, dirty-destroy and unmerged-branch refusals, and teardown ownership. It does not confine arbitrary process writes; process isolation stays with the adapter's runtime, such as a container or VM, when a project chooses it. Creating and destroying workspaces runs `git worktree add` and `remove`, so it stays behind the user's explicit go-ahead in the current turn that `shared/AGENTS.md` Git hygiene requires.
- **Instructions route to one playbook.** `.rig/playbooks/workspaces.md` owns the procedure and contract. `parallel.md` routes runtime slices, `workflow.md` routes plan step 1, handoff step 5, and commit step 9, `implementer.md` holds the workspace path rule, `docs/design.md` holds the ownership summary, and `README.md` holds orientation.
<!-- SECTION:DECISION:END -->

## Alternatives

- **Teach the rig Docker Compose.** Rejected: it ties the rig to one stack and makes every project's runtime depend on rig changes. Chosen instead: one small adapter per project that needs runtime isolation; cost accepted is writing and maintaining that adapter.
- **Put workspaces in `tools/state.py`.** Rejected: it mixes rendered pi-home management with project runtime lifecycle and touches a sensitive path. Chosen instead: a second CLI, `tools/workspace.py`; cost accepted is one more tool to learn and package.
- **Share one checkout or staging tunnel.** Rejected: that is the collision this decision removes. Worktrees alone still collide on ports, databases, caches, and shared staging resources.
- **Require an adapter everywhere.** Rejected: code-only projects and slices only need a worktree; an absent adapter yields a `worktree` workspace, and a service slice without an adapter stops with the missing adapter named instead of improvising host services.

## Consequences

<!-- SECTION:CONSEQUENCES:BEGIN -->
- Parallel service slices on one computer get distinct worktrees, branches, paths, port blocks, hosts, and state dirs, and exclusive names are refused host-wide naming the holder, so two slices no longer fight over a port, database name, or shared staging tunnel.
- A project without an adapter gets plain worktree workspaces; a slice that needs a running stack requires the project to provide an executable adapter, and missing adapter configuration fails create before any worktree exists.
- Isolation covers ownership and allocation; filesystem confinement of arbitrary commands is not provided by the rig and remains the adapter runtime's job. This matches the design limit the owner approved.
- Setup failure leaves a `failed` entry counting toward the cap until `destroy <slug> --force --delete-branch`; teardown failures leave the entry retryable, and a missing worktree after `teardown_done` clears without force. `gc` removes merged clean worktrees and their branches, and leaves dirty, unmerged, failed, creating, and missing entries.
- The host-local registry is an index, not a backup; deleting it leaves worktrees and adapter resources for manual cleanup. A tampered or symlinked state dir is never deleted, even with `--force`. Logs live in the state dir and disappear when destroy removes it.
- `tests/workspace.test.mjs` covers the plan invariants against temp git repos and a fake adapter, `tests/rig-routing.test.mjs` asserts the new routes and links, and `.rig/playbooks/workspaces.md` carries the procedure and contract used by the other instruction files.
<!-- SECTION:CONSEQUENCES:END -->

