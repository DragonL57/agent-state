#!/usr/bin/env python3
"""riglog: host-local workflow marks, plan graph checks, and pi session metrics.

Commands:

    mark       enforce the run graph and append one phase mark
    check-plan validate a task's ### Graph rig-graph plan block
    report     report session and ledger speed metrics
    brief      print a one-line speed summary
    graph      print the task graph as Mermaid or JSON
    next       print the next workflow node from task marks
    check      validate every ledger line

`mark plan-review --status ok --lock-scope` writes the first schema-2 record.
Its scope hash covers canonical plan and AC text. Any schema-2 mark locks the
whole task to one global two-fail budget, build-only correction returns, disabled
skips, explicit `--resume` after generic stop, and terminal `--terminal`, cap,
and commit states. Later marks and `next` reject scope drift before append.

For schema-1-only tasks, `mark` enforces the legacy phase order, owning-node fail
returns, the first-mark rule (`plan` and `stop` need no note; any other phase,
including `commit`, needs a non-empty `--note` naming the recorded chain), skip
cases with the recovery ban, status restriction, and read-through of trailing
`stop` marks; rejection text lists only reachable non-skip phases and names any
`--skip` ban, and `next` reads trailing stops through to the resume node.
The ledger is host-local at $RIG_LOG_DIR, else $XDG_STATE_HOME/rig/ledger, else
~/.local/state/rig/ledger, with events in events.jsonl. Session JSONL files are
read only.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import posixpath
import re
import stat
import statistics
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

LINEAR_PHASES = ("plan", "plan-review", "build", "review", "verify", "commit")
PHASES = (*LINEAR_PHASES, "stop")
STATUSES = ("ok", "fail")
SKIPPABLE_PHASES = ("plan-review", "review")
LEGACY_PHASES = ("proceed", "invariants", "dispatch", "handoff")
LEGACY_SKIPPABLE = ("invariants", "dispatch")
LEGACY_CHAIN = (
    "plan",
    "plan-review",
    "proceed",
    "invariants",
    "dispatch",
    "review",
    "verify",
    "handoff",
    "commit",
)
# A task left mid-run under the old graph resumes at the current phase its legacy prefix reached.
LEGACY_NEXT = {
    "proceed": "build",
    "invariants": "build",
    "dispatch": "build",
    "handoff": "commit",
}
LEDGER_PHASES = (*PHASES, *LEGACY_PHASES)
STATUS_PHASES = ("plan-review", "review", "verify")
SCOPED_STATUS_PHASES = ("plan-review", "build", "review", "verify")
MAX_CORRECTIONS = 2
SCOPED_RETURNS = {"build": "build", "review": "build", "verify": "build"}
OWNING_RETURNS = {
    "plan-review": ("plan",),
    "review": ("build",),
    "verify": ("plan", "build"),
}
ISOLATIONS = ("shared", "worktree", "workspace")
EXPECTED_KEYS = ("files", "waits", "check", "isolation", "turns")
BUDGET_KEYS = ("mode", "children", "reviews", "corrections", "turns", "minutes")
BUDGET_DECLARATION = re.compile(r"^(Host|Budget):(.*)$")
TOKEN_FIELDS = ("input", "output", "cacheRead", "cacheWrite", "reasoning")
COUNTED_TOKEN_FIELDS = ("input", "output", "cacheRead", "cacheWrite")
LEDGER_KEYS = frozenset(
    (
        "schema", "event", "ts", "phase", "task", "unit", "status", "note",
        "skipped", "scope", "resume", "terminal",
    )
)
AC_BEGIN = "<!-- AC:BEGIN -->"
AC_END = "<!-- AC:END -->"
AC_LINE = re.compile(r"^\s*-\s+\[[ xX]\]\s+#(\d+)\s+(.*?)\s*$")
SCOPE_HEX = re.compile(r"^[0-9a-f]{64}$")
NOTE_LIMIT = 4096
DEFAULT_LIMIT = 20
BRIEF_DAYS = 14
TASK_ID = re.compile(r"^TASK-\d+$")
UNIT_ID = re.compile(r"^[A-Z][A-Z0-9]*$")
GRAPH_HEADING = re.compile(r"^###\s+Graph\s*$")
GRAPH_SECTION_END = re.compile(r"^#{1,3}\s")
GRAPH_OPEN = re.compile(r"^\s*```rig-graph\s*$")
GRAPH_CLOSE = re.compile(r"^\s*```\s*$")
FANOUT_LINE = re.compile(r"^\s*Fan-out:\s*(.*)$")
FANOUT_ID = re.compile(r"(?<![A-Za-z0-9])[A-Z][A-Z0-9]*(?![A-Za-z0-9])")
SINGLE_UNIT_FANOUT = re.compile(r"^one unit,\s*because\s+\S")
PLAN_HEADING = re.compile(r"^##\s+Implementation Plan\s*$")
PLAN_SECTION_END = re.compile(r"^##\s")
PLAN_BEGIN = "<!-- SECTION:PLAN:BEGIN -->"
PLAN_END = "<!-- SECTION:PLAN:END -->"
DONE_WHEN_LINE = re.compile(r"^\s*Done when:\s*(.*)$")
PLACEHOLDER_TOKEN = re.compile(
    r"(?<![A-Za-z0-9_])(TBD|TODO|FIXME)(?![A-Za-z0-9_])"
    r"|(?<![A-Za-z0-9_?])\?\?\?(?![A-Za-z0-9_?])"
)
WORKFLOW_NODES = {
    "plan": (1, "Write the plan"),
    "plan-review": (2, "Review the plan"),
    "build": (3, "Build units with tests first"),
    "review": (4, "Review"),
    "verify": (5, "Verify and stop"),
    "commit": (6, "Hand off and commit once"),
}
NEXT_PHASE = {
    phase: LINEAR_PHASES[index + 1]
    for index, phase in enumerate(LINEAR_PHASES[:-1])
}
VERIFY_BRANCHES = ["step 1 plan defect", "step 3 build defect"]
MIN_UTC = datetime.min.replace(tzinfo=timezone.utc)

REPORT_COLUMNS = (
    ("id", 36, "<"),
    ("start", 24, "<"),
    ("end", 24, "<"),
    ("wall_s", 8, ">"),
    ("turns", 6, ">"),
    ("calls", 6, ">"),
    ("tool_s", 8, ">"),
    ("tokens", 8, ">"),
    ("cost", 8, ">"),
    ("compactions", 11, ">"),
    ("agents", None, "<"),
)


class RiglogError(Exception):
    """A problem reported on stderr and exit status 2."""


def ledger_dir() -> Path:
    override = os.environ.get("RIG_LOG_DIR")
    if override:
        return Path(override)
    state_home = os.environ.get("XDG_STATE_HOME")
    if state_home:
        return Path(state_home) / "rig" / "ledger"
    return Path.home() / ".local" / "state" / "rig" / "ledger"


def ledger_file() -> Path:
    return ledger_dir() / "events.jsonl"


def default_sessions_dir() -> Path:
    cwd = str(Path.cwd())
    slug = cwd[1:] if cwd.startswith("/") else cwd
    slug = slug.replace("/", "-")
    return Path.home() / ".pi" / "agent" / "sessions" / f"--{slug}--"


def _reject_constant(value: str):
    raise ValueError(f"{value} is not valid JSON")


def loads_strict(text: str) -> object:
    return json.loads(text, parse_constant=_reject_constant)


def json_error_detail(error: ValueError) -> str:
    return error.msg if isinstance(error, json.JSONDecodeError) else str(error)


def parse_ts(value: object) -> datetime | None:
    if not isinstance(value, str) or not value.strip():
        return None
    text = value.strip()
    if "T" not in text and " " not in text:
        return None
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def format_ts(value: datetime) -> str:
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def is_number(value: object) -> bool:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return False
    try:
        return math.isfinite(value)
    except OverflowError:
        return False


def number(value: object) -> int | float:
    return value if is_number(value) else 0


def counted_tokens(session: dict) -> int | float:
    return sum(session["tokens"].get(field, 0) for field in COUNTED_TOKEN_FIELDS)


def median_wall_minutes(sessions: list[dict]) -> int | float:
    if not sessions:
        return 0
    return round(statistics.median([session["wall_seconds"] / 60.0 for session in sessions]), 3)


def skip_shape_problem(phases: list[str], *, stored: bool) -> str | None:
    """Check a skip list; stored records may name legacy phases, a new mark may not."""
    allowed = (*SKIPPABLE_PHASES, *LEGACY_SKIPPABLE) if stored else SKIPPABLE_PHASES
    for phase in phases:
        if phase not in allowed:
            return (
                f"skipped phase {phase!r} is not skippable; "
                f"skip only {', '.join(allowed)}"
            )
    if len(set(phases)) != len(phases):
        return "skipped must list distinct phases; do not list a phase twice"
    legacy = stored and any(phase in LEGACY_PHASES for phase in phases)
    chain = LEGACY_CHAIN if legacy else LINEAR_PHASES
    ordered = [phase for phase in chain if phase in phases]
    if phases != ordered:
        return f"skipped must list phases in chain order: {','.join(ordered)}"
    return None


def skipped_problems(value: object) -> list[str]:
    if not isinstance(value, list) or not value:
        return [
            "skipped must be a non-empty list of phases drawn from "
            + ", ".join((*SKIPPABLE_PHASES, *LEGACY_SKIPPABLE))
        ]
    if any(not isinstance(item, str) for item in value):
        return ["skipped must contain only phase strings"]
    problem = skip_shape_problem(value, stored=True)
    if problem is None:
        return []
    return [problem]


def validate_record(record: object) -> list[str]:
    if not isinstance(record, dict):
        return ["expected one JSON object per line"]
    problems: list[str] = []
    schema = record.get("schema")
    if type(schema) is not int or schema not in (1, 2):
        problems.append("schema must be 1 or 2")
    if record.get("event") != "mark":
        problems.append('event must be "mark"')
    for key in ("ts", "phase", "task"):
        if key not in record:
            problems.append(f"missing required field {key}")
    if "phase" in record:
        phase = record.get("phase")
        if not isinstance(phase, str) or phase not in LEDGER_PHASES:
            problems.append(
                f"phase {phase!r} is not one of {', '.join(LEDGER_PHASES)}; use a listed phase"
            )
    if "ts" in record:
        ts = record.get("ts")
        if parse_ts(ts) is None:
            problems.append(f"ts {ts!r} is not an ISO timestamp; write a UTC ISO-8601 value")
    if "task" in record:
        task = record.get("task")
        if not isinstance(task, str) or not task.strip():
            problems.append("task must be a non-empty string such as TASK-60")
    if "unit" in record:
        unit = record.get("unit")
        if not isinstance(unit, str) or not unit.strip():
            problems.append("unit must be a non-empty string")
    if "status" in record:
        status = record.get("status")
        if not isinstance(status, str) or status not in STATUSES:
            problems.append(f"status {status!r} must be ok or fail")
    if "note" in record:
        note = record.get("note")
        if not isinstance(note, str):
            problems.append("note must be a string")
        elif len(note) > NOTE_LIMIT:
            problems.append(f"note is {len(note)} characters; keep it at {NOTE_LIMIT} or fewer")
    if "skipped" in record:
        problems.extend(skipped_problems(record.get("skipped")))
    if schema == 2:
        scope = record.get("scope")
        if not isinstance(scope, str) or not SCOPE_HEX.fullmatch(scope):
            problems.append("schema 2 requires scope as 64 lowercase hex characters")
        for key in ("resume", "terminal"):
            if key in record and record[key] is not True:
                problems.append(f"{key} must be true when present")
    else:
        for key in ("scope", "resume", "terminal"):
            if key in record:
                problems.append(f"{key} requires schema 2")
    extra = sorted(key for key in record if key not in LEDGER_KEYS)
    if extra:
        problems.append(
            f"unknown field {', '.join(extra)}; use only {', '.join(sorted(LEDGER_KEYS))}"
        )
    return problems


def ledger_check_regular(path: Path, info: os.stat_result) -> None:
    if not stat.S_ISREG(info.st_mode):
        raise RiglogError(
            f"ledger events path is not a regular file: {path}; fix RIG_LOG_DIR or remove the path"
        )


def read_ledger() -> tuple[list[dict], list[str]]:
    events = ledger_file()
    try:
        info = events.stat()
    except FileNotFoundError:
        return [], []
    except OSError as error:
        raise RiglogError(
            f"cannot read ledger {events}: {error}; check permissions or set RIG_LOG_DIR"
        ) from None
    ledger_check_regular(events, info)
    records: list[dict] = []
    problems: list[str] = []
    try:
        with events.open("r", encoding="utf-8") as handle:
            for index, raw in enumerate(handle, 1):
                line = raw.rstrip("\r\n")
                if not line.strip():
                    problems.append(f"line {index}: empty line; write one JSON object per line")
                    continue
                try:
                    record = loads_strict(line)
                except ValueError as error:
                    problems.append(
                        f"line {index}: invalid JSON ({json_error_detail(error)}); "
                        "write one JSON object per line with json.dumps"
                    )
                    continue
                issues = validate_record(record)
                if issues:
                    for issue in issues:
                        problems.append(f"line {index}: {issue}")
                    continue
                records.append(record)
    except FileNotFoundError:
        return [], []
    except UnicodeDecodeError:
        raise RiglogError(
            f"ledger is not UTF-8: {events}; rewrite events.jsonl as UTF-8"
        ) from None
    except OSError as error:
        raise RiglogError(
            f"cannot read ledger {events}: {error}; check permissions or set RIG_LOG_DIR"
        ) from None
    return records, problems


def require_ledger() -> list[dict]:
    records, problems = read_ledger()
    if problems:
        raise RiglogError(
            f"{problems[0]}; run `python3 -I tools/riglog.py check` to list all ledger problems"
        )
    return records


def split_trailing_stops(marks: list[dict]) -> tuple[list[dict], bool]:
    end = len(marks)
    while end > 0 and marks[end - 1]["phase"] == "stop":
        end -= 1
    return marks[:end], end != len(marks)


def unresolved_fail_returns(marks: list[dict]) -> list[str]:
    unresolved: set[str] = set()
    for mark in marks:
        phase = mark["phase"]
        if phase not in OWNING_RETURNS:
            continue
        if mark.get("status") == "fail":
            unresolved.add(phase)
        else:
            unresolved.discard(phase)
    return [phase for phase in STATUS_PHASES if phase in unresolved]


def advance_choices(phase: str) -> list[tuple[str, list[str]]]:
    if phase not in NEXT_PHASE:
        successor = LEGACY_NEXT.get(phase)
        return [(successor, [])] if successor is not None else []
    choices = [(NEXT_PHASE[phase], [])]
    index = LINEAR_PHASES.index(NEXT_PHASE[phase])
    skipped: list[str] = []
    while index < len(LINEAR_PHASES) and LINEAR_PHASES[index] in SKIPPABLE_PHASES:
        skipped.append(LINEAR_PHASES[index])
        index += 1
        choices.append((LINEAR_PHASES[index], list(skipped)))
    return choices


def phrase_list(items: list[str]) -> str:
    if not items:
        return ""
    if len(items) == 1:
        return items[0]
    return f"{', '.join(items[:-1])}, or {items[-1]}"


def choices_phrase(choices: list[tuple[str, list[str]]]) -> str:
    parts = []
    for target, skipped in choices:
        if skipped:
            parts.append(f"{target} with --skip {','.join(skipped)} and a non-empty --note")
        else:
            parts.append(target)
    return phrase_list(parts)


def skip_ban_reason(marks: list[dict]) -> str | None:
    if marks and marks[-1]["phase"] == "stop":
        return "--skip is rejected from a stopped state"
    base, _has_stop = split_trailing_stops(marks)
    if not base:
        return "--skip is rejected on a first mark"
    unresolved = unresolved_fail_returns(marks)
    if unresolved:
        return (
            f"--skip is rejected while the fail return on "
            f"{', '.join(unresolved)} is unresolved"
        )
    last = base[-1]
    if last["phase"] in OWNING_RETURNS and last.get("status") == "fail":
        return f"--skip is rejected on a fail return after failed {last['phase']}"
    return None


def first_mark_text(has_stop: bool) -> str:
    bootstrap = [phase for phase in LINEAR_PHASES if phase != "plan"]
    allowed = ["plan"] if has_stop else ["plan", "stop"]
    summary = (
        f"allowed next: {' or '.join(allowed)}, or any other phase in the chain "
        f"({', '.join(bootstrap)}) with a non-empty --note"
    )
    if has_stop:
        summary += " (--skip is rejected from a stopped state)"
    return summary


def allowed_advance_text(phase: str, marks: list[dict], has_stop: bool) -> str:
    choices = advance_choices(phase)
    ban = skip_ban_reason(marks)
    if ban:
        choices = [choice for choice in choices if not choice[1]]
    summary = f"allowed next: {choices_phrase(choices)}"
    if ban:
        summary += f" ({ban})"
    if not has_stop:
        summary += ", or stop at a stop condition"
    return summary


def allowed_next_text(marks: list[dict]) -> str:
    if scope_locked(marks):
        return scoped_allowed_next_text(marks)
    base, has_stop = split_trailing_stops(marks)
    if not base:
        return first_mark_text(has_stop)
    last = base[-1]
    phase = last["phase"]
    if phase == "commit":
        return "the task is done at commit; take no further mark"
    if phase in OWNING_RETURNS and last.get("status") == "fail":
        summary = (
            f"allowed next: {phrase_list(list(OWNING_RETURNS[phase]))} "
            f"({skip_ban_reason(marks)})"
        )
        if not has_stop:
            summary += ", or stop at a stop condition"
        return summary
    return allowed_advance_text(phase, marks, has_stop)


def mark_rejection(task_id: str, reason: str, marks: list[dict]) -> RiglogError:
    return RiglogError(
        f"{reason}; {allowed_next_text(marks)}; "
        f"run `python3 -I tools/riglog.py next --task {task_id}` to see the next node"
    )


def parse_skip_list(task_id: str, raw: str, marks: list[dict]) -> list[str]:
    pieces = [piece.strip() for piece in raw.split(",")]
    if not raw.strip() or any(not piece for piece in pieces):
        raise mark_rejection(
            task_id,
            f"--skip {raw!r} must list comma-separated phases such as plan-review",
            marks,
        )
    problem = skip_shape_problem(pieces, stored=False)
    if problem:
        raise mark_rejection(task_id, f"--skip {raw!r}: {problem}", marks)
    return pieces


def validate_stop(
    task_id: str, skip_raw: str | None, marks: list[dict]
) -> list[str]:
    if marks and marks[-1]["phase"] == "stop":
        raise mark_rejection(
            task_id, "stop is not legal as a second consecutive stop", marks
        )
    base, _has_stop = split_trailing_stops(marks)
    if base and base[-1]["phase"] == "commit":
        raise mark_rejection(
            task_id, "stop is not allowed after commit; the task is done", marks
        )
    if skip_raw is not None:
        raise mark_rejection(
            task_id, "stop is not a normal advance; --skip is rejected on stop", marks
        )
    return []


def check_skip_args(
    task_id: str,
    has_note: bool,
    skip_raw: str | None,
    marks: list[dict],
) -> list[str]:
    if skip_raw is None:
        return []
    ban = skip_ban_reason(marks)
    if ban:
        raise mark_rejection(task_id, ban, marks)
    if not has_note:
        raise mark_rejection(task_id, "--skip requires a non-empty --note", marks)
    return parse_skip_list(task_id, skip_raw, marks)


def validate_first_mark(
    task_id: str, phase: str, has_note: bool, marks: list[dict]
) -> list[str]:
    if phase == "plan":
        return []
    if not has_note:
        raise mark_rejection(
            task_id,
            f"a first mark of {phase!r} requires a non-empty --note naming the "
            "task's recorded phase chain; only plan and stop need no --note",
            marks,
        )
    return []


def validate_skip_gap(
    task_id: str,
    phase: str,
    last_phase: str,
    requested_skip: list[str],
    marks: list[dict],
) -> list[str]:
    for target, skipped in advance_choices(last_phase):
        if target != phase or not skipped:
            continue
        if requested_skip != skipped:
            expected = ",".join(skipped)
            provided = ",".join(requested_skip) if requested_skip else "(none)"
            raise mark_rejection(
                task_id,
                f"phase {phase!r} after {last_phase!r} requires --skip {expected} "
                f"with a non-empty --note; got --skip {provided}",
                marks,
            )
        return skipped
    raise mark_rejection(
        task_id, f"phase {phase!r} is not allowed after {last_phase!r}", marks
    )


def validate_advance(
    task_id: str,
    phase: str,
    last: dict,
    requested_skip: list[str],
    marks: list[dict],
) -> list[str]:
    last_phase = last["phase"]
    if last_phase == "commit":
        raise mark_rejection(
            task_id,
            f"phase {phase!r} is not allowed after commit; the task is done",
            marks,
        )
    if last_phase not in NEXT_PHASE:
        successor = LEGACY_NEXT.get(last_phase)
        if successor is None:
            raise mark_rejection(
                task_id,
                f"phase {phase!r} is not allowed after legacy phase {last_phase!r}; "
                f"the current chain is {' -> '.join(LINEAR_PHASES)}",
                marks,
            )
        if phase != successor:
            raise mark_rejection(
                task_id,
                f"phase {phase!r} is not allowed after legacy phase {last_phase!r}; "
                f"allowed next: {successor}",
                marks,
            )
        if requested_skip:
            raise mark_rejection(
                task_id,
                f"phase {phase!r} is the direct next phase after legacy phase {last_phase!r} "
                "and takes no --skip",
                marks,
            )
        return []
    if last_phase in OWNING_RETURNS and last.get("status") == "fail":
        if phase in OWNING_RETURNS[last_phase]:
            return []
        raise mark_rejection(
            task_id,
            f"phase {phase!r} is not an owning-node return after failed {last_phase}",
            marks,
        )
    if phase == NEXT_PHASE[last_phase]:
        if requested_skip:
            raise mark_rejection(
                task_id,
                f"phase {phase!r} is the direct next phase after {last_phase!r} "
                "and takes no --skip",
                marks,
            )
        return []
    return validate_skip_gap(task_id, phase, last_phase, requested_skip, marks)


def validate_mark(
    task_id: str,
    phase: str,
    note: str | None,
    skip_raw: str | None,
    marks: list[dict],
) -> list[str]:
    if phase == "stop":
        return validate_stop(task_id, skip_raw, marks)
    base, _has_stop = split_trailing_stops(marks)
    has_note = isinstance(note, str) and bool(note.strip())
    requested_skip = check_skip_args(task_id, has_note, skip_raw, marks)
    if not base:
        return validate_first_mark(task_id, phase, has_note, marks)
    return validate_advance(task_id, phase, base[-1], requested_skip, marks)


def scope_locked(marks: list[dict]) -> bool:
    return any(mark.get("schema") == 2 and mark.get("scope") for mark in marks)


def latest_scope(marks: list[dict]) -> str:
    for mark in reversed(marks):
        if mark.get("schema") == 2 and isinstance(mark.get("scope"), str):
            return mark["scope"]
    raise RiglogError("scope-locked task has no scope hash; run `riglog check`")


def correction_count(marks: list[dict]) -> int:
    return sum(
        1
        for mark in marks
        if mark.get("phase") in SCOPED_STATUS_PHASES and mark.get("status") == "fail"
    )


def correction_cap_reason(marks: list[dict]) -> str:
    return (
        f"global correction budget exhausted ({correction_count(marks)}/{MAX_CORRECTIONS}); "
        "start a new owner-requested task"
    )


def scoped_pending_phase(marks: list[dict]) -> str | None:
    base, _has_stop = split_trailing_stops(marks)
    if not base:
        return "plan"
    last = base[-1]
    if last["phase"] == "commit":
        return None
    if last.get("status") == "fail":
        return SCOPED_RETURNS.get(last["phase"])
    return NEXT_PHASE.get(last["phase"]) or LEGACY_NEXT.get(last["phase"])


def validate_scoped_mark(
    task_id: str,
    phase: str,
    note: str | None,
    skip_raw: str | None,
    marks: list[dict],
    *,
    resume: bool,
    terminal: bool,
) -> list[str]:
    base, has_stop = split_trailing_stops(marks)
    if base and base[-1]["phase"] == "commit":
        raise mark_rejection(task_id, "the task is done at commit; commit is terminal", marks)
    if phase == "stop":
        if has_stop:
            raise mark_rejection(task_id, "stop is not legal as a second consecutive stop", marks)
        if skip_raw is not None or resume:
            raise mark_rejection(task_id, "stop accepts neither --skip nor --resume", marks)
        return []
    if skip_raw is not None:
        raise mark_rejection(task_id, "--skip is disabled after scope lock", marks)
    if has_stop:
        if terminal:
            raise mark_rejection(task_id, "--terminal is accepted only on stop", marks)
        if not resume:
            raise mark_rejection(
                task_id,
                "scope-locked stop requires explicit --resume; automatic read-through is disabled",
                marks,
            )
        if marks[-1].get("terminal") is True:
            raise mark_rejection(
                task_id, "terminal stop cannot resume; start a new owner-requested task", marks
            )
        if correction_count(marks) >= MAX_CORRECTIONS:
            raise mark_rejection(task_id, correction_cap_reason(marks), marks)
        note_text = note.strip() if isinstance(note, str) else ""
        if not note_text.startswith("Owner resume:") or note_text == "Owner resume:":
            raise mark_rejection(
                task_id, "--resume requires a note of the form 'Owner resume: <reason>'", marks
            )
        pending = scoped_pending_phase(marks)
        if phase != pending:
            raise mark_rejection(
                task_id, f"resume must mark the pending phase {pending!r}, not {phase!r}", marks
            )
        return []
    if resume or terminal:
        raise mark_rejection(
            task_id, "--resume requires a generic stop; --terminal requires a stop mark", marks
        )
    if not base:
        raise mark_rejection(task_id, "a scope lock requires a prior plan mark", marks)
    if correction_count(marks) >= MAX_CORRECTIONS:
        raise mark_rejection(task_id, correction_cap_reason(marks), marks)
    last = base[-1]
    if last.get("status") == "fail":
        target = SCOPED_RETURNS.get(last["phase"])
        if phase != target:
            raise mark_rejection(
                task_id,
                f"phase {phase!r} is not an owning-node return after failed {last['phase']}; "
                f"allowed next: {target}",
                marks,
            )
        return []
    target = NEXT_PHASE.get(last["phase"]) or LEGACY_NEXT.get(last["phase"])
    if phase != target:
        raise mark_rejection(
            task_id, f"phase {phase!r} is not allowed after {last['phase']!r}; allowed next: {target}", marks
        )
    return []


def scoped_allowed_next_text(marks: list[dict]) -> str:
    base, has_stop = split_trailing_stops(marks)
    if base and base[-1]["phase"] == "commit":
        return "the task is done at commit; commit is terminal"
    if has_stop:
        if marks[-1].get("terminal") is True:
            return "terminal stop; start a new owner-requested task"
        if correction_count(marks) >= MAX_CORRECTIONS:
            return f"no further marks; {correction_cap_reason(marks)}"
        pending = scoped_pending_phase(marks)
        return (
            f"stopped; allowed next: mark {pending} --resume "
            "--note 'Owner resume: <reason>'"
        )
    if correction_count(marks) >= MAX_CORRECTIONS:
        return f"allowed next: stop; {correction_cap_reason(marks)}"
    pending = scoped_pending_phase(marks)
    return f"allowed next: {pending}, stop, or stop --terminal at an owner decision"


def cmd_mark(args: argparse.Namespace) -> int:
    if args.phase not in PHASES:
        raise RiglogError(
            f"unknown phase {args.phase!r}; use one of: {', '.join(PHASES)}"
        )
    if args.status is not None and args.status not in STATUSES:
        raise RiglogError(
            f"unknown status {args.status!r}; use {', '.join(STATUSES)}"
        )
    if args.note is not None and len(args.note) > NOTE_LIMIT:
        raise RiglogError(
            f"--note is {len(args.note)} characters; keep it at {NOTE_LIMIT} or fewer"
        )
    task = args.task.strip() if isinstance(args.task, str) else ""
    if not TASK_ID.fullmatch(task):
        raise RiglogError(
            f"--task {args.task!r} is not a task id of the form TASK-N; "
            "pass digits after TASK-, for example TASK-60"
        )
    records = require_ledger()
    task_marks = sorted_task_marks(records, task)
    locked = scope_locked(task_marks)
    locking = args.lock_scope
    status_phases = SCOPED_STATUS_PHASES if locked or locking else STATUS_PHASES
    if args.status is not None and args.phase not in status_phases:
        raise mark_rejection(
            task,
            f"--status {args.status!r} is accepted only on {', '.join(status_phases)}; "
            f"omit --status on phase {args.phase!r}",
            task_marks,
        )
    scope: str | None = None
    if locking:
        if locked:
            raise mark_rejection(task, "scope is already locked", task_marks)
        if args.phase != "plan-review" or args.status != "ok":
            raise mark_rejection(
                task, "--lock-scope requires `mark plan-review --status ok`", task_marks
            )
        if args.resume or args.terminal or args.skip is not None:
            raise mark_rejection(
                task, "--lock-scope cannot combine with --resume, --terminal, or --skip", task_marks
            )
        if correction_count(task_marks) >= MAX_CORRECTIONS:
            raise mark_rejection(task, correction_cap_reason(task_marks), task_marks)
        _path, text = load_task(Path.cwd(), task)
        problems = evaluate_plan(task, text, Path.cwd())
        if problems:
            raise RiglogError(f"{task}: plan gate fails: {problems[0]}; rerun check-plan")
        scope = compute_scope_hash(text)
        skipped = validate_mark(task, args.phase, args.note, args.skip, task_marks)
    elif locked:
        scope = latest_scope(task_marks)
        if not (args.phase == "stop" and args.terminal):
            verify_task_scope(task, task_marks)
        if args.phase == "plan-review" and args.status == "fail":
            raise mark_rejection(
                task,
                "post-lock plan defects require `mark stop --terminal`; plan cannot reopen",
                task_marks,
            )
        validate_scoped_mark(
            task,
            args.phase,
            args.note,
            args.skip,
            task_marks,
            resume=args.resume,
            terminal=args.terminal,
        )
        skipped = []
    else:
        if args.resume or args.terminal:
            raise mark_rejection(
                task, "--resume and --terminal require a schema-2 scope lock", task_marks
            )
        skipped = validate_mark(task, args.phase, args.note, args.skip, task_marks)
    record: dict = {
        "schema": 2 if locked or locking else 1,
        "event": "mark",
        "ts": format_ts(now_utc()),
        "phase": args.phase,
        "task": task,
    }
    if scope is not None:
        record["scope"] = scope
    if args.status is not None:
        record["status"] = args.status
    if args.note is not None:
        record["note"] = args.note
    if args.resume:
        record["resume"] = True
    if args.terminal:
        record["terminal"] = True
    if skipped:
        record["skipped"] = skipped
    line = json.dumps(record, allow_nan=False)
    directory = ledger_dir()
    events = ledger_file()
    try:
        directory.mkdir(parents=True, exist_ok=True)
        prefix = ""
        try:
            info = events.stat()
        except FileNotFoundError:
            info = None
        if info is not None:
            ledger_check_regular(events, info)
        with events.open("a+b") as handle:
            handle.seek(0, os.SEEK_END)
            if handle.tell() > 0:
                handle.seek(-1, os.SEEK_END)
                if handle.read(1) != b"\n":
                    prefix = "\n"
                handle.seek(0, os.SEEK_END)
            handle.write((prefix + line + "\n").encode("utf-8"))
    except RiglogError:
        raise
    except OSError as error:
        raise RiglogError(
            f"cannot append to ledger {events}: {error}; set RIG_LOG_DIR to a writable directory"
        ) from None
    print(line)
    return 0


def frontmatter_id(text: str) -> str | None:
    lines = text.splitlines()
    if not lines or lines[0].strip() != "---":
        return None
    for line in lines[1:]:
        if line.strip() == "---":
            return None
        match = re.match(r"^id:\s*(.+?)\s*$", line)
        if match:
            value = match.group(1).strip()
            if len(value) >= 2 and value[0] == value[-1] and value[0] in "'\"":
                value = value[1:-1]
            return value
    return None


def load_task(repo: Path, task_id: str) -> tuple[Path, str]:
    tasks = repo / "backlog" / "tasks"
    try:
        info = tasks.stat()
    except FileNotFoundError:
        raise RiglogError(
            f"no backlog/tasks directory at {tasks}; run from a repository root with backlog/tasks"
        ) from None
    except OSError as error:
        raise RiglogError(
            f"cannot read backlog/tasks directory {tasks}: {error}; check permissions"
        ) from None
    if not stat.S_ISDIR(info.st_mode):
        raise RiglogError(
            f"backlog/tasks is not a directory at {tasks}; run from a repository root with backlog/tasks"
        )
    try:
        paths = sorted(tasks.iterdir())
    except OSError as error:
        raise RiglogError(
            f"cannot list task directory {tasks}: {error}; check permissions"
        ) from None
    for path in paths:
        if path.suffix != ".md":
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            raise RiglogError(
                f"task file is not UTF-8: {path}; rewrite it as UTF-8"
            ) from None
        except OSError as error:
            raise RiglogError(
                f"cannot read task file {path}: {error}; check permissions and that it is a regular file"
            ) from None
        if frontmatter_id(text) == task_id:
            return path, text
    raise RiglogError(
        f"no task under {tasks} has frontmatter id {task_id}; pass an existing TASK-N"
    )


def find_graph_block(text: str) -> tuple[bool, list[str] | None, str | None]:
    lines = text.splitlines()
    start = None
    for index, line in enumerate(lines):
        if GRAPH_HEADING.match(line):
            start = index
            break
    if start is None:
        return False, None, None
    end = len(lines)
    for index in range(start + 1, len(lines)):
        if GRAPH_SECTION_END.match(lines[index]):
            end = index
            break
    section = lines[start + 1 : end]
    open_index = None
    for index, line in enumerate(section):
        if GRAPH_OPEN.match(line):
            open_index = index
            break
    if open_index is None:
        return True, None, "no fenced rig-graph block"
    body: list[str] = []
    for line in section[open_index + 1 :]:
        if GRAPH_CLOSE.match(line):
            return True, body, None
        body.append(line)
    return True, None, "unterminated rig-graph block"


def find_fanout(text: str) -> tuple[bool, str]:
    found = False
    value = ""
    for line in text.splitlines():
        match = FANOUT_LINE.match(line)
        if match:
            found = True
            value = match.group(1)
    return found, value


def parse_unit_line(line: str) -> tuple[str, dict[str, str], list[str]]:
    parts = [part.strip() for part in line.split(" | ")]
    label = (parts[0].strip() if parts else "") or "(missing id)"
    prefix = f"unit {label}"
    fields: dict[str, str] = {}
    problems: list[str] = []
    rest = parts[1:]

    def reject_segment(key: str, pos: int, segment: str) -> None:
        marker = key + "="
        if any(item.startswith(marker) for item in rest[pos:]):
            found = segment.split("=", 1)[0]
            problems.append(
                f"{prefix}: keys must appear in fixed order files, waits, check, isolation, turns; "
                f"found {found}= where {key}= belongs; reorder the fields"
            )
        else:
            problems.append(
                f"{prefix}: expected {key}= at field {pos + 2} in fixed order; "
                "write files, waits, check, isolation, turns"
            )

    index = 0
    for pos, key in enumerate(EXPECTED_KEYS):
        if index >= len(rest):
            problems.append(
                f"{prefix}: missing {key}= field; write all five fields in fixed order files, waits, check, isolation, turns"
            )
            return label, fields, problems
        segment = rest[index]
        marker = key + "="
        if key == "check":
            if not segment.startswith(marker):
                reject_segment(key, pos, segment)
                return label, fields, problems
            check_parts: list[str] = []
            while index < len(rest) and not rest[index].startswith("isolation="):
                candidate = rest[index]
                if any(
                    candidate.startswith(name + "=")
                    for name in EXPECTED_KEYS
                    if name != "check"
                ):
                    reject_segment("isolation", pos + 1, candidate)
                    return label, fields, problems
                check_parts.append(candidate)
                index += 1
            if len(check_parts) > 1:
                problems.append(
                    f"{prefix}: check must not contain ' | '; use a command without ' | '"
                )
                return label, fields, problems
            fields["check"] = check_parts[0][len(marker) :]
            continue
        if not segment.startswith(marker):
            reject_segment(key, pos, segment)
            return label, fields, problems
        fields[key] = segment[len(marker) :]
        index += 1
    if index < len(rest):
        problems.append(
            f"{prefix}: unexpected extra field {rest[index]!r}; keep exactly files, waits, check, isolation, turns"
        )
    return label, fields, problems


def parse_positive_int(value: str) -> int | None:
    if not re.fullmatch(r"\d+", value):
        return None
    try:
        parsed = int(value)
    except ValueError:
        return None
    return parsed if parsed > 0 else None


def parse_unit_fields(label: str, fields: dict[str, str]) -> tuple[dict, list[str]]:
    prefix = f"unit {label}"
    problems: list[str] = []
    files_value = fields.get("files", "")
    files: list[str] = []
    if not files_value.strip():
        problems.append(f"{prefix}: files is empty; list at least one comma-separated path")
    else:
        pieces = [piece.strip() for piece in files_value.split(",")]
        if any(not piece for piece in pieces):
            problems.append(
                f"{prefix}: files has an empty path; list comma-separated paths without gaps"
            )
        files = [piece for piece in pieces if piece]

    waits_value = fields.get("waits", "").strip()
    waits: list[str] = []
    if waits_value and waits_value != "none":
        pieces = [piece.strip() for piece in waits_value.split(",")]
        if any(not piece for piece in pieces):
            problems.append(
                f"{prefix}: waits has an empty unit id; list comma-separated unit IDs or none"
            )
        waits = [piece for piece in pieces if piece]
    elif not waits_value:
        problems.append(f"{prefix}: waits is empty; use none or comma-separated unit IDs")

    check_value = fields.get("check", "").strip()
    if not check_value:
        problems.append(f"{prefix}: check is empty; name the command that verifies the unit")

    isolation_value = fields.get("isolation", "").strip()
    if isolation_value not in ISOLATIONS:
        problems.append(
            f"{prefix}: isolation {isolation_value or '(empty)'!r} must be shared, worktree, or workspace; pick one"
        )

    turns_value = fields.get("turns", "").strip()
    turns = parse_positive_int(turns_value)
    if turns is None:
        problems.append(
            f"{prefix}: turns {turns_value!r} must be a positive integer; set turns to a number above 0"
        )

    unit = {
        "id": label,
        "files": files,
        "waits": waits,
        "check": check_value,
        "isolation": isolation_value,
        "turns": turns if turns is not None else 0,
    }
    return unit, problems


def build_units(
    task_id: str, block: list[str]
) -> tuple[list[dict], dict[str, dict], list[str]]:
    raw_lines = [line for line in block if line.strip()]
    if not raw_lines:
        return [], {}, [
            f"{task_id}: the rig-graph block has no units; add at least one unit line in the five-field format"
        ]
    problems: list[str] = []
    entries: list[tuple[str, dict[str, str]]] = []
    for raw in raw_lines:
        label, fields, parse_issues = parse_unit_line(raw)
        if parse_issues:
            problems.extend(parse_issues)
            continue
        entries.append((label, fields))
    units: list[dict] = []
    seen: dict[str, dict] = {}
    for label, fields in entries:
        prefix = f"unit {label}"
        unique = False
        if not UNIT_ID.fullmatch(label):
            problems.append(
                f"{prefix}: id must match [A-Z][A-Z0-9]* (one uppercase letter, then uppercase letters or digits); rename the unit"
            )
        elif label in seen:
            problems.append(
                f"{prefix}: duplicate unit id; give each unit a unique ID"
            )
        else:
            unique = True
        unit, field_problems = parse_unit_fields(label, fields)
        problems.extend(field_problems)
        unit["unique"] = unique
        units.append(unit)
        if unique:
            seen[label] = unit
    return units, seen, problems


def check_waits(units: list[dict], seen: dict[str, dict]) -> list[str]:
    problems: list[str] = []
    for unit in units:
        if not unit["unique"]:
            continue
        label = unit["id"]
        for wait in unit["waits"]:
            if wait == label:
                problems.append(
                    f"unit {label}: waits on itself; remove {label} from waits or set waits=none"
                )
            elif wait not in seen:
                problems.append(
                    f"unit {label}: waits on unknown unit {wait}; name only defined units or none"
                )
    return problems


def check_file_owners(units: list[dict]) -> list[str]:
    owners: dict[str, str] = {}
    problems: list[str] = []
    for unit in units:
        if not unit["unique"]:
            continue
        label = unit["id"]
        for path in unit["files"]:
            owner = owners.get(path)
            if owner is None:
                owners[path] = label
            elif owner != label:
                problems.append(
                    f"unit {label}: file {path} is already owned by unit {owner}; give each unit disjoint files"
                )
    return problems


def wait_edges(units: list[dict], seen: dict[str, dict]) -> dict[str, list[str]]:
    edges: dict[str, list[str]] = {label: [] for label in seen}
    for unit in units:
        if not unit["unique"]:
            continue
        label = unit["id"]
        for wait in unit["waits"]:
            if wait in seen and wait != label:
                edges[label].append(wait)
    return edges


def find_cycles(edges: dict[str, list[str]]) -> list[list[str]]:
    color = {label: 0 for label in edges}
    path: list[str] = []
    cycles: list[list[str]] = []
    for start in sorted(edges):
        if color[start] != 0:
            continue
        color[start] = 1
        path.append(start)
        stack: list[tuple[str, int]] = [(start, 0)]
        while stack:
            node, index = stack[-1]
            neighbors = edges.get(node, [])
            if index >= len(neighbors):
                stack.pop()
                path.pop()
                color[node] = 2
                continue
            neighbor = neighbors[index]
            stack[-1] = (node, index + 1)
            if neighbor not in color:
                continue
            if color[neighbor] == 0:
                color[neighbor] = 1
                stack.append((neighbor, 0))
                path.append(neighbor)
            elif color[neighbor] == 1:
                start_index = path.index(neighbor)
                cycles.append(path[start_index:] + [neighbor])
    return cycles


def check_cycles(units: list[dict], seen: dict[str, dict]) -> list[str]:
    edges = wait_edges(units, seen)
    problems: list[str] = []
    reported: set[frozenset[str]] = set()
    for cycle in find_cycles(edges):
        key = frozenset(cycle)
        if key in reported:
            continue
        reported.add(key)
        names = ", unit ".join(cycle[:-1])
        path = " -> ".join(cycle)
        problems.append(
            f"unit {names}: waits form a cycle {path}; remove one wait edge to break the cycle"
        )
    return problems


def single_unit_fanout_applies(units: list[dict], seen: dict[str, dict], text: str) -> bool:
    if not SINGLE_UNIT_FANOUT.match(text.strip()):
        return False
    if len(units) != 1 or len(seen) != 1:
        return False
    return not units[0]["waits"]


def check_fanout(
    task_id: str, units: list[dict], seen: dict[str, dict], text: str
) -> list[str]:
    has_fanout, fanout_text = find_fanout(text)
    if not has_fanout:
        return [
            f'{task_id}: missing Fan-out: line; add a line starting with "Fan-out: " listing every unit ID in wait order'
        ]
    if single_unit_fanout_applies(units, seen, fanout_text):
        return []
    problems: list[str] = []
    first: dict[str, int] = {}
    for position, token in enumerate(FANOUT_ID.findall(fanout_text)):
        if token not in first:
            first[token] = position
    for unit in units:
        if not unit["unique"]:
            continue
        label = unit["id"]
        if label not in first:
            problems.append(
                f"unit {label}: missing from the Fan-out: line; add it in wait-consistent order"
            )
    for unit in units:
        if not unit["unique"]:
            continue
        label = unit["id"]
        if label not in first:
            continue
        for wait in unit["waits"]:
            if wait not in seen or wait == label or wait not in first:
                continue
            if first[wait] >= first[label]:
                problems.append(
                    f"unit {label}: appears before waited-on unit {wait} in the Fan-out: line; list {wait} before {label}"
                )
    return problems


def parse_plan_graph(task_id: str, text: str) -> tuple[list[dict], list[str]]:
    found, block, block_error = find_graph_block(text)
    if not found:
        return [], [
            f"{task_id}: missing ### Graph heading; add a ### Graph section with a fenced rig-graph block"
        ]
    if block_error:
        return [], [
            f"{task_id}: {block_error}; add one fenced rig-graph block under ### Graph"
        ]
    if block is None:
        return [], [
            f"{task_id}: no fenced rig-graph block; add one fenced rig-graph block under ### Graph"
        ]
    units, seen, problems = build_units(task_id, block)
    problems.extend(check_waits(units, seen))
    problems.extend(check_file_owners(units))
    problems.extend(check_cycles(units, seen))
    problems.extend(check_fanout(task_id, units, seen, text))
    clean = [
        {
            "id": unit["id"],
            "files": unit["files"],
            "waits": unit["waits"],
            "check": unit["check"],
            "isolation": unit["isolation"],
            "turns": unit["turns"],
        }
        for unit in units
    ]
    return clean, problems


def plan_section(text: str) -> str | None:
    lines = text.splitlines()
    begin = None
    end = None
    for index, line in enumerate(lines):
        stripped = line.strip()
        if stripped == PLAN_BEGIN and begin is None:
            begin = index
        elif stripped == PLAN_END and begin is not None:
            end = index
            break
    if begin is not None and end is not None:
        return "\n".join(lines[begin + 1 : end])
    start = None
    for index, line in enumerate(lines):
        if PLAN_HEADING.match(line):
            start = index
            break
    if start is None:
        return None
    stop = len(lines)
    for index in range(start + 1, len(lines)):
        if PLAN_SECTION_END.match(lines[index]):
            stop = index
            break
    return "\n".join(lines[start + 1 : stop])


def canonical_scope_text(text: str) -> str:
    lines = [line.rstrip() for line in text.splitlines()]
    while lines and not lines[-1]:
        lines.pop()
    return "\n".join(lines) + "\n"


def compute_scope_hash(text: str) -> str:
    section = plan_section(text)
    if section is None:
        raise RiglogError("cannot lock scope: missing ## Implementation Plan")
    required = ("Goal:", "Scope:", "Requirements:", "Files:", "Units and waits:", "Checks:")
    missing = [
        field
        for field in required
        if not any(line.strip().startswith(field) for line in section.splitlines())
    ]
    if missing:
        raise RiglogError(f"cannot lock scope: readiness card missing {', '.join(missing)}")
    lines = text.splitlines()
    begins = [index for index, line in enumerate(lines) if line.strip() == AC_BEGIN]
    ends = [index for index, line in enumerate(lines) if line.strip() == AC_END]
    if len(begins) != 1 or len(ends) != 1 or begins[0] >= ends[0]:
        raise RiglogError("cannot lock scope: expected one AC:BEGIN/AC:END region")
    criteria: list[str] = []
    seen: set[str] = set()
    for line in lines[begins[0] + 1 : ends[0]]:
        if not line.strip():
            continue
        match = AC_LINE.fullmatch(line)
        if match is None:
            raise RiglogError(f"cannot lock scope: malformed acceptance criterion {line!r}")
        number, criterion = match.groups()
        if number in seen:
            raise RiglogError(f"cannot lock scope: duplicate acceptance criterion #{number}")
        seen.add(number)
        criteria.append(f"#{number} {criterion}")
    if not criteria:
        raise RiglogError("cannot lock scope: acceptance criteria are empty")
    material = (
        canonical_scope_text(section)
        + "<!-- ACCEPTANCE CRITERIA -->\n"
        + canonical_scope_text("\n".join(criteria))
    )
    return hashlib.sha256(material.encode("utf-8")).hexdigest()


def verify_task_scope(task_id: str, marks: list[dict]) -> None:
    _path, text = load_task(Path.cwd(), task_id)
    if compute_scope_hash(text) != latest_scope(marks):
        raise RiglogError(
            f"{task_id}: scope lock mismatch; restore the locked plan and AC text, "
            "or record `mark stop --terminal` and start a new owner-requested task"
        )


def unfenced_lines(section: str) -> list[str]:
    kept: list[str] = []
    fence_char = ""
    fence_length = 0
    for line in section.splitlines():
        stripped = line.lstrip()
        if not fence_char:
            match = re.match(r"^(`{3,}|~{3,})", stripped)
            if match:
                fence_char = match.group(1)[0]
                fence_length = len(match.group(1))
                continue
            kept.append(line)
            continue
        match = re.match(r"^(`{3,}|~{3,})\s*$", stripped)
        if match and match.group(1)[0] == fence_char and len(match.group(1)) >= fence_length:
            fence_char = ""
            fence_length = 0
    return kept


def strip_plan_code(section: str) -> str:
    text = "\n".join(unfenced_lines(section))
    return re.sub(r"`+[^`\n]*`+", "", text)


def done_when_problems(task_id: str, section: str) -> list[str]:
    value = None
    for line in unfenced_lines(section):
        match = DONE_WHEN_LINE.match(line)
        if match:
            value = match.group(1).strip()
            break
    if value is None:
        return [
            f"{task_id}: plan is missing a Done when: line; add one under ## Implementation Plan"
        ]
    if len(value) >= 2 and value.startswith("`") and value.endswith("`"):
        inner = value[1:-1]
        if "`" not in inner:
            value = inner.strip()
    if not value:
        return [
            f"{task_id}: Done when: is empty; write the command or read-back that proves the task is done"
        ]
    if re.fullmatch(r"<[^<>]*>", value):
        return [
            f"{task_id}: Done when: value {value!r} is a placeholder; write the real exit command or read-back"
        ]
    return []

def placeholder_problems(task_id: str, section: str) -> list[str]:
    scanned = strip_plan_code(section)
    seen: set[str] = set()
    problems: list[str] = []
    for match in PLACEHOLDER_TOKEN.finditer(scanned):
        token = match.group(0)
        if token in seen:
            continue
        seen.add(token)
        problems.append(
            f'{task_id}: plan section contains placeholder token "{token}"; replace it with the real value or quote it in backticks'
        )
    return problems


def opening_readiness_card(section: str) -> tuple[int, int] | None:
    lines = section.splitlines()
    for start, line in enumerate(lines):
        if line.strip() != "```text":
            continue
        for end in range(start + 1, len(lines)):
            if lines[end].strip() != "```":
                continue
            if any(item.startswith("Goal:") for item in lines[start + 1 : end]):
                return start, end
            break
    return None


def parse_budget_value(task_id: str, value: str) -> tuple[dict | None, list[str]]:
    pairs: list[tuple[str, str]] = []
    for part in (item.strip() for item in value.split(",")):
        if part.count("=") != 1:
            return None, [f"{task_id}: malformed Budget field {part!r}"]
        pairs.append(tuple(part.split("=", 1)))
    keys = [key for key, _value in pairs]
    if len(set(keys)) != len(keys):
        return None, [f"{task_id}: duplicate Budget key"]
    if len(pairs) != len(BUDGET_KEYS):
        return None, [f"{task_id}: Budget requires six fields: {', '.join(BUDGET_KEYS)}"]
    if set(keys) != set(BUDGET_KEYS):
        return None, [f"{task_id}: unknown or missing Budget keys; use {', '.join(BUDGET_KEYS)}"]
    if tuple(keys) != BUDGET_KEYS:
        return None, [f"{task_id}: Budget keys must use fixed order {', '.join(BUDGET_KEYS)}"]
    values = dict(pairs)
    result: dict = {"mode": values["mode"]}
    problems: list[str] = []
    if result["mode"] not in ("standard", "focused"):
        problems.append(f"{task_id}: Budget mode must be standard or focused")
    for key in BUDGET_KEYS[1:]:
        parsed = parse_positive_int(values[key])
        if parsed is None:
            problems.append(f"{task_id}: Budget {key} must be a positive integer")
        else:
            result[key] = parsed
    return result, problems


def parse_budget_declaration(task_id: str, section: str) -> tuple[dict | None, list[str]]:
    card = opening_readiness_card(section)
    declarations: list[tuple[str, str]] = []
    problems: list[str] = []
    for index, line in enumerate(section.splitlines()):
        match = BUDGET_DECLARATION.match(line)
        if match is None:
            continue
        if card is not None and card[0] < index < card[1]:
            declarations.append((match.group(1), match.group(2).strip()))
        else:
            problems.append(
                f"{task_id}: {match.group(1)}: must be inside the opening plan-readiness card"
            )
    if not declarations:
        return None, problems
    values: dict[str, str] = {}
    for key in ("Host", "Budget"):
        found = [value for name, value in declarations if name == key]
        if len(found) != 1:
            problems.append(
                f"{task_id}: {key}: must appear exactly once in the opening plan-readiness card"
            )
        else:
            values[key] = found[0]
    if problems:
        return None, problems
    if values["Host"] != "vibe":
        problems.append(f"{task_id}: Host must be vibe")
    budget, budget_problems = parse_budget_value(task_id, values["Budget"])
    return budget, problems + budget_problems


def vibe_sensitive_paths(repo: Path) -> set[str]:
    path = repo / "vibe" / "HARNESS.md"
    try:
        text = path.read_text(encoding="utf-8")
    except OSError as error:
        raise RiglogError(f"cannot read Vibe sensitive paths from {path}: {error}") from error
    marker = "## Owner-read gate and sensitive paths"
    if marker not in text:
        raise RiglogError(f"{path}: missing {marker}")
    body = text.split(marker, 1)[1].split("\n## ", 1)[0]
    paths = re.findall(r"^- `([^`]+)`:", body, re.MULTILINE)
    if not paths:
        raise RiglogError(f"{path}: sensitive-path list is empty")
    return {posixpath.normpath(item) for item in paths}


def budget_problems(
    task_id: str, section: str, units: list[dict], repo: Path
) -> list[str]:
    budget, problems = parse_budget_declaration(task_id, section)
    if budget is None or problems:
        return problems
    graph_turns = sum(unit["turns"] for unit in units)
    if graph_turns > budget["turns"]:
        problems.append(
            f"{task_id}: graph turns {graph_turns} exceed Budget turns {budget['turns']}"
        )
    if budget["children"] < budget["reviews"] + budget["corrections"]:
        problems.append(
            f"{task_id}: Budget children must be at least reviews plus corrections"
        )
    if budget["mode"] == "standard":
        return problems
    if len(units) != 1:
        problems.append(f"{task_id}: focused mode requires exactly one graph unit")
    for key, limit in (("children", 4), ("turns", 40), ("minutes", 30), ("corrections", 1)):
        if budget[key] > limit:
            problems.append(f"{task_id}: focused {key}={budget[key]} exceeds {limit}")
    if budget["reviews"] != 2:
        problems.append(f"{task_id}: focused reviews must be 2 (plan and diff)")
    if problems:
        return problems
    sensitive = vibe_sensitive_paths(repo)
    for unit in units:
        for name in unit["files"]:
            if posixpath.normpath(name) in sensitive:
                problems.append(
                    f"{task_id}: focused mode refuses sensitive file {name}; use standard mode"
                )
    return problems


def evaluate_plan(task_id: str, text: str, repo: Path | None = None) -> list[str]:
    units, problems = parse_plan_graph(task_id, text)
    section = plan_section(text)
    if section is None:
        problems.append(
            f"{task_id}: missing ## Implementation Plan section; add the plan and its Done when: line"
        )
        return problems
    problems.extend(done_when_problems(task_id, section))
    problems.extend(placeholder_problems(task_id, section))
    problems.extend(
        budget_problems(task_id, section, units, repo if repo is not None else Path.cwd())
    )
    return problems


def cmd_check_plan(args: argparse.Namespace) -> int:
    repo = Path.cwd()
    _path, text = load_task(repo, args.task)
    problems = evaluate_plan(args.task, text, repo)
    if problems:
        for problem in problems:
            print(problem, file=sys.stderr)
        return 1
    return 0


def node_payload(task_id: str, phase: str) -> dict:
    step, title = WORKFLOW_NODES[phase]
    return {
        "task": task_id,
        "state": "next",
        "step": step,
        "phase": phase,
        "title": title,
        "mark": phase,
        "failed": False,
        "branches": [],
        "reason": "",
        "note": "",
        "problems": [],
    }


def stopped_payload(task_id: str, phase: str, reason: str) -> dict:
    payload = node_payload(task_id, phase)
    payload["state"] = "stopped"
    payload["mark"] = None
    payload["reason"] = reason
    return payload


def sorted_task_marks(records: list[dict], task_id: str) -> list[dict]:
    return sorted(
        (record for record in records if record["task"] == task_id),
        key=lambda record: parse_ts(record["ts"]) or MIN_UTC,
    )


def base_next_state(task_id: str, marks: list[dict]) -> dict:
    if not marks:
        return node_payload(task_id, "plan")
    last = marks[-1]
    phase = last["phase"]
    fail_count = sum(
        1 for mark in marks if mark["phase"] == phase and mark.get("status") == "fail"
    )
    if phase == "plan-review" and last.get("status") == "fail":
        if fail_count >= 2:
            return stopped_payload(
                task_id, "plan-review", "plan-review must-fix cap reached"
            )
        return node_payload(task_id, "plan")
    if phase == "review" and last.get("status") == "fail":
        if fail_count >= 2:
            return stopped_payload(task_id, "review", "review must-fix cap reached")
        return node_payload(task_id, "build")
    if phase == "verify" and last.get("status") == "fail":
        payload = node_payload(task_id, "verify")
        payload["failed"] = True
        payload["mark"] = None
        payload["branches"] = list(VERIFY_BRANCHES)
        return payload
    if phase == "commit":
        payload = node_payload(task_id, "commit")
        payload["state"] = "done"
        payload["mark"] = None
        return payload
    target = NEXT_PHASE.get(phase) or LEGACY_NEXT.get(phase)
    if target is None:
        raise RiglogError(
            f"task mark phase {phase!r} has no next workflow node; "
            "run `python3 -I tools/riglog.py check` to inspect the ledger"
        )
    return node_payload(task_id, target)


def scoped_next_state(task_id: str, marks: list[dict]) -> dict:
    base, has_stop = split_trailing_stops(marks)
    if not base:
        return node_payload(task_id, "plan")
    last = base[-1]
    count = correction_count(marks)
    capped = count >= MAX_CORRECTIONS
    pending = scoped_pending_phase(marks)
    if last["phase"] == "commit":
        payload = node_payload(task_id, "commit")
        payload["state"] = "done"
        payload["mark"] = None
    elif capped and last.get("status") == "fail":
        payload = stopped_payload(task_id, last["phase"], correction_cap_reason(marks))
    elif last.get("status") == "fail" and pending is not None:
        payload = node_payload(task_id, pending)
        payload["failed"] = True
        payload["mark"] = None
        payload["branches"] = ["step 3 build defect"]
        payload["scoped"] = True
        payload["corrections"] = count
    elif pending is not None:
        payload = node_payload(task_id, pending)
    else:
        raise RiglogError(f"task mark phase {last['phase']!r} has no scoped successor")
    if not has_stop:
        return payload
    note = marks[-1].get("note") if isinstance(marks[-1].get("note"), str) else ""
    if payload["state"] == "done":
        return payload
    payload["state"] = "stopped"
    payload["mark"] = None
    payload["note"] = note
    if marks[-1].get("terminal") is True:
        payload["reason"] = "terminal stop; start a new owner-requested task"
    elif capped:
        payload["reason"] = correction_cap_reason(marks)
    else:
        payload["reason"] = "stop condition reached; explicit owner resume required"
        payload["resume"] = pending
        payload["scoped"] = True
    return payload


def next_state(task_id: str, marks: list[dict]) -> dict:
    if scope_locked(marks):
        return scoped_next_state(task_id, marks)
    base, has_stop = split_trailing_stops(marks)
    payload = base_next_state(task_id, base)
    if not has_stop:
        return payload
    note = marks[-1].get("note") if isinstance(marks[-1].get("note"), str) else ""
    if payload["state"] == "stopped":
        payload["note"] = note
        return payload
    if payload["state"] == "done":
        return payload
    payload["state"] = "stopped"
    payload["reason"] = "stop condition reached"
    payload["note"] = note
    return payload


def verify_failure_text(task_id: str, script: Path, branches: list[str]) -> str:
    commands = [
        f"python3 -I {script} mark {phase} --task {task_id}"
        for phase in OWNING_RETURNS["verify"]
    ]
    return (
        f"; verify failed: fix the owning node ({phrase_list(branches)})"
        f"; record one of: {phrase_list(commands)}"
        "; review runs again before verify"
    )


def cmd_next(args: argparse.Namespace) -> int:
    repo = Path.cwd()
    _path, text = load_task(repo, args.task)
    records = require_ledger()
    task_marks = sorted_task_marks(records, args.task)
    terminal_stop = bool(
        task_marks
        and task_marks[-1]["phase"] == "stop"
        and task_marks[-1].get("terminal") is True
    )
    if scope_locked(task_marks) and not terminal_stop:
        verify_task_scope(args.task, task_marks)
    payload = next_state(args.task, task_marks)
    gate_applies = payload["state"] == "next" and payload["step"] in (1, 2)
    if gate_applies:
        problems = evaluate_plan(args.task, text, repo)
        if problems:
            gate = node_payload(args.task, "plan")
            gate["state"] = "gate"
            gate["problems"] = problems
            if args.json:
                print(json.dumps(gate, allow_nan=False))
            else:
                print(
                    f"{args.task}: plan gate fails; fix the plan and rerun check-plan {args.task}"
                )
                for problem in problems:
                    print(problem, file=sys.stderr)
            return 1
    if args.json:
        print(json.dumps(payload, allow_nan=False))
        return 0
    script = Path(__file__).resolve()
    if payload["state"] == "next":
        if payload["failed"] and payload["branches"]:
            if payload.get("scoped"):
                line = (
                    f"{args.task}: next step {payload['step']} {payload['title']}; "
                    f"global corrections {payload['corrections']}/{MAX_CORRECTIONS} used; "
                    f"record: python3 -I {script} mark {payload['phase']} --task {args.task}"
                )
            else:
                line = (
                    f"{args.task}: next step {payload['step']} {payload['title']}"
                    + verify_failure_text(args.task, script, payload["branches"])
                )
            print(line)
            return 0
        line = (
            f"{args.task}: next step {payload['step']} {payload['title']}; "
            f"record: python3 -I {script} mark {payload['mark']} --task {args.task}"
        )
        print(line)
        return 0
    if payload["state"] == "done":
        print(f"{args.task}: done at step 6 (commit marked).")
        return 0
    line = f"{args.task}: stopped; {payload['reason']}"
    if payload.get("resume"):
        line += (
            f"; explicit owner resume: python3 -I {script} mark {payload['resume']} "
            f"--task {args.task} --resume --note 'Owner resume: <reason>'"
        )
    elif payload.get("scoped"):
        line += "; automatic resume is disabled"
    elif payload["failed"] and payload["branches"]:
        line += verify_failure_text(args.task, script, payload["branches"])
    elif payload["mark"]:
        line += (
            f"; resume: python3 -I {script} mark {payload['mark']} --task {args.task}"
        )
    if payload["note"]:
        line += f"; note: {payload['note']}"
    print(line)
    return 0


def resolve_sessions(args: argparse.Namespace) -> tuple[Path, bool]:
    if args.sessions:
        directory = Path(args.sessions)
        if not directory.is_dir():
            raise RiglogError(
                f"sessions directory does not exist: {directory}; pass --sessions with an existing directory"
            )
        return directory, False
    directory = default_sessions_dir()
    return directory, not directory.is_dir()


def timestamp_of(obj: dict) -> tuple[datetime | None, str | None]:
    raw_ts = obj.get("timestamp") if isinstance(obj.get("timestamp"), str) else None
    dt = parse_ts(raw_ts) if raw_ts is not None else None
    if dt is not None:
        return dt, raw_ts
    message = obj.get("message")
    if isinstance(message, dict):
        nested = message.get("timestamp")
        # pi message lines also carry an epoch-millisecond timestamp.
        if is_number(nested):
            try:
                dt = datetime.fromtimestamp(nested / 1000.0, timezone.utc)
            except (ValueError, OverflowError, OSError):
                dt = None
    return dt, None


def new_metrics() -> dict:
    return {
        "tokens": {field: 0 for field in TOKEN_FIELDS},
        "assistant_turns": 0,
        "tool_calls": 0,
        "tool_ms": 0.0,
        "cost": 0.0,
        "compactions": 0,
        "agent_counts": {},
    }


def add_usage(metrics: dict, usage: object) -> None:
    if not isinstance(usage, dict):
        return
    for field in TOKEN_FIELDS:
        metrics["tokens"][field] += number(usage.get(field))
    cost_obj = usage.get("cost")
    if isinstance(cost_obj, dict):
        metrics["cost"] += number(cost_obj.get("total"))


def add_tool_call(metrics: dict, block: dict) -> None:
    metrics["tool_calls"] += 1
    if block.get("name") != "Agent":
        return
    subtype = "unknown"
    arguments = block.get("arguments")
    if isinstance(arguments, dict):
        raw_sub = arguments.get("subagent_type")
        if isinstance(raw_sub, str) and raw_sub.strip():
            subtype = raw_sub
    counts = metrics["agent_counts"]
    counts[subtype] = counts.get(subtype, 0) + 1


def add_assistant_message(metrics: dict, message: dict) -> None:
    metrics["assistant_turns"] += 1
    add_usage(metrics, message.get("usage"))
    content = message.get("content")
    if not isinstance(content, list):
        return
    for block in content:
        if isinstance(block, dict) and block.get("type") == "toolCall":
            add_tool_call(metrics, block)


def add_tool_result(metrics: dict, message: dict, obj: dict) -> None:
    duration = message.get("durationMs")
    if not is_number(duration):
        duration = obj.get("durationMs")
    if is_number(duration):
        metrics["tool_ms"] += float(duration)


def add_session_event(metrics: dict, obj: dict) -> None:
    kind = obj.get("type")
    if kind == "compaction":
        metrics["compactions"] += 1
        return
    if kind != "message":
        return
    message = obj.get("message")
    if not isinstance(message, dict):
        return
    role = message.get("role")
    if role == "assistant":
        add_assistant_message(metrics, message)
    elif role == "toolResult":
        add_tool_result(metrics, message, obj)


def parse_session_file(
    path: Path,
) -> tuple[str, dict | None, datetime | None, int]:
    metrics = new_metrics()
    header: dict | None = None
    header_start_dt: datetime | None = None
    header_start_raw: str | None = None
    earliest_event: tuple[datetime, str | None] | None = None
    end_dt: datetime | None = None
    end_raw: str | None = None
    bad = 0
    try:
        with path.open("rb") as handle:
            for raw_line in handle:
                try:
                    line = raw_line.decode("utf-8")
                except UnicodeDecodeError:
                    bad += 1
                    continue
                if not line.strip():
                    continue
                try:
                    obj = loads_strict(line)
                except ValueError:
                    bad += 1
                    continue
                if not isinstance(obj, dict):
                    bad += 1
                    continue
                if header is None and obj.get("type") == "session":
                    header = obj
                    raw_header = header.get("timestamp")
                    header_start_dt = parse_ts(raw_header)
                    header_start_raw = (
                        raw_header
                        if isinstance(raw_header, str) and header_start_dt is not None
                        else None
                    )
                    if header.get("parentSession"):
                        return "child", None, header_start_dt, bad
                dt, raw_ts = timestamp_of(obj)
                if dt is not None:
                    if earliest_event is None or dt < earliest_event[0]:
                        earliest_event = (dt, raw_ts)
                    if end_dt is None or dt > end_dt:
                        end_dt = dt
                        end_raw = raw_ts if raw_ts is not None else format_ts(dt)
                add_session_event(metrics, obj)
    except OSError as error:
        raise RiglogError(f"cannot read session file {path}: {error}") from None

    if header is None:
        return "bad", None, None, bad + 1

    start_dt = header_start_dt
    start_raw = header_start_raw
    if start_dt is None and earliest_event is not None:
        start_dt, raw = earliest_event
        start_raw = raw if raw is not None else format_ts(start_dt)
    if end_dt is None:
        end_dt = start_dt
        end_raw = start_raw if isinstance(start_raw, str) else None
    if start_dt is None:
        start_dt = end_dt

    session_id = header.get("id")
    if not isinstance(session_id, str) or not session_id:
        session_id = path.stem
    cwd = header.get("cwd")
    if not isinstance(cwd, str):
        cwd = ""

    wall = 0.0
    if start_dt is not None and end_dt is not None:
        wall = round(max(0.0, (end_dt - start_dt).total_seconds()), 3)
    start_text = (
        start_raw
        if isinstance(start_raw, str)
        else (format_ts(start_dt) if start_dt is not None else "")
    )
    end_text = (
        end_raw
        if isinstance(end_raw, str)
        else (format_ts(end_dt) if end_dt is not None else "")
    )
    session = {
        "id": session_id,
        "cwd": cwd,
        "start": start_text,
        "end": end_text,
        "wall_seconds": wall,
        "assistant_turns": metrics["assistant_turns"],
        "tool_calls": metrics["tool_calls"],
        "tool_seconds": round(metrics["tool_ms"] / 1000.0, 3),
        "tokens": metrics["tokens"],
        "cost": round(metrics["cost"], 6),
        "compactions": metrics["compactions"],
        "agent_calls": {
            key: metrics["agent_counts"][key]
            for key in sorted(metrics["agent_counts"])
        },
        "bad_lines": bad,
    }
    return "top", session, start_dt, bad


def scan_sessions(
    directory: Path, missing: bool
) -> tuple[list[tuple[dict, datetime]], list[datetime | None], int]:
    if missing:
        return [], [], 0
    try:
        files = sorted(path for path in directory.rglob("*.jsonl") if path.is_file())
    except OSError as error:
        raise RiglogError(
            f"cannot list sessions directory {directory}: {error}; check permissions"
        ) from None
    top: list[tuple[dict, datetime]] = []
    children: list[datetime | None] = []
    skipped = 0
    for path in files:
        kind, session, start_dt, bad = parse_session_file(path)
        skipped += bad
        if kind == "child":
            children.append(start_dt)
        elif kind == "top" and session is not None:
            start_key = start_dt or MIN_UTC
            top.append((session, start_key))
    return top, children, skipped


def group_marks(records: list[dict]) -> dict:
    grouped: dict[str, list[dict]] = {}
    for record in records:
        grouped.setdefault(record["task"], []).append(record)
    result: dict[str, dict] = {}
    for task in sorted(grouped):
        events = sorted(
            ((parse_ts(item["ts"]), item) for item in grouped[task]),
            key=lambda pair: pair[0],
        )
        phases = [item["phase"] for _dt, item in events]
        plan_dt = None
        commit_dt = None
        for dt, item in events:
            if item["phase"] == "plan" and plan_dt is None:
                plan_dt = dt
            if item["phase"] == "commit" and plan_dt is not None:
                commit_dt = dt
        elapsed = None
        if plan_dt is not None and commit_dt is not None:
            elapsed = round(max(0.0, (commit_dt - plan_dt).total_seconds()), 3)
        result[task] = {"phases": phases, "elapsed_seconds": elapsed}
    return result


def format_report_row(cells: list[object]) -> str:
    parts: list[str] = []
    for (_label, width, align), cell in zip(REPORT_COLUMNS, cells):
        text = str(cell)
        if width is not None:
            text = text.rjust(width) if align == ">" else text.ljust(width)
        parts.append(text)
    return " ".join(parts).rstrip()


def cmd_report(args: argparse.Namespace) -> int:
    directory, missing = resolve_sessions(args)
    limit = DEFAULT_LIMIT if args.limit is None else args.limit
    if limit <= 0:
        raise RiglogError(
            f"--limit must be a positive integer; got {limit}"
        )
    records = require_ledger()
    top, children, skipped = scan_sessions(directory, missing)
    top.sort(key=lambda item: (item[1], item[0]["id"]))
    selected = top[-limit:] if top else []
    sessions = [session for session, _key in selected]
    all_sessions = [session for session, _key in top]
    marks = group_marks(records)
    if args.json:
        print(
            json.dumps(
                {"sessions": sessions, "child_sessions": len(children), "marks": marks},
                allow_nan=False,
            )
        )
        if missing:
            print(f"sessions: {directory} (missing)", file=sys.stderr)
        return 0

    if missing:
        print(
            f"sessions: {directory} (missing; 0 top-level, {len(children)} child, {skipped} skipped line(s))"
        )
    else:
        print(
            f"sessions: {directory} ({len(top)} top-level, {len(children)} child, {skipped} skipped line(s))"
        )
    print(f"median wall: {median_wall_minutes(all_sessions)} min")
    print(format_report_row([label for label, _width, _align in REPORT_COLUMNS]))
    for session in sessions:
        agents = (
            ",".join(f"{key}={value}" for key, value in session["agent_calls"].items())
            or "-"
        )
        print(
            format_report_row(
                [
                    session["id"],
                    session["start"],
                    session["end"],
                    session["wall_seconds"],
                    session["assistant_turns"],
                    session["tool_calls"],
                    session["tool_seconds"],
                    counted_tokens(session),
                    session["cost"],
                    session["compactions"],
                    agents,
                ]
            )
        )
    if marks:
        print(f"marks: {len(marks)} task(s)")
        for task, group in marks.items():
            elapsed = (
                "n/a"
                if group["elapsed_seconds"] is None
                else f"{group['elapsed_seconds']}s"
            )
            print(
                f"  {task}  phases: {' -> '.join(group['phases'])}  elapsed: {elapsed}"
            )
    else:
        print("marks: 0 task(s)")
    return 0


def cmd_brief(args: argparse.Namespace) -> int:
    directory, missing = resolve_sessions(args)
    records = require_ledger()
    top, children, _skipped = scan_sessions(directory, missing)
    cutoff = now_utc() - timedelta(days=BRIEF_DAYS)
    recent = [session for session, start_dt in top if start_dt >= cutoff]
    recent_children = [
        start_dt for start_dt in children if start_dt is not None and start_dt >= cutoff
    ]
    tasks = {record["task"] for record in records}
    median_minutes = median_wall_minutes(recent)
    tokens_total = sum(counted_tokens(session) for session in recent)
    cost_total = round(sum(session["cost"] for session in recent), 6)
    payload = {
        "marks": len(records),
        "sessions": len(recent),
        "child_sessions": len(recent_children),
        "tasks": len(tasks),
        "median_wall_minutes": median_minutes,
        "tokens": tokens_total,
        "cost": cost_total,
        "ledger": str(ledger_dir()),
    }
    if args.json:
        print(json.dumps(payload, allow_nan=False))
        if missing:
            print(f"sessions: {directory} (missing)", file=sys.stderr)
        return 0
    line = (
        f"riglog: {payload['marks']} mark(s), {payload['sessions']} session(s) in {BRIEF_DAYS}d, "
        f"{payload['child_sessions']} child session(s) in {BRIEF_DAYS}d, {payload['tasks']} task(s), "
        f"median {payload['median_wall_minutes']} min, {payload['tokens']} tokens, "
        f"cost {payload['cost']}; ledger: {payload['ledger']}"
    )
    if missing:
        line += f"; sessions: {directory} (missing)"
    print(line)
    return 0


def cmd_graph(args: argparse.Namespace) -> int:
    repo = Path.cwd()
    _path, text = load_task(repo, args.task)
    records = require_ledger()
    units, problems = parse_plan_graph(args.task, text)
    if problems:
        raise RiglogError(
            f"invalid plan graph: {problems[0]}; run check-plan {args.task} for details"
        )
    task_marks = sorted_task_marks(records, args.task)
    known = {unit["id"] for unit in units}
    edges = [
        {"from": wait, "to": unit["id"]}
        for unit in units
        for wait in unit["waits"]
        if wait in known and wait != unit["id"]
    ]
    if args.json:
        print(
            json.dumps(
                {"units": units, "edges": edges, "marks": task_marks},
                allow_nan=False,
            )
        )
        return 0
    lines = ["```mermaid", "flowchart LR"]
    for index, record in enumerate(task_marks):
        label = " ".join(f"{record['task']} {record['phase']}".split()).replace('"', "'")
        lines.append(f'  mark{index}["{label}"]')
    for index in range(len(task_marks) - 1):
        lines.append(f"  mark{index} --> mark{index + 1}")
    for unit in units:
        unit_id = unit["id"]
        lines.append(f'  {unit_id}["{unit_id}"]')
    for edge in edges:
        lines.append(f"  {edge['from']} --> {edge['to']}")
    lines.append("```")
    print("\n".join(lines))
    return 0


def cmd_check(args: argparse.Namespace) -> int:
    records, problems = read_ledger()
    if problems:
        for problem in problems:
            print(problem, file=sys.stderr)
        return 1
    print(f"ledger: {len(records)} event(s), 0 problem(s)")
    return 0


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(prog="riglog", description=__doc__.splitlines()[0])
    commands = parser.add_subparsers(dest="command", required=True)

    mark = commands.add_parser("mark", help="append one phase mark to the ledger")
    mark.add_argument("phase")
    mark.add_argument("--task", required=True)
    mark.add_argument("--skip")
    mark.add_argument("--status")
    mark.add_argument("--note")
    mark.add_argument("--lock-scope", action="store_true")
    mark.add_argument("--resume", action="store_true")
    mark.add_argument("--terminal", action="store_true")

    check_plan = commands.add_parser(
        "check-plan", help="validate a task's ### Graph rig-graph block"
    )
    check_plan.add_argument("task")

    report = commands.add_parser("report", help="report session and ledger metrics")
    report.add_argument("--json", action="store_true")
    report.add_argument("--sessions", metavar="DIR")
    report.add_argument("--limit", type=int)

    brief = commands.add_parser("brief", help="print a one-line speed summary")
    brief.add_argument("--json", action="store_true")
    brief.add_argument("--sessions", metavar="DIR")

    graph = commands.add_parser(
        "graph", help="print the task graph as Mermaid or JSON"
    )
    graph.add_argument("--task", required=True)
    graph.add_argument("--json", action="store_true")

    next_cmd = commands.add_parser(
        "next", help="print the next workflow node from task marks"
    )
    next_cmd.add_argument("--task", required=True)
    next_cmd.add_argument("--json", action="store_true")

    commands.add_parser("check", help="validate every ledger line")

    args = parser.parse_args(argv)
    try:
        if args.command == "mark":
            return cmd_mark(args)
        if args.command == "check-plan":
            return cmd_check_plan(args)
        if args.command == "report":
            return cmd_report(args)
        if args.command == "brief":
            return cmd_brief(args)
        if args.command == "graph":
            return cmd_graph(args)
        if args.command == "next":
            return cmd_next(args)
        return cmd_check(args)
    except (RiglogError, OSError, UnicodeDecodeError, ValueError, OverflowError) as error:
        print(f"riglog: {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
