#!/usr/bin/env python3
"""agent-state: one Git-backed configuration, rendered for pi and Mistral Vibe.

The repository is the source. Each machine keeps one *clone* and renders only
its selected homes. AGENT_STATE_HOSTS is unset for pi, or explicitly pi, vibe,
or pi,vibe; empty items, duplicates, and unknown names are refused.
AGENT_PI_HOME and AGENT_VIBE_HOME override ~/.pi/agent and ~/.vibe respectively;
setting the Vibe override alone does not select Vibe. config.json is not a
selector.

Commands:

    pull      fetch and fast-forward this clone, then render the selected homes
    status    print the Git summary and host-labelled drift; render or selector
              errors appear as cannot render while status keeps exit 0
    snapshot  stage, validate, and commit locally
    push      upload existing commits; never commits
    sync      build every selected plan, then apply them through one shared engine
    check     print host-labelled drift; invalid selection exits 1, while a
              missing checkout retains the hook's exit-0 exception
    info      print the clone, each selected pi/vibe home, and origin

The old hosts verb remains a usage error. All selected plans are validated
before any home write. Pi rendering remains available through
render_pi(root, home); Vibe derives its contract, HARNESS, TOML roles, and
minimal agent-state skill through deterministic exact overlays.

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
import tomllib
from collections.abc import Iterator, Mapping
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
    # Vibe's home: configuration, credentials, sessions, caches, and runtime
    # state stay host-local. is_forbidden uses root-anchored, case-insensitive
    # matching, including dot-suffixed backups; canonical JSON/TOML sources stay trackable.
    "config.toml",
    "hooks.toml",
    "trusted_folders.toml",
    ".trusted_folders.toml.lock",
    "vibehistory",
    "cache.toml",
    "logs/",
    "locks/",
    "shell-tool/",
    "worktrees/",
    "plugin-data/",
    "skills-registry-cache/",
    "connector_bootstrap_cache.json",
    ".connector_bootstrap_cache.json.lock",
    "whoami_cache.json",
    "model_catalog_cache.json",
    "managed_config_cache.json",
    "ui_startup_config.json",
    "utility_model_cache.json",
    "experiment_eval_cache.json",
    "experiment_held_eval_cache.json",
    "scheduled-loops.json",
    "goal.json",
)

# A tracked template of a host-only file: `.env.example` documents the keys
# without holding one.
TEMPLATE_SUFFIXES = (".example", ".sample", ".template")

# Canonical pi content used by pi rendering and as input to Vibe derivation.
PI = Path("pi")
# Vibe-owned derivation inputs (overlay.json and HARNESS.md), not a second
# canonical role/skill tree; derived roles and skills still come from PI.
VIBE = Path("vibe")
# _bind fills both roots from the checkout root, never the process working directory.
# A tracked name there is the tracked subset rendered into the home's own file:
# credentials are never tracked, but the command wiring is.
SETTINGS = "settings.json"
PI_ADDITIVE_SETTINGS = ("packages", "extensions")
SUBAGENTS = "subagents.json"
MCP_ADAPTER = "mcp-adapter.json"
LAUNCHER = "bin/pi"
PERMISSIONS = "pi-permissions.jsonc"


def _bind(root: Path) -> None:
    global PI, VIBE
    PI = root / "pi"
    VIBE = root / "vibe"


HOST_HOMES = {
    "pi": ("AGENT_PI_HOME", "~/.pi/agent"),
    "vibe": ("AGENT_VIBE_HOME", "~/.vibe"),
}
HOST_NAMES = tuple(HOST_HOMES)
VIBE_MAX_INSTRUCTION_CHARS = 65536
VIBE_SKILL = "agent-state"
ENVIRONMENT_KEYS = (
    "AGENT_STATE_DIR",
    "AGENT_STATE_HOSTS",
    "AGENT_STATE_TEST",
    "AGENT_PI_HOME",
    "AGENT_VIBE_HOME",
    "HOME",
)


def _environment_fingerprint(env: Mapping[str, str] | None = None) -> tuple:
    source = os.environ if env is None else env
    return tuple((key, source.get(key)) for key in ENVIRONMENT_KEYS)


def selected_hosts(env: Mapping[str, str] | None = None) -> tuple[str, ...]:
    """Return the explicitly selected hosts, with pi as the unset default.

    The selector is deliberately not read from config.json.  In particular, an
    AGENT_VIBE_HOME override is only a path override; it never opts in Vibe.
    """
    source = os.environ if env is None else env
    if not isinstance(source, Mapping):
        raise StateError("AGENT_STATE_HOSTS must be a string selector.")
    if "AGENT_STATE_HOSTS" not in source:
        return ("pi",)
    raw = source["AGENT_STATE_HOSTS"]
    if not isinstance(raw, str) or not raw.strip():
        raise StateError("AGENT_STATE_HOSTS must name pi, vibe, or pi,vibe; set-empty is invalid.")
    names: list[str] = []
    for item in raw.split(","):
        name = item.strip()
        if not name:
            raise StateError("AGENT_STATE_HOSTS contains an empty host item; use pi, vibe, or pi,vibe.")
        if name not in HOST_HOMES:
            raise StateError(f"Unknown host {name!r} in AGENT_STATE_HOSTS. Use: pi, vibe, or pi,vibe.")
        if name in names:
            raise StateError(f"Duplicate host {name!r} in AGENT_STATE_HOSTS; list each host once.")
        names.append(name)
    selected = tuple(names)
    if selected not in (("pi",), ("vibe",), ("pi", "vibe")):
        raise StateError("AGENT_STATE_HOSTS must be unset, pi, vibe, or pi,vibe in that order.")
    return selected


def _hosts_argument(hosts, env: Mapping[str, str] | None = None) -> tuple[str, ...]:
    if hosts is None:
        return selected_hosts(env)
    if isinstance(hosts, str):
        return selected_hosts({"AGENT_STATE_HOSTS": hosts})
    try:
        values = list(hosts)
    except TypeError as error:
        raise StateError("Hosts must be a selector string or an iterable of host names.") from error
    if not values:
        raise StateError("Hosts must contain only non-empty pi or vibe names.")
    names: list[str] = []
    for value in values:
        if not isinstance(value, str):
            raise StateError("Hosts must contain only non-empty pi or vibe names.")
        name = value.strip()
        if name not in HOST_HOMES:
            raise StateError("Each hosts item must independently be one pi or vibe name.")
        names.append(name)
    return selected_hosts({"AGENT_STATE_HOSTS": ",".join(names)})


def _resolve_home_value(value: str, source: Mapping[str, str]) -> Path:
    """Expand a bare ~ against the supplied environment, not a different process home."""
    if value == "~" or value.startswith("~/"):
        home = source.get("HOME")
        if isinstance(home, str) and home:
            base = Path(home).expanduser().resolve()
            return Path(str(base) + value[1:]).resolve()
    return Path(value).expanduser().resolve()


def home_for(host: str, env: Mapping[str, str] | None = None) -> Path:
    """Resolve one selected home without consulting any other host's variables."""
    if host not in HOST_HOMES:
        raise StateError(f"Unknown host {host!r}. Use: pi, vibe, or pi,vibe.")
    source = os.environ if env is None else env
    variable, default = HOST_HOMES[host]
    value = source.get(variable)
    if value is None or value == "":
        if source.get("AGENT_STATE_TEST"):
            raise StateError(f"{variable} must be set when AGENT_STATE_TEST=1")
        value = default
    if not isinstance(value, str):
        raise StateError(f"{variable} must be a path string.")
    return _resolve_home_value(value, source)


def _unselected_home_for(host: str, env: Mapping[str, str] | None = None) -> Path:
    """Resolve an unselected override or default without the selected-test guard."""
    if host not in HOST_HOMES:
        raise StateError(f"Unknown host {host!r}. Use: pi, vibe, or pi,vibe.")
    source = os.environ if env is None else env
    variable, default = HOST_HOMES[host]
    value = source.get(variable)
    if value is None or value == "":
        value = default
    if not isinstance(value, str):
        raise StateError(f"{variable} must be a path string.")
    return _resolve_home_value(value, source)


def host_home(host: str) -> Path:
    return home_for(host)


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


def _candidate_paths(root: Path) -> list[str]:
    """Tracked, modified, and new-untracked paths, without reading file contents."""
    commands = (
        ("ls-files", "-z"),
        ("ls-files", "-m", "-z"),
        ("ls-files", "-o", "--exclude-standard", "-z"),
    )
    paths: list[str] = []
    for command in commands:
        paths.extend(part for part in git(root, *command).split("\0") if part)
    return list(dict.fromkeys(paths))


def _refuse_candidate_host_only(paths: list[str]) -> None:
    # This pass intentionally precedes every parser and every file read.
    leaked = [path for path in paths if is_forbidden(path)]
    if leaked:
        raise StateError("Refused host-only files before reading: " + ", ".join(map(repr, leaked)))


def _toml_error_location(error: tomllib.TOMLDecodeError) -> str:
    line = getattr(error, "lineno", None)
    column = getattr(error, "colno", None)
    if line is not None and column is not None:
        return f" at line {line}, column {column}"
    return ""


def _canonical_inspection_parts(rel: str) -> tuple[str, tuple[str, ...]]:
    """Validate one caller-supplied Git-style relative candidate path."""
    if not isinstance(rel, str) or not rel or "\x00" in rel:
        raise StateError("JSON/TOML candidate paths must be non-empty strings without NUL.")
    # Git candidates use root-relative POSIX paths. Inspect backslashes as
    # separators for attacks, but do not accept a second, non-canonical spelling.
    normalized = rel.replace("\\", "/")
    if (
        normalized.startswith("/")
        or re.match(r"^[A-Za-z]:", normalized)
        or Path(normalized).is_absolute()
    ):
        raise StateError(f"Absolute JSON/TOML candidate path: {rel!r}")
    parts = normalized.split("/")
    if ".." in parts:
        raise StateError(f"Traversing JSON/TOML candidate path: {rel!r}")
    if rel != normalized or any(part in {"", ".", ".."} for part in parts):
        raise StateError(f"Non-canonical JSON/TOML candidate path: {rel!r}")
    return normalized, tuple(parts)


def inspect_json(root: Path, paths: list[str] | None = None) -> list[str]:
    """Scan every candidate JSON/TOML file before staging, including untracked files."""
    candidates = _candidate_paths(root) if paths is None else list(paths)
    if any(not isinstance(rel, str) for rel in candidates):
        raise StateError("Candidate paths must be strings.")
    _refuse_candidate_host_only(candidates)
    validated = [
        _canonical_inspection_parts(rel)
        for rel in candidates
        if rel.casefold().endswith((".json", ".toml"))
    ]
    issues: list[str] = []
    base = Path(root).resolve()
    for normalized, parts in validated:
        path = base.joinpath(*parts)
        current = base
        refused = False
        for part in parts:
            current = current / part
            if current.is_symlink():
                issues.append(f"{normalized}: refused symlinked JSON/TOML")
                refused = True
                break
        if refused:
            continue
        try:
            resolved = path.resolve(strict=False)
            resolved.relative_to(base)
        except ValueError:
            issues.append(f"{normalized}: refused JSON/TOML outside checkout")
            continue
        except OSError:
            issues.append(f"{normalized}: cannot be read")
            continue
        try:
            raw = resolved.read_bytes()
        except FileNotFoundError:
            continue
        except OSError:
            issues.append(f"{normalized}: cannot be read")
            continue
        try:
            text = raw.decode("utf-8")
        except UnicodeDecodeError:
            issues.append(f"{normalized}: invalid UTF-8")
            continue
        try:
            if normalized.casefold().endswith(".json"):
                data = json.loads(text)
            else:
                data = tomllib.loads(text)
        except json.JSONDecodeError as error:
            issues.append(f"{normalized}: invalid JSON ({error.msg} at line {error.lineno}, column {error.colno})")
            continue
        except tomllib.TOMLDecodeError as error:
            issues.append(f"{normalized}: invalid TOML{_toml_error_location(error)}")
            continue
        for issue in literal_secrets(data):
            issues.append(f"{normalized}:{issue}")
    return issues

inspect_serialized = inspect_json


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


class RenderContext:
    __slots__ = (
        "root",
        "hosts",
        "selected_homes",
        "configured_homes",
        "environment_source",
        "environment",
        "targets",
        "merge_bases",
        "_sealed",
    )

    def __init__(
        self,
        root: Path,
        hosts: tuple[str, ...],
        selected_homes: tuple[tuple[str, Path], ...],
        configured_homes: tuple[tuple[str, Path], ...],
        environment_source: Mapping[str, str],
        environment: tuple,
    ) -> None:
        object.__setattr__(self, "_sealed", False)
        self.root = root
        self.hosts = hosts
        self.selected_homes = selected_homes
        self.configured_homes = configured_homes
        self.environment_source = environment_source
        self.environment = environment
        self.targets: tuple | None = None
        self.merge_bases: tuple | None = None

    def shared(self) -> tuple:
        return (
            self.root,
            self.hosts,
            self.selected_homes,
            self.configured_homes,
            self.environment,
        )

    def __setattr__(self, name: str, value: object) -> None:
        if getattr(self, "_sealed", False):
            raise StateError("RenderContext is sealed; build a fresh plan instead of rebinding it.")
        object.__setattr__(self, name, value)

    def _seal(self) -> None:
        object.__setattr__(self, "_sealed", True)

    @property
    def sealed(self) -> bool:
        return self._sealed


class RenderPlan:
    __slots__ = ("files", "removes", "merges", "trees", "host", "home", "context")

    def __init__(
        self,
        files: list[FileAction],
        removes: list[RemoveAction],
        merges: list[MergeAction],
        trees: list[OwnedTree],
        host: str = "pi",
        home: Path | None = None,
        context: RenderContext | None = None,
    ) -> None:
        self.files = files
        self.removes = removes
        self.merges = merges
        self.trees = trees
        self.host = host
        self.home = home
        self.context = context


def _plan_target_manifest(plan: RenderPlan) -> tuple:
    entries: list[tuple[str, str]] = []
    for action in plan.files:
        entries.append(("file", str(action.target)))
    for action in plan.removes:
        entries.append(("remove", str(action.target)))
    for action in plan.merges:
        entries.append(("merge", str(action.target)))
    for tree in plan.trees:
        entries.append(("tree", str(tree.root)))
        for relative in sorted(tree.dirs):
            target = tree.root / relative if relative else tree.root
            entries.append(("directory", relative, str(target)))
        for relative in sorted(tree.files):
            entries.append(("tree-file", relative, str(tree.files[relative].target)))
    return tuple(entries)


def _seal_render_context(plan: RenderPlan) -> None:
    if plan.context is None:
        raise StateError("Rendered plans require a bound validation context.")
    plan.context.targets = _plan_target_manifest(plan)
    plan.context.merge_bases = tuple(
        (str(action.target), action.symlink, _json_fingerprint(action.current))
        for action in plan.merges
    )
    plan.context._seal()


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


def _json_kind(value: object) -> object:
    """Return the JSON category, keeping booleans distinct from numbers."""
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "boolean"
    if isinstance(value, (int, float)):
        return "number"
    if isinstance(value, str):
        return "string"
    if isinstance(value, list):
        return "array"
    if isinstance(value, dict):
        return "object"
    return type(value)


def _json_equal(left: object, right: object) -> bool:
    """Compare JSON fingerprints; numeric 1 and 1.0 remain equal."""
    return _json_fingerprint(left) == _json_fingerprint(right)


def _json_fingerprint(value: object) -> tuple:
    """Return an immutable comparison key with JSON-category semantics."""
    kind = _json_kind(value)
    if kind == "array":
        return kind, tuple(_json_fingerprint(item) for item in value)
    if kind == "object":
        return kind, tuple(sorted((key, _json_fingerprint(item)) for key, item in value.items()))
    return kind, value


def _merge_additive(
    target: Path, tracked: Path, merged: dict, key: str, value: object
) -> list:
    if key in merged and not isinstance(merged[key], list):
        raise StateError(f"{target} `{key}` is not a JSON array. Fix it before sync.")
    if not isinstance(value, list):
        raise StateError(f"{tracked} `{key}` is not a JSON array. Fix the tracked subset.")
    entries = list(merged.get(key, []))
    for entry in value:
        if not any(_json_equal(entry, existing) for existing in entries):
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
    home = home.resolve()
    if not target.is_absolute() or ".." in target.parts:
        raise StateError(f"{target} is not a normalized absolute target beneath the bound home {home}.")
    parent = target.parent
    while parent != home:
        if parent.is_symlink():
            raise StateError(f"{parent} is a symlink. Remove it before sync.")
        if parent.exists() and not parent.is_dir():
            raise StateError(f"{parent} is not a directory. Fix it before sync.")
        if home not in parent.parents:
            raise StateError(f"{target} is outside the pi home {home}.")
        parent = parent.parent
    try:
        target.parent.resolve().relative_to(home)
    except ValueError as error:
        raise StateError(f"{target} is outside the bound home {home}.") from error
    except (OSError, RuntimeError) as error:
        raise StateError(f"{target} cannot be confined beneath the bound home {home}: {error}.") from error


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


# -------------------------------------------------------------- Vibe derivation

CANONICAL_TOOL_NAMES = frozenset(
    {
        "read",
        "bash",
        "write",
        "edit",
        "replace",
        "replace_match",
        "insert",
        "grep",
        "find",
        "ls",
        "websearch",
        "webfetch",
        "todo",
        "codemode",
        "mcp__*",
        "skill",
    }
)
DEFAULT_VIBE_TOOL_MAP = {
    "read": ("read_file",),
    "bash": ("bash",),
    "write": ("write_file", "edit"),
    "edit": ("edit",),
    "replace": ("edit",),
    "replace_match": ("edit",),
    "insert": ("edit",),
    "grep": ("bash",),
    "find": ("bash",),
    "ls": ("bash",),
    "websearch": (),
    "webfetch": (),
    "todo": (),
    "codemode": (),
    "mcp__*": (),
    "skill": ("skill",),
}
VIBE_OUTPUT_TOOL_NAMES = frozenset({"read_file", "bash", "write_file", "edit", "skill"})
CARD_KEYS = frozenset({"description", "tools", "exclude_extensions", "thinking"})
PROFILE_KEYS = frozenset({"description", "agent_type", "enabled_tools", "instructions"})


class AgentCard:
    __slots__ = ("description", "tools", "instructions")

    def __init__(self, description: str, tools: list[str] | tuple[str, ...], instructions: str) -> None:
        if isinstance(tools, (str, bytes)) or not isinstance(tools, (list, tuple)):
            raise StateError("AgentCard.tools must be a list of tool names.")
        self.description = description
        self.tools = list(tools)
        self.instructions = instructions

    def __eq__(self, other: object) -> bool:
        return (
            isinstance(other, AgentCard)
            and self.description == other.description
            and self.tools == other.tools
            and self.instructions == other.instructions
        )

    def __repr__(self) -> str:
        return f"AgentCard(description={self.description!r}, tools={self.tools!r}, instructions={self.instructions!r})"

    def as_dict(self) -> dict[str, object]:
        return {
            "description": self.description,
            "tools": list(self.tools),
            "instructions": self.instructions,
        }


class Overlay:
    """Normalized exact fragments and the minimal derived-skill allowlist."""

    __slots__ = (
        "tool_map",
        "skill_allowlist",
        "contract_overlays",
        "harness_overlays",
        "role_overlays",
        "skill_overlays",
    )

    def __init__(self, data: Mapping[str, object] | None = None, **kwargs: object) -> None:
        if data is not None and kwargs:
            raise StateError("Overlay accepts either a mapping or keyword fields, not both.")
        source = kwargs if data is None and kwargs else data
        normalized = _normalize_overlay({} if source is None else source)
        self.tool_map = normalized["tool_map"]
        self.skill_allowlist = normalized["skill_allowlist"]
        self.contract_overlays = normalized["contract_overlays"]
        self.harness_overlays = normalized["harness_overlays"]
        self.role_overlays = normalized["role_overlays"]
        self.skill_overlays = normalized["skill_overlays"]


def _overlay_error(context: str, message: str) -> StateError:
    return StateError(f"{context}: {message}")


def _fragment(value: object, context: str) -> tuple[str, str]:
    if isinstance(value, Mapping):
        old_keys = [key for key in ("old", "before", "match", "find") if key in value]
        new_keys = [key for key in ("new", "after", "replacement", "replace") if key in value]
        if len(old_keys) != 1 or len(new_keys) != 1:
            raise _overlay_error(context, "each overlay needs exactly one old and one new fragment.")
        old = value[old_keys[0]]
        new = value[new_keys[0]]
        if not isinstance(old, str) or not isinstance(new, str):
            raise _overlay_error(context, "each overlay needs string old and new fragments.")
        allowed = {"old", "new", "before", "after", "match", "replacement", "find", "replace"}
        if any(key not in allowed for key in value):
            raise _overlay_error(context, "unknown overlay fragment field.")
    elif isinstance(value, tuple) and len(value) == 2:
        old, new = value
        if not isinstance(old, str) or not isinstance(new, str):
            raise _overlay_error(context, "each overlay needs string old and new fragments.")
    else:
        raise _overlay_error(context, "each overlay must be an old/new object.")
    if not old:
        raise _overlay_error(context, "an overlay old fragment must not be empty.")
    return old, new


def _fragments(value: object, context: str) -> tuple[tuple[str, str], ...]:
    if value is None:
        raise _overlay_error(context, "overlays must be a list, not null.")
    if isinstance(value, Mapping) and "overlays" in value:
        if set(value) != {"overlays"}:
            raise _overlay_error(context, "unknown fields beside overlays.")
        return _fragments(value["overlays"], context)
    if isinstance(value, Mapping):
        return (_fragment(value, context),)
    if isinstance(value, tuple) and len(value) == 2 and all(isinstance(item, str) for item in value):
        return (_fragment(value, context),)
    if not isinstance(value, (list, tuple)):
        raise _overlay_error(context, "overlays must be a list of old/new fragments.")
    return tuple(_fragment(item, f"{context}[{index}]") for index, item in enumerate(value))


def _tool_map(value: object, context: str) -> dict[str, tuple[str, ...]]:
    if not isinstance(value, Mapping):
        raise _overlay_error(context, "tool_map must be an object.")
    result: dict[str, tuple[str, ...]] = {}
    for name, mapped in value.items():
        if not isinstance(name, str) or name not in CANONICAL_TOOL_NAMES:
            raise _overlay_error(context, f"unknown canonical tool {name!r}.")
        if isinstance(mapped, str):
            values = (mapped,)
        elif isinstance(mapped, (list, tuple)):
            values = tuple(mapped)
        else:
            raise _overlay_error(context, f"tool mapping for {name!r} must be a string or array.")
        if any(not isinstance(tool, str) or not tool for tool in values):
            raise _overlay_error(context, f"tool mapping for {name!r} contains an invalid name.")
        if len(set(values)) != len(values):
            raise _overlay_error(context, f"tool mapping for {name!r} contains duplicates.")
        result[name] = values
    return result


def _role_overlay(value: object, context: str) -> dict[str, object]:
    if isinstance(value, list):
        return {"instruction_overlays": _fragments(value, context)}
    if not isinstance(value, Mapping):
        raise _overlay_error(context, "a role overlay must be an object or fragment list.")
    data = dict(value)
    result: dict[str, object] = {}
    missing = object()
    tool_value = missing
    for key in ("tool_map", "tool_mapping", "tools"):
        if key in data:
            if tool_value is not missing:
                raise _overlay_error(context, "duplicate role tool mapping.")
            tool_value = data.pop(key)
    if tool_value is not missing:
        result["tool_map"] = _tool_map(tool_value, context + ".tool_map")
    instruction_value = missing
    for key in ("instruction_overlays", "instructions", "body", "overlays", "replacements", "fragments"):
        if key in data:
            if instruction_value is not missing:
                raise _overlay_error(context, "duplicate role instruction overlays.")
            instruction_value = data.pop(key)
    if instruction_value is not missing:
        result["instruction_overlays"] = _fragments(instruction_value, context + ".instructions")
    description_value = missing
    for key in ("description_overlays", "description"):
        if key in data:
            if description_value is not missing:
                raise _overlay_error(context, "duplicate role description overlays.")
            description_value = data.pop(key)
    if description_value is not missing:
        result["description_overlays"] = _fragments(description_value, context + ".description")
    if data:
        if any(not isinstance(key, str) for key in data):
            raise _overlay_error(context, "unknown role overlay field names must be strings.")
        raise _overlay_error(context, "unknown role overlay field(s): " + ", ".join(sorted(data)))
    return result


def _overlay_target_parts(value: object, context: str) -> tuple[str, tuple[str, ...]]:
    if not isinstance(value, str) or not value:
        raise StateError(f"{context}: target names must be non-empty strings.")
    normalized = value.replace("\\", "/")
    if (
        normalized.startswith("/")
        or re.match(r"^[A-Za-z]:", normalized)
        or Path(normalized).is_absolute()
    ):
        raise StateError(f"{context}: absolute overlay targets are refused.")
    parts = tuple(normalized.split("/"))
    if any(part in {"", ".", ".."} for part in parts):
        raise StateError(f"{context}: non-canonical overlay target.")
    return normalized, parts


def _role_identity(value: object, context: str, *, generic: bool = False, _stable: bool = True) -> str:
    _normalized, parts = _overlay_target_parts(value, context)
    if not generic and len(parts) == 1:
        basename = parts[0][:-3] if parts[0].endswith(".md") else parts[0]
    else:
        candidates = list(parts)
        if candidates and candidates[0] == "pi":
            candidates = candidates[1:]
        if (
            len(candidates) != 2
            or candidates[0] != "agents"
            or not candidates[1].endswith(".md")
        ):
            raise StateError(f"{context}: invalid role target.")
        basename = candidates[1][:-3]
    if basename in {"", ".", ".."}:
        raise StateError(f"{context}: invalid role basename.")
    if _stable and _role_identity(basename, context, _stable=False) != basename:
        raise StateError(f"{context}: role identity changes when normalized again.")
    return basename


def _skill_identity_detail(
    value: object, context: str, *, generic: bool = False, _stable: bool = True
) -> tuple[str, tuple[str, ...], tuple[str, ...]]:
    _normalized, parts = _overlay_target_parts(value, context)
    candidates = list(parts)
    stripped: list[str] = []
    if generic:
        if len(candidates) >= 2 and candidates[0] == "pi" and candidates[1] == "skills":
            candidates = candidates[2:]
            stripped.extend(("pi", "skills"))
        elif len(candidates) >= 2 and candidates[0] == "skills":
            candidates = candidates[1:]
            stripped.append("skills")
        if not stripped:
            raise StateError(f"{context}: invalid generic skill target.")
    else:
        # Collection/helper compatibility strips pi/ and skills/ independently.
        if len(candidates) >= 2 and candidates[0] == "pi":
            candidates = candidates[1:]
            stripped.append("pi")
            if len(candidates) == 1 and candidates[0] == "skills":
                raise StateError(f"{context}: empty skill target.")
        if len(candidates) >= 2 and candidates[0] == "skills":
            candidates = candidates[1:]
            stripped.append("skills")
    if not candidates:
        raise StateError(f"{context}: empty skill target.")
    if candidates[-1] in stripped:
        raise StateError(f"{context}: repeated terminal skill prefix.")
    identity = "/".join(candidates)
    if _stable and _skill_identity_detail(identity, context, _stable=False)[0] != identity:
        raise StateError(f"{context}: skill identity changes when normalized again.")
    reserved = tuple(part for part in parts if part in {"pi", "skills"})
    return identity, tuple(stripped), reserved


def _skill_identity(value: object, context: str, *, generic: bool = False, _stable: bool = True) -> str:
    return _skill_identity_detail(value, context, generic=generic, _stable=_stable)[0]


def _role_overlays(value: object, context: str, *, normalized: bool = False) -> dict[str, dict[str, object]]:
    if not isinstance(value, Mapping):
        raise _overlay_error(context, "role_overlays must be an object keyed by role name.")
    result: dict[str, dict[str, object]] = {}
    for name, role in value.items():
        if normalized:
            if not isinstance(name, str) or not name:
                raise _overlay_error(context, "role names must be non-empty strings.")
            identity = name
        else:
            identity = _role_identity(name, context)
        if identity in result:
            raise _overlay_error(context, f"duplicate role overlay for {identity!r}.")
        result[identity] = _role_overlay(role, f"{context}.{identity}")
    return result


def _skill_items(value: object, context: str, *, normalized: bool = False):
    if not isinstance(value, Mapping):
        raise _overlay_error(context, "skill_overlays must be an object keyed by skill or file.")
    if normalized:
        for name, fragments in value.items():
            if not isinstance(name, str) or not name:
                raise _overlay_error(context, "skill overlay names must be non-empty strings.")
            if _skill_identity(name, context) != name:
                raise StateError(f"{context}: skill identity changes when normalized again.")
            yield name, fragments, f"{context}.{name}"
        return
    for name, fragments in value.items():
        # Validate the outer name even when a mapping group has no children.
        outer, _outer_stripped, outer_reserved = _skill_identity_detail(name, context)
        if isinstance(fragments, Mapping) and not any(
            key in fragments for key in ("old", "before", "match", "find", "overlays")
        ):
            for child, child_fragments in fragments.items():
                child_identity, _child_stripped, child_reserved = _skill_identity_detail(child, context)
                if child_identity == outer or child_identity.startswith(f"{outer}/"):
                    identity = child_identity
                else:
                    identity = f"{outer}/{child_identity}"
                terminal = identity.rsplit("/", 1)[-1]
                if terminal in outer_reserved and terminal in child_reserved:
                    raise StateError(f"{context}: repeated skill prefix in grouped target.")
                if _skill_identity_detail(identity, context, _stable=False)[0] != identity:
                    raise StateError(f"{context}: skill identity changes when normalized again.")
                yield identity, child_fragments, f"{context}.{name}.{child}"
            continue
        yield outer, fragments, f"{context}.{name}"


def _skill_overlays(value: object, context: str, *, normalized: bool = False) -> dict[str, tuple[tuple[str, str], ...]]:
    result: dict[str, tuple[tuple[str, str], ...]] = {}
    for identity, fragments, item_context in _skill_items(value, context, normalized=normalized):
        if identity in result:
            raise _overlay_error(context, f"duplicate skill overlay for {identity!r}.")
        result[identity] = _fragments(fragments, item_context)
    return result


def _normalize_overlay(data: Mapping[str, object]) -> dict[str, object]:
    if not isinstance(data, Mapping):
        raise StateError("Vibe overlay must be a JSON object.")
    remaining = dict(data)
    if any(not isinstance(key, str) for key in remaining):
        raise StateError("Vibe overlay field names must be strings.")
    missing = object()
    provided: set[str] = set()

    def take(names: tuple[str, ...], label: str, default: object = missing) -> object:
        present = [name for name in names if name in remaining]
        if len(present) > 1:
            raise StateError("Vibe overlay has duplicate aliases: " + ", ".join(present))
        if present:
            provided.add(label)
            return remaining.pop(present[0])
        return default

    tool_value = take(("tool_map", "tool_mapping", "tools"), "tool_map", {})
    allow_value = take(("skill_allowlist", "allowed_skills"), "skill_allowlist")
    skills_value = take(("skills",), "skills")
    if allow_value is missing and isinstance(skills_value, list):
        allow_value = skills_value
        skills_value = missing
        provided.discard("skills")
        provided.add("skill_allowlist")
    elif isinstance(skills_value, list):
        raise StateError("Duplicate overlay alias for the skill allowlist.")
    if allow_value is missing:
        allow_value = [VIBE_SKILL]
    if not isinstance(allow_value, (list, tuple)) or not allow_value:
        raise StateError("Vibe skill_allowlist must be a non-empty array.")
    allowlist = tuple(allow_value)
    if any(not isinstance(name, str) or not name for name in allowlist):
        raise StateError("Vibe skill_allowlist contains an invalid skill name.")
    if len(set(allowlist)) != len(allowlist):
        raise StateError("Vibe skill_allowlist contains duplicates.")
    if set(allowlist) != {VIBE_SKILL}:
        raise StateError(f"The minimal Vibe surface allows only the {VIBE_SKILL!r} skill.")
    if skills_value is not missing and not isinstance(skills_value, Mapping):
        raise StateError("Vibe skills must be an allowlist array or an overlay object.")

    contract_value = take(("contract_overlays", "contract"), "contract", [])
    harness_value = take(("harness_overlays", "harness"), "harness", [])
    roles_value = take(("role_overlays", "roles", "agents"), "roles", {})
    skill_value = take(("skill_overlays", "skill"), "skill_overlays", {})
    overlays_value = take(("overlays", "replacements", "fragments", "files"), "generic")

    targets: dict[str, dict[str, object]] = {"contract": {}, "harness": {}, "role": {}, "skill": {}}
    sources: dict[str, str] = {}
    collections: dict[str, str] = {}

    def add_target(kind: str, name: str, value: object, source: str) -> None:
        if kind == "role" and _role_identity(name, "canonical role identity") != name:
            raise StateError(f"{source}: role identity changes when normalized again.")
        if kind == "skill" and _skill_identity(name, "canonical skill identity") != name:
            raise StateError(f"{source}: skill identity changes when normalized again.")
        key = name if kind in {"role", "skill"} else kind
        registry_key = f"{kind}:{key}"
        if registry_key in sources:
            raise StateError(
                f"Duplicate overlay target {key!r} for {kind}: {sources[registry_key]} and {source}."
            )
        sources[registry_key] = source
        targets[kind][key] = value

    def add_role_collection(value: object, source: str) -> None:
        if "role" in collections:
            raise StateError(f"Duplicate overlay alias for role collection: {collections['role']} and {source}.")
        collections["role"] = source
        if not isinstance(value, Mapping):
            raise StateError(f"{source}: role overlays must be an object keyed by role name.")
        for name, role in value.items():
            identity = _role_identity(name, source)
            add_target("role", identity, role, f"{source}.{name}")

    def add_skill_collection(value: object, source: str) -> None:
        if "skill" in collections:
            raise StateError(f"Duplicate overlay alias for skill collection: {collections['skill']} and {source}.")
        collections["skill"] = source
        for identity, fragments, item_context in _skill_items(value, source):
            add_target("skill", identity, fragments, item_context)

    def normalized_target(name: object) -> str:
        normalized, _parts = _overlay_target_parts(name, "generic target")
        return normalized[3:] if normalized.startswith("pi/") else normalized

    def generic_identity(name: object, *, collection: bool) -> tuple[str, str]:
        full_normalized, _parts = _overlay_target_parts(name, "generic target")
        normalized = normalized_target(name)
        if normalized in {"roles", "agents", "role_overlays"}:
            if not collection:
                raise StateError("A generic list target must name one derived file, not a collection alias.")
            return "role_collection", normalized
        if normalized in {"skills", "skill", "skill_overlays"}:
            if not collection:
                raise StateError("A generic list target must name one derived file, not a collection alias.")
            return "skill_collection", normalized
        if normalized in {"contract", "AGENTS.md"}:
            return "contract", "contract"
        if normalized in {"harness", "HARNESS.md", "vibe/HARNESS.md"}:
            return "harness", "harness"
        try:
            identity = _role_identity(full_normalized, "generic role target", generic=True)
        except StateError:
            pass
        else:
            return "role", identity
        try:
            identity = _skill_identity(full_normalized, "generic skill target", generic=True)
        except StateError:
            raise StateError("Unknown Vibe overlay target.") from None
        return "skill", identity

    def add_generic(name: object, value: object, source: str) -> None:
        kind, identity = generic_identity(name, collection=True)
        if kind == "role_collection":
            add_role_collection(value, source)
            return
        if kind == "skill_collection":
            add_skill_collection(value, source)
            return
        add_target(kind, identity, value, source)

    if "contract" in provided:
        add_target("contract", "contract", contract_value, "top-level contract")
    if "harness" in provided:
        add_target("harness", "harness", harness_value, "top-level harness")
    if "roles" in provided:
        add_role_collection(roles_value, "top-level roles")
    if "skill_overlays" in provided:
        add_skill_collection(skill_value, "top-level skill_overlays")
    if "skills" in provided:
        add_skill_collection(skills_value, "top-level skills")

    if "generic" in provided:
        if isinstance(overlays_value, list):
            grouped: dict[tuple[str, str, str, str], list[object]] = {}
            list_aliases: dict[str, tuple[str, str]] = {}
            for item in overlays_value:
                if not isinstance(item, Mapping):
                    raise StateError("Vibe overlay lists must contain target/old/new objects.")
                target_keys = [key for key in ("path", "file", "target") if key in item]
                if len(target_keys) != 1:
                    raise StateError("Duplicate or missing overlay target alias in a generic list item.")
                target_key = target_keys[0]
                raw_target = item[target_key]
                if not isinstance(raw_target, str) or not raw_target:
                    raise StateError("Vibe overlay list items need a non-empty path, file, or target.")
                kind, identity = generic_identity(raw_target, collection=False)
                registry_key = f"{kind}:{identity}"
                raw_alias = (target_key, raw_target)
                if registry_key in list_aliases and list_aliases[registry_key] != raw_alias:
                    raise StateError(f"Duplicate overlay target alias {identity!r} in one generic list.")
                list_aliases[registry_key] = raw_alias
                fragment = {key: value for key, value in item.items() if key not in {"path", "file", "target"}}
                grouped.setdefault((kind, identity, target_key, raw_target), []).append(fragment)
            for (kind, identity, _field, raw_target), fragments in grouped.items():
                add_target(kind, identity, fragments, f"generic list {normalized_target(raw_target)}")
        elif isinstance(overlays_value, Mapping):
            for name, value in overlays_value.items():
                _overlay_target_parts(name, "generic target")
                add_generic(name, value, f"generic {name}")
        else:
            raise StateError("Vibe overlays must be an object keyed by derived source or a list of targeted fragments.")

    if remaining:
        raise StateError("Unknown Vibe overlay field(s): " + ", ".join(sorted(remaining)))
    return {
        "tool_map": _tool_map(tool_value, "Vibe overlay.tool_map"),
        "skill_allowlist": allowlist,
        "contract_overlays": _fragments(targets["contract"].get("contract", []), "Vibe overlay.contract"),
        "harness_overlays": _fragments(targets["harness"].get("harness", []), "Vibe overlay.harness"),
        # Registration has already canonicalized and flattened these targets.
        "role_overlays": _role_overlays(targets["role"], "Vibe overlay.roles", normalized=True),
        "skill_overlays": _skill_overlays(targets["skill"], "Vibe overlay.skills", normalized=True),
    }


def _coerce_overlay(value: Overlay | Mapping[str, object] | None) -> Overlay:
    if value is None:
        return Overlay({})
    if isinstance(value, Overlay):
        return value
    if not isinstance(value, Mapping):
        raise StateError("Vibe overlay must be an object.")
    role_fields = {"instruction_overlays", "description_overlays", "instructions", "body", "overlays"}
    full_fields = {"role_overlays", "roles", "agents", "contract_overlays", "contract", "skill_allowlist", "skill_overlays"}
    if role_fields.intersection(value) and not full_fields.intersection(value):
        return Overlay({"role_overlays": {"*": value}})
    return Overlay(value)


def apply_exact_overlays(text: str, overlays) -> str:
    """Apply simultaneous, unique, non-overlapping replacements to original text."""
    if not isinstance(text, str):
        raise StateError("Overlay input must be text.")
    fragments = _fragments(overlays, "overlay")
    matches: list[tuple[int, int, str]] = []
    for index, (old, new) in enumerate(fragments):
        starts: list[int] = []
        start = text.find(old)
        while start >= 0:
            starts.append(start)
            start = text.find(old, start + 1)
        if len(starts) != 1:
            raise StateError(
                f"Overlay fragment {index} must match exactly once in the original text; found {len(starts)}."
            )
        matches.append((starts[0], starts[0] + len(old), new))
    matches.sort(key=lambda item: (item[0], item[1]))
    previous_end = -1
    for start, end, _new in matches:
        if start < previous_end:
            raise StateError("Overlay old fragments overlap in the original text.")
        previous_end = end
    output: list[str] = []
    cursor = 0
    for start, end, new in matches:
        output.extend((text[cursor:start], new))
        cursor = end
    output.append(text[cursor:])
    return "".join(output)


apply_overlays = apply_exact_overlays


def _clone_source(path: Path, root: Path) -> Path:
    root = root.resolve()
    raw = str(path)
    source = Path(path)
    normalized_raw = raw.replace(os.altsep, os.sep) if os.altsep else raw
    anchor = source.anchor
    normalized_anchor = anchor.replace(os.altsep, os.sep) if os.altsep and anchor else anchor
    if normalized_anchor and normalized_raw.startswith(normalized_anchor):
        normalized_raw = normalized_raw[len(normalized_anchor) :]
    components = normalized_raw.split(os.sep) if normalized_raw else []
    if not raw or any(part in {"", ".", ".."} for part in components) or ".." in source.parts:
        raise StateError(f"{source} is not a canonical clone-relative path. Fix the tracked source.")
    candidate = source if source.is_absolute() else root / source
    try:
        relative = candidate.relative_to(root)
    except ValueError as error:
        try:
            candidate.resolve(strict=False).relative_to(root)
        except ValueError:
            raise StateError(f"{candidate} is outside the clone {root}.") from error
        raise StateError(f"{candidate} is outside the clone {root}.") from error
    current = root
    for part in relative.parts:
        current = current / part
        if current.is_symlink():
            raise StateError(f"{current} is a symlink. Fix the tracked source.")
        if current != candidate and current.exists() and not current.is_dir():
            raise StateError(f"{current} is not a directory. Fix the tracked source.")
    try:
        candidate.resolve(strict=False).relative_to(root)
    except ValueError as error:
        raise StateError(f"{candidate} is outside the clone {root}.") from error
    return candidate


def _read_clone_text(path: Path, root: Path, *, required: bool = True) -> str | None:
    candidate = _clone_source(path, root)
    if not candidate.exists():
        if required:
            raise StateError(f"{candidate} is missing. Restore the tracked source.")
        return None
    if not candidate.is_file():
        raise StateError(f"{candidate} is not a file. Fix the tracked source.")
    try:
        return candidate.read_text()
    except (OSError, UnicodeDecodeError) as error:
        raise StateError(f"{candidate} cannot be read ({error}). Fix the tracked source.") from error


def _expand_derived(text: str, origin: Path, root: Path) -> str:
    if not INCLUDE_TOKEN.search(text):
        return text
    return _expand_includes(text, origin, root, (origin.resolve(),), _tracked_files(root))


def _derive_text(text: str, origin: Path, root: Path, fragments) -> str:
    expanded = _expand_derived(text, origin, root)
    return rewrite_paths(apply_exact_overlays(expanded, fragments), root)


def _plain_scalar(value: str, key: str, origin: Path) -> str:
    if not value or value != value.strip():
        raise StateError(f"{origin} has an empty or malformed {key} scalar.")
    if value[0] in "!&*{}[],#|>@`%\"'" or value.startswith(("- ", "? ", ": ")):
        raise StateError(f"{origin} uses an unsupported YAML construct in {key}.")
    if any(char in value for char in "[]{}"):
        raise StateError(f"{origin} uses a flow collection in {key}; plain scalars only.")
    if "#" in value or ": " in value:
        raise StateError(f"{origin} uses a comment or mapping construct in {key}.")
    if re.search(r"(?:^|\s)[&*!]", value):
        raise StateError(f"{origin} uses an anchor or tag in {key}.")
    if value.casefold() in {"true", "false", "null", "~"} or re.fullmatch(r"[-+]?\d+(?:\.\d+)?", value):
        raise StateError(f"{origin} has a wrong-type {key} scalar; expected text.")
    return value


def read_card_frontmatter(text: str, origin: Path | str = "<card>") -> tuple[dict[str, str], str]:
    """Read only the folded-YAML subset used by canonical pi role cards."""
    origin_path = Path(origin) if not isinstance(origin, Path) else origin
    if not isinstance(text, str):
        raise StateError(f"{origin_path} is not text.")
    lines = text.split("\n")
    if not lines or lines[0] != "---":
        raise StateError(f"{origin_path} must start with an opening --- line.")
    closing = None
    for index in range(1, len(lines)):
        if lines[index] == "---":
            closing = index
            break
        if any(char in lines[index] for char in "\r\u2028\u2029\u0085\v\f\x1c\x1d\x1e") or "\t" in lines[index]:
            raise StateError(f"{origin_path} frontmatter allows only LF lines and no tabs.")
    if closing is None:
        raise StateError(f"{origin_path} has no closing --- line.")
    front_region = "\n".join(lines[: closing + 1])
    if any(char in front_region for char in "\r\u2028\u2029\u0085\v\f\x1c\x1d\x1e") or any(
        "\t" in line for line in lines[1:closing]
    ):
        raise StateError(f"{origin_path} frontmatter allows only LF lines and no tabs.")
    front_lines = lines[1:closing]
    body = "\n".join(lines[closing + 1 :])
    if not body.strip():
        raise StateError(f"{origin_path} has an empty role body.")
    keys: dict[str, str] = {}
    index = 0
    while index < len(front_lines):
        line = front_lines[index]
        if not line or line[0] in " \t":
            raise StateError(f"{origin_path} has malformed frontmatter indentation.")
        match = re.fullmatch(r"([A-Za-z_][A-Za-z0-9_.-]*):(.*)", line)
        if match is None:
            raise StateError(f"{origin_path} has a malformed frontmatter line.")
        key, rest = match.groups()
        if key not in CARD_KEYS:
            raise StateError(f"{origin_path} has unknown frontmatter key {key!r}.")
        if key in keys:
            raise StateError(f"{origin_path} has duplicate frontmatter key {key!r}.")
        if key == "description":
            if rest.strip() != ">-":
                raise StateError(f"{origin_path} description must use the >- folded form.")
            index += 1
            folded: list[str] = []
            fold_indent: int | None = None
            while index < len(front_lines) and front_lines[index].startswith(" "):
                line = front_lines[index]
                indent = len(line) - len(line.lstrip(" "))
                if fold_indent is None:
                    fold_indent = indent
                elif indent != fold_indent:
                    raise StateError(f"{origin_path} has inconsistent folded-description indentation.")
                part = line.strip()
                if not part:
                    raise StateError(f"{origin_path} has a blank folded-description line.")
                if part[0] in "!&*{}[],#|>@`%\"'" or any(char in part for char in "[]{}"):
                    raise StateError(f"{origin_path} uses an unsupported YAML construct in description.")
                if re.search(r"(?:^|\s)[&*!]", part):
                    raise StateError(f"{origin_path} uses an anchor or tag in description.")
                folded.append(part)
                index += 1
            if not folded:
                raise StateError(f"{origin_path} has an empty folded description.")
            keys[key] = " ".join(folded)
            continue
        value = rest.strip()
        keys[key] = _plain_scalar(value, key, origin_path)
        index += 1
    if "description" not in keys or not keys["description"].strip():
        raise StateError(f"{origin_path} requires a non-empty description.")
    if "tools" not in keys:
        raise StateError(f"{origin_path} requires a tools scalar.")
    names = keys["tools"].split(",")
    if any(not name.strip() for name in names):
        raise StateError(f"{origin_path} has an empty tools item.")
    tools = [name.strip() for name in names]
    if any(name not in CANONICAL_TOOL_NAMES for name in tools):
        raise StateError(f"{origin_path} declares an unknown tool; known pi card tools only.")
    if len(set(tools)) != len(tools):
        raise StateError(f"{origin_path} declares duplicate tools.")
    if "exclude_extensions" in keys:
        extensions = keys["exclude_extensions"].split(",")
        if any(not item.strip() for item in extensions):
            raise StateError(f"{origin_path} has an empty exclude_extensions item.")
        for item in extensions:
            _plain_scalar(item.strip(), "exclude_extensions", origin_path)
    if "thinking" in keys:
        _plain_scalar(keys["thinking"], "thinking", origin_path)
    return keys, body


_frontmatter = read_card_frontmatter


def _validate_role_overlay_targets(overlay: Overlay, names: set[str]) -> None:
    unknown = sorted(set(overlay.role_overlays) - {"*"} - names)
    if unknown:
        raise StateError("Unknown Vibe role overlay target(s): " + ", ".join(unknown))
    wildcard = overlay.role_overlays.get("*", {})
    fragments = (
        wildcard.get("instruction_overlays", ())
        + wildcard.get("description_overlays", ())
    )
    if fragments and not names:
        raise StateError("Unknown Vibe role overlay target '*': zero applicable targets.")


def _role_parts(overlay: Overlay, name: str) -> tuple[dict[str, tuple[str, ...]], tuple[tuple[str, str], ...], tuple[tuple[str, str], ...]]:
    maps: dict[str, tuple[str, ...]] = {}
    instructions: list[tuple[str, str]] = []
    descriptions: list[tuple[str, str]] = []
    for key in ("*", name):
        if key == name and key == "*":
            continue
        role = overlay.role_overlays.get(key, {})
        maps.update(role.get("tool_map", {}))
        instructions.extend(role.get("instruction_overlays", ()))
        descriptions.extend(role.get("description_overlays", ()))
    return maps, tuple(instructions), tuple(descriptions)


def compile_role(root: Path, canonical_card: Path | str, overlay: Overlay | Mapping[str, object] | None = None) -> AgentCard:
    """Compile one canonical pi card into the host-neutral Vibe domain object."""
    root = root.resolve()
    if isinstance(canonical_card, Path):
        path = _clone_source(canonical_card, root)
        raw = _read_clone_text(path, root)
        assert raw is not None
        name = path.stem
    elif isinstance(canonical_card, str) and ("\n" in canonical_card or canonical_card.startswith("---")):
        path = root / "pi" / "agents" / "inline.md"
        raw = canonical_card
        name = "inline"
    elif isinstance(canonical_card, str):
        path = _clone_source(Path(canonical_card), root)
        raw = _read_clone_text(path, root)
        assert raw is not None
        name = path.stem
    else:
        raise StateError("canonical_card must be a path or card text.")
    if name.casefold() == "main":
        raise StateError(f"{path} would render as Vibe's reserved agent name 'main'.")
    keys, body = read_card_frontmatter(raw, path)
    normalized = _coerce_overlay(overlay)
    role_maps, instruction_overlays, description_overlays = _role_parts(normalized, name)
    description = _derive_text(keys["description"], path, root, description_overlays)
    instructions = _derive_text(body, path, root, instruction_overlays)
    if not description.strip() or not instructions.strip():
        raise StateError(f"{path} has an empty description or instructions after overlays.")
    tool_map = dict(DEFAULT_VIBE_TOOL_MAP)
    tool_map.update(normalized.tool_map)
    tool_map.update(role_maps)
    declared = [item.strip() for item in keys["tools"].split(",")]
    tools: list[str] = []
    for declared_name in declared:
        if declared_name not in tool_map:
            raise StateError(f"{path} has no Vibe mapping for tool {declared_name!r}.")
        for mapped in tool_map[declared_name]:
            if mapped not in VIBE_OUTPUT_TOOL_NAMES:
                raise StateError(f"{path} maps {declared_name!r} to unavailable Vibe tool {mapped!r}.")
            if mapped not in tools:
                tools.append(mapped)
    if not tools:
        raise StateError(f"{path} maps no declared tool; an empty Vibe allowlist would grant every tool.")
    if "skill" not in tools:
        tools.append("skill")
    return AgentCard(description, tools, instructions)


def toml_basic_string(value: str) -> str:
    """Encode one deterministic ASCII TOML basic string without losing text."""
    if not isinstance(value, str):
        raise StateError("TOML basic-string input must be text.")
    output: list[str] = ['"']
    for char in value:
        code = ord(char)
        if char == '"':
            output.append('\\"')
        elif char == "\\":
            output.append("\\\\")
        elif char == "\n":
            output.append("\\n")
        elif char == "\r":
            output.append("\\r")
        elif char == "\t":
            output.append("\\t")
        elif code < 0x20 or code == 0x7F:
            output.append(f"\\u{code:04X}")
        elif 0xD800 <= code <= 0xDFFF:
            raise StateError("TOML basic strings cannot contain surrogate code points.")
        elif code > 0x7F:
            output.append(f"\\u{code:04X}" if code <= 0xFFFF else f"\\U{code:08X}")
        else:
            output.append(char)
    output.append('"')
    return "".join(output)


_toml_string = toml_basic_string


def _profile_parts(card: AgentCard | Mapping[str, object]) -> tuple[str, list[str], str]:
    if isinstance(card, AgentCard):
        description, tools, instructions = card.description, card.tools, card.instructions
    elif isinstance(card, Mapping):
        allowed = {"description", "tools", "enabled_tools", "instructions"}
        if any(key not in allowed for key in card):
            raise StateError("Vibe profile domain has unknown fields.")
        description = card.get("description")
        tools = card.get("tools", card.get("enabled_tools"))
        instructions = card.get("instructions")
    else:
        raise StateError("Vibe profile must be an AgentCard or domain mapping.")
    if not isinstance(description, str) or not description.strip():
        raise StateError("Vibe profile description must be a non-empty string.")
    if isinstance(tools, (str, bytes)) or not isinstance(tools, (list, tuple)) or not tools:
        raise StateError("Vibe profile enabled_tools must be a non-empty array.")
    if any(not isinstance(tool, str) or not tool for tool in tools):
        raise StateError("Vibe profile enabled_tools contains an invalid name.")
    if len(set(tools)) != len(tools):
        raise StateError("Vibe profile enabled_tools contains duplicates.")
    if not isinstance(instructions, str) or not instructions.strip():
        raise StateError("Vibe profile instructions must be a non-empty string.")
    if len(instructions) > VIBE_MAX_INSTRUCTION_CHARS:
        raise StateError(
            f"Vibe instructions contain {len(instructions)} characters; the limit is {VIBE_MAX_INSTRUCTION_CHARS}."
        )
    return description, list(tools), instructions


def parse_vibe_profile(text: str | bytes, origin: Path | str = "<profile>") -> AgentCard:
    """Parse and shape-check the fixed Vibe profile schema with stdlib TOML."""
    if isinstance(text, bytes):
        try:
            text = text.decode("utf-8")
        except UnicodeDecodeError as error:
            raise StateError(f"{origin} is not UTF-8 TOML.") from error
    if not isinstance(text, str):
        raise StateError(f"{origin} is not TOML text.")
    try:
        data = tomllib.loads(text)
    except tomllib.TOMLDecodeError as error:
        raise StateError(f"{origin} is not valid TOML.") from error
    if not isinstance(data, dict) or set(data) != PROFILE_KEYS:
        raise StateError(f"{origin} must contain exactly description, agent_type, enabled_tools, and instructions.")
    if data["agent_type"] != "subagent" or not isinstance(data["agent_type"], str):
        raise StateError(f"{origin} agent_type must be 'subagent'.")
    card = AgentCard(data["description"], data["enabled_tools"], data["instructions"])
    return AgentCard(*_profile_parts(card))


decode_vibe_profile = parse_vibe_profile


def encode_vibe_profile(card: AgentCard | Mapping[str, object]) -> str:
    """Encode, reparse, and exactly compare one fixed-schema Vibe profile."""
    description, tools, instructions = _profile_parts(card)
    lines = [
        f"description = {toml_basic_string(description)}",
        'agent_type = "subagent"',
        "enabled_tools = [" + ", ".join(toml_basic_string(tool) for tool in tools) + "]",
        f"instructions = {toml_basic_string(instructions)}",
        "",
    ]
    encoded = "\n".join(lines)
    parsed = parse_vibe_profile(encoded)
    if parsed.description != description or parsed.tools != tools or parsed.instructions != instructions:
        raise StateError("Vibe profile encoder did not round-trip the domain object exactly.")
    return encoded


def _validate_clone_home(root: Path, home: Path, host: str = "pi") -> None:
    root = root.resolve()
    home = home.resolve()
    if root == home or home in root.parents:
        raise StateError(
            f"The clone at {root} sits inside the home it renders ({home}). "
            f"Clone beside the home (for example ~/agent-state) and point "
            f"AGENT_STATE_DIR there."
        )
    if root in home.parents:
        raise StateError(
            f"The {host} home at {home} sits inside the clone at {root}. "
            "Clone and home must be beside one another, not nested in either direction."
        )


def _validate_selected_home_shape(home: Path, host: str) -> None:
    """Refuse a file-valued selected root or ancestor before any home write."""
    resolved = home.resolve()
    for ancestor in reversed((resolved, *resolved.parents)):
        try:
            mode = ancestor.lstat().st_mode
        except FileNotFoundError:
            continue
        except OSError as error:
            raise StateError(f"The {host} home ancestor {ancestor} cannot be inspected: {error}.") from error
        if not stat.S_ISDIR(mode):
            raise StateError(
                f"The {host} home at {resolved} requires directory roots and ancestors; "
                f"{ancestor} is not a directory. Fix it before sync."
            )


def _configured_home_paths(
    root: Path,
    paths: tuple[tuple[str, Path], ...] | list[tuple[str, Path]],
    env: Mapping[str, str] | None = None,
) -> tuple[tuple[str, Path], ...]:
    root = root.resolve()
    selected = dict(paths)
    configured = tuple(
        (host, selected.get(host) or _unselected_home_for(host, env))
        for host in HOST_NAMES
    )
    for host, home in configured:
        _validate_clone_home(root, home, host)
    for host, home in paths:
        _validate_selected_home_shape(home, host)
    for index, (left_host, left) in enumerate(configured):
        for right_host, right in configured[index + 1 :]:
            if left == right or left in right.parents or right in left.parents:
                raise StateError(
                    "Configured pi/Vibe homes must be distinct and non-nested; equal or "
                    f"ancestor-related paths are refused: {left_host}={left}, {right_host}={right}."
                )
    return configured


def _selected_home_paths(root: Path, hosts: tuple[str, ...], env: Mapping[str, str] | None = None) -> list[tuple[str, Path]]:
    paths = [(host, home_for(host, env)) for host in hosts]
    _configured_home_paths(root, paths, env)
    return paths


def _new_render_context(
    root: Path,
    hosts: tuple[str, ...],
    selected_homes: tuple[tuple[str, Path], ...] | list[tuple[str, Path]],
    env: Mapping[str, str] | None = None,
) -> RenderContext:
    selected = tuple((host, home.resolve()) for host, home in selected_homes)
    configured = _configured_home_paths(root, selected, env)
    source = os.environ if env is None else env
    return RenderContext(
        root.resolve(),
        tuple(hosts),
        selected,
        configured,
        source,
        _environment_fingerprint(source),
    )


def render_plan(
    root: Path,
    home: Path,
    *,
    _hosts: tuple[str, ...] = ("pi",),
    _selected_homes: tuple[tuple[str, Path], ...] | list[tuple[str, Path]] | None = None,
    _env: Mapping[str, str] | None = None,
) -> RenderPlan:
    """Read every tracked source and validate the home before any write."""
    root = root.resolve()
    home = home.resolve()
    selected = _selected_homes or (("pi", home),)
    context = _new_render_context(root, _hosts, selected, _env)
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
    plan = RenderPlan(files, removes, merges, trees, host="pi", home=home, context=context)
    _validate_plan_actions(plan)
    _seal_render_context(plan)
    return plan


def load_vibe_overlay(root: Path) -> Overlay:
    """Read the optional-in-pi, required-when-selected Vibe mapping source."""
    root = root.resolve()
    path = _clone_source(root / "vibe" / "overlay.json", root)
    raw = _read_clone_text(path, root)
    assert raw is not None
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as error:
        raise StateError(f"{path} is not valid JSON ({error.msg} at line {error.lineno}, column {error.colno}).") from error
    if not isinstance(data, dict):
        raise StateError(f"{path} is not a JSON object.")
    return Overlay(data)


def _source_mode(path: Path) -> int:
    try:
        return stat.S_IMODE(path.lstat().st_mode)
    except OSError as error:
        raise StateError(f"{path} cannot be inspected ({error}). Fix the tracked source.") from error


def _vibe_contract_action(root: Path, home: Path, overlay: Overlay) -> FileAction:
    source = _clone_source(root / "pi" / "AGENTS.md", root)
    raw = _read_clone_text(source, root)
    assert raw is not None
    expanded = _expand_derived(raw, source, root)
    text = rewrite_paths(apply_exact_overlays(expanded, overlay.contract_overlays), root).rstrip() + "\n"
    return FileAction(home / "AGENTS.md", text, _source_mode(source))


def _vibe_harness_action(root: Path, home: Path, overlay: Overlay) -> FileAction | RemoveAction:
    source = _clone_source(root / "vibe" / "HARNESS.md", root)
    raw = _read_clone_text(source, root, required=False)
    if raw is None:
        if overlay.harness_overlays:
            raise StateError(
                f"{source} is missing but Vibe overlay.harness targeting fragments remain; "
                "remove the stale overlay entry together with the source."
            )
        return RemoveAction(home / "HARNESS.md")
    expanded = _expand_derived(raw, source, root)
    text = rewrite_paths(apply_exact_overlays(expanded, overlay.harness_overlays), root)
    return FileAction(home / "HARNESS.md", text, _source_mode(source))


def _vibe_agents_tree(root: Path, home: Path, overlay: Overlay) -> OwnedTree:
    source_root = _clone_source(root / "pi" / "agents", root)
    target_root = home / "agents"
    if not source_root.exists():
        _validate_role_overlay_targets(overlay, set())
        return OwnedTree(target_root, {}, set())
    if not source_root.is_dir():
        raise StateError(f"{source_root} is not a directory. Fix the tracked source.")
    _reject_source_symlinks(source_root)
    files: dict[str, FileAction] = {}
    role_names: set[str] = set()
    for source in sorted(source_root.iterdir(), key=lambda item: item.name):
        if source.is_dir() or not source.name.endswith(".md"):
            continue
        role_names.add(source.stem)
        card = compile_role(root, source, overlay)
        target_name = source.stem + ".toml"
        if target_name in files:
            raise StateError(f"Duplicate Vibe agent output {target_name}.")
        files[target_name] = FileAction(
            target_root / target_name,
            encode_vibe_profile(card),
            _source_mode(source),
        )
    _validate_role_overlay_targets(overlay, role_names)
    return OwnedTree(target_root, files, {""})


def _validate_skill_overlay_targets(overlay: Overlay, relatives: set[str]) -> None:
    prefix = f"{VIBE_SKILL}/"
    for target in sorted(overlay.skill_overlays):
        fragments = overlay.skill_overlays[target]
        if target in {"*", VIBE_SKILL}:
            if fragments and not relatives:
                raise StateError(f"Unknown Vibe skill overlay target {target!r}: zero applicable targets.")
            continue
        relative = target[len(prefix) :] if target.startswith(prefix) else target
        if not relative or relative not in relatives:
            raise StateError(f"Unknown Vibe skill overlay target {target!r}.")


def _skill_fragments(overlay: Overlay, relative: str) -> tuple[tuple[str, str], ...]:
    fragments: list[tuple[str, str]] = []
    for key in ("*", VIBE_SKILL, f"{VIBE_SKILL}/{relative}", relative):
        fragments.extend(overlay.skill_overlays.get(key, ()))
    return tuple(fragments)


def _vibe_skill_tree(root: Path, home: Path, overlay: Overlay) -> OwnedTree:
    source_root = _clone_source(root / "pi" / "skills" / VIBE_SKILL, root)
    target_root = home / "skills" / VIBE_SKILL
    if not source_root.exists():
        _validate_skill_overlay_targets(overlay, set())
        return OwnedTree(target_root, {}, set())
    if not source_root.is_dir():
        raise StateError(f"{source_root} is not a directory. Fix the tracked source.")
    _reject_source_symlinks(source_root)
    files: dict[str, FileAction] = {}
    overlay_files: set[str] = set()
    dirs = {""}

    def visit(directory: Path, relative: str) -> None:
        for source in sorted(directory.iterdir(), key=lambda item: item.name):
            entry_rel = source.name if not relative else f"{relative}/{source.name}"
            if source.is_dir():
                dirs.add(entry_rel)
                visit(source, entry_rel)
                continue
            if not source.is_file():
                raise StateError(f"{source} is not a regular file or directory. Fix the tracked source.")
            if source.suffix in TEXT_SUFFIXES:
                overlay_files.add(entry_rel)
                raw = _read_clone_text(source, root)
                assert raw is not None
                content: str | bytes = _derive_text(
                    raw, source, root, _skill_fragments(overlay, entry_rel)
                )
            else:
                try:
                    content = source.read_bytes()
                except OSError as error:
                    raise StateError(f"{source} cannot be read ({error}). Fix the tracked source.") from error
            files[entry_rel] = FileAction(
                target_root / entry_rel, content, _source_mode(source)
            )

    visit(source_root, "")
    _validate_skill_overlay_targets(overlay, overlay_files)
    return OwnedTree(target_root, files, dirs)


def render_vibe_plan(
    root: Path,
    home: Path,
    *,
    _hosts: tuple[str, ...] = ("vibe",),
    _selected_homes: tuple[tuple[str, Path], ...] | list[tuple[str, Path]] | None = None,
    _env: Mapping[str, str] | None = None,
) -> RenderPlan:
    """Build and validate one derived Vibe plan without writing it."""
    root = root.resolve()
    home = home.resolve()
    selected = _selected_homes or (("vibe", home),)
    context = _new_render_context(root, _hosts, selected, _env)
    _bind(root)
    _TRACKED_FILES.clear()
    overlay = load_vibe_overlay(root)
    files = [_vibe_contract_action(root, home, overlay)]
    removes: list[RemoveAction] = []
    harness = _vibe_harness_action(root, home, overlay)
    if isinstance(harness, RemoveAction):
        removes.append(harness)
    else:
        files.append(harness)
    trees = [
        _vibe_agents_tree(root, home, overlay),
        _vibe_skill_tree(root, home, overlay),
    ]
    plan = RenderPlan(files, removes, [], trees, host="vibe", home=home, context=context)
    _validate_plan_actions(plan)
    _seal_render_context(plan)
    return plan


def build_selected_plans(root: Path, hosts=None, env: Mapping[str, str] | None = None) -> list[RenderPlan]:
    """Build every selected plan and validate all home relationships first."""
    root = root.resolve()
    selected = _hosts_argument(hosts, env)
    paths = _selected_home_paths(root, selected, env)
    _bind(root)
    _TRACKED_FILES.clear()
    plans: list[RenderPlan] = []
    for host, home in paths:
        if host == "pi":
            plans.append(render_plan(root, home, _hosts=selected, _selected_homes=paths, _env=env))
        else:
            plans.append(render_vibe_plan(root, home, _hosts=selected, _selected_homes=paths, _env=env))
    return plans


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
    return action.symlink or not _json_equal(action.merged, action.current)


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
    """The pi home this machine renders, with the test-home guard intact."""
    return home_for("pi")


def vibe_home() -> Path:
    """The Vibe home, used only when Vibe was explicitly selected."""
    return home_for("vibe")


def pi_contract(root: Path) -> str:
    """The pi contract from pi/AGENTS.md with tokens resolved."""
    text = _source_text(PI / "AGENTS.md", root, required=True)
    assert text is not None
    return text.rstrip() + "\n"




def _validate_plan_actions(plan: RenderPlan) -> None:
    home = plan.home.resolve()
    for action in plan.files:
        _validate_leaf(home, action.target)
    for action in plan.removes:
        _validate_leaf(home, action.target)
    for action in plan.merges:
        _validate_parent(home, action.target)
    for tree in plan.trees:
        _validate_tree(home, tree)


def _validate_plan_binding(plan: RenderPlan) -> None:
    context = plan.context
    if context is None or context.targets is None or context.merge_bases is None or not context.sealed:
        raise StateError("apply_selected_plans refuses an unbound or unsealed RenderPlan; build it with the renderer.")
    if plan.host not in HOST_NAMES or plan.host not in context.hosts:
        raise StateError(f"Plan host {plan.host!r} does not match its bound selected hosts.")
    selected = dict(context.selected_homes)
    if selected.get(plan.host) != plan.home.resolve():
        raise StateError(f"Plan home for {plan.host} does not match its bound target; no files were written.")
    if _plan_target_manifest(plan) != context.targets:
        raise StateError(f"Plan action targets for {plan.host} changed after construction; no files were written.")
    _validate_plan_actions(plan)


def _validate_merge_bases(plan: RenderPlan) -> None:
    context = plan.context
    for action, (target, symlink, fingerprint) in zip(plan.merges, context.merge_bases):
        current_symlink = action.target.is_symlink()
        if (
            action.symlink != symlink
            or current_symlink != symlink
            or _json_fingerprint(action.current) != fingerprint
        ):
            raise StateError(f"JSON merge base changed after plan construction: {target}; no files were written.")
        if current_symlink:
            current = {}
        else:
            loaded = _read_json_object(action.target)
            current = {} if loaded is None else loaded
        if _json_fingerprint(current) != fingerprint:
            raise StateError(f"JSON merge base changed after plan construction: {target}; no files were written.")


class _ValidatedPlan:
    __slots__ = ("plan", "context", "dynamic")

    def __init__(self, plan: RenderPlan, dynamic: tuple) -> None:
        self.plan = plan
        self.context = plan.context
        self.dynamic = dynamic


class _ValidatedBatch:
    __slots__ = ("entries",)

    def __init__(self, entries: list[_ValidatedPlan]) -> None:
        self.entries = tuple(entries)

    @property
    def plans(self) -> tuple[RenderPlan, ...]:
        return tuple(entry.plan for entry in self.entries)

    def entry_for(self, plan: RenderPlan) -> _ValidatedPlan:
        for entry in self.entries:
            if entry.plan is plan and entry.context is plan.context:
                return entry
        raise StateError("Plan is outside the validated batch; no files were written.")


def _tree_root_state(root: Path) -> tuple:
    try:
        info = root.lstat()
    except FileNotFoundError:
        return ("missing",)
    mode = stat.S_IMODE(info.st_mode)
    if stat.S_ISLNK(info.st_mode):
        return "link", mode, os.readlink(root)
    if stat.S_ISDIR(info.st_mode):
        return "dir", mode
    if stat.S_ISREG(info.st_mode):
        return "file", mode
    return "other", mode


def _dynamic_tree_manifest(plan: RenderPlan) -> tuple:
    home = plan.home.resolve()
    entries: list[tuple] = []
    for tree in plan.trees:
        entries.append(("tree", str(tree.root), _tree_root_state(tree.root)))
        if tree.root.is_symlink() or not tree.root.exists():
            continue
        def visit(directory: Path, prefix: str) -> None:
            try:
                children = sorted(directory.iterdir(), key=lambda item: item.name)
            except OSError as error:
                raise StateError(f"Owned-tree entries at {directory} cannot be inspected: {error}.") from error
            for child in children:
                relative = f"{prefix}/{child.name}" if prefix else child.name
                _validate_parent(home, child)
                info = child.lstat()
                mode = stat.S_IMODE(info.st_mode)
                if stat.S_ISLNK(info.st_mode):
                    entries.append((relative, "link", mode, os.readlink(child)))
                elif stat.S_ISDIR(info.st_mode):
                    entries.append((relative + "/", "dir", mode))
                    visit(child, relative)
                elif stat.S_ISREG(info.st_mode):
                    entries.append((relative, "file", mode))
                else:
                    raise StateError(f"Owned-tree entry {child} is not a regular file, directory, or symlink.")
        visit(tree.root, "")
    return tuple(entries)


def _validate_context_freshness(context: RenderContext) -> None:
    try:
        current_root = context.root.resolve()
    except (OSError, RuntimeError) as error:
        raise StateError(f"Plan clone root cannot be resolved: {context.root}: {error}.") from error
    if current_root != context.root or not context.root.is_dir() or not (context.root / "pi").is_dir():
        raise StateError("Plan clone root changed after construction; no files were written.")
    if _environment_fingerprint(context.environment_source) != context.environment:
        raise StateError("Plan environment changed after construction; no files were written.")
    configured = _configured_home_paths(context.root, context.selected_homes, context.environment_source)
    if configured != context.configured_homes:
        raise StateError("Configured home paths changed after construction; no files were written.")


def _validate_plan_batch(plans) -> _ValidatedBatch:
    selected = list(plans)
    contexts: list[RenderContext] = []
    for plan in selected:
        if not isinstance(plan, RenderPlan) or plan.home is None:
            raise StateError("apply_selected_plans expects built RenderPlan objects.")
        _validate_plan_binding(plan)
        contexts.append(plan.context)
    entries: list[_ValidatedPlan] = []
    if selected:
        first = contexts[0]
        for context in contexts[1:]:
            if context.shared() != first.shared() or context.environment_source is not first.environment_source:
                raise StateError("Selected plans have mixed validation contexts; no files were written.")
        hosts = tuple(plan.host for plan in selected)
        if hosts != first.hosts:
            raise StateError("Selected plan hosts do not match the bound operation; no files were written.")
        _validate_context_freshness(first)
        for plan in selected:
            _validate_merge_bases(plan)
            entries.append(_ValidatedPlan(plan, _dynamic_tree_manifest(plan)))
    return _ValidatedBatch(entries)


def _apply_plan(plan: RenderPlan, batch: _ValidatedBatch | None = None) -> list[str]:
    """Apply one plan only with its exact validated batch token."""
    if not isinstance(batch, _ValidatedBatch):
        raise StateError("Apply requires a validated batch token; no files were written.")
    entry = batch.entry_for(plan)
    try:
        _validate_plan_binding(plan)
        _validate_context_freshness(plan.context)
        _validate_merge_bases(plan)
    except StateError as error:
        raise StateError(f"Plan does not match the validated batch: {error}") from error
    if entry.dynamic != _dynamic_tree_manifest(plan):
        raise StateError("Dynamic prune candidates changed after validated batch; no files were written.")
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


def render_pi(root: Path, home: Path) -> list[str]:
    """Render pi directly, independently of the additive host selector."""
    return apply_selected_plans([render_plan(root, home)])


def apply_selected_plans(plans) -> list[str]:
    """Apply all selected plans only after the complete batch validates."""
    batch = _validate_plan_batch(plans)
    written: list[str] = []
    for plan in batch.plans:
        written.extend(_apply_plan(plan, batch))
    return written


def render_vibe(root: Path, home: Path) -> list[str]:
    """Render one explicitly requested Vibe home through the shared engine."""
    return apply_selected_plans([render_vibe_plan(root, home)])


def _drift_plan(plan: RenderPlan) -> list[Path | str]:
    """Return drift for one plan using the same rules as the pi renderer."""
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
    unique: list[Path | str] = []
    for item in sorted(findings, key=str):
        key = str(item)
        if key not in seen:
            seen.add(key)
            unique.append(item)
    return unique


def drift(root: Path, hosts=None, *, with_host: bool | None = None) -> Iterator[Path | str | tuple[str, Path | str]]:
    """Build all selected plans, then report their drift without writing.

    Passing an explicit host iterable retains the labelled `(host, path)` form;
    the no-argument form retains the original path-only pi caller convention.
    """
    explicit = hosts is not None
    selected = _hosts_argument(hosts)
    plans = build_selected_plans(root, selected)
    labelled = explicit if with_host is None else with_host
    for plan in plans:
        for item in _drift_plan(plan):
            yield (plan.host, item) if labelled else item


def drift_selected(root: Path, hosts=None):
    return drift(root, hosts, with_host=True)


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
    hosts = selected_hosts()
    plans = build_selected_plans(root, hosts)
    written = apply_selected_plans(plans)
    return f"Rendered {len(written)} files into: {', '.join(hosts)}."


def cmd_status(root: Path) -> str:
    changes = git(root, "status", "--short").strip()
    counts = behind(root)
    summary = ["clean" if not changes else changes]
    if counts:
        upstream_behind, ahead = counts
        summary.append(f"upstream: {upstream_behind} behind, {ahead} ahead")
    try:
        hosts = selected_hosts()
        for host, path in drift(root, hosts, with_host=True):
            summary.append(f"drifted ({host}): {path}")
    except (StateError, OSError) as error:
        # Status keeps its established read-only exit-0 behavior on selection/render errors.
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
    candidates = _candidate_paths(root)
    _refuse_candidate_host_only(candidates)
    staged_before = [path for path in git(root, "diff", "--cached", "--name-only", "-z").split("\0") if path]
    leaked = [path for path in staged_before if is_forbidden(path)]
    if leaked:
        raise StateError("Refused host-only files before reading: " + ", ".join(map(repr, leaked)))
    issues = inspect_json(root, candidates)
    if issues:
        raise StateError("Literal secrets or invalid JSON/TOML: " + ", ".join(issues))
    # All refusals above are read-only. In particular, no reset or add has run.
    changed = git(root, "ls-files", "-m", "-o", "--exclude-standard", "-z").split("\0")
    task_code_missing(root, message, changed)
    git(root, "add", "-A", "--", ".")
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
        hosts = selected_hosts()
        for host, path in drift(root, hosts, with_host=True):
            lines.append(f"agent-state: the {host} copy at {path} is stale. Run `agent-state sync`.")
    except (StateError, OSError) as error:
        # `git()` raises StateError; the OSError is a file read. A hook never
        # blocks a session, so either is one finding line, after the findings
        # already collected.
        lines.append(f"agent-state: {error}")
    return "\n".join(lines)


def cmd_info(root: Path) -> str:
    hosts = selected_hosts()
    paths = _selected_home_paths(root, hosts)
    lines = [f"state:  {root}"]
    lines.extend(f"{host + ':':7} {home}" for host, home in paths)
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
