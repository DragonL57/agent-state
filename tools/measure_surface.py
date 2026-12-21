#!/usr/bin/env python3
"""Measure the pi API request surface for this clone without touching the home.

A local mock server captures the first request from a throwaway pi session. The
throwaway home copies the small host files and symlinks the large read-only
directories, while `settings.json` and `subagents.json` come from the tracked
hosts/pi files merged over the home copies. The tracked launcher's two env
defaults apply unless the caller already set them, matching the launcher.

Prints JSON counts as ``name: value`` lines, plus the recorded baseline for
comparison. Exit 1 on a setup or pi failure.
"""
from __future__ import annotations

import http.server
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TRACKED = ROOT / "hosts" / "pi"
BASELINE = {
    "tools": 101,
    "tool_chars": 151643,
    "message_chars": 21789,
    "body_chars": 173580,
}
SKIP_HOME_ENTRIES = {"settings.json", "subagents.json", "mcp-adapter.json", "models.json", "sessions"}
LINK_HOME_DIRS = ("install", "npm", "agents", "skills", "prompts", "bin", "git")
ENV_DEFAULTS = ("MCP_DIRECT_TOOLS", "PI_BG_FEATURES")


def _load_state():
    path = ROOT / "tools" / "state.py"
    spec = importlib.util.spec_from_file_location("agent_state_state", path)
    if spec is None or spec.loader is None:
        raise SystemExit(f"measure_surface: cannot load {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    module._bind(ROOT)
    return module


STATE = _load_state()


def _merged_json(kind: str, home: Path) -> dict:
    try:
        plan = STATE._json_plan(kind, home, ROOT)
        if plan is not None:
            return plan[1]
        return STATE._read_json_object(home / kind) or {}
    except STATE.StateError as error:
        raise SystemExit(f"measure_surface: {error}") from error


def _launcher_defaults() -> dict[str, str]:
    launcher = TRACKED / "bin" / "pi"
    if not launcher.exists():
        return {}
    text = launcher.read_text()
    defaults = {}
    for name in ENV_DEFAULTS:
        match = re.search(rf'^:\s*"\${{\s*{name}=([^}}]+)\}}"', text, re.M)
        if match is None:
            raise SystemExit(f"measure_surface: {launcher} has no default for {name}")
        defaults[name] = match.group(1)
    return defaults


def _build_home(home: Path) -> None:
    real = Path(os.environ.get("AGENT_PI_HOME") or (Path.home() / ".pi" / "agent")).expanduser()
    if real.exists():
        for entry in real.iterdir():
            if entry.name in SKIP_HOME_ENTRIES:
                continue
            dst = home / entry.name
            if entry.is_dir() and entry.name in LINK_HOME_DIRS:
                os.symlink(entry, dst)
            elif entry.is_dir() and entry.name == "pi-team-console":
                shutil.copytree(entry, dst)
            elif entry.is_file():
                shutil.copy2(entry, dst)
    settings = _merged_json(STATE.SETTINGS, real)
    (home / "settings.json").write_text(json.dumps(settings, indent=2) + "\n")
    subagents = _merged_json(STATE.SUBAGENTS, real)
    (home / "subagents.json").write_text(json.dumps(subagents, indent=2) + "\n")
    adapter = real / "mcp-adapter.json"
    if adapter.exists():
        shutil.copy2(adapter, home / "mcp-adapter.json")


def _run(home: Path, port: int) -> subprocess.Popen[str]:
    (home / "models.json").write_text(
        json.dumps(
            {
                "providers": {
                    "local": {
                        "baseUrl": f"http://127.0.0.1:{port}/v1",
                        "api": "openai-completions",
                        "apiKey": "dummy",
                        "models": [{"id": "test", "contextWindow": 128000, "maxTokens": 1000}],
                    }
                }
            }
        )
    )
    pi = os.environ.get("PI_BIN") or shutil.which("pi") or str(Path.home() / ".local/bin/pi")
    if not Path(pi).exists():
        raise SystemExit(f"measure_surface: pi executable not found at {pi}; set PI_BIN")
    env = dict(os.environ)
    env["PI_CODING_AGENT_DIR"] = str(home)
    env["AGENT_STATE_DIR"] = str(ROOT)
    for name, value in _launcher_defaults().items():
        env.setdefault(name, value)
    return subprocess.Popen(
        [pi, "-p", "--no-session", "--provider", "local", "--model", "test", "--no-context-files", "--no-skills", "say ok"],
        env=env,
        cwd=str(ROOT),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )


def main() -> int:
    captured: dict = {}

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_POST(self) -> None:
            length = int(self.headers.get("Content-Length", "0"))
            try:
                captured["body"] = json.loads(self.rfile.read(length))
            except json.JSONDecodeError as error:
                captured["error"] = str(error)
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.end_headers()
            self.wfile.write(
                b'data: {"id":"x","object":"chat.completion.chunk","created":0,"model":"test",'
                b'"choices":[{"index":0,"delta":{"role":"assistant","content":"ok"},"finish_reason":"stop"}]}\n\n'
                b"data: [DONE]\n\n"
            )
            self.wfile.flush()

        def log_message(self, *_args: object) -> None:
            pass

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    home = Path(tempfile.mkdtemp(prefix="pi-measure-"))
    try:
        _build_home(home)
        process = _run(home, port)
        try:
            _stdout, stderr = process.communicate(timeout=120)
        except subprocess.TimeoutExpired:
            process.kill()
            process.communicate()
            raise SystemExit("measure_surface: pi request timed out after 120s")
        if process.returncode != 0:
            raise SystemExit(f"measure_surface: pi exited {process.returncode}: {stderr.strip()[:1000]}")
    finally:
        server.shutdown()
        server.server_close()
        shutil.rmtree(home, ignore_errors=True)

    if "error" in captured:
        raise SystemExit(f"measure_surface: invalid captured request: {captured['error']}")
    body = captured.get("body")
    if not isinstance(body, dict):
        raise SystemExit("measure_surface: pi sent no request body")
    tools = body.get("tools", [])
    if not isinstance(tools, list):
        raise SystemExit("measure_surface: captured tools is not a list")
    metrics = {
        "tools": len(tools),
        "tool_chars": len(json.dumps(tools)),
        "message_chars": len(json.dumps(body.get("messages", []))),
        "body_chars": len(json.dumps(body)),
    }
    for name, value in metrics.items():
        print(f"{name}: {value}")
    print("baseline: " + ", ".join(f"{name}={value}" for name, value in BASELINE.items()))
    return 0


if __name__ == "__main__":
    sys.exit(main())
