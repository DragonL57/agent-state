#!/usr/bin/env python3
"""agent-state: one Git-backed configuration, maintained for pi.

The repository is the source. Each machine keeps one *clone* of it (its own
branch is never used: everything lives on `main`) and renders the pi home from
it:

    ~/.pi/agent     pi's home; rendered from shared/ (AGENTS.md, HARNESS.md,
                    agents, prompts and skills), plus hosts/pi additions
                    (AGENTS.append.md, settings.json, subagents.json,
                    pi-permissions.jsonc, bin/pi)
Commands:

    pull      fetch and fast-forward this clone, then render the pi home
    status    what changed in the tree, and which rendered file drifted
    snapshot  stage, validate, and commit locally
    push      upload existing commits; never commits
    sync      render the pi home from the clone without touching git
    check     print one line per rendered file that drifted (hook payload)
    hosts     print the pi home and where the clone lives

The design rule is the parent package's: no command both writes a commit and
uploads it, and nothing runs Git from a lifecycle hook.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from collections.abc import Callable, Iterator
from pathlib import Path

REPO = "DragonL57/agent-state"
DEFAULT_REMOTE = f"https://github.com/{REPO}.git"

# Files and directories that belong to one machine, never to the shared tree.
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

# Portable parts of the tree, relative to the repo root.
# Filled from the resolved root, never read from the working directory: a
# command may run from anywhere and still must render the same tree.
SHARED = Path("shared")
PI = Path("hosts/pi")
# A host-only name there is the tracked portable subset, rendered into the
# home's own file: a host's credentials are never tracked, but its command
# wiring is.
SETTINGS = "settings.json"
PI_ADDITIVE_SETTINGS = ("packages", "extensions")
SUBAGENTS = "subagents.json"
LAUNCHER = "bin/pi"
PERMISSIONS = "pi-permissions.jsonc"


def _bind(root: Path) -> None:
    global SHARED, PI
    SHARED, PI = root / "shared", root / "hosts" / "pi"


def _dirs(path: Path) -> list[Path]:
    return sorted(child for child in path.iterdir() if child.is_dir()) if path.is_dir() else []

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


# ------------------------------------------------------------------ state root


def state_root() -> Path:
    """The repository checkout. AGENT_STATE_DIR, then a sibling of this script."""
    env = os.environ.get("AGENT_STATE_DIR")
    if env:
        return Path(env).expanduser().resolve()
    return Path(__file__).resolve().parent.parent


def is_state_root(path: Path) -> bool:
    return git_ok(path, "rev-parse", "--show-toplevel") and (
        (path / "tools" / "state.py").exists() or (path / "shared").exists()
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

    `settings.json` at the root is a host's file; `hosts/pi/settings.json` is the
    tracked portable subset for the pi renderer.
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

def rewrite_paths(text: str, root: Path) -> str:
    """The shared tree speaks in `{{AGENT_STATE}}`; it resolves to the clone, where the content lives."""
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
    }
    hint = "Fix the tracked subset." if tracked else "Fix it before sync."
    for key, (valid, expected) in rules.items():
        if key in data and not valid(data[key]):
            raise StateError(f"{path} `{key}` must be {expected}. {hint}")


def _merge_json_sync(
    tracked: Path,
    target: Path,
    root: Path,
    additive: tuple[str, ...] = (),
    check: Callable[[Path, dict, bool], None] | None = None,
) -> tuple[dict, dict] | None:
    """Parse both files and return `(current, merged)` without writing.

    None means the tracked file is absent. Additive keys append missing tracked
    entries to the home list; every other tracked key replaces the home value.
    `check` validates known shapes before either file is accepted.
    """
    subset = _read_json_object(tracked, root)
    if subset is None:
        return None
    if check is not None:
        check(tracked, subset, True)
    current = _read_json_object(target)
    if current is None:
        current = {}
    elif check is not None:
        check(target, current, False)
    merged = dict(current)
    for key, value in subset.items():
        if key in additive:
            merged[key] = _merge_additive(target, tracked, merged, key, value)
        else:
            merged[key] = value
    return current, merged


def _write_json_sync(
    target: Path, current: dict, merged: dict, mode: str = "write"
) -> str:
    """Commit a validated merge plan; `probe` only names the path that would change."""
    if merged == current:
        return ""
    if mode == "write":
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(json.dumps(merged, indent=2) + "\n")
    return str(target)


def _json_plan(kind: str, home: Path, root: Path) -> tuple[dict, dict] | None:
    """Validate one tracked JSON merge; None when its tracked source is absent."""
    if kind == SETTINGS:
        return _merge_json_sync(PI / SETTINGS, home / SETTINGS, root, PI_ADDITIVE_SETTINGS)
    if kind == SUBAGENTS:
        return _merge_json_sync(PI / SUBAGENTS, home / SUBAGENTS, root, (), _validate_subagents)
    raise StateError(f"unknown tracked JSON source: {kind}")


def pi_settings_sync(root: Path, home: Path, mode: str = "write") -> str:
    """The tracked subset merged into the pi home's settings file.

    The home's file holds the pi choices, and the render owns the keys the
    subset names. Additive keys keep existing home entries and append the
    tracked entries that are missing, so an install survives a sync.
    A file that is not an object is refused rather than replaced: it holds the
    user's configuration. `mode="probe"` answers which path the render would
    change, or "" when the file already matches.
    """
    plan = _json_plan(SETTINGS, home, root)
    if plan is None:
        return ""
    current, merged = plan
    return _write_json_sync(home / SETTINGS, current, merged, mode)


def pi_subagents_sync(root: Path, home: Path, mode: str = "write") -> str:
    """The tracked subagent settings merged into the pi home's `subagents.json`.

    Known keys are shape-checked on both sides; host-only keys survive and
    tracked keys replace. `mode="probe"` reports the path that would change.
    """
    target = home / SUBAGENTS
    plan = _json_plan(SUBAGENTS, home, root)
    if plan is None:
        return ""
    current, merged = plan
    return _write_json_sync(target, current, merged, mode)


# --------------------------------------------------------------------- homes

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
    """shared/AGENTS.md with the pi environment rules appended."""
    text = rewrite_paths((SHARED / "AGENTS.md").read_text(), root).rstrip() + "\n"
    append = PI / "AGENTS.append.md"
    if append.exists():
        extra = rewrite_paths(append.read_text(), root).strip()
        if extra:
            text += "\n" + extra + "\n"
    return text


def check_homes(root: Path) -> None:
    """A clone nested inside the pi home it renders would overwrite its own sources."""
    home = pi_home()
    if root == home or home in root.parents:
        raise StateError(
            f"The clone at {root} sits inside the home it renders ({home}). "
            f"Clone beside the home (for example ~/agent-state) and point "
            f"AGENT_STATE_DIR there."
        )


def _harness_text(root: Path) -> str | None:
    """HARNESS.md beside the contract, with the token resolved, or None when the clone has none."""
    source = root / "HARNESS.md"
    return rewrite_paths(source.read_text(), root) if source.exists() else None


def pi_launcher_text(root: Path) -> str | None:
    """The tracked launcher, with the token resolved, or None when absent."""
    source = PI / LAUNCHER
    return rewrite_paths(source.read_text(), root) if source.exists() else None


def pi_permissions_text(root: Path) -> str | None:
    """The tracked permission policy text, with the token resolved, or None when absent."""
    source = PI / PERMISSIONS
    return rewrite_paths(source.read_text(), root) if source.exists() else None


def _render_harness(root: Path, home: Path, written: list[str]) -> None:
    """The contract tells the agent to read HARNESS.md beside it, so it is rendered too."""
    target = home / "HARNESS.md"
    text = _harness_text(root)
    if text is None:
        # The clone dropped it, so a copy left in the home is this renderer's orphan.
        if target.exists():
            target.unlink()
        return
    target.write_text(text)
    written.append(str(target))


def _drift_harness(home: Path, expected: str | None) -> list[Path]:
    """HARNESS.md beside the contract: stale, missing, or left behind by a dropped source."""
    target = home / "HARNESS.md"
    if expected is None:
        return [target] if target.exists() else []
    return _drift_file(target, expected)


def _drift_launcher(home: Path, expected: str | None) -> list[Path]:
    """The launcher's text and execute bit; a missing source is skipped like other renders."""
    if expected is None:
        return []
    target = home / LAUNCHER
    stale = _drift_file(target, expected)
    if stale:
        return stale
    return [] if os.access(target, os.X_OK) else [target]


def _render_launcher(home: Path, text: str, written: list[str]) -> None:
    target = home / LAUNCHER
    target.parent.mkdir(parents=True, exist_ok=True)
    stale = _drift_file(target, text)
    if stale:
        if target.exists():
            os.chmod(target, 0o755)
        target.write_text(text)
    os.chmod(target, 0o755)
    written.append(str(target))


def _render_pi(root: Path, home: Path, written: list[str]) -> None:
    # Validate both JSON merges and read the launcher and policy before touching the
    # home, so a bad tracked file leaves the previous render intact.
    plans = (
        (home / SETTINGS, _json_plan(SETTINGS, home, root)),
        (home / SUBAGENTS, _json_plan(SUBAGENTS, home, root)),
    )
    launcher = pi_launcher_text(root)
    permissions = pi_permissions_text(root)
    home.mkdir(parents=True, exist_ok=True)
    pairs: list[tuple[Path, Path]] = []
    for src in sorted((SHARED / "agents").glob("*.md")):
        pairs.append((src, home / "agents" / src.name))
    for src in sorted((SHARED / "prompts").glob("*.md")):
        pairs.append((src, home / "prompts" / src.name))
    for src in _dirs(SHARED / "skills"):
        pairs.append((src, home / "skills" / src.name))
    for src, dst in pairs:
        if src.is_dir():
            dst.mkdir(parents=True, exist_ok=True)
            shutil.copytree(src, dst, dirs_exist_ok=True)
        elif src.exists():
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_text(rewrite_paths(src.read_text(), root))
        else:
            continue
        written.append(str(dst))
    (home / "AGENTS.md").write_text(pi_contract(root))
    written.append(str(home / "AGENTS.md"))
    _render_harness(root, home, written)
    for target, plan in plans:
        if plan is None:
            continue
        current, merged = plan
        changed = _write_json_sync(target, current, merged)
        if changed:
            written.append(changed)
    if launcher is not None:
        _render_launcher(home, launcher, written)
    if permissions is not None:
        target = home / PERMISSIONS
        target.write_text(permissions)
        written.append(str(target))
    # Text files inside a copied skill keep the token otherwise.
    skill_files = (home / "skills").rglob("*") if (home / "skills").exists() else []
    for path in skill_files:
        if path.is_file() and path.suffix in (".md", ".sh", ".py"):
            original = path.read_text()
            rewritten = rewrite_paths(original, root)
            if rewritten != original:
                path.write_text(rewritten)


def render_pi(root: Path, home: Path) -> list[str]:
    """Render every tracked pi source from `root` into `home` and return written paths.

    The source roots bind to `root` and tracked JSON is validated before any write,
    so a bad tracked file leaves `home` unchanged.
    """
    root = root.resolve()
    home = home.resolve()
    _bind(root)
    written: list[str] = []
    _render_pi(root, home, written)
    return written

def _drift_file(path: Path, expected: str) -> list[Path]:
    """One rendered file: missing, unreadable, or different from its render."""
    try:
        actual = path.read_text()
    except (OSError, UnicodeDecodeError):
        return [path]
    return [] if actual == expected else [path]


def drift(root: Path) -> Iterator[Path]:
    """Which rendered pi files differ from what the clone would write. Read-only, git-free.

    A generator, so a source the renderer refuses surfaces as one finding after
    the ones already collected instead of replacing them.
    """
    check_homes(root)
    home = pi_home()
    yield from _drift_file(home / "AGENTS.md", pi_contract(root))
    yield from _drift_harness(home, _harness_text(root))
    stale_settings = pi_settings_sync(root, home, mode="probe")
    if stale_settings:
        yield Path(stale_settings)
    stale_subagents = pi_subagents_sync(root, home, mode="probe")
    if stale_subagents:
        yield Path(stale_subagents)
    yield from _drift_launcher(home, pi_launcher_text(root))
    permissions = pi_permissions_text(root)
    if permissions is not None:
        yield from _drift_file(home / PERMISSIONS, permissions)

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
    check_homes(root)
    written: list[str] = []
    _render_pi(root, pi_home(), written)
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
    except StateError as error:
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


def cmd_hosts(root: Path) -> str:
    lines = [f"state:  {root}", "hosts:  pi", f"{'pi:':7} {pi_home()}"]
    lines.append(f"origin: {git(root, 'remote', 'get-url', 'origin', check=False).strip() or 'not set'}")
    return "\n".join(lines)


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(prog="agent-state", description=__doc__.splitlines()[0])
    parser.add_argument("command", choices=["pull", "status", "snapshot", "push", "sync", "check", "hosts"])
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
            out = cmd_hosts(root)
    except (StateError, OSError) as error:
        print(f"agent-state: {error}", file=sys.stderr)
        return 1
    print(out)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
