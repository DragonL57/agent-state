---
id: TASK-48
title: Add rig workspaces for isolated parallel runtime
status: Done
assignee: []
created_date: '2026-12-20T15:15:30Z'
updated_date: '2026-12-20T16:06:38Z'
labels: []
dependencies: []
priority: high
type: feature
ordinal: 48000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Parallel agents on one PC collide on ports, databases, caches, and shared staging tunnels even when each has its own worktree. Add tools/workspace.py, a host-local locked registry, and a project-owned .rig-env.sh adapter contract so each task gets one branch, one worktree, and one runtime namespace; route the rig instructions to it.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 python3 -I tools/workspace.py provides create, list, status, destroy, and gc with the documented key=value output, sorted list and status lines, exit codes, and stderr errors.
- [x] #2 create validates slug, branch, base, duplicate slug, existing branch, settings, base config, manifest, and port range before any worktree or entry, and assigns one host-global port block, host, path, and state dir.
- [x] #3 the per-project cap defaults to 3, counts every state including creating and failed, names holders on refusal, and port blocks and exclusive resources are host-global across projects.
- [x] #4 base .rig-env.sh and .rig-env.json are read from the chosen base commit; without an executable adapter create leaves a plain worktree entry, and host-global exclusive resources refuse naming the holder.
- [x] #5 adapters receive the documented RIG_* environment, cwd workspace, own process group, 0700 state dir, per-verb combined logs, parsed setup URL= and CHECK= markers, timeouts, and a retryable failed entry with its log path on setup failure.
- [x] #6 destroy checks and validates first, runs teardown once, sets teardown_done, removes worktree and guarded state dir, revalidates the branch tip before any branch deletion, refuses dirty or unmerged branches, and supports retry after partial teardown or teardown failure.
- [x] #7 status reports all documented states with creating winning over missing, exits 1 for no, missing, and creating, and names status.log on stderr when adapter status fails; gc removes merged clean ready and worktree entries and leaves creating, failed, missing, dirty, and unmerged entries.
- [x] #8 tests/workspace.test.mjs covers all 16 plan invariants with temp git repos and a fake adapter, including cross-project allocation, exclusive locks, base config selection, recovery, retries, output ordering, gc of ready and worktree states, malformed inputs, and project resolution; node --test tests/workspace.test.mjs passes.
- [x] #9 .rig/playbooks/workspaces.md defines the procedure and adapter contract; parallel.md, workflow.md, implementer.md, and docs/design.md link the token path {{AGENT_STATE}}/.rig/playbooks/workspaces.md; README.md names the playbook; tests/rig-routing.test.mjs asserts the routes and links; and a Backlog decision records the shape and rejected options.
- [x] #10 package.json ships tools/workspace.py; CHANGELOG.md has a TASK-48 entry; tests, typecheck, observations, git diff --check, npm pack --dry-run --ignore-scripts, and state sync and check pass; and the task notes record the plan, review outcomes, verification evidence, and final summary.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-48 plan: rig workspaces for isolated parallel runtime

## Context and interpretation

Parallel agents on one PC collide on ports, databases, caches, and shared staging tunnels even when each has its own git worktree. This task adds `tools/workspace.py`, a rig-owned manager for one branch, one worktree, and one runtime namespace per task, plus the project-owned adapter contract it calls. The rig stays project-agnostic: no Docker, Compose, or framework name appears in the tool. A project opts in with an executable `.rig-env.sh` at its root; without one, a workspace is a plain worktree.

`docs/design.md` currently says `tools/state.py` renders the pi home. Workspaces are a separate lifecycle for project runtimes, so they get a separate CLI outside `tools/state.py` (a sensitive path) and outside the pi extension. No file under `shared/AGENTS.md`, `tools/state.py`, or `hosts/` changes.

## Product sketch

- **User and job**: the owner running parallel agent slices in one project on this PC wants several features developed at once without collisions on files, ports, databases, or caches, and without one slice touching another's work.
- **Current workaround**: one shared checkout or `Agent` worktree per branch, with hand-picked ports and database names, and in the motivating project an SSH tunnel to a shared staging database. Two slices then share a runtime or a tunnel.
- **Smallest end-to-end outcome**: the orchestrator creates one workspace per runtime slice, the implementer works and checks its stack inside that workspace, and the owner later destroys the workspace after merge or abandonment.
- **Non-goals**: OS-level sandboxing of agent processes, adapters for other projects, a synced registry, automatic merging.
- **Success signal**: two service-backed slices run concurrently in distinct workspaces; both `workspace.py status` exit 0 with distinct `port_base` and `url` values; neither changes the main checkout or the other's state dir; `destroy` leaves no registry entry or state dir and keeps the branch unless asked to delete a merged one.
- **Failure path**: setup failure leaves a `failed` entry with its log path and a documented recovery command; cap or exclusive-resource refusal names the holders; dirty or unmerged destroy refuses before changing anything.

## Decisions and defaults

- **Project identity**: the main root is the first `worktree` entry from `git worktree list --porcelain`, resolved to its canonical real path, so a subdirectory, a symlinked checkout, and a linked worktree all resolve to the same project; outside a git repository `resolve_context` exits 1 naming the directory. `project-id` is `<sanitized-repo-basename>-<sha256(real-root)[:8]>`, with the sanitized name lowercase letters, digits, and hyphens (fallback `project`). The same `project-id` keys the registry, state dir, host, and workspace path.
- **Registry**: host-local, never tracked. Root is `$RIG_WORKSPACE_STATE`, else `$XDG_STATE_HOME/rig`, else `~/.local/state/rig`. File `workspaces.json` with `{"version": 1, "projects": {<canonical-main-root>: {"workspaces": {<slug>: entry}}}}`. All writes go through `registry_tx(ctx)`, which takes an exclusive `fcntl.flock` on `<root>/workspaces.lock`, validates and parses to dataclasses at the edge, yields the registry, and writes atomically (temp file and `os.replace`) on clean exit; `read_registry(ctx)` takes a shared lock and returns a validated snapshot. Load/save are not exposed separately, so no state transition can lose another caller's entry. Malformed JSON, wrong version, or any missing or wrong-typed entry field fails closed in every command with an error naming the registry path and leaves the bytes unchanged.
- **Workspace root**: `<main-root parent>/<repo-name>-workspaces/<project-id>/<slug>`; `RIG_WORKSPACE_ROOT` overrides the parent (`<RIG_WORKSPACE_ROOT>/<project-id>/<slug>`, resolved absolute). Stored `path` is absolute.
- **Cap**: 3 live entries per project by default, counting every state including `creating` and `failed`; `RIG_MAX_WORKSPACES` overrides with a decimal integer of at least 1. A non-integer, zero, negative, or empty value fails before any worktree or entry with an error naming the variable.
- **Slug and branch**: slug matches `^[a-z0-9][a-z0-9-]{0,31}$`. Branch defaults to the slug; `--branch` must be non-empty, must not start with `-`, and must pass `git check-ref-format --branch`. `--base` defaults to `HEAD` of the main checkout and resolves with `git rev-parse --verify <base>^{commit}`; the base SHA is stored. Invalid slug, branch, or base fail before any worktree or entry. Convention: one branch per task, carrying the task code, documented in the playbook; enforcement is the 1:1 entry-to-branch binding.
- **Allocation**: port blocks are 100 ports wide across the whole host-local registry (all projects): first free block in 20000..64900, stored as `port_base`; when all 450 blocks are taken, create fails naming the range before any entry. Host is `<slug>.<project-id>.localhost`; state dir is `<state_root>/projects/<project-id>/<slug>`. The rig allocates only among its own workspaces; binding and health checks belong to the adapter.
- **Base config**: read from the base commit tree, not the working tree, before any entry: `.rig-env.sh` mode `100755` means adapter present; absent means no adapter (`adapter: false`); any other mode fails create naming the file and `chmod +x .rig-env.sh`. Optional `.rig-env.json` has shape `{"exclusive": ["name", ...]}`; unknown keys, wrong types, or empty names fail create before any entry. The entry stores `adapter` and `exclusive`.
- **Exclusive resources**: names are host-global across all projects in the registry. A create whose names are held by any entry is refused naming the holder's project root and slug; the holder releases them when its entry is removed. Manifests are read from the base commit at create; branch changes take effect on the next create.
- **Adapter contract**: optional `.rig-env.sh`, invoked directly with `setup`, `status`, or `teardown` and cwd set to the workspace, no shell, in its own process group. Environment values: `RIG_ROOT` = canonical main root, `RIG_WORKSPACE` = workspace path, `RIG_SLUG` = slug, `RIG_PROJECT` = `project-id`, `RIG_BRANCH` = branch, `RIG_BASE` = base SHA, `RIG_STATE_DIR` = `<state_root>/projects/<project-id>/<slug>`, `RIG_PORT_BASE` = decimal port base, `RIG_HOST` = host. The rig creates `RIG_STATE_DIR` with mode 0700 before running any verb when it is missing. Every invocation writes combined stdout and stderr to `<state_dir>/<verb>.log`; a failed setup, status, or teardown prints that path, and a failed adapter `status` names the `status.log` path on stderr. `setup` prints optional `URL=<value>` and `CHECK=<value>` lines: lines beginning exactly `URL=` or `CHECK=`, split at the first `=`, value trimmed, empty values ignored, last non-empty value wins, other lines ignored. Exit 0 is success or healthy; a non-zero exit or timeout is failure. Timeouts: 900 s setup, 60 s status, 300 s teardown; on timeout kill the process group. `RIG_ADAPTER_TIMEOUT` overrides all three with a decimal integer of at least 1; invalid values fail before any entry naming the variable.
- **No adapter**: create succeeds with `state=worktree`; status reports `healthy=worktree-only` when the worktree exists, and destroy cleans up without running an adapter.
- **Setup failure**: write `setup.log`, attempt one best-effort `teardown` (log `teardown.log`), keep the worktree, branch, and entry with `state=failed`, print the log path, exit 1. Recovery command in the playbook: `destroy <slug> --force --delete-branch` (force for a dirty failed worktree or skipped teardown; delete-branch allowed because the branch equals its base SHA), then `create` with the same slug. Retrying create without destroy fails because the slug and branch exist.
- **Adapter later missing or unusable**: when an entry has `adapter: true` and the worktree's `.rig-env.sh` is missing, non-regular, or not executable, `status` reports `healthy=no` without running it, and `destroy` refuses without `--force`. With `--force`, destroy skips teardown, marks `teardown_done`, and warns that adapter resources may remain.
- **Destroy stages and retries**: entries carry `teardown_done: false`. Order: checks -> adapter `teardown` when `adapter` is true and usable and `teardown_done` is false -> set `teardown_done` true under `registry_tx` -> remove the worktree (`--force` when `--force`, prune when missing) -> delete the branch only with `--delete-branch` -> remove the state dir after a containment check -> remove the entry under `registry_tx`. A failure after the `teardown_done` write leaves the entry so the next `destroy` skips teardown and tolerates a missing worktree without `--force`. A teardown failure leaves the entry unchanged for retry; adapter teardown must be idempotent. Dirty worktree or failed-entry dirt survives only with `--force`; missing worktree requires `--force` only while `teardown_done` is false. With `--delete-branch`, refuse before teardown unless the branch tip is an ancestor of the main checkout's `HEAD` or equals the entry's stored base SHA; after that check re-resolve the branch tip immediately before deletion, delete with `git branch -d` when merged into `HEAD` and with `git branch -D` only when the tip equals the stored base SHA, and refuse if the tip moved so an unvalidated branch is never force-deleted. Branch is kept by default. `--force` never deletes an unmerged branch and never deletes outside the project state dir.
- **Creating entries**: a `creating` entry counts toward the cap; `status` reports `healthy=creating` and exits 1 even before the worktree exists; `gc` leaves it; `destroy` refuses without `--force` because a create may still be running; `destroy --force` treats it as stale, attempts teardown when an adapter file is usable, removes the worktree, deletes the branch only under the safe `--delete-branch` rule, and removes the entry.
- **State-dir deletion guard**: before deleting a state dir, resolve its real path and require it to be a strict descendant of `<state_root>/projects/<project-id>`, not a symlink; a violation errors naming the path and leaves the entry. `--force` never overrides this guard.
- **GC**: destroys only entries in the current project with state `ready` or `worktree`, an existing clean worktree, and a branch merged into the main checkout's `HEAD`, using `--delete-branch`. `creating`, `failed`, missing-worktree, dirty, and unmerged entries stay. Exit 1 if any destroy attempt fails.
- **Output contract**: `list` prints one line per workspace in the current project, sorted by slug: `slug=<s> state=<st> branch=<b> base=<base> port_base=<p> host=<h> path=<path> url=<url|-> check=<check|->`. `create` prints key=value lines in order `slug`, `state`, `branch`, `base`, `path`, `state_dir`, `port_base`, `host`, `url`, `check`, with `-` for unset url/check. `status [SLUG]` prints lines sorted by slug: `slug=<s> state=<st> healthy=<yes|no|worktree-only|missing|creating> branch=<b> path=<path>`; mapping: `creating` -> `creating` (exit 1) even before its worktree exists; otherwise a missing worktree path -> `missing`; `failed` -> `no` (exit 1); `ready` with usable adapter -> `yes` on adapter status 0 else `no`; `ready` with missing/unusable adapter -> `no`; `worktree` -> `worktree-only`. When adapter `status` fails, stderr names the `status.log` path. Exit 1 when any line is `no`, `missing`, or `creating`, else 0. Unknown slug is an error with exit 1. `destroy` prints `destroyed=<slug> branch=<kept|deleted>`. `gc` prints `gc=<slug> result=<destroyed|kept|failed> reason=<text>`. Exit codes: 0 success, 1 runtime or operation check failure, 2 argparse usage. Errors go to stderr as `workspace: <message>`.
- **Git hygiene gate**: `workspace create` and `workspace destroy` run `git worktree add`/`remove`, which `shared/AGENTS.md` Git hygiene keeps on the user's explicit go-ahead in the current turn. The playbook and workflow step 5 say so; making workspace verbs a non-gated route would need a sensitive-path edit to `shared/AGENTS.md` and is out of scope.
- **Isolation boundary**: the rig enforces ownership and allocation (one worktree, branch, path, port block, host, and state dir per entry host-wide; host-global exclusive resource locks; dirty-destroy and unmerged-branch refusals; teardown ownership). It does not confine arbitrary process writes; process isolation is left to the adapter's runtime (container or VM) when a project chooses it. This is the limit stated in the approved design, and the decision records its cost.
- **TTL gc**: deferred. No measured idle policy exists yet; merged-branch `gc` covers the common cleanup.

## Files

- `tools/workspace.py` (new): manager, registry, allocation, adapter runner, CLI.
- `tests/workspace.test.mjs` (new, orchestrator writes it first before slice 1): `node:test` tests spawning the manager against temp git repos and a fake `.rig-env.sh`; no Docker or network.
- `package.json`: add `tools/workspace.py` to `files`.
- `.rig/playbooks/workspaces.md` (new): the procedure and adapter contract.
- `.rig/playbooks/parallel.md`: route runtime slices to workspaces; separate code-only worktrees from workspaces.
- `.rig/playbooks/workflow.md`: plan route, handoff sentence, and commit sentence for workspaces.
- `shared/agents/implementer.md`: workspace behavior rule.
- `docs/design.md`: `## Workspaces` architecture summary.
- `README.md`: orient to the workspaces playbook, tool, and layout entry.
- `CHANGELOG.md`: `TASK-48` entry under `[Unreleased]`.
- `tests/rig-routing.test.mjs`: assertions for the new routes, token links, playbook commands, and decision reference.
- `backlog/decisions/` (new `decision-N` via CLI): recorded shape, alternatives, and consequences.

## Design sketch

### Call sites

```bash
python3 -I "$AGENT_STATE_DIR/tools/workspace.py" create upl-123 --branch task/upl-123 --base main
python3 -I "$AGENT_STATE_DIR/tools/workspace.py" list
python3 -I "$AGENT_STATE_DIR/tools/workspace.py" status upl-123
python3 -I "$AGENT_STATE_DIR/tools/workspace.py" destroy upl-123 --delete-branch
python3 -I "$AGENT_STATE_DIR/tools/workspace.py" gc
```

Adapter invocation:

```text
<workspace>/.rig-env.sh setup|status|teardown
```

### Registry entry

```json
{
  "branch": "task/upl-123",
  "base": "<40-char sha>",
  "path": "/abs/parent/repo-workspaces/<project-id>/upl-123",
  "state": "ready",
  "port_base": 20000,
  "state_dir": "/abs/state/projects/<project-id>/upl-123",
  "host": "upl-123.<project-id>.localhost",
  "adapter": true,
  "url": "http://upl-123.<project-id>.localhost:20000",
  "check": "bin/test",
  "exclusive": [],
  "teardown_done": false,
  "created": "<iso utc>",
  "updated": "<iso utc>"
}
```

States: `creating`, `ready`, `worktree`, `failed`. Optional `url` and `check` are omitted until parsed; absent fields parse as `None`.

### Module map (`tools/workspace.py`)

```python
DEFAULT_MAX_WORKSPACES = 3
PORT_BLOCK = 100
PORT_MIN = 20000
PORT_MAX = 64900
TIMEOUTS = {"setup": 900, "status": 60, "teardown": 300}

@dataclass(frozen=True)
class Workspace:
    slug: str; branch: str; base: str; path: Path; state: str
    port_base: int; state_dir: Path; host: str; adapter: bool
    url: str | None; check: str | None; exclusive: tuple[str, ...]
    teardown_done: bool; created: str; updated: str

@dataclass
class Registry:
    projects: dict[str, dict[str, Workspace]]

@dataclass(frozen=True)
class Context:
    root: Path; project: str; state_root: Path
    registry_path: Path; lock_path: Path; workspace_parent: Path

class WorkspaceError(RuntimeError): ...

def resolve_context(cwd: Path) -> Context: ...
def read_registry(ctx: Context) -> Registry: ...
@contextmanager
def registry_tx(ctx: Context) -> Iterator[Registry]: ...
def load_base_config(root: Path, base_sha: str) -> BaseConfig: ...
def allocate_port(registry: Registry) -> int: ...
def run_adapter(entry: Workspace, verb: str, timeout: int) -> AdapterResult: ...
def create(ctx, slug, branch, base) -> Workspace: ...
def list_workspaces(ctx) -> int: ...
def status(ctx, slug) -> int: ...
def destroy(ctx, slug, force, delete_branch) -> None: ...
def gc(ctx) -> int: ...
def main(argv=None) -> int: ...
```

### Trace

- `create`: resolve project -> validate settings, slug, branch, base SHA, base config -> `registry_tx`: check duplicate/cap/exclusive, allocate port, write `creating` entry -> `git worktree add -b <branch> <path> <base_sha>` -> on git failure `registry_tx` removes the entry; without adapter `registry_tx` marks `worktree`; with adapter run `setup`, parse `URL=`/`CHECK=`, then `registry_tx` marks `ready` or `failed`; on setup failure run best-effort `teardown` first. Each post-reserve transition re-reads the registry under the lock and raises if another caller removed the entry.
- `destroy`: resolve entry -> checks -> adapter `teardown` -> `registry_tx` sets `teardown_done` -> worktree remove/prune -> optional branch delete -> guarded state-dir removal -> `registry_tx` removes entry.
- `status`: read registry -> check worktree presence in `git worktree list` -> run adapter `status` when state and adapter allow -> print sorted lines and return exit code.

## Architecture sketch

- **Owners**: `tools/workspace.py` owns the registry, lock, slug/port/host allocation, worktree and branch lifecycle, state dir, logs, and adapter invocation. Git owns worktrees and branch refs. The project adapter owns every runtime resource: databases cloned from a template, containers, volumes, data dirs, routes, and health. The main checkout is read-only to the tool and closed to adapters.
- **Dependency direction**: the adapter depends on the documented `RIG_*` env contract and prints `URL=`/`CHECK=`; the rig depends only on Python stdlib, git, and the executable `.rig-env.sh`. No project or framework import crosses either way. `tools/state.py`, the pi extension, and `shared/AGENTS.md` do not change.
- **Stored facts**: registry entries live only in the host-local registry until `destroy` or `gc`; the worktree path and branch refs are git's; runtime state lives under `RIG_STATE_DIR` and is deleted by the rig only after adapter teardown and the containment check; logs live in the state dir and are removed with it on successful destroy. The registry is a host-local index, not a backup: deleting it leaves worktrees and adapter resources for manual cleanup, and the playbook says so.
- **Rejected simpler options**: teaching the rig Docker Compose would tie it to one stack and make every project depend on rig changes, at the cost of one small adapter per project; putting workspaces in `tools/state.py` would mix rendered pi-home management with project runtime lifecycle and touch a sensitive path, at the cost of a second command; sharing one checkout or staging tunnel is the collision this change removes. The chosen cost is one adapter script per project that needs runtime isolation.

## Harness change sketch

| Moment | Condition | Owner | Action | Artifact | Check | Failure branch |
| --- | --- | --- | --- | --- | --- | --- |
| Plan step 1 | A slice runs a server, database, or other stack, or the task changes workspaces | Orchestrator | Read `.rig/playbooks/workspaces.md` and name one workspace per runtime slice in the plan | Plan slices and workspace slugs | Route test and plan review | Slice needs services but the project has no adapter: report the missing adapter, do not improvise host services |
| Handoff step 5 | A slice needs a running stack | Orchestrator | After the user's worktree go-ahead, run `workspace.py create`; commit step 4's failing tests on the workspace branch; put workspace path, branch, URL, and `CHECK` in the brief | Registry entry, failing-test commit on the branch, brief | `workspace.py status <slug>` exits 0 | Setup fails: fix the adapter or project, run `destroy <slug> --force --delete-branch`, recreate |
| Implementer while writing | The brief names a workspace | Implementer | Edit and run commands only inside the workspace path; start no host-global service; touch no other workspace or the main checkout | Slice diff inside the worktree | Slice check runs inside the workspace | Needs a file or service outside the workspace: stop and report |
| Review step 6 | The slice ran in a workspace | Orchestrator | Review `git diff <base>..<branch> -- <files>` and run the workspace check | Review brief and branch diff | Check output in the workspace | Check fails: debugging playbook |
| Commit and close step 9 | Task work lives on a workspace branch | Orchestrator | Commit on the workspace branch; after merge or abandonment, get the worktree go-ahead and run `destroy` (or `gc` for merged clean entries) | Commit and destroy output | `destroy` exits 0 | Dirty worktree or unmerged `--delete-branch` refusal: commit or merge first; `--force` only for work the user agrees to lose |

Rules go where they fire: the procedure lives in `workspaces.md`, the slice rule in `parallel.md`, routes at workflow steps 1, 5, and 9, implementer behavior in `implementer.md`, architecture in `docs/design.md`, orientation in `README.md`. `shared/AGENTS.md` is not edited because the rule does not fire on every request.

## Invariants written as failing tests

1. When `create` runs in a repo with no adapter, then a worktree and branch exist at the allocated path, the entry is `worktree`, and `list` prints its sorted line with `-` for unset url/check.
2. When two workspaces are created concurrently in one project, then both succeed with distinct port blocks, hosts, and state dirs; two projects in the same registry get distinct port blocks, hosts, and workspace paths; the lock serializes registry writes.
3. When `.rig-env.sh` exists (mode 100755), then `setup` runs in the worktree with the exact `RIG_*` values, the state dir is created 0700, `URL=`/`CHECK=` lines parse (empty ignored, last non-empty wins), logs are written, the entry is `ready`, and the adapter's marker exists only in its state dir.
4. When adapter `setup` exits non-zero or times out, then `create` exits 1, prints the log path containing setup output, runs `teardown`, and leaves a `failed` entry with its worktree; `destroy <slug> --force --delete-branch` clears it and recreates the same slug successfully.
5. When the slug, branch, or base is invalid, the slug is duplicated, the branch exists or is checked out, a host setting is invalid, or every port block is taken, then the command exits 1 naming the cause and adds no entry or worktree.
6. When live entries reach `RIG_MAX_WORKSPACES` (including the default of 3, with `creating` and `failed` counted), then the next create fails naming the cap and holders; destroying one allows a new create.
7. When two projects declare the same exclusive resource in `.rig-env.json`, then the second create fails naming the holder's project and slug; destroy frees it. Malformed, unknown-key, or working-tree-only manifest changes are ignored or refused as specified, with no worktree created on failure.
8. When `destroy` meets a dirty worktree, then it refuses, names the paths, and runs no teardown; `--force` tears down and removes the worktree; a dirty `failed` entry recovers with `--force --delete-branch`.
9. When `destroy` runs without `--delete-branch` on a merged branch, then the branch remains; `--delete-branch` refuses an unmerged branch before teardown, deletes a merged branch, and deletes a branch equal to its base SHA.
10. When adapter `teardown` fails, then `destroy` exits 1 and keeps the entry; a retry after the adapter succeeds removes it. After `teardown_done` is set, a missing worktree no longer needs `--force`, and `gc` leaves missing-worktree entries.
11. When `status` runs, then healthy adapters exit 0 (`yes`), failing adapters, missing adapters, failed entries, and missing worktrees print `no` or `missing`, `creating` prints `creating`, worktree-only entries print `worktree-only` and exit 0; any `no`, `missing`, or `creating` exits 1; list/status lines match the documented sorted keys.
12. When `gc` runs, then only merged, clean, ready/worktree entries are destroyed with their branches; dirty, unmerged, failed, creating, and missing-worktree entries stay.
13. When a `creating` entry is stale or a non-creating entry's worktree path is missing, then `status` reports `creating` or `missing`, `gc` skips it, `destroy` refuses without `--force` while teardown is not done, and `--force` prunes/removes the entry and warns when teardown was skipped.
14. When the registry is malformed, has the wrong version, or has a missing or wrong-typed field, then every command exits 1 naming the registry path and leaves the bytes unchanged; a tampered or symlinked `state_dir` refuses deletion and leaves the entry, even with `--force`.
15. When the base has `.rig-env.sh` in a non-executable mode, then create fails naming `chmod +x` before any entry or worktree; when a ready entry's adapter later disappears or loses execute permission, `status` reports `no` and `destroy` refuses without `--force`, while `--force` skips teardown with a warning.
16. When commands run from a subdirectory, a symlinked checkout, or a linked worktree, then they resolve to the same project root, cap, and state dir; outside a git repository they exit 1 naming the directory.

## Slices

### Slice 1: workspace manager and tests

Files: `tools/workspace.py`, `package.json`, and `tests/workspace.test.mjs` (written first by the orchestrator; the implementer may extend it for promises the implementation reveals).
Check: `node --test tests/workspace.test.mjs`.

1. Orchestrator writes `tests/workspace.test.mjs` from the invariants above before implementation and runs it to record the failing result. Tests build disposable git repos with an identity, write executable fake adapters, and set temp `RIG_WORKSPACE_STATE`, `RIG_WORKSPACE_ROOT`, and `RIG_ADAPTER_TIMEOUT`.
2. `tools/workspace.py`: implement the sketch and the decisions above.
3. `package.json`: add `"tools/workspace.py"` to `files`.

### Slice 2: instructions and docs

Files: `.rig/playbooks/workspaces.md`, `.rig/playbooks/parallel.md`, `.rig/playbooks/workflow.md`, `shared/agents/implementer.md`, `docs/design.md`, `README.md`, `CHANGELOG.md`, `tests/rig-routing.test.mjs`; orchestrator creates the Backlog decision through `backlog decision create`.
Check: `node --test tests/rig-routing.test.mjs` and a read-back of each edited file.

The slice 2 handoff requires reading the `instruction-craft` and `agentic-system-design` skills at `{{AGENT_STATE}}/shared/skills/instruction-craft/SKILL.md` and `{{AGENT_STATE}}/shared/skills/agentic-system-design/SKILL.md`; this plan's wording and homes follow them.

1. `.rig/playbooks/workspaces.md`: new playbook with the command surface and output contract, the create/brief/check/review/destroy/gc procedure including the user's worktree go-ahead and committing step 4's failing tests on the workspace branch, the `.rig-env.sh` adapter contract (verbs, exact env values, `URL=`/`CHECK=` parsing, logs, timeouts, idempotent teardown, resource ownership), `.rig-env.json` host-global exclusive resources read from the base commit, host settings (`RIG_WORKSPACE_ROOT`, `RIG_WORKSPACE_STATE`, `RIG_MAX_WORKSPACES`, `RIG_ADAPTER_TIMEOUT`), the branch-per-task-code convention, failure branches for setup failure with the exact recovery command, unhealthy status, cap, dirty or unmerged destroy, creating/missing worktree, no-adapter project needing services, the host-local registry limit, and the isolation boundary (rig-enforced ownership/allocation, adapter-owned process confinement).
2. `.rig/playbooks/parallel.md`: state that a slice which runs a server, database, containers, or service-backed tests gets a rig workspace through the token path to `workspaces.md` instead of the shared checkout or an `Agent` worktree; keep code-only slices in the shared checkout and code-only branches on `isolation: "worktree"`; add workspace path, branch, URL, and check command to the implementer brief list.
3. `.rig/playbooks/workflow.md`: add the plan route condition `a slice that runs a server, database, or other stack, or a task that changes workspaces: \`{{AGENT_STATE}}/.rig/playbooks/workspaces.md\``; in step 5 require, after the user's worktree go-ahead, a workspace create before spawning a service slice, step 4's failing tests committed on its branch, and the workspace path, URL, and check command in the brief; in step 9 state that work on a workspace branch commits there per the token path to `workspaces.md`.
4. `shared/agents/implementer.md`: add one workspace-specific bullet under `While writing`: when the brief names a workspace, edit and run commands only inside that path; start no host-global service and touch no other workspace or the main checkout, following the token path to `workspaces.md`.
5. `docs/design.md`: add `## Workspaces` with the ownership split, stored-fact ownership, adapter boundary, and a link to the token path of `workspaces.md`; leave the procedure, default cap, and registry path details to the playbook.
6. `README.md`: add `workspaces` to the Playbooks row, add a Workspaces row to the parts table, and add `tools/workspace.py` to the repository layout; use repository-relative `.rig/playbooks/workspaces.md` like the file's other playbook links and do not repeat the playbook's rules.
7. `CHANGELOG.md`: add a `### TASK-48 Add rig workspaces for isolated parallel runtime` section under `[Unreleased]` with bullets for the manager and adapter contract, the instructions and routes, and the tests.
8. `tests/rig-routing.test.mjs`: add assertions that the workflow plan route and step 5, `parallel.md`, `implementer.md`, and `docs/design.md` contain the workspaces token path, `README.md` names `.rig/playbooks/workspaces.md`, and `workspaces.md` names `.rig-env.sh` and `.rig-env.json`.
9. Orchestrator creates the decision with `backlog decision create "Workspace environments live in a host-local manager with project-owned adapters" --status accepted` and fills Context, Decision, Consequences, and Alternatives from the architecture sketch, isolation boundary, and rejected options; record its ID in the task notes.

Slices: 1, 2 in parallel.

The slices change disjoint files and the plan fixes the CLI, env, and registry contract both sides use, so slice 2 can run beside slice 1. The orchestrator writes the failing tests first (workflow step 4), then hands slice 1 and slice 2 to implementers.

## Verification and review

1. After both slices land, run `npm run check`, `git diff --check`, and `npm pack --dry-run --ignore-scripts` and confirm `tools/workspace.py` is listed. After `shared/agents/implementer.md` lands, run `python3 -I tools/state.py sync` and `env -u AGENT_STATE_DIR python3 -I tools/state.py check`; both must exit 0.
2. Send the landed wave to `spec-reviewer`, `taste-reviewer`, `docs-reviewer`, and `test-reviewer` in parallel with 20-turn budgets. `uiux-reviewer` is not triggered: this adds a developer CLI and rig instructions, with no screen, component, layout, or interface copy. Fix every must-fix and valid minor; send one correction check with an 8-turn budget only to reviewers that raised must-fixes.
3. Verify end to end once in a temp project outside the repository: create two workspaces with a fake adapter, check both are healthy with distinct port bases, destroy one, and confirm the registry entry and state dir are gone while the branch remains.
4. Record plan defaults, plan-review findings and outcomes, review verdicts with turns and minutes, finding outcomes, and command output in the task notes; check each acceptance criterion against the evidence; set TASK-48 Done through the Backlog CLI; update the task's final summary; land one local commit without asking. Push stays on the user's go-ahead.

## Done when

`npm run check` exits 0, `git diff --check` exits 0, `python3 -I tools/state.py sync` exits 0, `env -u AGENT_STATE_DIR python3 -I tools/state.py check` exits 0, and the read-back shows the workspaces playbook, routes, decision, tests, and `TASK-48` changelog entry in place.

## Out of scope

- Container or microVM sandboxing of agents inside a workspace.
- Writing an adapter for any other project, including uplearn_vmg.
- Editing `tools/state.py`, the pi extension, `shared/AGENTS.md`, or `hosts/`.
- A synced or cross-machine registry, TTL-based gc, or OS-level port collision detection.
- Merging or pushing workspace branches; merge stays on the user's go-ahead.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
## Plan and default decisions
- Plan revised after plan review; 16 invariants written as failing tests. 17 tests in tests/workspace.test.mjs failed before implementation because tools/workspace.py did not exist.
- Decision record: decision-2.
- Defaults: adapter optional (.rig-env.sh from base commit), default cap 3 live entries per project, host-local registry workspaces.json behind registry_tx, host-wide port blocks 20000-64900, project-id <name>-<sha8>, branch per task code, 900/300/60 s adapter timeouts overridable by RIG_ADAPTER_TIMEOUT.
- Plan review: spec-reviewer and taste-reviewer both returned changes needed. All must-fix findings addressed in the revised plan before code: explicit isolation boundary (rig enforces ownership/allocation, adapter runtime owns process confinement) and decision consequences; setup-failure recovery command and invariant; host-global exclusive resources and cross-project port/host/path allocation; single locked registry transaction API with all transitions inside it; independently retryable destroy stages with teardown_done; canonical main-root resolution from git worktree list; complete RIG_* env, state-dir 0700, per-verb logs, URL/CHECK parsing, timeout kill; branch validation and deletion rule; adapter mode base-tree validation and later missing-adapter handling; creating/missing-worktree state mapping and gc rules; fixed output contract; malformed registry/typed validation and state-dir guard; invalid host settings and port exhaustion; product sketch; sync/check verification. Also added workflow step 5 failing-tests commit on workspace branch, git worktree user go-ahead, workspace path project id, and AC #3 exact route/link assertions. No plan finding was rejected.
- Orchestrator created decision-2 and filled Context, Decision, Alternatives, Consequences.

## Review outcomes and fixes
- Review wave dispatched on the working-tree diff against a7f7216 with 20-turn budgets: spec-reviewer (changes needed: 2 must-fix, 1 minor), test-reviewer (changes needed: 2 must-fix, 4 minor), taste-reviewer (clean: code-quality minors only), docs-reviewer (clean: 2 wording/duplication minors). uiux-reviewer was not triggered because the work is CLI and instructions only.
- Must-fix fixes applied in one combined pass after all four returned:
  - spec S1: shared/agents/implementer.md workspace bullet now links {{AGENT_STATE}}/.rig/playbooks/workspaces.md; tests/rig-routing.test.mjs asserts that token in workflow.md and implementer.md alongside parallel.md and docs/design.md.
  - spec S3: destroy revalidates the branch tip in _delete_workspace_branch immediately before deletion: -d only when merged into HEAD, -D only when the current tip equals the stored base SHA, otherwise refuse without deleting. The TEST_TEARDOWN_COMMIT test moves the branch during teardown and asserts refusal with entry, branch, worktree removed, and teardown_done true.
  - spec minor: status names <state_dir>/status.log on stderr when adapter status fails while stdout stays unchanged; the status test asserts the stderr path. The playbook limits failure-log wording to setup/status/teardown and scopes status.log to usable-adapter ready entries.
  - test V1 #1: gc test now includes plain no-adapter clean and dirty worktree-state entries and asserts clean destroyed, dirty kept. V1 #2: new out-of-order slugs test creates zeta then alpha and asserts exact list/status order.
  - test minors: trailing empty URL=/CHECK= markers; base-commit versus HEAD config test; teardown_done skip test using an external marker log; XDG_STATE_HOME fallback test.
  - taste/docs minors: destroy split into _validate_destroy and _delete_workspace_branch; _update_entry/_delete_entry helpers; _gc_keep_reason guard clauses; _worktree_paths, worktree_present, and worktree prune propagate git/stat failures; playbook log wording; docs/design keeps ownership summary and links the playbook and decision-2.
  - Acceptance criteria rewritten as 10 singular outcomes; plan updated for log wording, tip revalidation, creating/missing mapping, implementer token, routing assertions, and invariant 13.
- Correction checks on the fixed tree with 8-turn budgets: spec-reviewer clean (3 turns, 50.4 s, both must-fixes resolved, no remaining findings); test-reviewer clean (3 turns, 46.4 s, both must-fixes and all four minors resolved). taste-reviewer and docs-reviewer had no must-fix, so no correction check was sent.
- No review finding was rejected.

## Verification evidence
- python3 -m py_compile tools/workspace.py: pass.
- node --test tests/workspace.test.mjs tests/rig-routing.test.mjs: 29 tests, 29 pass, 0 fail (21 workspace, 8 routing).
- npm run check: 181 tests pass, 0 fail; tsc --noEmit clean; observations: 1 file(s), 0 problem(s).
- git diff --check: pass.
- npm pack --dry-run --ignore-scripts: lists tools/workspace.py (38.6 kB); package 51.3 kB, 14 files.
- python3 -I tools/state.py sync: rendered 18 files into pi. env -u AGENT_STATE_DIR python3 -I tools/state.py check: exit 0.
- End-to-end temp-repo run (script deleted after): alpha and beta allocated port_base 20000 and 20100, both healthy=yes; an unhealthy adapter status exited 1 with stderr naming status.log; destroy alpha kept its branch and removed its state dir; beta stayed healthy; E2E PASS.

## Final summary
- tools/workspace.py provides create, list, status, destroy, and gc with a locked host-local registry, host-global port blocks and exclusive resources, per-project cap, optional base-commit .rig-env.sh adapter with env contract, logs, markers, and timeouts, safe retryable teardown and gc, and guarded state-dir deletion.
- Added .rig/playbooks/workspaces.md, wired workflow/parallel/implementer/design/README/CHANGELOG routing, routing assertions, the 21-test workspace suite, decision-2, and package inclusion.
- Isolation limit stays explicit: the rig enforces ownership, allocation, locks, and safe teardown; arbitrary process confinement belongs to the project adapter.
- Local commit follows; push and merge stay with the owner.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
TASK-48 lands tools/workspace.py with create, list, status, destroy, and gc; host-local locked registry with host-global port blocks and exclusive resources; optional project-owned .rig-env.sh adapter from the base commit with env, logs, markers, timeouts, and safe retryable teardown; workspaces playbook, routing links, 21 workspace tests, routing assertions, decision-2, package entry, README and CHANGELOG updates. Verified: 181 tests pass, typecheck and observations clean, pack includes tools/workspace.py, state sync/check pass, temp-repo E2E pass. Four reviewers clean after one correction round. Isolation limit: rig enforces ownership, allocation, locks, and safe teardown; process confinement belongs to the adapter.
<!-- SECTION:FINAL_SUMMARY:END -->
