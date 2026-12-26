#!/usr/bin/env python3
"""Validate the real derived Vibe surface with the installed Vibe 3.2.9 Python."""

from __future__ import annotations

import asyncio
import filecmp
import importlib.util
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import tomllib

EXPECTED_PYTHON = Path("/home/thelong/.local/share/uv/tools/mistral-vibe/bin/python")
EXPECTED_PREFIX = Path("/home/thelong/.local/share/uv/tools/mistral-vibe")
REPO = Path(__file__).resolve().parent.parent
MANAGER = REPO / "tools" / "state.py"
ROLES = {
    "implementer",
    "spec-reviewer",
    "taste-reviewer",
    "test-reviewer",
    "docs-reviewer",
    "uiux-reviewer",
    "security-reviewer",
    "performance-reviewer",
    "scout",
    "planner",
    "plan-critic",
    "review-coordinator",
}


def isolated_environment(root: Path) -> dict[str, str]:
    for key in list(os.environ):
        if key.startswith(("AGENT_", "PI_", "VIBE_")) or key in {
            "MISTRAL_API_KEY",
            "PYTHONPATH",
            "PYTHONHOME",
        }:
            os.environ.pop(key, None)
    home = root / "home"
    runtime_home = root / "runtime-vibe"
    pi_home = root / "pi"
    vibe_home = root / "derived-vibe"
    for path in (home, runtime_home, pi_home, vibe_home):
        path.mkdir(parents=True, exist_ok=True)
    os.environ.update(
        {
            "PATH": f"{EXPECTED_PYTHON.parent}:/usr/local/bin:/usr/bin:/bin",
            "HOME": str(home),
            "VIBE_HOME": str(runtime_home),
            "AGENT_STATE_TEST": "1",
            "AGENT_STATE_DIR": str(REPO),
            "AGENT_PI_HOME": str(pi_home),
            "AGENT_VIBE_HOME": str(vibe_home),
            "GIT_CONFIG_GLOBAL": "/dev/null",
            "GIT_CONFIG_SYSTEM": "/dev/null",
        }
    )
    os.chdir(root)
    return os.environ.copy()


def load_state():
    spec = importlib.util.spec_from_file_location("vibe_runtime_state", MANAGER)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def render(env: dict[str, str], vibe_home: Path) -> None:
    result = subprocess.run(
        [sys.executable, "-I", str(MANAGER), "sync"],
        env={**env, "AGENT_STATE_HOSTS": "vibe"},
        capture_output=True,
        text=True,
        timeout=120,
        check=False,
    )
    if result.returncode != 0:
        raise RuntimeError(
            f"derived Vibe sync exited {result.returncode}: {result.stderr.strip() or result.stdout.strip()}"
        )
    assert (vibe_home / "AGENTS.md").is_file()
    assert (vibe_home / "HARNESS.md").is_file()
    assert (vibe_home / "skills" / "agent-state" / "SKILL.md").is_file()
    assert sorted(path.name for path in (vibe_home / "skills").iterdir()) == ["agent-state"]


def handoff_derived_outputs(render_home: Path, runtime_home: Path) -> None:
    """Copy only derived non-secret outputs and verify every handoff byte."""
    for relative in ("AGENTS.md", "HARNESS.md"):
        shutil.copy2(render_home / relative, runtime_home / relative)
    shutil.copytree(render_home / "agents", runtime_home / "agents")
    (runtime_home / "skills").mkdir()
    shutil.copytree(render_home / "skills" / "agent-state", runtime_home / "skills" / "agent-state")
    relatives = ["AGENTS.md", "HARNESS.md"]
    relatives.extend(
        path.relative_to(render_home).as_posix()
        for root in (render_home / "agents", render_home / "skills" / "agent-state")
        for path in root.rglob("*") if path.is_file()
    )
    assert len(relatives) == 15, relatives
    for relative in relatives:
        assert filecmp.cmp(render_home / relative, runtime_home / relative, shallow=False), relative
    assert not list(runtime_home.rglob("auth.json"))
    assert not list(runtime_home.rglob("models-store.json"))


def expected_tools(role: str) -> list[str]:
    if role == "implementer":
        return ["read_file", "bash", "write_file", "edit", "skill"]
    return ["read_file", "bash", "skill"]


def read_profiles(vibe_home: Path) -> dict[str, tuple[Path, dict]]:
    paths = sorted((vibe_home / "agents").glob("*.toml"))
    assert len(paths) == 12, f"expected 12 profiles, found {len(paths)}"
    assert {path.stem for path in paths} == ROLES
    profiles: dict[str, tuple[Path, dict]] = {}
    for path in paths:
        with path.open("rb") as handle:
            data = tomllib.load(handle)
        assert set(data) == {"description", "agent_type", "enabled_tools", "instructions"}, path
        assert data["agent_type"] == "subagent", path
        assert isinstance(data["description"], str) and data["description"].strip(), path
        assert isinstance(data["instructions"], str) and data["instructions"].strip(), path
        assert data["enabled_tools"] == expected_tools(path.stem), path
        for key in ("active_model", "thinking", "model", "exclude_extensions", "tools", "pi", "extensions"):
            assert key not in data, f"{path} contains {key}"
        profiles[path.stem] = (path, data)
    return profiles


def check_installed_profiles(profiles: dict[str, tuple[Path, dict]], state) -> None:
    from vibe.agents import AgentType
    from vibe.core.agents.models import AgentProfile

    for role, (path, data) in profiles.items():
        parsed = state.parse_vibe_profile(path.read_text(encoding="utf-8"), path)
        assert parsed.as_dict() == {
            "description": data["description"],
            "tools": data["enabled_tools"],
            "instructions": data["instructions"],
        }, role
        assert state.encode_vibe_profile(parsed) == path.read_text(encoding="utf-8"), role
        profile = AgentProfile.from_toml(path)
        assert profile.config_error is None, f"{role}: {profile.config_error}"
        assert profile.agent_type is AgentType.SUBAGENT, role
        assert profile.description == data["description"], role
        assert profile.instructions == data["instructions"], role
        assert profile.overrides == {"enabled_tools": data["enabled_tools"]}, role
        assert profile.ignored_settings == (), role
        assert profile.source_path == path, role
        for key in ("active_model", "thinking", "model", "pi", "extensions"):
            assert key not in profile.overrides, f"{role} overrides contain {key}"


def check_registry(profiles: dict[str, tuple[Path, dict]], vibe_home: Path) -> None:
    from vibe.core.agents.registry import AgentRegistry, apply_profile_overrides
    from vibe.core.config.harness_files import (
        get_harness_files_manager,
        init_harness_files_manager,
    )
    from vibe.core.config.layers.agent_profile import AgentProfileLayer
    from vibe.core.config.layers.default import DefaultConfigLayer
    from vibe.core.config.layers.overrides import OverridesLayer
    from vibe.core.config.orchestrator import ConfigOrchestrator
    from vibe.core.config.vibe_schema import VibeConfigSchema

    init_harness_files_manager("user")
    manager = get_harness_files_manager()
    override = OverridesLayer(data={})

    async def build():
        return await ConfigOrchestrator.create(
            schema=VibeConfigSchema,
            layers=[
                DefaultConfigLayer(schema=VibeConfigSchema),
                override,
                AgentProfileLayer(),
            ],
            default_layer_resolver=lambda: override,
        )

    orchestrator = asyncio.run(build())
    registry = AgentRegistry(orchestrator, manager)
    agents_dir = vibe_home / "agents"
    assert registry.search_paths == [agents_dir], registry.search_paths
    assert registry.failures == (), registry.failures
    assert registry.issues == (), registry.issues
    for role, (path, data) in profiles.items():
        profile = registry.discovered.get(role)
        assert profile is not None, f"registry did not discover {role}"
        assert profile.config_error is None, f"{role}: {profile.config_error}"
        assert profile.source_path == path, role
        assert profile.description == data["description"], role
        assert profile.instructions == data["instructions"], role
        assert profile.overrides == {"enabled_tools": data["enabled_tools"]}, role
        candidate = orchestrator.copy()
        apply_profile_overrides(candidate, profile.overrides, profile_name=role)
        assert candidate.config.enabled_tools == data["enabled_tools"], role


def check_instruction_boundaries(state) -> None:
    from pydantic import ValidationError
    from mistralai_vibe_local_harness.vibe._subagents._models import (
        DeclaredAgentTypeProfile,
    )

    accepted = "x" * 65536
    rejected = "x" * 65537
    encoded = state.encode_vibe_profile(
        state.AgentCard("boundary", ["read_file", "bash", "skill"], accepted)
    )
    assert state.parse_vibe_profile(encoded).instructions == accepted
    try:
        state.encode_vibe_profile(
            state.AgentCard("boundary", ["read_file", "bash", "skill"], rejected)
        )
    except state.StateError as error:
        assert "65537" in str(error)
    else:
        raise AssertionError("render schema accepted 65537 instructions")

    def declared(instructions: str) -> None:
        DeclaredAgentTypeProfile(
            agent_type="subagent",
            description="instruction boundary",
            profile_path="boundary.toml",
            instructions=instructions,
            authority_digest="runtime-check",
        )

    declared(accepted)
    try:
        declared(rejected)
    except ValidationError as error:
        assert any(tuple(item["loc"]) == ("instructions",) for item in error.errors()), error
    else:
        raise AssertionError("DeclaredAgentTypeProfile accepted 65537 instructions")


def main() -> None:
    assert Path(sys.executable) == EXPECTED_PYTHON, (
        f"run with {EXPECTED_PYTHON}, not {sys.executable}"
    )
    assert Path(sys.prefix) == EXPECTED_PREFIX, (
        f"run in {EXPECTED_PREFIX}, not {sys.prefix}"
    )
    with tempfile.TemporaryDirectory(prefix="vibe-runtime-check-") as temporary:
        root = Path(temporary)
        env = isolated_environment(root)
        render_home = Path(env["AGENT_VIBE_HOME"])
        runtime_home = Path(env["VIBE_HOME"])
        assert runtime_home != render_home
        render(env, render_home)
        handoff_derived_outputs(render_home, runtime_home)
        vibe_home = runtime_home
        state = load_state()
        profiles = read_profiles(vibe_home)
        check_installed_profiles(profiles, state)
        check_registry(profiles, vibe_home)
        check_instruction_boundaries(state)
        print("Derived handoff: 15/15 cmp-identical; runtime/render homes distinct; credential files absent")
        print("Rendered profiles: 12/12; stdlib round-trips: 12/12")
        print("AgentProfile.from_toml: 12/12 config_error=None, AgentType.SUBAGENT, exact fields/overrides/tools")
        print("AgentRegistry: 12/12 discovered; failures=0; issues=0; override application=12/12")
        print("Render schema boundary: 65536 accepted; 65537 rejected")
        print("DeclaredAgentTypeProfile boundary: 65536 accepted; 65537 rejected (local-harness validator only)")
        print("AgentProfile.from_toml and AgentRegistry are not claimed as instruction-length enforcers")
        print("RUNTIME CHECK PASS")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(f"UNVERIFIED: {type(error).__name__}: {error}", file=sys.stderr)
        raise SystemExit(1) from error
