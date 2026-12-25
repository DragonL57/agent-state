#!/usr/bin/env python3
"""Measure the tracked pi API request surface without touching the home.

A local mock server captures the first request from a throwaway pi session. The
throwaway home is rendered only from tracked sources through `tools/state.py`;
the installed runtime directories `install`, `npm`, and `git` are the only
symlinks, and no host config is copied or read. Host-local MCP servers are
outside this count. The tracked launcher's two env defaults apply unless the
caller already set them. The recorded baseline is the historical host
measurement.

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
TRACKED = ROOT / "pi"
BASELINE = {
    "tools": 101,
    "tool_chars": 151643,
    "message_chars": 21789,
    "body_chars": 173580,
}
LINK_HOME_DIRS = ("install", "npm", "git")
ENV_DEFAULTS = ("MCP_DIRECT_TOOLS", "PI_BG_FEATURES")


def _load_state():
    path = ROOT / "tools" / "state.py"
    spec = importlib.util.spec_from_file_location("agent_state_state", path)
    if spec is None or spec.loader is None:
        raise SystemExit(f"measure_surface: cannot load {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


STATE = _load_state()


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


def _verify_home(home: Path, written: list[str], include_models: bool = False) -> None:
    allowed = {Path(path).relative_to(home).parts[0] for path in written}
    allowed.update(name for name in LINK_HOME_DIRS if (home / name).is_symlink())
    if include_models:
        allowed.add("models.json")
    extra = sorted(entry.name for entry in home.iterdir() if entry.name not in allowed)
    if extra:
        raise SystemExit(f"measure_surface: unexpected throwaway home entries: {', '.join(extra)}")


def _build_home(home: Path) -> list[str]:
    home = home.resolve()
    configured = os.environ.get("AGENT_PI_HOME")
    if not configured and os.environ.get("AGENT_STATE_TEST"):
        raise SystemExit("measure_surface: AGENT_PI_HOME must be set when AGENT_STATE_TEST=1")
    real = Path(configured or (Path.home() / ".pi" / "agent")).expanduser()
    try:
        # This direct pi entry point is intentional: measurement never opts in
        # another host through an ambient selector.
        written = STATE.render_pi(ROOT, home)
    except STATE.StateError as error:
        raise SystemExit(f"measure_surface: {error}") from error
    for name in LINK_HOME_DIRS:
        source = real / name
        if source.is_dir():
            os.symlink(source, home / name)
    _verify_home(home, written)
    return written


def _run(home: Path, port: int, written: list[str]) -> subprocess.Popen[str]:
    home = home.resolve()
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
    _verify_home(home, written, include_models=True)
    pi = os.environ.get("PI_BIN") or shutil.which("pi") or str(Path.home() / ".local/bin/pi")
    if not Path(pi).exists():
        raise SystemExit(f"measure_surface: pi executable not found at {pi}; set PI_BIN")
    env = dict(os.environ)
    for name in ("AGENT_STATE_HOSTS", "AGENT_VIBE_HOME", "AGENT_PI_HOME", "VIBE_HOME"):
        env.pop(name, None)
    env["AGENT_PI_HOME"] = str(home)
    env["HOME"] = str(home)
    env["VIBE_HOME"] = str(home / ".vibe-test")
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
        written = _build_home(home)
        process = _run(home, port, written)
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
