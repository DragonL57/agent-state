#!/usr/bin/env python3
"""Manage isolated rig workspaces: paths, branches, registry, and adapters."""
from __future__ import annotations

import argparse
import fcntl
import hashlib
import json
import os
import re
import shutil
import signal
import stat
import subprocess
import sys
import tempfile
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass, field, fields, replace
from datetime import datetime, timezone
from pathlib import Path

DEFAULT_MAX_WORKSPACES = 3
PORT_BLOCK = 100
PORT_MIN = 20000
PORT_MAX = 64900
TIMEOUTS = {"setup": 900, "status": 60, "teardown": 300}
STATES = ("creating", "ready", "worktree", "failed")
SLUG_PATTERN = re.compile(r"^[a-z0-9][a-z0-9-]{0,31}$")


@dataclass(frozen=True)
class Workspace:
    slug: str
    branch: str
    base: str
    path: Path
    state: str
    port_base: int
    state_dir: Path
    host: str
    adapter: bool
    url: str | None
    check: str | None
    exclusive: tuple[str, ...]
    teardown_done: bool
    created: str
    updated: str


ENTRY_FIELDS = {entry_field.name for entry_field in fields(Workspace)} - {"slug"}
REQUIRED_ENTRY_FIELDS = ENTRY_FIELDS - {"url", "check"}


@dataclass
class Registry:
    projects: dict[str, dict[str, Workspace]] = field(default_factory=dict)


@dataclass(frozen=True)
class Context:
    root: Path
    project: str
    state_root: Path
    registry_path: Path
    lock_path: Path
    workspace_parent: Path


@dataclass(frozen=True)
class BaseConfig:
    adapter: bool
    exclusive: tuple[str, ...]


@dataclass(frozen=True)
class AdapterResult:
    ok: bool
    timed_out: bool
    log_path: Path
    url: str | None = None
    check: str | None = None


class WorkspaceError(RuntimeError):
    pass


class _Parser(argparse.ArgumentParser):
    def error(self, message: str) -> None:
        self.exit(2, f"workspace: {message}\n")


def _utc_now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _project_id(root: Path) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", "-", root.name.lower()).strip("-") or "project"
    digest = hashlib.sha256(str(root).encode("utf-8")).hexdigest()[:8]
    return f"{cleaned}-{digest}"


def _state_root() -> Path:
    raw = os.environ.get("RIG_WORKSPACE_STATE")
    if raw:
        return Path(os.path.abspath(os.path.expanduser(raw)))
    xdg = os.environ.get("XDG_STATE_HOME")
    if xdg:
        return Path(os.path.abspath(os.path.expanduser(xdg))) / "rig"
    return Path(os.path.abspath(os.path.expanduser("~/.local/state/rig")))


def _workspace_parent(root: Path) -> Path:
    raw = os.environ.get("RIG_WORKSPACE_ROOT")
    if raw:
        return Path(os.path.abspath(os.path.expanduser(raw)))
    return root.parent / f"{root.name}-workspaces"


def resolve_context(cwd: Path) -> Context:
    try:
        result = subprocess.run(
            ["git", "-C", str(cwd), "worktree", "list", "--porcelain"],
            capture_output=True,
            text=True,
        )
    except OSError as exc:
        raise WorkspaceError(f"cannot run git: {exc}") from exc
    if result.returncode != 0:
        raise WorkspaceError(f"not inside a git repository: {cwd}")
    main_root = None
    for line in result.stdout.splitlines():
        if line.startswith("worktree "):
            main_root = line[len("worktree ") :].strip()
            break
    if not main_root:
        raise WorkspaceError(f"cannot determine main worktree for {cwd}")
    root = Path(os.path.realpath(main_root))
    state_root = _state_root()
    return Context(
        root=root,
        project=_project_id(root),
        state_root=state_root,
        registry_path=state_root / "workspaces.json",
        lock_path=state_root / "workspaces.lock",
        workspace_parent=_workspace_parent(root),
    )


def _decimal_setting(name: str, default: int | None) -> int | None:
    raw = os.environ.get(name)
    if raw is None:
        return default
    if not re.fullmatch(r"[0-9]+", raw):
        raise WorkspaceError(f"{name} must be a decimal integer of at least 1, got {raw!r}")
    value = int(raw)
    if value < 1:
        raise WorkspaceError(f"{name} must be a decimal integer of at least 1, got {raw!r}")
    return value


def _max_workspaces() -> int:
    value = _decimal_setting("RIG_MAX_WORKSPACES", DEFAULT_MAX_WORKSPACES)
    if value is None:
        raise WorkspaceError("RIG_MAX_WORKSPACES must be a decimal integer of at least 1")
    return value


def _adapter_timeouts() -> dict[str, int]:
    override = _decimal_setting("RIG_ADAPTER_TIMEOUT", None)
    if override is None:
        return dict(TIMEOUTS)
    return {verb: override for verb in TIMEOUTS}


def _git(root: Path, *args: str, check: bool = True) -> subprocess.CompletedProcess[str]:
    try:
        result = subprocess.run(
            ["git", "-C", str(root), *args],
            capture_output=True,
            text=True,
        )
    except OSError as exc:
        raise WorkspaceError(f"cannot run git: {exc}") from exc
    if check and result.returncode != 0:
        detail = (result.stderr or result.stdout).strip()
        raise WorkspaceError(f"git {' '.join(args)} failed: {detail}")
    return result


def _registry_error(path: Path, message: str) -> WorkspaceError:
    return WorkspaceError(f"invalid registry {path}: {message}")


def _parse_workspace(path: Path, slug: str, data: object) -> Workspace:
    if not isinstance(data, dict):
        raise _registry_error(path, f"workspace {slug} must be an object")
    keys = set(data.keys())
    missing = REQUIRED_ENTRY_FIELDS - keys
    if missing:
        raise _registry_error(path, f"workspace {slug} missing field(s): {', '.join(sorted(missing))}")
    unknown = keys - ENTRY_FIELDS
    if unknown:
        raise _registry_error(path, f"workspace {slug} has unknown field(s): {', '.join(sorted(unknown))}")

    def require_str(name: str) -> str:
        value = data[name]
        if not isinstance(value, str):
            raise _registry_error(path, f"workspace {slug} field {name} must be a string")
        return value

    branch = require_str("branch")
    base = require_str("base")
    raw_path = require_str("path")
    state = require_str("state")
    if state not in STATES:
        raise _registry_error(path, f"workspace {slug} has unknown state {state!r}")
    port_base = data["port_base"]
    if isinstance(port_base, bool) or not isinstance(port_base, int):
        raise _registry_error(path, f"workspace {slug} field port_base must be an integer")
    state_dir = require_str("state_dir")
    host = require_str("host")
    adapter = data["adapter"]
    if not isinstance(adapter, bool):
        raise _registry_error(path, f"workspace {slug} field adapter must be a boolean")
    url = data.get("url")
    if url is not None and not isinstance(url, str):
        raise _registry_error(path, f"workspace {slug} field url must be a string")
    check_value = data.get("check")
    if check_value is not None and not isinstance(check_value, str):
        raise _registry_error(path, f"workspace {slug} field check must be a string")
    exclusive_raw = data["exclusive"]
    if not isinstance(exclusive_raw, list):
        raise _registry_error(path, f"workspace {slug} field exclusive must be a list")
    for item in exclusive_raw:
        if not isinstance(item, str):
            raise _registry_error(path, f"workspace {slug} field exclusive must contain strings")
    teardown_done = data["teardown_done"]
    if not isinstance(teardown_done, bool):
        raise _registry_error(path, f"workspace {slug} field teardown_done must be a boolean")
    created = require_str("created")
    updated = require_str("updated")
    return Workspace(
        slug=slug,
        branch=branch,
        base=base,
        path=Path(raw_path),
        state=state,
        port_base=port_base,
        state_dir=Path(state_dir),
        host=host,
        adapter=adapter,
        url=url,
        check=check_value,
        exclusive=tuple(exclusive_raw),
        teardown_done=teardown_done,
        created=created,
        updated=updated,
    )


def _load_registry(path: Path) -> Registry:
    if not path.exists():
        return Registry()
    try:
        raw = path.read_text(encoding="utf-8")
    except OSError as exc:
        raise WorkspaceError(f"cannot read registry {path}: {exc}") from exc
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise WorkspaceError(f"malformed registry {path}: {exc}") from exc
    if not isinstance(data, dict):
        raise _registry_error(path, "top level must be an object")
    if set(data.keys()) != {"version", "projects"}:
        raise _registry_error(path, "top level must contain exactly version and projects")
    version = data["version"]
    if isinstance(version, bool) or not isinstance(version, int) or version != 1:
        raise _registry_error(path, f"unsupported version {version!r}")
    projects_data = data["projects"]
    if not isinstance(projects_data, dict):
        raise _registry_error(path, "projects must be an object")
    projects: dict[str, dict[str, Workspace]] = {}
    for root_key, project_data in projects_data.items():
        if not isinstance(root_key, str):
            raise _registry_error(path, "project key must be a string")
        if not isinstance(project_data, dict) or set(project_data.keys()) != {"workspaces"}:
            raise _registry_error(path, f"project {root_key} must have exactly workspaces")
        workspaces_data = project_data["workspaces"]
        if not isinstance(workspaces_data, dict):
            raise _registry_error(path, f"workspaces for {root_key} must be an object")
        entries: dict[str, Workspace] = {}
        for slug, entry_data in workspaces_data.items():
            if not isinstance(slug, str):
                raise _registry_error(path, f"workspace slug in {root_key} must be a string")
            entries[slug] = _parse_workspace(path, slug, entry_data)
        projects[root_key] = entries
    return Registry(projects=projects)


def _workspace_to_dict(workspace: Workspace) -> dict[str, object]:
    data: dict[str, object] = {}
    for entry_field in fields(workspace):
        if entry_field.name == "slug":
            continue
        value = getattr(workspace, entry_field.name)
        if entry_field.name in {"url", "check"} and value is None:
            continue
        if entry_field.name in {"path", "state_dir"}:
            value = str(value)
        elif entry_field.name == "exclusive":
            value = list(value)
        data[entry_field.name] = value
    return data


def _save_registry(path: Path, registry: Registry) -> None:
    payload = {
        "version": 1,
        "projects": {
            root: {
                "workspaces": {
                    slug: _workspace_to_dict(workspace) for slug, workspace in entries.items()
                }
            }
            for root, entries in registry.projects.items()
        },
    }
    text = json.dumps(payload, indent=2) + "\n"
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
    except OSError as exc:
        raise WorkspaceError(f"cannot prepare registry directory {path.parent}: {exc}") from exc
    temp_name: str | None = None
    try:
        fd, temp_name = tempfile.mkstemp(dir=str(path.parent), prefix=".workspaces.", suffix=".tmp")
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            handle.write(text)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temp_name, path)
        temp_name = None
    except OSError as exc:
        raise WorkspaceError(f"cannot write registry {path}: {exc}") from exc
    finally:
        if temp_name is not None:
            try:
                os.unlink(temp_name)
            except OSError:
                pass


def _open_lock(ctx: Context) -> int:
    try:
        ctx.state_root.mkdir(parents=True, exist_ok=True)
        return os.open(ctx.lock_path, os.O_RDWR | os.O_CREAT, 0o600)
    except OSError as exc:
        raise WorkspaceError(f"cannot open registry lock {ctx.lock_path}: {exc}") from exc


def read_registry(ctx: Context) -> Registry:
    fd = _open_lock(ctx)
    try:
        fcntl.flock(fd, fcntl.LOCK_SH)
        try:
            return _load_registry(ctx.registry_path)
        finally:
            fcntl.flock(fd, fcntl.LOCK_UN)
    finally:
        os.close(fd)


@contextmanager
def registry_tx(ctx: Context) -> Iterator[Registry]:
    fd = _open_lock(ctx)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX)
        try:
            registry = _load_registry(ctx.registry_path)
            yield registry
            _save_registry(ctx.registry_path, registry)
        finally:
            fcntl.flock(fd, fcntl.LOCK_UN)
    finally:
        os.close(fd)


def _project_entries(registry: Registry, ctx: Context) -> dict[str, Workspace]:
    return registry.projects.get(str(ctx.root), {})


def _mutable_project_entries(registry: Registry, ctx: Context) -> dict[str, Workspace]:
    return registry.projects.setdefault(str(ctx.root), {})


def _remove_project_if_empty(registry: Registry, ctx: Context) -> None:
    key = str(ctx.root)
    if key in registry.projects and not registry.projects[key]:
        del registry.projects[key]


def _require_entry(registry: Registry, ctx: Context, slug: str) -> Workspace:
    entry = _project_entries(registry, ctx).get(slug)
    if entry is None:
        raise WorkspaceError(f"workspace entry {slug!r} vanished from registry")
    return entry


def _update_entry(ctx: Context, slug: str, **changes: object) -> Workspace:
    with registry_tx(ctx) as registry:
        current = _require_entry(registry, ctx, slug)
        changes.setdefault("updated", _utc_now())
        updated = replace(current, **changes)
        _mutable_project_entries(registry, ctx)[slug] = updated
    return updated


def _delete_entry(ctx: Context, slug: str) -> None:
    with registry_tx(ctx) as registry:
        _require_entry(registry, ctx, slug)
        entries = _mutable_project_entries(registry, ctx)
        del entries[slug]
        _remove_project_if_empty(registry, ctx)


def _parse_manifest(raw: str) -> tuple[str, ...]:
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise WorkspaceError(f".rig-env.json is not valid JSON: {exc}") from exc
    if not isinstance(data, dict):
        raise WorkspaceError(".rig-env.json must be an object with an exclusive list")
    keys = set(data.keys())
    unknown = sorted(keys - {"exclusive"})
    if unknown:
        raise WorkspaceError(f".rig-env.json has unknown key(s): {', '.join(unknown)}")
    if keys != {"exclusive"}:
        raise WorkspaceError(".rig-env.json must contain an exclusive list")
    values = data["exclusive"]
    if not isinstance(values, list):
        raise WorkspaceError(".rig-env.json exclusive must be a list of non-empty strings")
    names: list[str] = []
    for item in values:
        if not isinstance(item, str) or item == "":
            raise WorkspaceError(".rig-env.json exclusive entries must be non-empty strings")
        names.append(item)
    return tuple(names)


def load_base_config(root: Path, base_sha: str) -> BaseConfig:
    adapter = False
    tree = _git(root, "ls-tree", base_sha, "--", ".rig-env.sh")
    adapter_line = tree.stdout.strip()
    if adapter_line:
        metadata = adapter_line.splitlines()[0].split("\t", 1)[0].strip().split()
        mode = metadata[0] if metadata else ""
        if mode == "100755":
            adapter = True
        else:
            raise WorkspaceError(
                f".rig-env.sh is mode {mode} in base commit {base_sha}; chmod +x .rig-env.sh and commit it before create"
            )
    exclusive: tuple[str, ...] = ()
    manifest_tree = _git(root, "ls-tree", base_sha, "--", ".rig-env.json")
    if manifest_tree.stdout.strip():
        raw_manifest = _git(root, "show", f"{base_sha}:.rig-env.json").stdout
        exclusive = _parse_manifest(raw_manifest)
    return BaseConfig(adapter=adapter, exclusive=exclusive)


def allocate_port(registry: Registry) -> int:
    used: set[int] = set()
    for entries in registry.projects.values():
        for workspace in entries.values():
            used.add(workspace.port_base)
    for port_base in range(PORT_MIN, PORT_MAX + 1, PORT_BLOCK):
        if port_base not in used:
            return port_base
    raise WorkspaceError(f"no free port block in {PORT_MIN}..{PORT_MAX}")


def _validate_slug(slug: str) -> None:
    if not SLUG_PATTERN.fullmatch(slug):
        raise WorkspaceError(f"invalid slug {slug!r}: must match ^[a-z0-9][a-z0-9-]{{0,31}}$")


def _validate_branch(root: Path, branch: str) -> None:
    if not branch:
        raise WorkspaceError("branch must not be empty")
    if branch.startswith("-"):
        raise WorkspaceError(f"invalid branch {branch!r}: must not start with '-'")
    if _git(root, "check-ref-format", "--branch", branch, check=False).returncode != 0:
        raise WorkspaceError(f"invalid branch {branch!r}")
    existing = _git(root, "rev-parse", "--verify", "--quiet", f"refs/heads/{branch}", check=False)
    if existing.returncode == 0:
        raise WorkspaceError(f"branch {branch!r} already exists; choose a new branch or --branch")


def _resolve_base(root: Path, base: str | None) -> str:
    ref = base if base is not None else "HEAD"
    result = _git(root, "rev-parse", "--verify", f"{ref}^{{commit}}", check=False)
    if result.returncode != 0:
        raise WorkspaceError(f"invalid base {ref!r}: not a commit in {root}")
    sha = result.stdout.strip()
    if not sha:
        raise WorkspaceError(f"invalid base {ref!r}: not a commit in {root}")
    return sha


def _ensure_state_dir(state_dir: Path) -> None:
    try:
        if not state_dir.exists():
            state_dir.mkdir(parents=True, mode=0o700, exist_ok=True)
            os.chmod(state_dir, 0o700)
    except OSError as exc:
        raise WorkspaceError(f"cannot create state dir {state_dir}: {exc}") from exc


def adapter_usable(entry: Workspace) -> bool:
    adapter_path = entry.path / ".rig-env.sh"
    try:
        info = os.lstat(adapter_path)
    except OSError:
        return False
    if not stat.S_ISREG(info.st_mode):
        return False
    if (info.st_mode & 0o111) == 0:
        return False
    return os.access(adapter_path, os.X_OK)


def _adapter_env(ctx: Context, entry: Workspace) -> dict[str, str]:
    env = os.environ.copy()
    env.update(
        {
            "RIG_ROOT": str(ctx.root),
            "RIG_WORKSPACE": str(entry.path),
            "RIG_SLUG": entry.slug,
            "RIG_PROJECT": ctx.project,
            "RIG_BRANCH": entry.branch,
            "RIG_BASE": entry.base,
            "RIG_STATE_DIR": str(entry.state_dir),
            "RIG_PORT_BASE": str(entry.port_base),
            "RIG_HOST": entry.host,
        }
    )
    return env


def _parse_setup_markers(text: str) -> tuple[str | None, str | None]:
    url: str | None = None
    check: str | None = None
    for line in text.splitlines():
        if line.startswith("URL="):
            value = line[4:].strip()
            if value:
                url = value
        elif line.startswith("CHECK="):
            value = line[6:].strip()
            if value:
                check = value
    return url, check


def _kill_process_group(proc: subprocess.Popen[bytes]) -> None:
    try:
        os.killpg(proc.pid, signal.SIGKILL)
    except ProcessLookupError:
        pass
    except OSError:
        try:
            proc.kill()
        except OSError:
            pass


def run_adapter(ctx: Context, entry: Workspace, verb: str, timeout: int) -> AdapterResult:
    _ensure_state_dir(entry.state_dir)
    log_path = entry.state_dir / f"{verb}.log"
    adapter_path = entry.path / ".rig-env.sh"
    try:
        proc = subprocess.Popen(
            [str(adapter_path), verb],
            cwd=str(entry.path),
            env=_adapter_env(ctx, entry),
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            start_new_session=True,
        )
    except OSError as exc:
        data = f"workspace: cannot start adapter for {verb}: {exc}\n".encode("utf-8")
        try:
            log_path.write_bytes(data)
        except OSError as write_exc:
            raise WorkspaceError(f"cannot write adapter log {log_path}: {write_exc}") from write_exc
        return AdapterResult(ok=False, timed_out=False, log_path=log_path)
    timed_out = False
    try:
        output, _ = proc.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        timed_out = True
        _kill_process_group(proc)
        try:
            output, _ = proc.communicate(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
            output, _ = proc.communicate()
    data = output or b""
    if timed_out:
        data += f"\nworkspace: adapter {verb} timed out after {timeout}s\n".encode("utf-8")
    try:
        log_path.write_bytes(data)
    except OSError as exc:
        raise WorkspaceError(f"cannot write adapter log {log_path}: {exc}") from exc
    text = data.decode("utf-8", errors="replace")
    url, check = _parse_setup_markers(text) if verb == "setup" else (None, None)
    ok = (not timed_out) and proc.returncode == 0
    return AdapterResult(ok=ok, timed_out=timed_out, log_path=log_path, url=url, check=check)


def _worktree_paths(root: Path) -> set[str]:
    result = _git(root, "worktree", "list", "--porcelain")
    paths: set[str] = set()
    for line in result.stdout.splitlines():
        if line.startswith("worktree "):
            paths.add(os.path.realpath(line[len("worktree ") :].strip()))
    return paths


def worktree_present(ctx: Context, entry: Workspace, paths: set[str] | None = None) -> bool:
    try:
        info = os.stat(entry.path)
    except FileNotFoundError:
        return False
    except OSError as exc:
        raise WorkspaceError(f"cannot inspect worktree {entry.path}: {exc}") from exc
    if not stat.S_ISDIR(info.st_mode):
        return False
    if paths is None:
        paths = _worktree_paths(ctx.root)
    return os.path.realpath(entry.path) in paths

def _dirty_paths(workspace_path: Path) -> list[str]:
    result = _git(workspace_path, "status", "--porcelain", check=False)
    if result.returncode != 0:
        detail = (result.stderr or result.stdout).strip()
        raise WorkspaceError(f"cannot inspect worktree {workspace_path}: {detail}")
    paths: list[str] = []
    for line in result.stdout.splitlines():
        if not line.strip():
            continue
        path_text = line[3:] if len(line) > 3 else line
        paths.append(path_text.strip())
    return paths


def _branch_tip(root: Path, branch: str) -> str | None:
    result = _git(root, "rev-parse", "--verify", "--quiet", f"refs/heads/{branch}", check=False)
    if result.returncode != 0:
        return None
    tip = result.stdout.strip()
    return tip or None


def _head_sha(root: Path) -> str:
    result = _git(root, "rev-parse", "--verify", "HEAD", check=False)
    if result.returncode != 0:
        raise WorkspaceError(f"cannot resolve HEAD in {root}")
    return result.stdout.strip()


def _is_ancestor(root: Path, ancestor: str, descendant: str) -> bool:
    return _git(root, "merge-base", "--is-ancestor", ancestor, descendant, check=False).returncode == 0


def _project_state_base(ctx: Context) -> Path:
    return Path(os.path.realpath(ctx.state_root / "projects" / ctx.project))


def check_state_dir_guard(ctx: Context, state_dir: Path) -> None:
    try:
        info = os.lstat(state_dir)
    except FileNotFoundError:
        info = None
    except OSError as exc:
        raise WorkspaceError(f"cannot inspect state dir {state_dir}: {exc}") from exc
    if info is not None and stat.S_ISLNK(info.st_mode):
        raise WorkspaceError(f"refusing to delete state dir {state_dir}: it is a symlink")
    base = _project_state_base(ctx)
    real = Path(os.path.realpath(state_dir))
    if real == base or base not in real.parents:
        raise WorkspaceError(f"refusing to delete state dir {state_dir}: not a strict descendant of {base}")


def _remove_state_dir(ctx: Context, state_dir: Path) -> None:
    check_state_dir_guard(ctx, state_dir)
    try:
        info = os.lstat(state_dir)
    except FileNotFoundError:
        return
    except OSError as exc:
        raise WorkspaceError(f"cannot inspect state dir {state_dir}: {exc}") from exc
    if stat.S_ISLNK(info.st_mode):
        raise WorkspaceError(f"refusing to delete state dir {state_dir}: it is a symlink")
    if not stat.S_ISDIR(info.st_mode):
        raise WorkspaceError(f"refusing to delete state dir {state_dir}: not a directory")
    try:
        shutil.rmtree(state_dir)
    except OSError as exc:
        raise WorkspaceError(f"cannot remove state dir {state_dir}: {exc}") from exc


def create_workspace(ctx: Context, slug: str, branch_arg: str | None, base_arg: str | None) -> Workspace:
    max_workspaces = _max_workspaces()
    timeouts = _adapter_timeouts()
    _validate_slug(slug)
    branch = branch_arg if branch_arg is not None else slug
    _validate_branch(ctx.root, branch)
    base_sha = _resolve_base(ctx.root, base_arg)
    config = load_base_config(ctx.root, base_sha)
    workspace_path = ctx.workspace_parent / ctx.project / slug
    state_dir = ctx.state_root / "projects" / ctx.project / slug
    host = f"{slug}.{ctx.project}.localhost"

    with registry_tx(ctx) as registry:
        entries = _project_entries(registry, ctx)
        if slug in entries:
            raise WorkspaceError(f"workspace {slug!r} already exists in project {ctx.root}")
        if len(entries) >= max_workspaces:
            holders = ", ".join(sorted(entries.keys()))
            raise WorkspaceError(
                f"workspace cap {max_workspaces} reached for project {ctx.root}; holders: {holders}"
            )
        if config.exclusive:
            for project_root, other_entries in registry.projects.items():
                for other_slug, other in other_entries.items():
                    if project_root == str(ctx.root) and other_slug == slug:
                        continue
                    held = sorted(set(config.exclusive) & set(other.exclusive))
                    if held:
                        raise WorkspaceError(
                            f"exclusive resource {held[0]!r} is held by workspace {other_slug!r} in project {project_root}"
                        )
        port_base = allocate_port(registry)
        now = _utc_now()
        created_entry = Workspace(
            slug=slug,
            branch=branch,
            base=base_sha,
            path=workspace_path,
            state="creating",
            port_base=port_base,
            state_dir=state_dir,
            host=host,
            adapter=config.adapter,
            url=None,
            check=None,
            exclusive=config.exclusive,
            teardown_done=False,
            created=now,
            updated=now,
        )
        _mutable_project_entries(registry, ctx)[slug] = created_entry

    try:
        workspace_path.parent.mkdir(parents=True, exist_ok=True)
        _git(ctx.root, "worktree", "add", "-b", branch, str(workspace_path), base_sha)
    except (WorkspaceError, OSError) as exc:
        with registry_tx(ctx) as registry:
            cleanup_entries = _mutable_project_entries(registry, ctx)
            cleanup_entries.pop(slug, None)
            _remove_project_if_empty(registry, ctx)
        raise WorkspaceError(f"failed to add worktree for {slug}: {exc}") from exc

    if not config.adapter:
        updated = _update_entry(ctx, slug, state="worktree")
        return updated

    setup_result = run_adapter(ctx, created_entry, "setup", timeouts["setup"])
    if not setup_result.ok:
        if adapter_usable(created_entry):
            run_adapter(ctx, created_entry, "teardown", timeouts["teardown"])
        _update_entry(ctx, slug, state="failed")
        raise WorkspaceError(f"adapter setup failed for {slug}: {setup_result.log_path}")

    ready = _update_entry(
        ctx,
        slug,
        state="ready",
        url=setup_result.url,
        check=setup_result.check,
    )
    return ready


def _print_created(entry: Workspace) -> None:
    print(f"slug={entry.slug}")
    print(f"state={entry.state}")
    print(f"branch={entry.branch}")
    print(f"base={entry.base}")
    print(f"path={entry.path}")
    print(f"state_dir={entry.state_dir}")
    print(f"port_base={entry.port_base}")
    print(f"host={entry.host}")
    print(f"url={entry.url if entry.url is not None else '-'}")
    print(f"check={entry.check if entry.check is not None else '-'}")


def _format_list_line(entry: Workspace) -> str:
    url = entry.url if entry.url is not None else "-"
    check = entry.check if entry.check is not None else "-"
    return (
        f"slug={entry.slug} state={entry.state} branch={entry.branch} base={entry.base} "
        f"port_base={entry.port_base} host={entry.host} path={entry.path} url={url} check={check}"
    )


def list_workspaces(ctx: Context) -> int:
    registry = read_registry(ctx)
    entries = _project_entries(registry, ctx)
    for slug in sorted(entries):
        print(_format_list_line(entries[slug]))
    return 0


def _health(ctx: Context, entry: Workspace, paths: set[str], timeout: int) -> tuple[str, Path | None]:
    if entry.state == "creating":
        return "creating", None
    if not worktree_present(ctx, entry, paths):
        return "missing", None
    if entry.state == "failed":
        return "no", None
    if entry.state == "ready":
        if not entry.adapter or not adapter_usable(entry):
            return "no", None
        result = run_adapter(ctx, entry, "status", timeout)
        if result.ok:
            return "yes", None
        return "no", result.log_path
    if entry.state == "worktree":
        return "worktree-only", None
    return "no", None


def status(ctx: Context, slug: str | None) -> int:
    timeouts = _adapter_timeouts()
    registry = read_registry(ctx)
    entries = _project_entries(registry, ctx)
    if slug is not None:
        if slug not in entries:
            raise WorkspaceError(f"unknown workspace: {slug}")
        selected = [entries[slug]]
    else:
        selected = [entries[name] for name in sorted(entries)]
    paths = _worktree_paths(ctx.root)
    unhealthy = False
    for entry in selected:
        healthy, log_path = _health(ctx, entry, paths, timeouts["status"])
        if log_path is not None:
            sys.stderr.write(f"workspace: status failed for {entry.slug}: {log_path}\n")
        print(
            f"slug={entry.slug} state={entry.state} healthy={healthy} branch={entry.branch} path={entry.path}"
        )
        if healthy in ("no", "missing", "creating"):
            unhealthy = True
    return 1 if unhealthy else 0


def _validate_destroy(
    ctx: Context,
    entry: Workspace,
    force: bool,
    delete_branch: bool,
    paths: set[str],
) -> tuple[bool, bool]:
    slug = entry.slug
    check_state_dir_guard(ctx, entry.state_dir)
    present = worktree_present(ctx, entry, paths)
    if entry.state == "creating" and not force:
        raise WorkspaceError(
            f"workspace {slug} is still creating; use --force to remove a stale creating entry"
        )
    if not present and not entry.teardown_done and not force:
        raise WorkspaceError(
            f"worktree for {slug} is missing at {entry.path}; use --force to remove the entry"
        )
    adapter_ok = adapter_usable(entry) if entry.adapter else False
    if entry.adapter and not entry.teardown_done and not adapter_ok and not force:
        raise WorkspaceError(
            f"adapter for {slug} is missing or not executable at {entry.path / '.rig-env.sh'}; use --force to skip teardown"
        )
    if present and not force:
        dirty = _dirty_paths(entry.path)
        if dirty:
            raise WorkspaceError(
                f"worktree for {slug} has uncommitted changes: {', '.join(dirty)}; commit them or use --force"
            )
    if delete_branch:
        tip = _branch_tip(ctx.root, entry.branch)
        if tip is not None:
            head = _head_sha(ctx.root)
            merged = _is_ancestor(ctx.root, tip, head)
            if not merged and tip != entry.base:
                raise WorkspaceError(
                    f"branch {entry.branch!r} is unmerged into HEAD and differs from base {entry.base}; merge it or omit --delete-branch"
                )
    return present, adapter_ok


def _delete_workspace_branch(ctx: Context, entry: Workspace) -> None:
    tip = _branch_tip(ctx.root, entry.branch)
    if tip is None:
        return
    head = _head_sha(ctx.root)
    if _is_ancestor(ctx.root, tip, head):
        _git(ctx.root, "branch", "-d", entry.branch)
        return
    if tip == entry.base:
        _git(ctx.root, "branch", "-D", entry.branch)
        return
    raise WorkspaceError(
        f"refusing to delete branch {entry.branch!r}: its tip moved after validation and is neither merged into HEAD nor equal to stored base {entry.base}"
    )


def destroy_workspace(ctx: Context, slug: str, force: bool, delete_branch: bool) -> str:
    timeouts = _adapter_timeouts()
    registry = read_registry(ctx)
    entries = _project_entries(registry, ctx)
    if slug not in entries:
        raise WorkspaceError(f"unknown workspace: {slug}")
    entry = entries[slug]
    paths = _worktree_paths(ctx.root)
    _, adapter_ok = _validate_destroy(ctx, entry, force, delete_branch, paths)
    if entry.adapter and adapter_ok and not entry.teardown_done:
        teardown_result = run_adapter(ctx, entry, "teardown", timeouts["teardown"])
        if not teardown_result.ok:
            raise WorkspaceError(f"adapter teardown failed for {slug}: {teardown_result.log_path}")
    if entry.adapter and not entry.teardown_done and not adapter_ok:
        sys.stderr.write(
            f"workspace: warning: adapter for {slug} is missing or unusable; skipped teardown, runtime resources may remain\n"
        )
    entry = _update_entry(ctx, slug, teardown_done=True)
    current_paths = _worktree_paths(ctx.root)
    if worktree_present(ctx, entry, current_paths):
        remove_args = ["worktree", "remove"]
        if force:
            remove_args.append("--force")
        remove_args.append(str(entry.path))
        _git(ctx.root, *remove_args)
    else:
        _git(ctx.root, "worktree", "prune")
    if delete_branch:
        _delete_workspace_branch(ctx, entry)
        branch_result = "deleted"
    else:
        branch_result = "kept"
    _remove_state_dir(ctx, entry.state_dir)
    _delete_entry(ctx, slug)
    return branch_result


def _one_line(text: str) -> str:
    return " ".join(text.split())


def _gc_keep_reason(ctx: Context, entry: Workspace, paths: set[str]) -> str | None:
    if entry.state == "creating":
        return "creating"
    if entry.state == "failed":
        return "failed"
    if not worktree_present(ctx, entry, paths):
        return "missing-worktree"
    dirty = _dirty_paths(entry.path)
    if dirty:
        return "dirty"
    tip = _branch_tip(ctx.root, entry.branch)
    if tip is None:
        return "missing-branch"
    head = _head_sha(ctx.root)
    if not _is_ancestor(ctx.root, tip, head):
        return "unmerged"
    return None


def gc(ctx: Context) -> int:
    _adapter_timeouts()
    registry = read_registry(ctx)
    entries = dict(_project_entries(registry, ctx))
    paths = _worktree_paths(ctx.root)
    any_failed = False
    for slug in sorted(entries):
        entry = entries[slug]
        try:
            reason = _gc_keep_reason(ctx, entry, paths)
        except WorkspaceError as exc:
            any_failed = True
            print(f"gc={slug} result=failed reason={_one_line(str(exc))}")
            continue
        if reason is not None:
            print(f"gc={slug} result=kept reason={reason}")
            continue
        try:
            destroy_workspace(ctx, slug, force=False, delete_branch=True)
        except WorkspaceError as exc:
            any_failed = True
            print(f"gc={slug} result=failed reason={_one_line(str(exc))}")
        else:
            print(f"gc={slug} result=destroyed reason=merged")
    return 1 if any_failed else 0


def _build_parser() -> argparse.ArgumentParser:
    parser = _Parser(prog="workspace.py", description="Manage isolated rig workspaces.")
    subcommands = parser.add_subparsers(dest="command", required=True)
    create_parser = subcommands.add_parser("create", help="Create a workspace.")
    create_parser.add_argument("slug")
    create_parser.add_argument("--branch", default=None)
    create_parser.add_argument("--base", default=None)
    subcommands.add_parser("list", help="List workspaces in this project.")
    status_parser = subcommands.add_parser("status", help="Show workspace health.")
    status_parser.add_argument("slug", nargs="?", default=None)
    destroy_parser = subcommands.add_parser("destroy", help="Destroy a workspace.")
    destroy_parser.add_argument("slug")
    destroy_parser.add_argument("--force", action="store_true")
    destroy_parser.add_argument("--delete-branch", action="store_true", dest="delete_branch")
    subcommands.add_parser("gc", help="Destroy merged clean workspaces in this project.")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = _build_parser()
    args = parser.parse_args(argv)
    try:
        ctx = resolve_context(Path(os.getcwd()))
        if args.command == "create":
            entry = create_workspace(ctx, args.slug, args.branch, args.base)
            _print_created(entry)
            return 0
        if args.command == "list":
            return list_workspaces(ctx)
        if args.command == "status":
            return status(ctx, args.slug)
        if args.command == "destroy":
            branch_result = destroy_workspace(ctx, args.slug, args.force, args.delete_branch)
            print(f"destroyed={args.slug} branch={branch_result}")
            return 0
        if args.command == "gc":
            return gc(ctx)
        raise WorkspaceError(f"unknown command: {args.command}")
    except WorkspaceError as exc:
        print(f"workspace: {exc}", file=sys.stderr)
        return 1
    except OSError as exc:
        print(f"workspace: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
