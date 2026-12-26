import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import test from "node:test";

const SCRIPT = new URL("../tools/measure_surface.py", import.meta.url).pathname;
const ROOT = new URL("..", import.meta.url).pathname;
const read = (path) => readFileSync(join(ROOT, path), "utf8");
const TEST_ENV_ROOT = mkdtempSync(join(tmpdir(), "measure-surface-env-"));
const TEST_HOME = join(TEST_ENV_ROOT, "home");
const TEST_VIBE_HOME = join(TEST_ENV_ROOT, "vibe");
mkdirSync(TEST_HOME, { recursive: true });
mkdirSync(TEST_VIBE_HOME, { recursive: true });
process.on("exit", () => rmSync(TEST_ENV_ROOT, { recursive: true, force: true }));
function cleanEnv(overrides = {}) {
	const env = Object.assign({}, process.env, overrides);
	for (const name of ["AGENT_STATE_HOSTS", "AGENT_VIBE_HOME", "VIBE_HOME", "AGENT_CLAUDE_HOME", "AGENT_OMP_HOME", "PI_CODING_AGENT_DIR", "PI_STATE_DIR"]) {
		if (!Object.hasOwn(overrides, name)) delete env[name];
	}
	if (!Object.hasOwn(overrides, "HOME")) env.HOME = TEST_HOME;
	if (!Object.hasOwn(overrides, "VIBE_HOME")) env.VIBE_HOME = TEST_VIBE_HOME;
	return env;
}

test("the measure home holds only rendered files and existing runtime links", () => {
	const fakePi = mkdtempSync(join(tmpdir(), "measure-host-"));
	const home = mkdtempSync(join(tmpdir(), "measure-home-"));
	const script = [
		"import importlib.util, json, sys",
		"from pathlib import Path",
		"spec = importlib.util.spec_from_file_location('agent_state_measure', sys.argv[1])",
		"module = importlib.util.module_from_spec(spec)",
		"spec.loader.exec_module(module)",
		"written = module._build_home(Path(sys.argv[2]))",
		"entries = sorted(entry.name for entry in Path(sys.argv[2]).iterdir())",
		"print(json.dumps({'entries': entries, 'written': written}))",
	].join("\n");
	try {
		for (const dir of ["install", "npm", "git", "agents", "prompts", "skills", "workflows", "bin", "sessions"]) {
			mkdirSync(join(fakePi, dir));
		}
		writeFileSync(join(fakePi, "agents", "host-only.md"), "host agent\n");
		writeFileSync(join(fakePi, "prompts", "host-only.md"), "host prompt\n");
		writeFileSync(join(fakePi, "skills", "host-only.md"), "host skill\n");
		writeFileSync(join(fakePi, "workflows", "host-only.js"), "export const meta = { name: 'host', description: 'host' }\n");
		writeFileSync(join(fakePi, "bin", "host-only"), "host bin\n");
		writeFileSync(join(fakePi, "mcp.json"), '{"servers":{"fake":{}}}\n');
		writeFileSync(join(fakePi, "mcp-adapter.json"), '{"mcpServers":{"fake":{}}}\n');
		writeFileSync(join(fakePi, "auth.json"), '{"token":"host"}\n');
		writeFileSync(join(fakePi, "settings.json"), '{"hostOnly":true}\n');
		writeFileSync(join(fakePi, "subagents.json"), '{"hostOnly":true}\n');
		writeFileSync(join(fakePi, "pi-permissions.jsonc"), '{"tools":{"host":"deny"}}\n');

		const result = spawnSync("python3", ["-I", "-c", script, SCRIPT, home], {
			encoding: "utf8",
			env: { ...cleanEnv(), AGENT_PI_HOME: fakePi, AGENT_STATE_TEST: "1" },
		});
		assert.equal(result.status, 0, result.stderr);
		const { entries, written } = JSON.parse(result.stdout);
		const allowed = new Set(written.map((path) => relative(home, path).split("/")[0]));
		allowed.add("install");
		allowed.add("npm");
		allowed.add("git");
		for (const entry of entries) {
			assert.ok(allowed.has(entry), `unexpected entry in throwaway home: ${entry}`);
		}
		for (const hostOnly of ["auth.json", "mcp.json", "sessions"]) {
			assert.ok(!entries.includes(hostOnly), `${hostOnly} was copied from the host home`);
		}
		for (const dir of ["agents", "prompts", "skills", "workflows", "bin"]) {
			assert.ok(!lstatSync(join(home, dir)).isSymbolicLink(), `${dir} is rendered, not linked to the host`);
		}
		assert.equal(readlinkSync(join(home, "git")), join(fakePi, "git"));
		assert.equal(readlinkSync(join(home, "install")), join(fakePi, "install"));
		assert.equal(readlinkSync(join(home, "npm")), join(fakePi, "npm"));
		const settings = JSON.parse(readFileSync(join(home, "settings.json"), "utf8"));
		assert.equal(settings.hostOnly, undefined);
		assert.deepEqual(settings.defaultTools, ["read", "bash", "write"]);
		const subagents = JSON.parse(readFileSync(join(home, "subagents.json"), "utf8"));
		assert.equal(subagents.hostOnly, undefined);
		assert.equal(subagents.defaultMaxTurns, 40);
		assert.equal(subagents.workflowsEnabled, true);
		assert.equal(subagents.workflowToolExposure, "skill");
		for (const name of ["plan-swarm.js", "build-review.js"]) {
			assert.ok(existsSync(join(home, "workflows", name)), `${name} was not rendered into the throwaway home`);
		}
		assert.ok(!existsSync(join(home, "workflows", "host-only.js")), "a host workflow was copied");
		const adapter = JSON.parse(readFileSync(join(home, "mcp-adapter.json"), "utf8"));
		assert.deepEqual(adapter, JSON.parse(read("pi/mcp-adapter.json")));
		assert.equal(adapter.mcpServers.fake, undefined, "host adapter servers are not copied");
		assert.equal(readFileSync(join(home, "pi-permissions.jsonc"), "utf8"), read("pi/pi-permissions.jsonc"));
	} finally {
		rmSync(fakePi, { recursive: true, force: true });
		rmSync(home, { recursive: true, force: true });
	}
});


test("_build_home preserves the non-test fallback only under a temporary HOME", () => {
	const parent = mkdtempSync(join(tmpdir(), "measure-non-test-home-"));
	const home = join(parent, "home");
	const ambientHome = join(parent, "ambient-home");
	const install = join(ambientHome, ".pi", "agent", "install");
	mkdirSync(home);
	mkdirSync(install, { recursive: true });
	const script = String.raw`
import importlib.util, os, sys
from pathlib import Path
from unittest.mock import patch
spec = importlib.util.spec_from_file_location('agent_state_measure_non_test_home', sys.argv[1])
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
home = Path(sys.argv[2])
ambient = Path(sys.argv[3])
os.environ.pop('AGENT_STATE_TEST', None)
os.environ.pop('AGENT_PI_HOME', None)
os.environ['HOME'] = str(ambient)
with patch.object(module.Path, 'home', return_value=ambient), \
     patch.object(module.STATE, 'render_pi', return_value=[]) as render:
    written = module._build_home(home)
assert written == []
render.assert_called_once()
link = home / 'install'
assert link.is_symlink(), 'non-test fallback did not link the temporary install directory'
assert os.readlink(link) == str(ambient / '.pi' / 'agent' / 'install')
assert sorted(path.name for path in home.iterdir()) == ['install']
print('non-test temporary-home fallback OK')
`;
	try {
		const env = { ...cleanEnv(), HOME: ambientHome };
		delete env.AGENT_STATE_TEST;
		delete env.AGENT_PI_HOME;
		delete env.AGENT_STATE_DIR;
		const result = spawnSync("python3", ["-I", "-c", script, SCRIPT, home, ambientHome], { encoding: "utf8", env });
		assert.equal(result.status, 0, result.stderr);
		assert.match(result.stdout, /non-test temporary-home fallback OK/);
	} finally {
		rmSync(parent, { recursive: true, force: true });
	}
});

test("_build_home refuses test mode without an explicit pi home before any fallback read or link", () => {
	const parent = mkdtempSync(join(tmpdir(), "measure-missing-home-"));
	const home = join(parent, "home");
	const ambientHome = join(parent, "ambient-home");
	mkdirSync(home);
	mkdirSync(ambientHome);
	const script = String.raw`
import importlib.util, os, sys
from pathlib import Path
from unittest.mock import patch
spec = importlib.util.spec_from_file_location('agent_state_measure_missing_home', sys.argv[1])
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
home = Path(sys.argv[2])
os.environ['AGENT_STATE_TEST'] = '1'
os.environ.pop('AGENT_PI_HOME', None)
with patch.object(module.Path, 'home', side_effect=AssertionError('Path.home() fallback was read')), \
     patch.object(module.STATE, 'render_pi', side_effect=AssertionError('render_pi was called')), \
     patch.object(module.os, 'symlink', side_effect=AssertionError('a home link was created')):
    try:
        module._build_home(home)
    except SystemExit as error:
        assert 'AGENT_PI_HOME' in str(error) and 'AGENT_STATE_TEST=1' in str(error), str(error)
    else:
        raise AssertionError('missing AGENT_PI_HOME was accepted')
assert list(home.iterdir()) == [], 'refusal wrote into the target home'
print('missing-home refusal OK')
`;
	try {
		const env = { ...cleanEnv(), AGENT_STATE_TEST: "1", HOME: ambientHome };
		delete env.AGENT_PI_HOME;
		delete env.AGENT_STATE_DIR;
		const result = spawnSync("python3", ["-I", "-c", script, SCRIPT, home], { encoding: "utf8", env });
		assert.equal(result.status, 0, result.stderr);
		assert.match(result.stdout, /missing-home refusal OK/);
	} finally {
		rmSync(parent, { recursive: true, force: true });
	}
});

test("_run hands an isolated explicit pi home to the captured launcher", () => {
	const parent = mkdtempSync(join(tmpdir(), "measure-launcher-parent-"));
	const script = String.raw`
import importlib.util, os, sys, tempfile
from pathlib import Path
spec = importlib.util.spec_from_file_location('agent_state_measure_launcher', sys.argv[1])
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
parent = Path(sys.argv[2]).resolve()
home_parent = Path(tempfile.mkdtemp(prefix="measure-launcher-home-"))
home = home_parent / "home"
home.mkdir()
fake_pi = parent / "fake-pi"
fake_pi.write_text("do not launch\n")
os.environ["AGENT_STATE_TEST"] = "1"
os.environ["AGENT_PI_HOME"] = str(parent)
os.environ["AGENT_STATE_HOSTS"] = "pi,vibe"
os.environ["AGENT_VIBE_HOME"] = str(parent / "ambient-override")
os.environ["VIBE_HOME"] = str(parent / "ambient-vibe")
os.environ["HOME"] = str(parent / "ambient-home")
os.environ["PI_BIN"] = str(fake_pi)
os.environ["PI_CODING_AGENT_DIR"] = str(parent / "ambient-pi-dir")
os.environ["AGENT_STATE_DIR"] = str(parent / "ambient-state")
try:
    written = module._build_home(home)
    captured = {"calls": 0, "envs": []}
    def fake_popen(args, **kwargs):
        captured["calls"] += 1
        captured["args"] = args
        captured["envs"].append(kwargs["env"])
        captured.update(kwargs)
        return object()
    module.subprocess.Popen = fake_popen
    os.environ.pop("AGENT_VIBE_HOME", None)
    module._run(home, 12345, written)
    assert captured["calls"] == 1
    assert "AGENT_VIBE_HOME" not in captured["envs"][0], "missing-default scenario raised or leaked AGENT_VIBE_HOME"
    os.environ["AGENT_VIBE_HOME"] = str(parent / "ambient-override")
    module._run(home, 12345, written)
    assert captured["calls"] == 2
    env = captured["env"]
    assert "AGENT_VIBE_HOME" not in env, "hostile-set scenario leaked AGENT_VIBE_HOME"
    resolved = module.STATE.home_for("pi", env)
    assert resolved == home.resolve(), (resolved, home.resolve())
    assert env["AGENT_PI_HOME"] == str(home.resolve())
    assert env["AGENT_PI_HOME"] != str(parent)
    assert env["HOME"] == str(home.resolve())
    assert Path(env["VIBE_HOME"]).resolve().is_relative_to(home.resolve())
    assert env["VIBE_HOME"] != str(parent / "ambient-vibe")
    assert env["PI_CODING_AGENT_DIR"] == str(home.resolve())
    assert env["PI_CODING_AGENT_DIR"] != str(parent / "ambient-pi-dir")
    assert env["AGENT_STATE_DIR"] == str(module.ROOT)
    assert env["AGENT_STATE_DIR"] != str(parent / "ambient-state")
    assert env["AGENT_STATE_TEST"] == "1"
    assert "AGENT_STATE_HOSTS" not in env
    assert "AGENT_VIBE_HOME" not in env
    print("launcher environment OK")
finally:
    import shutil
    shutil.rmtree(home_parent, ignore_errors=True)
`;
	try {
		const result = spawnSync("python3", ["-I", "-c", script, SCRIPT, parent], {
			encoding: "utf8",
			env: {
				...cleanEnv(),
				AGENT_PI_HOME: parent,
				AGENT_STATE_TEST: "1",
				AGENT_STATE_HOSTS: "pi,vibe",
				AGENT_VIBE_HOME: join(parent, "ambient-override"),
				VIBE_HOME: join(parent, "ambient-vibe"),
				HOME: join(parent, "ambient-home"),
			},
		});
		assert.equal(result.status, 0, result.stderr);
		assert.match(result.stdout, /launcher environment OK/);
	} finally {
		rmSync(parent, { recursive: true, force: true });
	}
});
