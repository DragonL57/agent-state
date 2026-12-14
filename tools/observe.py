#!/usr/bin/env python3
"""Observations: capture corrections, repeated workflows, and blind spots.

One Markdown file per observation under observations/, with a TOML header
between +++ lines. The file name is the id:

    20261214T101500Z-reviewer-line-omitted.md

Commands:

    new      write one observation; the body comes from stdin or --body-file
    list     print observations; --open and --target filter the queue
    check    validate every observation, one line per problem, exit 1
    brief    report the open queue and whether a review is due
    resolve  close, park, or reopen one observation

The repository is public. A raw quote or a project-specific detail goes under
observations/local/, which .gitignore keeps untracked.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import tomllib
import unicodedata
from datetime import date, datetime, timezone
from pathlib import Path

KINDS = ("correction", "gap", "blindspot")
STATUSES = ("open", "done", "declined", "superseded", "parked")
CLOSED = ("done", "declined", "superseded")
TARGET_TYPES = ("skill", "agent", "prompt", "contract", "playbook", "tool")
LOCAL_STORE = "observations/local"
FIELDS = {
    "title",
    "date",
    "targets",
    "kind",
    "status",
    "task",
    "session",
    "commit",
    "resolution",
    "resolved",
    "parked_until",
}
NAME = re.compile(r"^(?P<day>\d{8})T\d{6}Z-[a-z0-9][a-z0-9-]*\.md$")
SLUG = re.compile(r"^[a-z0-9][a-z0-9-]*$")
TOOL = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]*$")
DATE_TEXT = re.compile(r"^\d{4}-\d{2}-\d{2}$")
HEADING = re.compile(r"^#{1,6}\s+(.+?)\s*$")
DUE_COUNT = 10
DUE_DAYS = 14


class ObserveError(Exception):
    """A problem reported without a traceback."""


def root() -> Path:
    override = os.environ.get("AGENT_STATE_DIR")
    return Path(override).resolve() if override else Path(__file__).resolve().parent.parent


def observations(root_path: Path) -> Path:
    return root_path / "observations"


def relative(root_path: Path, path: Path) -> str:
    return path.relative_to(root_path).as_posix()


def git_paths(root_path: Path, *args: str) -> list[str]:
    result = subprocess.run(
        ["git", "-C", str(root_path), *args],
        capture_output=True,
        encoding="utf-8",
        errors="surrogateescape",
        timeout=60,
    )
    if result.returncode != 0:
        message = result.stderr.strip() or "git failed"
        raise ObserveError(f"cannot list files: {message}")
    return [path for path in result.stdout.split("\0") if path]


def tracked_local(root_path: Path) -> list[str]:
    """Paths under observations/local that git tracks or HEAD carries."""
    inside = subprocess.run(
        ["git", "-C", str(root_path), "rev-parse", "--is-inside-work-tree"],
        capture_output=True,
        timeout=60,
    )
    if inside.returncode != 0 or inside.stdout.strip() != b"true":
        return []
    paths = set(git_paths(root_path, "ls-files", "-z"))
    head = subprocess.run(
        ["git", "-C", str(root_path), "rev-parse", "--verify", "--quiet", "HEAD"],
        capture_output=True,
        timeout=60,
    )
    if head.returncode == 0:
        paths.update(git_paths(root_path, "ls-tree", "-r", "-z", "--name-only", "HEAD"))
    folded = LOCAL_STORE.casefold()
    return sorted(
        path
        for path in paths
        if path.casefold() == folded or path.casefold().startswith(folded + "/")
    )


def toml_string(value: str) -> str:
    # Accepted values hold no control characters (validate rejects them), so
    # JSON's escapes are valid TOML basic-string escapes.
    return json.dumps(value, ensure_ascii=False)


def slug(title: str) -> str:
    value = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
    return value[:60].rstrip("-") or "observation"


def as_date(value: object) -> date:
    if isinstance(value, datetime):
        raise TypeError("datetime")
    if isinstance(value, date):
        return value
    if isinstance(value, str):
        if not DATE_TEXT.fullmatch(value):
            raise ValueError(value)
        return date.fromisoformat(value)
    raise TypeError(type(value).__name__)


def contract_sections(root_path: Path) -> set[str]:
    path = root_path / "shared" / "AGENTS.md"
    if not path.is_file():
        return set()
    sections: set[str] = set()
    for line in path.read_text(encoding="utf-8").splitlines():
        match = HEADING.match(line)
        if not match:
            continue
        text = match.group(1).lower()
        text = re.sub(r"[^a-z0-9 -]", "", text)
        sections.add(re.sub(r"\s+", "-", text.strip()))
    return sections


def scalar_problem(key: str, value: object, multiline: bool = False) -> str | None:
    if not isinstance(value, str) or not value.strip():
        return f"{key} must be a non-empty string"
    try:
        value.encode("utf-8")
    except UnicodeEncodeError:
        return f"{key} is not valid UTF-8"
    for char in value:
        if unicodedata.category(char) == "Cc" and not (multiline and char == "\n"):
            return f"{key} holds a control character"
    return None


def target_problem(
    root_path: Path, target: str, sections: set[str] | None = None
) -> str | None:
    prefix, separator, name = target.partition(":")
    if not separator or not name:
        return f"{target!r} is not <type>:<name>"
    if prefix not in TARGET_TYPES:
        return f"unknown target type {prefix!r} in {target!r}"

    if prefix == "contract":
        if not SLUG.fullmatch(name):
            return f"contract target {target!r} needs a lowercase heading slug"
        known = contract_sections(root_path) if sections is None else sections
        if name not in known:
            return f"contract section {name!r} is not a heading in shared/AGENTS.md"
        return None

    if prefix == "tool":
        if not TOOL.fullmatch(name):
            return f"tool target {target!r} needs one file name under tools/"
        display = f"tools/{name}"
    else:
        if not SLUG.fullmatch(name):
            return f"target {target!r} needs a lowercase name"
        display = {
            "skill": f"shared/skills/{name}/SKILL.md",
            "agent": f"shared/agents/{name}.md",
            "prompt": f"shared/prompts/{name}.md",
            "playbook": f".rig/playbooks/{name}.md",
        }[prefix]

    if not (root_path / display).is_file():
        return f"target {target!r} does not resolve: {display} is missing"
    return None


def parse(path: Path) -> tuple[dict, str]:
    text = path.read_text(encoding="utf-8")
    if not text.startswith("+++\n"):
        raise ObserveError("missing +++ header on line 1")
    end = text.find("\n+++\n", 4)
    if end < 0:
        raise ObserveError("unterminated +++ header")
    try:
        data = tomllib.loads(text[4:end])
    except tomllib.TOMLDecodeError as error:
        raise ObserveError(f"header: {error}") from None
    return data, text[end + 5 :].lstrip("\n")


def validate(
    root_path: Path,
    path: Path,
    data: dict,
    body: str,
    sections: set[str] | None = None,
) -> list[str]:
    problems: list[str] = []
    sections = contract_sections(root_path) if sections is None else sections

    unknown = sorted(set(data) - FIELDS)
    if unknown:
        problems.append(f"unknown field(s): {', '.join(unknown)}")

    title = data.get("title")
    if not isinstance(title, str) or not title.strip():
        problems.append("title must be a non-empty string")
    elif len(title) > 200:
        problems.append("title is longer than 200 characters")
    else:
        issue = scalar_problem("title", title)
        if issue:
            problems.append(issue)

    status = data.get("status")
    status_ok = isinstance(status, str) and status in STATUSES
    if not status_ok:
        problems.append(f"status must be one of {', '.join(STATUSES)}")
    historical = status_ok and status in CLOSED

    targets = data.get("targets")
    if not isinstance(targets, list) or not targets:
        problems.append("targets must be a non-empty list")
    else:
        for target in targets:
            if not isinstance(target, str):
                problems.append(f"target {target!r} is not a string")
            elif not historical:
                issue = target_problem(root_path, target, sections)
                if issue:
                    problems.append(issue)

    kind = data.get("kind")
    if kind not in KINDS:
        problems.append(f"kind must be one of {', '.join(KINDS)}")

    day = data.get("date")
    parsed_day = None
    try:
        parsed_day = as_date(day)
    except (TypeError, ValueError):
        problems.append(f"date is not a YYYY-MM-DD date: {day!r}")

    match = NAME.fullmatch(path.name)
    if not match:
        problems.append("file name is not YYYYMMDDTHHMMSSZ-slug.md")
    elif parsed_day is not None and match["day"] != parsed_day.strftime("%Y%m%d"):
        problems.append(
            f"file name day {match['day']} does not match date {parsed_day.isoformat()}"
        )

    for key in ("task", "session", "commit", "parked_until"):
        if key in data:
            issue = scalar_problem(key, data[key])
            if issue:
                problems.append(issue)
    if "resolution" in data:
        issue = scalar_problem("resolution", data["resolution"], multiline=True)
        if issue:
            problems.append(issue)

    if "resolved" in data:
        try:
            as_date(data["resolved"])
        except (TypeError, ValueError):
            problems.append(f"resolved is not a YYYY-MM-DD date: {data['resolved']!r}")

    if status_ok and status in CLOSED:
        if not isinstance(data.get("resolution"), str) or not data["resolution"].strip():
            problems.append(f"status {status} needs resolution")
        if "resolved" not in data:
            problems.append(f"status {status} needs resolved")
    elif status_ok and status in ("open", "parked"):
        if "resolution" in data:
            problems.append(f"status {status} carries resolution")
        if "resolved" in data:
            problems.append(f"status {status} carries resolved")

    if status_ok and status == "parked":
        if not isinstance(data.get("parked_until"), str) or not data["parked_until"].strip():
            problems.append("status parked needs parked_until")
    elif status_ok and "parked_until" in data:
        problems.append(f"status {status} carries parked_until")

    if not body.strip():
        problems.append("body is empty")

    return problems


def toml_value(value: object) -> str:
    if isinstance(value, date):
        return value.isoformat()
    return toml_string(str(value))


def header_text(data: dict) -> str:
    lines = [
        "+++",
        f"title = {toml_string(data['title'])}",
        f"date = {toml_value(data['date'])}",
        "targets = [" + ", ".join(toml_string(target) for target in data["targets"]) + "]",
        f"kind = {toml_string(data['kind'])}",
        f"status = {toml_string(data['status'])}",
    ]
    for key in ("task", "session", "commit", "resolution", "resolved", "parked_until"):
        if key in data:
            lines.append(f"{key} = {toml_value(data[key])}")
    lines.append("+++")
    return "\n".join(lines)


def read_body(args: argparse.Namespace) -> str:
    if args.body_file and args.body_file != "-":
        try:
            return Path(args.body_file).read_text(encoding="utf-8")
        except UnicodeDecodeError:
            raise ObserveError(f"{args.body_file} is not UTF-8") from None
    try:
        return sys.stdin.read()
    except UnicodeDecodeError:
        raise ObserveError("stdin is not UTF-8") from None


def cmd_new(root_path: Path, args: argparse.Namespace) -> int:
    if not (root_path / "shared").is_dir():
        raise ObserveError(f"not an agent-state clone: {root_path}")

    now = datetime.now(timezone.utc)
    data: dict = {
        "title": args.title.strip(),
        "date": now.date(),
        "targets": args.target,
        "kind": args.kind,
        "status": "open",
    }
    for key in ("task", "session", "commit"):
        value = getattr(args, key)
        if value is not None:
            data[key] = value

    body = read_body(args)
    base = observations(root_path) / ("local" if args.local else "")
    base.mkdir(parents=True, exist_ok=True)
    stem = f"{now.strftime('%Y%m%dT%H%M%SZ')}-{slug(data['title'])}"

    first = base / f"{stem}.md"
    problems = validate(root_path, first, data, body)
    if problems:
        raise ObserveError("; ".join(problems))

    text = header_text(data) + "\n\n" + body.rstrip() + "\n"
    for suffix in range(100):
        path = base / f"{stem}{'' if suffix == 0 else f'-{suffix}'}.md"
        try:
            with path.open("x", encoding="utf-8") as handle:
                handle.write(text)
        except FileExistsError:
            continue
        except UnicodeEncodeError:
            path.unlink(missing_ok=True)
            raise ObserveError("the observation is not valid UTF-8") from None
        print(relative(root_path, path))
        return 0
    raise ObserveError("could not allocate a file name in observations/")


def observation_files(root_path: Path) -> tuple[Path, list[Path]]:
    base = observations(root_path)
    if not base.is_dir():
        raise ObserveError(f"no observations directory at {relative(root_path, base)}")
    directories = [base]
    local = base / "local"
    if local.is_dir():
        directories.append(local)
    files = sorted(
        (path for directory in directories for path in directory.glob("*.md")),
        key=lambda path: path.name,
    )
    return base, [path for path in files if path.name.lower() != "readme.md"]


def cmd_list(root_path: Path, only_open: bool, target: str | None) -> int:
    _base, files = observation_files(root_path)

    parsed = 0
    errors: list[str] = []
    rows: list[tuple[str, str, str, str, str]] = []
    for path in files:
        try:
            data, _ = parse(path)
            title = data.get("title")
            targets = data.get("targets")
            status = data.get("status")
            if (
                not isinstance(title, str)
                or not isinstance(targets, list)
                or not isinstance(status, str)
            ):
                raise ObserveError("missing title, targets, or status")
        except (ObserveError, UnicodeDecodeError, OSError) as error:
            errors.append(f"{relative(root_path, path)}: {error}")
            continue
        parsed += 1
        if only_open and status != "open":
            continue
        if target and target not in targets:
            continue
        rows.append(
            (
                status,
                str(data.get("date", "")),
                ",".join(str(item) for item in targets),
                title,
                relative(root_path, path),
            )
        )

    for error in errors:
        print(error, file=sys.stderr)
    for status, day, targets, title, path in rows:
        print(f"{status:10} {day}  {targets}  {title}  ({path})")

    if files and parsed == 0:
        print(
            "observe: no observation parsed; the scan is broken, not the directory empty",
            file=sys.stderr,
        )
        return 2
    return 1 if errors else 0


def cmd_check(root_path: Path) -> int:
    base = observations(root_path)
    if not base.is_dir():
        raise ObserveError(f"no observations directory at {relative(root_path, base)}")

    files = sorted(
        path
        for path in base.rglob("*.md")
        if path.is_file() and path.name.lower() != "readme.md"
    )
    sections = contract_sections(root_path)
    problems: list[str] = []
    for path in files:
        try:
            data, body = parse(path)
            issues = validate(root_path, path, data, body, sections)
        except (ObserveError, UnicodeDecodeError, OSError) as error:
            problems.append(f"{relative(root_path, path)}: {error}")
            continue
        problems.extend(f"{relative(root_path, path)}: {issue}" for issue in issues)

    for path in tracked_local(root_path):
        problems.append(
            f"{ascii(path)}: local entry is tracked or in HEAD; keep it out of git"
        )

    for problem in problems:
        print(problem, file=sys.stderr)
    print(f"observations: {len(files)} file(s), {len(problems)} problem(s)")
    return 1 if problems else 0


def cmd_brief(root_path: Path) -> int:
    _base, files = observation_files(root_path)

    open_days: list[date] = []
    parked = 0
    readable = 0
    errors: list[str] = []
    for path in files:
        try:
            data, _ = parse(path)
            readable += 1
            status = data.get("status")
            if not isinstance(status, str):
                raise ObserveError("missing status")
            if status not in STATUSES:
                raise ObserveError(
                    f"status {status!r} is not one of {', '.join(STATUSES)}"
                )
            raw_day = data.get("date")
            try:
                day = as_date(raw_day)
            except (TypeError, ValueError):
                raise ObserveError(
                    f"date is not a YYYY-MM-DD date: {raw_day!r}"
                ) from None
            if status == "open":
                open_days.append(day)
            elif status == "parked":
                parked += 1
        except (ObserveError, UnicodeDecodeError, OSError) as error:
            errors.append(f"{relative(root_path, path)}: {error}")

    for error in errors:
        print(error, file=sys.stderr)

    if files and readable == 0:
        print("observations: scan broken; no entry parsed", file=sys.stderr)
        return 2

    today = datetime.now(timezone.utc).date()
    oldest = min(open_days) if open_days else None
    age = (today - oldest).days if oldest else 0
    due = len(open_days) >= DUE_COUNT or (oldest is not None and age >= DUE_DAYS)

    line = f"observations: {len(open_days)} open"
    if parked:
        line += f", {parked} parked"
    if errors:
        line += f", {len(errors)} unreadable"
    if oldest is not None:
        line += f", oldest {age} day(s)"
    line += f"; review due: {'yes' if due else 'no'}"
    print(line)
    return 1 if errors else 0


def cmd_resolve(root_path: Path, args: argparse.Namespace) -> int:
    base, files = observation_files(root_path)

    matches = [
        path
        for path in files
        if path.name.startswith(args.key)
        or relative(root_path, path).startswith(args.key)
    ]
    if not matches:
        raise ObserveError(f"no observation matches {args.key!r}")
    if len(matches) > 1:
        names = ", ".join(relative(root_path, path) for path in matches)
        raise ObserveError(f"{args.key!r} matches more than one observation: {names}")

    path = matches[0]
    try:
        data, body = parse(path)
    except (ObserveError, UnicodeDecodeError, OSError) as error:
        raise ObserveError(f"{relative(root_path, path)}: {error}") from None
    status = data.get("status")
    if not isinstance(status, str):
        raise ObserveError(f"{relative(root_path, path)} has no status")
    if status not in ("open", "parked"):
        raise ObserveError(f"{relative(root_path, path)} is already {status!r}")

    if args.status == "open":
        if status != "parked":
            raise ObserveError("only a parked observation reopens")
        if args.note or args.commit or args.until or args.archive:
            raise ObserveError("reopening takes no note, commit, until, or archive")
        data["status"] = "open"
        data.pop("parked_until", None)
        data.pop("resolution", None)
        data.pop("resolved", None)
    elif args.status == "parked":
        if not args.until:
            raise ObserveError("--status parked needs --until")
        if args.note or args.commit:
            raise ObserveError("--status parked takes --until, not --note or --commit")
        if args.archive:
            raise ObserveError("a parked observation stays in place; drop --archive")
        data["status"] = "parked"
        data["parked_until"] = args.until
        data.pop("resolution", None)
        data.pop("resolved", None)
    else:
        if not args.note:
            raise ObserveError(f"--status {args.status} needs --note")
        if args.until:
            raise ObserveError("--until belongs to --status parked")
        resolution = args.note.strip()
        if not resolution:
            raise ObserveError(f"--status {args.status} needs a non-empty --note")
        if args.commit:
            resolution = f"{resolution} (commit {args.commit})"
        data["status"] = args.status
        data["resolution"] = resolution
        data["resolved"] = datetime.now(timezone.utc).date()
        data.pop("parked_until", None)

    problems = validate(root_path, path, data, body)
    if problems:
        raise ObserveError("; ".join(problems))

    destination = path
    if args.archive:
        if path.parent == base:
            destination = base / "archive" / path.name
        else:
            destination = base / "local" / "archive" / path.name
        if destination.exists():
            raise ObserveError(f"{relative(root_path, destination)} already exists")
        destination.parent.mkdir(parents=True, exist_ok=True)

    text = header_text(data) + "\n\n" + body.rstrip() + "\n"
    temporary = destination.with_name(f".{destination.name}.tmp-{os.getpid()}")
    temporary.write_text(text, encoding="utf-8")
    try:
        os.replace(temporary, destination)
    except OSError:
        temporary.unlink(missing_ok=True)
        raise
    if destination != path:
        path.unlink()
    print(relative(root_path, destination))
    return 0


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(
        prog="observe", description=__doc__.splitlines()[0]
    )
    commands = parser.add_subparsers(dest="command", required=True)

    create = commands.add_parser("new", help="write one observation")
    create.add_argument("--target", action="append", default=[], metavar="TYPE:NAME")
    create.add_argument("--kind", choices=KINDS, required=True)
    create.add_argument("--title", required=True)
    create.add_argument("--task")
    create.add_argument("--session")
    create.add_argument("--commit")
    create.add_argument(
        "--body-file", metavar="PATH", help="read the body from PATH; - for stdin"
    )
    create.add_argument(
        "--local",
        action="store_true",
        help="write under observations/local/, which git ignores",
    )

    listing = commands.add_parser("list", help="print observations")
    listing.add_argument("--open", action="store_true", help="only status open")
    listing.add_argument("--target", metavar="TYPE:NAME")

    commands.add_parser("check", help="validate every observation")
    commands.add_parser("brief", help="report the open queue and whether a review is due")

    resolve = commands.add_parser(
        "resolve", help="close, park, or reopen one observation"
    )
    resolve.add_argument("key", help="file name prefix")
    resolve.add_argument(
        "--status",
        choices=("open", "done", "declined", "superseded", "parked"),
        required=True,
    )
    resolve.add_argument("--note", help="what landed, or why declined")
    resolve.add_argument("--commit", help="fix commit, appended to the note")
    resolve.add_argument("--until", help="reopen condition for --status parked")
    resolve.add_argument("--archive", action="store_true")

    args = parser.parse_args(argv)
    try:
        root_path = root()
        if args.command == "new":
            return cmd_new(root_path, args)
        if args.command == "list":
            return cmd_list(root_path, args.open, args.target)
        if args.command == "brief":
            return cmd_brief(root_path)
        if args.command == "resolve":
            return cmd_resolve(root_path, args)
        return cmd_check(root_path)
    except (ObserveError, OSError) as error:
        print(f"observe: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
