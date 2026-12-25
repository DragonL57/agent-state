#!/usr/bin/env python3
"""agent-state: one Git-backed configuration, maintained for pi.

The repository is the source. Each machine keeps one *clone* of it (its own
branch is never used: everything lives on `main`) and renders the pi home from
it:

    ~/.pi/agent     pi's home; rendered from pi/ (AGENTS.md, HARNESS.md, agents,
                    prompts, workflows and skills, plus settings.json, subagents.json,
                    mcp-adapter.json, pi-permissions.jsonc and bin/pi)
Commands:

    pull      fetch and fast-forward this clone, then render the pi home
    status    what changed in the tree, and which rendered file drifted
    snapshot  stage, validate, and commit locally
    push      upload existing commits; never commits
    sync      render the pi home from the clone without touching git
    check     print one line per rendered file that drifted (hook payload)
    info      print the pi home and where the clone lives

The design rule is the parent package's: no command both writes a commit and
uploads it, and nothing runs Git from a lifecycle hook.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import stat
import subprocess
import sys
from collections.abc import Iterator
from pathlib import Path

REPO = "DragonL57/agent-state"
DEFAULT_REMOTE = f"https://github.com/{REPO}.git"

# Files and directories that belong to one machine, never to the tracked pi source tree.
HOST_ONLY = (
    ".env",
    ".env.keys",
    "auth.json",
    "trust.json",
    "models-store.json",
    "settings.json",
    "subagents.json",
    "pi-permissions.jsonc",
    "sessions/",
    "npm/",
    "git/",
    "bin/",
    "node_modules/",
    "mcp-cache.json",
    "mcp-npx-cache.json",
    "install/",
    "observations/local/",  # mirrors LOCAL_STORE in tools/observe.py
    "cache/",
    "downloads/",
    ".last-cleanup",
)

# A tracked template of a host-only file: `.env.example` documents the keys
# without holding one.
TEMPLATE_SUFFIXES = (".example", ".sample", ".template")

# Tracked pi source tree, relative to the repo root.
# Filled from the resolved root, never read from the working directory: a
# command may run from anywhere and still must render the same tree.
PI = Path("pi")
# A tracked name there is the tracked subset rendered into the home's own file:
# credentials are never tracked, but the command wiring is.
SETTINGS = "settings.json"
PI_ADDITIVE_SETTINGS = ("packages", "extensions")
SUBAGENTS = "subagents.json"
MCP_ADAPTER = "mcp-adapter.json"
LAUNCHER = "bin/pi"
PERMISSIONS = "pi-permissions.jsonc"


def _bind(root: Path) -> None:
    global PI
    PI = root / "pi"


SECRET_KEY = re.compile(r"(?:api[-_]?key|token|secret|password|authorization)", re.I)
# A lockfile's values are package names and version pairs, never a secret.
SAFE_LITERAL = {"dummy", "local", "none", "ollama"}
VERSION = re.compile(r"^\d+\.\d+\.\d+")


class StateError(RuntimeError):
    pass


# --------------------------------------------------------------------------- git


def git(root: Path, *args: str, check: bool = True) -> str:
    result = subprocess.run(
        ["git", "-C", str(root), *args],
        capture_output=True,
        encoding="utf-8",
        errors="surrogateescape",
        timeout=60,
    )
    if check and result.returncode != 0:
        raise StateError(result.stderr.strip() or f"git {' '.join(args)} failed")
    return result.stdout


def git_ok(root: Path, *args: str) -> bool:
    return (
        subprocess.run(
            ["git", "-C", str(root), *args],
            capture_output=True,
            encoding="utf-8",
            errors="surrogateescape",
        ).returncode
        == 0
    )


_TRACKED_FILES: dict[Path, frozenset[str]] = {}


def _tracked_files(root: Path) -> frozenset[str]:
    """The clone-relative paths in the git index, computed once per render."""
    key = root.resolve()
    cached = _TRACKED_FILES.get(key)
    if cached is not None:
        return cached
    tracked = frozenset(part for part in git(key, "ls-files", "-z").split("\0") if part)
    _TRACKED_FILES[key] = tracked
    return tracked


# ------------------------------------------------------------------ state root


def state_root() -> Path:
    """The repository checkout. AGENT_STATE_DIR, then a sibling of this script."""
    env = os.environ.get("AGENT_STATE_DIR")
    if env:
        return Path(env).expanduser().resolve()
    return Path(__file__).resolve().parent.parent


def is_state_root(path: Path) -> bool:
    return git_ok(path, "rev-parse", "--show-toplevel") and (
        (path / "tools" / "state.py").exists() or (path / "pi").exists()
    )


def require_root() -> Path:
    root = state_root()
    if not is_state_root(root):
        raise StateError(
            f"{root} is not an agent-state checkout. Set AGENT_STATE_DIR, or clone "
            f"{DEFAULT_REMOTE} there."
        )
    return root


# ------------------------------------------------------------------- allowlist


def is_forbidden(path: str) -> bool:
    """A host-only name or directory prefix, matched case-insensitively at the root.

    A case-insensitive filesystem can record a case variant that the case-sensitive
    ignore rule misses; the fold is fail-safe. A directory entry also matches its
    bare path, so snapshot and push refuse a symlink at `observations/local`.

    `settings.json` at the root is a host's file; `pi/settings.json` is the
    tracked subset for the pi renderer.
    """
    # Not `lstrip("./")`: it takes a character set, so it would eat the leading
    # dot of `.env` and `.last-cleanup` and never match them.
    path = path.replace("\\", "/").casefold()
    for entry in HOST_ONLY:
        entry = entry.casefold()
        if entry.endswith("/"):
            if path == entry[:-1] or path.startswith(entry):
                return True
        elif path == entry or path.startswith(entry + "."):
            # A host writes its own copies beside the file: `settings.json.bak`
            # and `settings.json.bak.20261119144853` both hold the `api_key`.
            # A template holds no credential, so it stays trackable.
            return not path.endswith(TEMPLATE_SUFFIXES)
    return False


def tracked_violations(root: Path) -> list[str]:
    files = [path for path in git(root, "ls-files", "-z").split("\0") if path]
    if git_ok(root, "rev-parse", "--verify", "HEAD"):
        files += [
            path
            for path in git(root, "ls-tree", "-r", "-z", "--name-only", "HEAD").split("\0")
            if path
        ]
    return [path for path in dict.fromkeys(files) if is_forbidden(path)]


# --------------------------------------------------------------------- secrets


def _safe_reference(value: str) -> bool:
    value = value.strip()
    return (
        value.startswith("$")
        or value.startswith("!")
        or value.lower() in SAFE_LITERAL
        or bool(VERSION.match(value))
    )


def literal_secrets(value, path="$", issues: list[str] | None = None) -> list[str]:
    issues = [] if issues is None else issues
    if isinstance(value, list):
        for index, item in enumerate(value):
            literal_secrets(item, f"{path}[{index}]", issues)
    elif isinstance(value, dict):
        for key, child in value.items():
            child_path = f"{path}.{key}"
            if isinstance(child, str) and SECRET_KEY.search(key) and not _safe_reference(child):
                issues.append(child_path)
            else:
                literal_secrets(child, child_path, issues)
    return issues


def inspect_json(root: Path) -> list[str]:
    """Every tracked JSON file that still exists is checked, not just two names: the tree is now larger."""
    issues: list[str] = []
    for rel in git(root, "ls-files", "-z", "--", "*.json").split("\0"):
        if not rel:
            continue
        path = root / rel
        try:
            data = json.loads(path.read_text())
        except FileNotFoundError:
            continue
        except (json.JSONDecodeError, OSError) as error:
            issues.append(f"{rel}: invalid JSON ({error})")
            continue
        for issue in literal_secrets(data):
            issues.append(f"{rel}:{issue}")
    return issues


# -------------------------------------------------------------------- renders

class FileAction:
    __slots__ = ("target", "content", "mode")

    def __init__(self, target: Path, content: str | bytes, mode: int | None = None) -> None:
        self.target = target
        self.content = content
        self.mode = mode


class RemoveAction:
    __slots__ = ("target",)

    def __init__(self, target: Path) -> None:
        self.target = target


class MergeAction:
    __slots__ = ("target", "current", "merged", "symlink")

    def __init__(self, target: Path, current: dict, merged: dict, symlink: bool) -> None:
        self.target = target
        self.current = current
        self.merged = merged
        self.symlink = symlink


class OwnedTree:
    __slots__ = ("root", "files", "dirs")

    def __init__(self, root: Path, files: dict[str, FileAction], dirs: set[str]) -> None:
        self.root = root
        self.files = files
        self.dirs = dirs


class RenderPlan:
    __slots__ = ("files", "removes", "merges", "trees")

    def __init__(
        self,
        files: list[FileAction],
        removes: list[RemoveAction],
        merges: list[MergeAction],
        trees: list[OwnedTree],
    ) -> None:
        self.files = files
        self.removes = removes
        self.merges = merges
        self.trees = trees


TEXT_SUFFIXES = (".md", ".sh", ".py", ".js")
INCLUDE_TOKEN = re.compile(r"\{\{include:\s*([^}]*?)\s*\}\}")
WORKFLOW_EXPOSURES = ("inline", "skill", "deferred")


def rewrite_paths(text: str, root: Path) -> str:
    """The pi source speaks in `{{AGENT_STATE}}`; it resolves to the clone, where the content lives."""
    return text.replace("{{AGENT_STATE}}", str(root))


def _read_json_object(path: Path, root: Path | None = None) -> dict | None:
    """Read a JSON object file, rewriting path tokens when root names the clone.

    None means the file is absent. Malformed text, invalid UTF-8 and a non-object
    shape are one StateError line, so a bad file is never replaced by a default.
    """
    if not path.exists():
        return None
    hint = "Fix the tracked subset." if root is not None else "Fix it before sync."
    try:
        text = path.read_text()
    except (OSError, UnicodeDecodeError) as error:
        raise StateError(f"{path} cannot be read ({error}). {hint}") from error
    if root is not None:
        text = rewrite_paths(text, root)
    try:
        data = json.loads(text)
    except json.JSONDecodeError as error:
        raise StateError(f"{path} is not valid JSON ({error}). {hint}") from error
    if not isinstance(data, dict):
        raise StateError(f"{path} is not a JSON object. {hint}")
    return data


def _merge_additive(
    target: Path, tracked: Path, merged: dict, key: str, value: object
) -> list:
    if key in merged and not isinstance(merged[key], list):
        raise StateError(f"{target} `{key}` is not a JSON array. Fix it before sync.")
    if not isinstance(value, list):
        raise StateError(f"{tracked} `{key}` is not a JSON array. Fix the tracked subset.")
    entries = list(merged.get(key, []))
    for entry in value:
        if entry not in entries:
            entries.append(entry)
    return entries


def _merge_mcp_servers(current_servers: dict | None, tracked_servers: dict) -> dict:
    merged = {name: dict(entry) for name, entry in (current_servers or {}).items()}
    for name, entry in tracked_servers.items():
        merged.setdefault(name, {}).update(entry)
    return merged


def _non_negative_int(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and value >= 0


def _positive_int(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and value >= 1


def _validate_subagents(path: Path, data: dict, tracked: bool) -> None:
    rules = {
        "defaultMaxTurns": (_non_negative_int, "a non-negative integer"),
        "maxConcurrent": (_positive_int, "a positive integer"),
        "maxConcurrentForeground": (_non_negative_int, "a non-negative integer"),
        "toolDescriptionMode": (lambda value: isinstance(value, str), "a string"),
        "workflowsEnabled": (lambda value: isinstance(value, bool), "a JSON boolean"),
        "workflowToolExposure": (
            lambda value: isinstance(value, str) and value in WORKFLOW_EXPOSURES,
            "one of " + ", ".join(WORKFLOW_EXPOSURES),
        ),
    }
    hint = "Fix the tracked subset." if tracked else "Fix it before sync."
    for key, (valid, expected) in rules.items():
        if key in data and not valid(data[key]):
            raise StateError(f"{path} `{key}` must be {expected}. {hint}")


def _mcp_servers_object(path: Path, value: object, tracked: bool) -> dict:
    hint = "Fix the tracked subset." if tracked else "Fix it before sync."
    if not isinstance(value, dict):
        raise StateError(f"{path} `mcpServers` must be a JSON object. {hint}")
    for name, entry in value.items():
        if not isinstance(entry, dict):
            raise StateError(f"{path} `mcpServers.{json.dumps(name)}` must be a JSON object. {hint}")
    return value


def _validate_mcp_adapter(path: Path, data: dict, tracked: bool) -> None:
    if "mcpServers" in data:
        _mcp_servers_object(path, data["mcpServers"], tracked)


def _check_source_path(source: Path) -> None:
    """Refuse a symlink or non-directory parent on the read path under pi/."""
    if source == PI or PI not in source.parents:
        raise StateError(f"{source} is outside the tracked source tree {PI}. Fix the tracked source.")
    current = PI
    for part in source.relative_to(PI).parts:
        current = current / part
        if current.is_symlink():
            raise StateError(f"{current} is a symlink. Fix the tracked source.")
        if current != source and current.exists() and not current.is_dir():
            raise StateError(f"{current} is not a directory. Fix the tracked source.")


def _include_target(
    origin: Path, raw: str, root: Path, tracked: frozenset[str]
) -> Path:
    """Resolve one tracked {{include: ...}} target under the clone root, refusing escapes."""
    target = raw.strip()
    rel = Path(target)
    if not target or not rel.parts:
        raise StateError(f"{origin} has an empty include target. Fix the tracked source.")
    if rel.is_absolute():
        raise StateError(
            f"{origin} includes {target!r}, an absolute path; "
            f"use a clone-relative path under {root}."
        )
    if ".." in rel.parts:
        raise StateError(
            f"{origin} includes {target!r}, which escapes the clone root; "
            "use a clone-relative path without '..'."
        )
    normalized = rel.as_posix()
    if any(part.casefold() == ".git" for part in rel.parts):
        raise StateError(
            f"{origin} includes {target!r}, which is inside .git; "
            "include only tracked repository files outside .git."
        )
    if is_forbidden(normalized):
        raise StateError(
            f"{origin} includes {target!r}, which is a host-only path; "
            "include only tracked repository files."
        )
    base = root.resolve()
    current = base
    for index, part in enumerate(rel.parts):
        current = current / part
        if current.is_symlink():
            raise StateError(
                f"{origin} includes {target!r}, but {current} is a symlink. Fix the tracked source."
            )
        if index < len(rel.parts) - 1 and current.exists() and not current.is_dir():
            raise StateError(f"{current} is not a directory. Fix the tracked source.")
    if not current.exists():
        raise StateError(f"{origin} includes {target!r}, which is missing. Restore the file.")
    if not current.is_file():
        raise StateError(
            f"{origin} includes {target!r}, which is not a regular file. Fix the tracked source."
        )
    try:
        current.resolve().relative_to(base)
    except ValueError as error:
        raise StateError(
            f"{origin} includes {target!r}, which escapes the clone root {root}. Fix the tracked source."
        ) from error
    if normalized not in tracked:
        raise StateError(
            f"{origin} includes {target!r}, which is not tracked by git; "
            "track the file or remove the include."
        )
    return current


def _expand_includes(
    text: str, origin: Path, root: Path, stack: tuple[Path, ...], tracked: frozenset[str]
) -> str:
    def replace(match: re.Match[str]) -> str:
        raw = match.group(1).strip()
        target = _include_target(origin, raw, root, tracked)
        key = target.resolve()
        if key in stack:
            base = root.resolve()
            names = []
            for item in (*stack, key):
                try:
                    names.append(str(item.relative_to(base)))
                except ValueError:
                    names.append(str(item))
            raise StateError(
                f"{origin} includes {raw!r}, which forms an include cycle "
                f"({' -> '.join(names)}). Fix the tracked source."
            )
        try:
            included = target.read_text()
        except (OSError, UnicodeDecodeError) as error:
            raise StateError(
                f"{origin} includes {raw!r}, which cannot be read ({error}). Fix the tracked source."
            ) from error
        return _expand_includes(included, target, root, (*stack, key), tracked)

    return INCLUDE_TOKEN.sub(replace, text)


def _source_text(path: Path, root: Path, *, required: bool) -> str | None:
    """Read one tracked source text, expand includes, then rewrite the clone token."""
    _check_source_path(path)
    if not path.exists():
        if required:
            raise StateError(f"{path} is missing. The pi contract is required.")
        return None
    if not path.is_file():
        raise StateError(f"{path} is not a file. Fix the tracked source.")
    try:
        raw = path.read_text()
    except (OSError, UnicodeDecodeError) as error:
        raise StateError(f"{path} cannot be read ({error}). Fix the tracked source.") from error
    expanded = _expand_includes(raw, path, root, (path.resolve(),), _tracked_files(root))
    return rewrite_paths(expanded, root)


def _source_file_action(target: Path, source: Path, root: Path, rewrite: bool) -> FileAction:
    if rewrite:
        text = _source_text(source, root, required=True)
        assert text is not None
        return FileAction(target, text, stat.S_IMODE(source.lstat().st_mode))
    _check_source_path(source)
    if not source.is_file():
        raise StateError(f"{source} is not a file. Fix the tracked source.")
    try:
        content: str | bytes = source.read_bytes()
        mode = stat.S_IMODE(source.lstat().st_mode)
    except OSError as error:
        raise StateError(f"{source} cannot be read ({error}). Fix the tracked source.") from error
    return FileAction(target, content, mode)

def _optional_text_action(
    target: Path, source: Path, root: Path, mode: int | None = None
) -> FileAction | None:
    _check_source_path(source)
    if not source.exists():
        return None
    if not source.is_file():
        raise StateError(f"{source} is not a file. Fix the tracked source.")
    text = _source_text(source, root, required=False)
    assert text is not None
    return FileAction(target, text, mode)


def _merge_fields(
    kind: str,
    target: Path,
    source: Path,
    merged: dict,
    current: dict,
    subset: dict,
    additive: tuple[str, ...],
) -> None:
    for key, value in subset.items():
        if kind == MCP_ADAPTER and key == "mcpServers":
            merged[key] = _merge_mcp_servers(current.get(key), value)
        elif key in additive:
            merged[key] = _merge_additive(target, source, merged, key, value)
        else:
            merged[key] = value


def _merge_action(kind: str, home: Path, root: Path) -> MergeAction | None:
    """Validate one tracked JSON merge and return its expected home state."""
    source = PI / kind
    target = home / kind
    _check_source_path(source)
    subset = _read_json_object(source, root)
    if subset is None:
        return None
    rule = {
        SETTINGS: (PI_ADDITIVE_SETTINGS, None),
        SUBAGENTS: ((), _validate_subagents),
        MCP_ADAPTER: ((), _validate_mcp_adapter),
    }.get(kind)
    if rule is None:
        raise StateError(f"unknown tracked JSON source: {kind}")
    additive, check = rule
    if check is not None:
        check(source, subset, True)
    symlink = target.is_symlink()
    loaded = None if symlink else _read_json_object(target)
    if loaded is not None and check is not None:
        check(target, loaded, False)
    current = {} if loaded is None else loaded
    merged = dict(current)
    _merge_fields(kind, target, source, merged, current, subset, additive)
    return MergeAction(target, current, merged, symlink)


def _reject_source_symlinks(path: Path) -> None:
    for entry in sorted(path.iterdir(), key=lambda item: item.name):
        if entry.is_symlink():
            raise StateError(f"{entry} is a symlink. Fix the tracked source.")
        if entry.is_dir():
            _reject_source_symlinks(entry)


def _owned_tree(name: str, home: Path, root: Path) -> OwnedTree:
    source_root = PI / name
    target_root = home / name
    if source_root.is_symlink():
        raise StateError(f"{source_root} is a symlink. Fix the tracked source.")
    if not source_root.exists():
        return OwnedTree(target_root, {}, set())
    if not source_root.is_dir():
        raise StateError(f"{source_root} is not a directory. Fix the tracked source.")
    _reject_source_symlinks(source_root)
    files: dict[str, FileAction] = {}
    dirs = {""}
    flat_suffix = {"agents": ".md", "prompts": ".md", "workflows": ".js"}.get(name)
    if flat_suffix is not None:
        for entry in sorted(source_root.iterdir(), key=lambda item: item.name):
            if entry.is_dir() or not entry.name.endswith(flat_suffix):
                continue
            files[entry.name] = _source_file_action(target_root / entry.name, entry, root, True)
    else:
        def visit(directory: Path, rel: str) -> None:
            for entry in sorted(directory.iterdir(), key=lambda item: item.name):
                entry_rel = entry.name if rel == "" else f"{rel}/{entry.name}"
                if rel == "" and not entry.is_dir():
                    continue
                if entry.is_dir():
                    dirs.add(entry_rel)
                    visit(entry, entry_rel)
                elif entry.is_file():
                    rewrite = entry.suffix in TEXT_SUFFIXES
                    files[entry_rel] = _source_file_action(
                        target_root / entry_rel, entry, root, rewrite
                    )
                else:
                    raise StateError(
                        f"{entry} is not a regular file or directory. Fix the tracked source."
                    )
        visit(source_root, "")
    return OwnedTree(target_root, files, dirs)


def _validate_parent(home: Path, target: Path) -> None:
    """A mapped target's parent chain inside the home must have no symlink or file."""
    parent = target.parent
    while parent != home:
        if parent.is_symlink():
            raise StateError(f"{parent} is a symlink. Remove it before sync.")
        if parent.exists() and not parent.is_dir():
            raise StateError(f"{parent} is not a directory. Fix it before sync.")
        if home not in parent.parents:
            raise StateError(f"{target} is outside the pi home {home}.")
        parent = parent.parent


def _validate_leaf(home: Path, target: Path) -> None:
    _validate_parent(home, target)
    if target.is_symlink():
        return
    if target.exists() and not target.is_file():
        raise StateError(f"{target} is not a file. Fix it before sync.")


def _validate_tree(home: Path, tree: OwnedTree) -> None:
    root = tree.root
    _validate_parent(home, root)
    if root.is_symlink():
        raise StateError(f"{root} is a symlink. Remove it before sync.")
    if root.exists() and not root.is_dir():
        raise StateError(f"{root} is not a directory. Fix it before sync.")
    for rel in sorted(tree.dirs):
        if rel == "":
            continue
        target = root / rel
        _validate_parent(home, target)
        if target.is_symlink():
            raise StateError(f"{target} is a symlink. Remove it before sync.")
        if target.exists() and not target.is_dir():
            raise StateError(f"{target} is not a directory. Fix it before sync.")
    for action in tree.files.values():
        _validate_leaf(home, action.target)


def render_plan(root: Path, home: Path) -> RenderPlan:
    """Read every tracked source and validate the home before any write."""
    root = root.resolve()
    home = home.resolve()
    if root == home or home in root.parents:
        raise StateError(
            f"The clone at {root} sits inside the home it renders ({home}). "
            f"Clone beside the home (for example ~/agent-state) and point "
            f"AGENT_STATE_DIR there."
        )
    if (root / "pi").is_symlink():
        raise StateError(f"{root / 'pi'} is a symlink. Fix the tracked source.")
    if not (root / "pi").is_dir():
        raise StateError(f"{root / 'pi'} is not a directory. Fix the tracked source.")
    _bind(root)
    _TRACKED_FILES.clear()
    files: list[FileAction] = [FileAction(home / "AGENTS.md", pi_contract(root))]
    removes: list[RemoveAction] = []
    harness = _optional_text_action(home / "HARNESS.md", PI / "HARNESS.md", root)
    if harness is None:
        removes.append(RemoveAction(home / "HARNESS.md"))
    else:
        files.append(harness)
    trees = [_owned_tree(name, home, root) for name in ("agents", "prompts", "workflows", "skills")]
    merges: list[MergeAction] = []
    for kind in (SETTINGS, SUBAGENTS, MCP_ADAPTER):
        action = _merge_action(kind, home, root)
        if action is not None:
            merges.append(action)
    launcher = _optional_text_action(home / LAUNCHER, PI / LAUNCHER, root, 0o755)
    if launcher is not None:
        files.append(launcher)
    permissions = _optional_text_action(home / PERMISSIONS, PI / PERMISSIONS, root)
    if permissions is not None:
        files.append(permissions)
    plan = RenderPlan(files, removes, merges, trees)
    for action in files:
        _validate_leaf(home, action.target)
    for action in removes:
        _validate_leaf(home, action.target)
    for action in merges:
        _validate_parent(home, action.target)
    for tree in trees:
        _validate_tree(home, tree)
    return plan


def _file_state(action: FileAction) -> tuple[bool, bool]:
    """Whether the home entry matches the expected content and mode."""
    target = action.target
    if target.is_symlink() or not target.exists() or not target.is_file():
        return False, False
    try:
        if isinstance(action.content, bytes):
            same = target.read_bytes() == action.content
        else:
            same = target.read_text() == action.content
    except (OSError, UnicodeDecodeError):
        same = False
    mode_same = action.mode is None or stat.S_IMODE(target.lstat().st_mode) == action.mode
    return same, mode_same


def _file_stale(action: FileAction) -> bool:
    same, mode_same = _file_state(action)
    return not (same and mode_same)


def _merge_stale(action: MergeAction) -> bool:
    return action.symlink or action.merged != action.current


def _scan_orphans(
    path: Path, rel: str, tree: OwnedTree, findings: list[Path | str]
) -> None:
    try:
        entries = sorted(path.iterdir(), key=lambda item: item.name)
    except OSError:
        findings.append(f"{path}/")
        return
    if rel == "" and not entries and not tree.dirs:
        findings.append(f"{path}/")
        return
    for entry in entries:
        _scan_entry(entry, rel, tree, findings)


def _scan_entry(
    entry: Path, rel: str, tree: OwnedTree, findings: list[Path | str]
) -> None:
    entry_rel = entry.name if rel == "" else f"{rel}/{entry.name}"
    try:
        mode = entry.lstat().st_mode
    except OSError:
        findings.append(entry)
        return
    if stat.S_ISLNK(mode):
        if entry_rel not in tree.files:
            findings.append(entry)
    elif stat.S_ISDIR(mode):
        _scan_orphan_dir(entry, entry_rel, tree, findings)
    elif entry_rel not in tree.files:
        findings.append(entry)

def _scan_orphan_dir(
    entry: Path, rel: str, tree: OwnedTree, findings: list[Path | str]
) -> None:
    if rel in tree.dirs:
        _scan_orphans(entry, rel, tree, findings)
        return
    try:
        children = list(entry.iterdir())
    except OSError:
        findings.append(f"{entry}/")
        return
    if children:
        _scan_orphans(entry, rel, tree, findings)
    else:
        findings.append(f"{entry}/")


def _drift_tree(tree: OwnedTree) -> list[Path | str]:
    findings: list[Path | str] = [
        action.target for action in tree.files.values() if _file_stale(action)
    ]
    root = tree.root
    if root.is_symlink():
        return findings
    if not root.exists():
        if tree.dirs and not tree.files:
            findings.append(f"{root}/")
        return findings
    if not root.is_dir():
        findings.append(root)
        return findings
    for rel in sorted(rel for rel in tree.dirs if rel):
        target = root / rel
        if not target.exists() and not target.is_symlink():
            findings.append(f"{target}/")
    _scan_orphans(root, "", tree, findings)
    return findings


def _apply_file(action: FileAction) -> str:
    target = action.target
    same, mode_same = _file_state(action)
    if same and mode_same:
        return ""
    if target.is_symlink():
        target.unlink()
        same = False
    if not same:
        target.parent.mkdir(parents=True, exist_ok=True)
        if isinstance(action.content, bytes):
            target.write_bytes(action.content)
        else:
            target.write_text(action.content)
    if action.mode is not None:
        os.chmod(target, action.mode)
    return str(target)


def _apply_merge(action: MergeAction) -> str:
    if not _merge_stale(action):
        return ""
    target = action.target
    if action.symlink:
        target.unlink()
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(action.merged, indent=2) + "\n")
    return str(target)


def _remove_path(path: Path) -> None:
    if not path.exists() and not path.is_symlink():
        return
    if path.is_symlink() or not path.is_dir():
        path.unlink()
        return
    for child in sorted(path.iterdir(), key=lambda item: item.name):
        _remove_path(child)
    path.rmdir()


def _prune_tree(tree: OwnedTree) -> None:
    def visit(path: Path, rel: str) -> None:
        for entry in sorted(path.iterdir(), key=lambda item: item.name):
            entry_rel = entry.name if rel == "" else f"{rel}/{entry.name}"
            if entry.is_symlink():
                if entry_rel not in tree.files and entry_rel not in tree.dirs:
                    entry.unlink()
            elif entry.is_dir():
                if entry_rel in tree.dirs:
                    visit(entry, entry_rel)
                else:
                    _remove_path(entry)
            elif entry_rel not in tree.files:
                entry.unlink()

    visit(tree.root, "")


def _apply_tree(tree: OwnedTree) -> list[str]:
    written: list[str] = []
    if tree.dirs:
        for rel in sorted(
            tree.dirs, key=lambda item: (0 if item == "" else item.count("/") + 1, item)
        ):
            target = tree.root if rel == "" else tree.root / rel
            target.mkdir(parents=True, exist_ok=True)
        for action in tree.files.values():
            path = _apply_file(action)
            if path:
                written.append(path)
        _prune_tree(tree)
    else:
        _remove_path(tree.root)
    return written


def pi_home() -> Path:
    """The pi home this machine renders. AGENT_STATE_TEST=1 without
    AGENT_PI_HOME is a hard error: the test suite must never write into the
    real home."""
    value = os.environ.get("AGENT_PI_HOME")
    if not value:
        if os.environ.get("AGENT_STATE_TEST"):
            raise StateError("AGENT_PI_HOME must be set when AGENT_STATE_TEST=1")
        value = "~/.pi/agent"
    # Resolved, so the clone-inside-home guard sees through a symlinked home
    # and a `..` in the override; expanduser resolves a `~` override.
    return Path(value).expanduser().resolve()


def pi_contract(root: Path) -> str:
    """The pi contract from pi/AGENTS.md with tokens resolved."""
    text = _source_text(PI / "AGENTS.md", root, required=True)
    assert text is not None
    return text.rstrip() + "\n"




def render_pi(root: Path, home: Path) -> list[str]:
    """Render every tracked pi source from `root` into `home` and return written paths.

    Sources, JSON merges, shape checks, and symlinks are validated before any write,
    so a bad tracked file or home tree leaves `home` unchanged.
    """
    plan = render_plan(root, home)
    written: list[str] = []
    for action in plan.files:
        path = _apply_file(action)
        if path:
            written.append(path)
    for action in plan.removes:
        if action.target.is_symlink() or action.target.exists():
            action.target.unlink()
    for action in plan.merges:
        path = _apply_merge(action)
        if path:
            written.append(path)
    for tree in plan.trees:
        written.extend(_apply_tree(tree))
    return written


def drift(root: Path) -> Iterator[Path | str]:
    """Which rendered pi entries differ from what the clone would write. Read-only, with a git ls-files lookup for tracked include targets.

    Validation runs on the first iteration; callers turn a refusal into one line.
    """
    home = pi_home()
    plan = render_plan(root, home)
    findings: list[Path | str] = []
    for action in plan.files:
        if _file_stale(action):
            findings.append(action.target)
    for action in plan.removes:
        if action.target.exists() or action.target.is_symlink():
            findings.append(action.target)
    for action in plan.merges:
        if _merge_stale(action):
            findings.append(action.target)
    for tree in plan.trees:
        findings.extend(_drift_tree(tree))
    seen: set[str] = set()
    for item in sorted(findings, key=str):
        key = str(item)
        if key in seen:
            continue
        seen.add(key)
        yield item

# ------------------------------------------------------------------- commands


def behind(root: Path) -> tuple[int, int] | None:
    """Commits behind upstream and ahead of it, or None without a tracking branch."""
    if not git_ok(root, "rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"):
        return None
    counts = git(root, "rev-list", "--left-right", "--count", "@{u}...HEAD").split()
    return int(counts[0]), int(counts[1])


def cmd_pull(root: Path) -> str:
    if git(root, "status", "--porcelain").strip():
        raise StateError("The state tree is dirty. Snapshot or discard changes first.")
    git(root, "pull", "--ff-only")
    return "Pulled. " + cmd_sync(root)


def cmd_sync(root: Path) -> str:
    written = render_pi(root, pi_home())
    return f"Rendered {len(written)} files into: pi."


def cmd_status(root: Path) -> str:
    changes = git(root, "status", "--short").strip()
    counts = behind(root)
    summary = ["clean" if not changes else changes]
    if counts:
        upstream_behind, ahead = counts
        summary.append(f"upstream: {upstream_behind} behind, {ahead} ahead")
    try:
        for path in drift(root):
            summary.append(f"drifted (pi): {path}")
    except (StateError, OSError) as error:
        # The git summary above is still worth printing.
        summary.append(f"cannot render: {error}")
    return "\n".join(summary)


# A prose file: the change needs no Backlog task.
PROSE_SUFFIXES = (".md", ".mdx", ".txt", ".rst")


def task_code_missing(root: Path, message: str, paths: list[str]) -> None:
    """Raise unless the message's first word is a task id, when a path outside `backlog/`
    is not prose. No rule applies without a `backlog/` directory, before the first commit,
    or when every changed path outside `backlog/` is prose. The id is the task file's name
    up to ` - `, as Backlog names it (`task-3` for `task-3 - Title.md`)."""
    if not (root / "backlog").is_dir() or not git_ok(root, "rev-parse", "--verify", "HEAD"):
        return
    outside = [p for p in paths if p and not p.startswith("backlog/")]
    if not outside or all(p.lower().endswith(PROSE_SUFFIXES) for p in outside):
        return
    code = message.split(" ", 1)[0].upper() if message else ""
    ids = {path.name.split(" - ", 1)[0].upper() for path in (root / "backlog" / "tasks").glob("task-*")}
    if code in ids:
        return
    raise StateError(
        "No Backlog task for this change. Start the message with a task code such as TASK-3 "
        '(any case): run `backlog task create "..."`, then `snapshot "TASK-3 ..."`. Tasks here: '
        + (", ".join(sorted(ids)) or "none")
    )


def cmd_snapshot(root: Path, message: str) -> str:
    violations = tracked_violations(root)
    if violations:
        raise StateError("Tracked host-only files: " + ", ".join(map(repr, violations)))
    issues = inspect_json(root)
    if issues:
        raise StateError("Literal secrets or invalid JSON: " + ", ".join(issues))
    # Before staging, so a refusal leaves the index as it was found.
    untracked = git(root, "ls-files", "-m", "-o", "--exclude-standard", "-z").split("\0")
    task_code_missing(root, message, untracked)
    git(root, "add", "-A", "--", ".")
    staged = git(root, "diff", "--cached", "--name-only", "-z").split("\0")
    leaked = [path for path in staged if path and is_forbidden(path)]
    if leaked:
        # Unstage only what this snapshot staged, so work staged before it stays.
        git(root, "reset", "-q", "--", *leaked, check=False)
        raise StateError("Refused to stage host-only files: " + ", ".join(map(repr, leaked)))
    # `--quiet` exits 1 when there *are* staged changes; it prints nothing either way.
    if git_ok(root, "diff", "--cached", "--quiet"):
        return "Nothing to commit."
    git(root, "commit", "-m", message or "chore: update agent state")
    return f"Committed: {message or 'chore: update agent state'}"


def cmd_push(root: Path) -> str:
    violations = tracked_violations(root)
    if violations:
        raise StateError("Tracked host-only files: " + ", ".join(map(repr, violations)))
    git(root, "push")
    return "Pushed."


def cmd_check(root: Path) -> str:
    """One line per finding, nothing when clean. Exit 1 when anything is behind or drifted."""
    lines: list[str] = []
    try:
        counts = behind(root)
        if counts and counts[0] > 0:
            lines.append(
                f"agent-state: this checkout is {counts[0]} commit(s) behind origin. "
                f"Run `agent-state pull` before relying on this configuration."
            )
        for path in drift(root):
            lines.append(f"agent-state: the pi copy at {path} is stale. Run `agent-state sync`.")
    except (StateError, OSError) as error:
        # `git()` raises StateError; the OSError is a file read. A hook never
        # blocks a session, so either is one finding line, after the findings
        # already collected.
        lines.append(f"agent-state: {error}")
    return "\n".join(lines)


def cmd_info(root: Path) -> str:
    lines = [f"state:  {root}", f"pi:     {pi_home()}"]
    lines.append(f"origin: {git(root, 'remote', 'get-url', 'origin', check=False).strip() or 'not set'}")
    return "\n".join(lines)

def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(prog="agent-state", description=__doc__.splitlines()[0])
    parser.add_argument("command", choices=["pull", "status", "snapshot", "push", "sync", "check", "info"])
    parser.add_argument("message", nargs="*", help="snapshot commit message")
    parser.add_argument("--json", action="store_true", help="machine-readable output")
    args = parser.parse_args(argv)

    if args.command == "check":
        try:
            root = require_root()
            _bind(root)
        except StateError:
            return 0  # A hook must never block a session over a missing checkout.
        text = cmd_check(root)
        if text:
            print(text, file=sys.stderr if args.json else sys.stdout)
        return 1 if text else 0

    try:
        root = require_root()
        _bind(root)
        if args.command == "pull":
            out = cmd_pull(root)
        elif args.command == "sync":
            out = cmd_sync(root)
        elif args.command == "status":
            out = cmd_status(root)
        elif args.command == "snapshot":
            out = cmd_snapshot(root, " ".join(args.message))
        elif args.command == "push":
            out = cmd_push(root)
        else:
            out = cmd_info(root)
    except (StateError, OSError) as error:
        print(f"agent-state: {error}", file=sys.stderr)
        return 1
    print(out)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
