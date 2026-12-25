# Workspaces

Use a rig workspace for a unit that runs a server, database, containers, or service-backed tests. A workspace is one branch, one worktree, and one runtime namespace per task. The orchestrator creates and destroys workspaces; the implementer works inside one.

`{{AGENT_STATE}}/.rig/playbooks/workflow.md` routes this playbook at plan step 1, build step 3, and commit step 6. `{{AGENT_STATE}}/.rig/playbooks/parallel.md` sets how a runtime unit is briefed.

## Commands

Run the manager from inside the target project's checkout; any subdirectory resolves to the main root. The script lives in the agent-state clone; use the clone path when `AGENT_STATE_DIR` is unset.

```bash
python3 -I "$AGENT_STATE_DIR/tools/workspace.py" create <slug> [--branch <branch>] [--base <ref>]
python3 -I "$AGENT_STATE_DIR/tools/workspace.py" list
python3 -I "$AGENT_STATE_DIR/tools/workspace.py" status [slug]
python3 -I "$AGENT_STATE_DIR/tools/workspace.py" destroy <slug> [--force] [--delete-branch]
python3 -I "$AGENT_STATE_DIR/tools/workspace.py" gc
```

`--branch` defaults to the slug. `--base` defaults to the main checkout's `HEAD`. For example:

```bash
python3 -I "$AGENT_STATE_DIR/tools/workspace.py" create upl-123 --branch task/upl-123 --base main
```

Exit codes: 0 success, 1 runtime or operation check failure, 2 argparse usage. Errors go to stderr as `workspace: <message>`.

### Output contract

`list` prints one line per workspace in the current project, sorted by slug: `slug=<s> state=<st> branch=<b> base=<base> port_base=<p> host=<h> path=<path> url=<url|-> check=<check|->`.

`create` prints key=value lines in order `slug`, `state`, `branch`, `base`, `path`, `state_dir`, `port_base`, `host`, `url`, `check`, with `-` for unset url or check. States are `creating`, `ready`, `worktree`, and `failed`.

`status [slug]` prints lines sorted by slug: `slug=<s> state=<st> healthy=<yes|no|worktree-only|missing|creating> branch=<b> path=<path>`. Unknown slug exits 1. Exit 1 when any line is `no`, `missing`, or `creating`, else 0.

- State `creating` reports `healthy=creating` and exits 1 even before its worktree exists.
- State `failed` with an existing worktree reports `healthy=no` and exits 1.
- State `ready` with a usable adapter reports `yes` when adapter `status` exits 0, else `no`. With a missing or unusable adapter it reports `no`.
- State `worktree` with an existing worktree reports `worktree-only`.
- Any state other than `creating` whose worktree path is missing reports `missing`.

`destroy` prints `destroyed=<slug> branch=<kept|deleted>`. `gc` prints `gc=<slug> result=<destroyed|kept|failed> reason=<text>`.

## Project, paths, and settings

The main root is the first `worktree` entry from `git worktree list --porcelain`, resolved to its canonical real path. A subdirectory, a symlinked checkout, and a linked worktree resolve to the same project. Outside a git repository, commands exit 1 naming the directory.

`project-id` is `<sanitized-repo-basename>-<sha256(real-root)[:8]>`. The sanitized basename keeps lowercase letters, digits, and hyphens, with `project` as the fallback. The same `project-id` keys the registry, state dir, host, and workspace path.

- Workspace path: `<main-root parent>/<repo-name>-workspaces/<project-id>/<slug>`. `RIG_WORKSPACE_ROOT` overrides the parent with `<RIG_WORKSPACE_ROOT>/<project-id>/<slug>`, resolved absolute.
- Host: `<slug>.<project-id>.localhost`.
- State dir: `<state_root>/projects/<project-id>/<slug>`.
- Port block: 100 ports wide, the first free block in 20000..64900, stored as `port_base`. When all 450 blocks are taken, create fails naming the range before any entry.

Host settings:

- `RIG_WORKSPACE_ROOT` overrides the workspace parent.
- `RIG_WORKSPACE_STATE` sets `<state_root>`, the registry root. Default is `$XDG_STATE_HOME/rig`, else `~/.local/state/rig`.
- `RIG_MAX_WORKSPACES` sets the cap, a decimal integer of at least 1. Default is 3 live entries per project. Every state counts, including `creating` and `failed`.
- `RIG_ADAPTER_TIMEOUT` sets all three adapter timeouts to a decimal integer of at least 1 second. Defaults are 900 s for `setup`, 60 s for `status`, and 300 s for `teardown`.

An invalid setting fails before any worktree or entry with an error naming the variable.

The registry is host-local and never tracked: `<state_root>/workspaces.json`, locked through `<state_root>/workspaces.lock`. Malformed JSON, a wrong version, or a missing or wrong-typed field fails every command with an error naming the registry path and leaves the bytes unchanged. The registry is an index, not a backup: deleting it leaves worktrees and adapter resources for manual cleanup.

## Slugs and branches

A slug matches `^[a-z0-9][a-z0-9-]{0,31}$`. A branch defaults to the slug. `--branch` must be non-empty, must not start with `-`, and must pass `git check-ref-format --branch`. `--base` resolves with `git rev-parse --verify <base>^{commit}`; the base SHA is stored. An invalid slug, branch, or base fails before any worktree or entry.

Use one branch per task and carry the task code in it, for example `task/<task-code>`. Each workspace entry binds one branch. Create fails when the slug is duplicated or the branch exists or is checked out.

## Base config and exclusive resources

Read `.rig-env.sh` and `.rig-env.json` from the base commit tree, not the working tree, before any entry.

- `.rig-env.sh` mode `100755` means an adapter is present. An absent file means no adapter (`adapter: false`). Any other mode fails create naming the file and `chmod +x .rig-env.sh`.
- `.rig-env.json` is optional with shape `{"exclusive": ["name", ...]}`. Unknown keys, wrong types, or empty names fail create before any entry.

Exclusive names are host-global across all projects in the registry. A create whose names are held by any entry is refused naming the holder's project root and slug. The holder releases its names when its entry is removed. Branch manifest changes take effect on the next create.

## Adapter contract

The project owns `.rig-env.sh`. Invoke it directly with `setup`, `status`, or `teardown`, cwd set to the workspace, no shell, in its own process group.

| Variable | Value |
| --- | --- |
| `RIG_ROOT` | canonical main root |
| `RIG_WORKSPACE` | workspace path |
| `RIG_SLUG` | slug |
| `RIG_PROJECT` | `project-id` |
| `RIG_BRANCH` | branch |
| `RIG_BASE` | base SHA |
| `RIG_STATE_DIR` | `<state_root>/projects/<project-id>/<slug>` |
| `RIG_PORT_BASE` | decimal port base |
| `RIG_HOST` | host |

The rig creates `RIG_STATE_DIR` with mode `0700` before running any verb when it is missing. Each invocation writes combined stdout and stderr to `<state_dir>/<verb>.log`; a failed setup, status, or teardown prints that path. Exit 0 means success or healthy; a non-zero exit or timeout is failure. On timeout the rig kills the process group.

`setup` may print `URL=<value>` and `CHECK=<value>` lines. A line beginning exactly `URL=` or `CHECK=` splits at the first `=`; trim the value; ignore an empty value; the last non-empty value wins; ignore other lines.

Make `teardown` idempotent: destroy retries it after a failure and after partial teardown. The adapter owns every runtime resource: databases cloned from a template, containers, volumes, data dirs, routes, and health. The rig owns the registry, lock, allocation, worktree, branch, state dir, logs, and invocation. Git owns worktrees and branch refs. The main checkout is read-only to the tool and closed to adapters.

Without an adapter, create succeeds with state `worktree`; status reports `healthy=worktree-only` when the worktree exists, and destroy cleans up without running an adapter.

Isolation boundary: the rig enforces ownership and allocation (one worktree, branch, path, port block, host, and state dir per entry host-wide; host-global exclusive resource locks; dirty-destroy and unmerged-branch refusals; teardown ownership). It does not confine arbitrary process writes; process isolation is left to the adapter's runtime (container or VM) when a project chooses it.

## Procedure

1. **Name the workspace in the plan.** In workflow step 1, give each runtime unit a slug and a branch carrying the task code. When a unit needs services and the project has no executable `.rig-env.sh` in its base commit, report the missing adapter and stop; do not improvise host services.
2. **Get the worktree go-ahead.** `create` runs `git worktree add` and `destroy` runs `git worktree remove`; `pi/AGENTS.md` Git hygiene keeps both on the user's explicit go-ahead in the current turn. Name every workspace the batch needs in one go-ahead request in the current turn; destroy keeps its own go-ahead. Get that go-ahead before creating or destroying a workspace.
3. **Create the workspace.** Run `create <slug> --branch <branch> --base <ref>` from the main checkout or any directory that resolves to the project. Run `status <slug>` and require exit 0 before spawning the implementer. On setup failure, use the recovery in Failure branches.
4. **Commit the failing tests on the workspace branch.** After create and before spawning the implementer for a runtime unit, commit workflow step 3's failing tests on the workspace branch in the workspace path. No user approval is needed for that local commit.
5. **Brief the implementer.** Put the workspace path, branch, URL, and check command from `create` output in the brief. The implementer edits and runs commands only inside the workspace path.
6. **Check and review the unit.** Run `status <slug>` and confirm exit 0. Run the workspace check inside the workspace and review the branch with `git diff <base>..<branch> -- <files>`, following `{{AGENT_STATE}}/.rig/playbooks/review.md`. A failing check follows `{{AGENT_STATE}}/.rig/playbooks/debugging.md`.
7. **Destroy or gc after merge or abandonment.** Get destroy's own go-ahead, then run `destroy <slug>`. Destroy checks first, runs adapter `teardown` when `adapter` is true, the adapter is usable, and `teardown_done` is false, sets `teardown_done` under the registry lock, removes the worktree (`--force` when given, prune when missing), deletes the branch only with `--delete-branch` under the branch deletion rule in Failure branches, removes the state dir after the containment guard, and removes the entry. The branch is kept by default. For a merged, clean entry in the current project in state `ready` or `worktree`, `gc` destroys it with `--delete-branch`; `gc` leaves `creating`, `failed`, missing-worktree, dirty, and unmerged entries and exits 1 if any destroy attempt fails.

## Failure branches

- **Setup failure**: create writes `setup.log`, attempts one best-effort `teardown` (`teardown.log`), keeps the worktree, branch, and entry with state `failed`, prints the log path, and exits 1. Fix the adapter or project, then run:
  ```bash
  python3 -I "$AGENT_STATE_DIR/tools/workspace.py" destroy <slug> --force --delete-branch
  python3 -I "$AGENT_STATE_DIR/tools/workspace.py" create <slug> --branch <branch> --base <ref>
  ```
  `--delete-branch` is allowed because the branch equals its base SHA. Retrying create without destroy fails because the slug and branch exist.
- **Unhealthy status** (`status` exits 1): read the named line. For a usable adapter in state `ready` reporting `no`, read the printed `<state_dir>/status.log` path and fix the adapter or workspace, then recheck. For `failed`, read `setup.log` and use Setup failure. For a `ready` entry whose adapter is missing or unusable, restore an executable `.rig-env.sh` or use `destroy --force`. For `creating`, a create may still run; wait, or use `destroy <slug> --force` when it is stale. For `missing`, the worktree path is gone; see Missing worktree.
- **Cap reached**: when live entries reach `RIG_MAX_WORKSPACES` including `creating` and `failed`, create fails naming the cap and holders. Destroy an entry or raise the setting.
- **Exclusive resource held**: create fails naming the holder's project root and slug. Destroy the holder's entry or choose a different resource.
- **Dirty or unmerged destroy**: a dirty destroy refuses before teardown, names the paths, and runs no teardown. `--force` tears down and removes the worktree; a dirty `failed` entry recovers with `--force --delete-branch`. With `--delete-branch`, destroy refuses before teardown unless the branch tip is an ancestor of the main checkout's `HEAD` or equals the entry's stored base SHA. It deletes with `git branch -d` when merged into `HEAD` and with `git branch -D` only when the tip equals the stored base SHA. `--force` never deletes an unmerged branch and never deletes outside the project state dir. Commit or merge first; use `--force` only for work the user agrees to lose.
- **Creating entry**: a `creating` entry counts toward the cap; status reports `healthy=creating` and exits 1; `gc` leaves it; destroy refuses without `--force` because a create may still be running. `destroy --force` treats it as stale, attempts teardown when an adapter file is usable, removes the worktree, deletes the branch only under the safe `--delete-branch` rule, and removes the entry.
- **Missing worktree**: destroy requires `--force` only while `teardown_done` is false. After `teardown_done` is set, a missing worktree needs no `--force`, and a retry prunes and finishes. `gc` leaves missing-worktree entries.
- **Adapter missing or unusable later**: for a `ready` entry with `adapter: true`, when the workspace `.rig-env.sh` is missing, non-regular, or not executable, status reports `healthy=no` without running it, and destroy refuses without `--force`. With `--force`, destroy skips teardown, marks `teardown_done`, and warns that adapter resources may remain.
- **Teardown failure**: destroy leaves the entry unchanged for retry; adapter `teardown` must be idempotent. After a successful teardown the entry sets `teardown_done` true; a later failure leaves the entry so the next destroy skips teardown and tolerates a missing worktree without `--force`.
- **State-dir guard**: before deleting a state dir, the tool requires its real path to be a strict descendant of `<state_root>/projects/<project-id>` and not a symlink. A violation errors naming the path and leaves the entry; `--force` never overrides this guard.
- **No adapter, services needed**: report the missing executable `.rig-env.sh` and stop; do not improvise host services or a shared tunnel. Add an executable `.rig-env.sh` to the base commit, then create the workspace. Manifests are read from the base commit at create.
