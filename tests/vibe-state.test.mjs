import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const MANAGER = new URL("../tools/state.py", import.meta.url).pathname;
const LOAD_STATE = [
	"import importlib.util, sys",
	"spec = importlib.util.spec_from_file_location('vibe_state_probe', sys.argv[1])",
	"m = importlib.util.module_from_spec(spec)",
	"sys.modules[spec.name] = m",
	"spec.loader.exec_module(m)",
].join("\n");
const IDENTITY = {
	GIT_AUTHOR_NAME: "t",
	GIT_AUTHOR_EMAIL: "t@example.com",
	GIT_COMMITTER_NAME: "t",
	GIT_COMMITTER_EMAIL: "t@example.com",
};
const AMBIENT_HOST_VARIABLES = [
	"AGENT_STATE_HOSTS",
	"AGENT_VIBE_HOME",
	"VIBE_HOME",
	"AGENT_CLAUDE_HOME",
	"AGENT_OMP_HOME",
	"PI_CODING_AGENT_DIR",
	"PI_STATE_DIR",
];
const TEST_ENV_ROOT = mkdtempSync(join(tmpdir(), "vibe-state-test-env-"));
const TEST_HOME = join(TEST_ENV_ROOT, "home");
const TEST_VIBE_HOME = join(TEST_ENV_ROOT, "vibe");
mkdirSync(TEST_HOME, { recursive: true });
mkdirSync(TEST_VIBE_HOME, { recursive: true });
process.on("exit", () => rmSync(TEST_ENV_ROOT, { recursive: true, force: true }));

function environment(overrides = {}) {
	const env = Object.assign({}, process.env, IDENTITY, overrides);
	for (const name of AMBIENT_HOST_VARIABLES) {
		if (!Object.hasOwn(overrides, name)) delete env[name];
	}
	if (!Object.hasOwn(overrides, "HOME")) env.HOME = TEST_HOME;
	if (!Object.hasOwn(overrides, "VIBE_HOME")) env.VIBE_HOME = TEST_VIBE_HOME;
	env.GIT_CONFIG_GLOBAL = "/dev/null";
	env.GIT_CONFIG_SYSTEM = "/dev/null";
	return env;
}

function git(root, ...args) {
	return execFileSync("git", ["-C", root, ...args], {
		encoding: "utf8",
		env: environment({ HOME: TEST_HOME, VIBE_HOME: TEST_VIBE_HOME }),
	}).trim();
}

function fixture() {
	const root = mkdtempSync(join(tmpdir(), "vibe-state-clone-"));
	mkdirSync(join(root, "tools"), { recursive: true });
	mkdirSync(join(root, "pi", "agents"), { recursive: true });
	mkdirSync(join(root, "pi", "skills", "agent-state"), { recursive: true });
	mkdirSync(join(root, "pi", "skills", "browser-sessions"), { recursive: true });
	mkdirSync(join(root, "vibe"), { recursive: true });
	cpSync(MANAGER, join(root, "tools", "state.py"));
	writeFileSync(join(root, "pi", "AGENTS.md"), "# Canonical contract\n\nPi only.\n");
	writeFileSync(
		join(root, "pi", "agents", "worker.md"),
		[
			"---",
			"description: >-",
			"  Does the work.",
			"tools: read, bash, write",
			"exclude_extensions: builtin:codemode",
			"thinking: medium",
			"---",
			"",
			"Pi body.",
			"",
		].join("\n"),
	);
	writeFileSync(
		join(root, "pi", "skills", "agent-state", "SKILL.md"),
		"---\nname: agent-state\ndescription: Manager\n---\n\nPi manager {{AGENT_STATE}}.\n",
	);
	writeFileSync(join(root, "pi", "skills", "browser-sessions", "SKILL.md"), "# Excluded\n");
	writeFileSync(
		join(root, "vibe", "overlay.json"),
		JSON.stringify({
			skill_allowlist: ["agent-state"],
			contract_overlays: [{ old: "Pi only.", new: "Vibe only." }],
			role_overlays: {
				worker: { instruction_overlays: [{ old: "Pi body.", new: "Vibe body." }] },
			},
			skill_overlays: { "agent-state": [{ old: "Pi manager", new: "Vibe manager" }] },
		}) + "\n",
	);
	writeFileSync(join(root, "vibe", "HARNESS.md"), "# Synthetic Vibe harness\n");
	git(root, "init", "-q", "-b", "main");
	git(root, "add", "-A");
	git(root, "commit", "-qm", "init");
	return root;
}

function run(root, pi, vibe, command, hosts, extra = {}) {
	const sandbox = mkdtempSync(join(tmpdir(), "vibe-state-env-"));
	const home = join(sandbox, "home");
	const ambientVibe = join(sandbox, "ambient-vibe");
	mkdirSync(home, { recursive: true });
	mkdirSync(ambientVibe, { recursive: true });
	const overrides = {
		AGENT_STATE_DIR: root,
		AGENT_STATE_TEST: "1",
		AGENT_PI_HOME: pi,
		AGENT_VIBE_HOME: vibe,
		HOME: home,
		VIBE_HOME: ambientVibe,
		...extra,
	};
	if (hosts !== undefined) overrides.AGENT_STATE_HOSTS = hosts;
	try {
		const args = Array.isArray(command) ? command : [command];
		const result = spawnSync("python3", ["-I", MANAGER, ...args], {
			encoding: "utf8",
			env: environment(overrides),
		});
		return { code: result.status, out: result.stdout, err: result.stderr };
	} finally {
		rmSync(sandbox, { recursive: true, force: true });
	}
}

function probe(source, args = []) {
	const sandbox = mkdtempSync(join(tmpdir(), "vibe-state-probe-"));
	const home = join(sandbox, "home");
	const vibeHome = join(sandbox, "vibe");
	const pi = join(sandbox, "pi");
	mkdirSync(home, { recursive: true });
	mkdirSync(vibeHome, { recursive: true });
	mkdirSync(pi, { recursive: true });
	try {
		const result = spawnSync("python3", ["-I", "-c", source, MANAGER, ...args], {
			encoding: "utf8",
			env: environment({
				HOME: home,
				VIBE_HOME: vibeHome,
				AGENT_PI_HOME: pi,
				AGENT_VIBE_HOME: vibeHome,
				AGENT_STATE_TEST: "1",
			}),
		});
		return { code: result.status, out: result.stdout, err: result.stderr };
	} finally {
		rmSync(sandbox, { recursive: true, force: true });
	}
}

function homes() {
	return {
		pi: mkdtempSync(join(tmpdir(), "vibe-state-pi-")),
		vibe: mkdtempSync(join(tmpdir(), "vibe-state-vibe-")),
	};
}

function cleanup(root, pi, vibe) {
	for (const path of [root, pi, vibe]) rmSync(path, { recursive: true, force: true });
}

test("Vibe selection renders synthetic derived output and refuses malformed selectors", () => {
	const root = fixture();
	const { pi, vibe } = homes();
	try {
		const selected = run(root, pi, vibe, "sync", "vibe");
		assert.equal(selected.code, 0, selected.err);
		assert.ok(existsSync(join(vibe, "AGENTS.md")), "Vibe was not rendered");
		assert.match(readFileSync(join(vibe, "AGENTS.md"), "utf8"), /Vibe only/);
		assert.ok(existsSync(join(vibe, "agents", "worker.toml")));
		assert.ok(existsSync(join(vibe, "skills", "agent-state", "SKILL.md")));
		assert.ok(!existsSync(join(vibe, "skills", "browser-sessions")));
		assert.deepEqual(readdirSync(pi), [], "Vibe-only sync touched pi");

		for (const selector of ["", "   ", "pi,,vibe", "pi,pi", "unknown", "pi; vibe"]) {
			const refused = run(root, pi, vibe, "sync", selector);
			assert.equal(refused.code, 1, `selector ${JSON.stringify(selector)} was accepted`);
			assert.match(refused.err, /AGENT_STATE_HOSTS/);
		}
	} finally {
		cleanup(root, pi, vibe);
	}
});

test("AGENT_VIBE_HOME alone does not opt in and config.json stays ignored", () => {
	const root = fixture();
	const { pi, vibe } = homes();
	const config = '{"hosts":["vibe"]}\n';
	writeFileSync(join(root, "config.json"), config);
	writeFileSync(join(vibe, "sentinel"), "keep\n");
	try {
		const result = run(root, pi, vibe, "sync", undefined);
		assert.equal(result.code, 0, result.err);
		assert.ok(existsSync(join(pi, "AGENTS.md")));
		assert.equal(readFileSync(join(vibe, "sentinel"), "utf8"), "keep\n");
		assert.deepEqual(readdirSync(vibe), ["sentinel"]);
		assert.equal(readFileSync(join(root, "config.json"), "utf8"), config);
	} finally {
		cleanup(root, pi, vibe);
	}
});

test("selected sync status check info labels and refusal matrix stay additive", () => {
	const root = fixture();
	const { pi, vibe } = homes();
	try {
		for (const [selector, label] of [[undefined, "pi"], ["pi", "pi"], ["vibe", "vibe"], ["pi,vibe", "pi, vibe"], [" pi , vibe ", "pi, vibe"]]) {
			const synced = run(root, pi, vibe, "sync", selector);
			assert.equal(synced.code, 0, `${selector}: ${synced.err}`);
			assert.match(synced.out, new RegExp(`into: ${label.replace(",", "\\,")}\\.`));
			const info = run(root, pi, vibe, "info", selector);
			assert.equal(info.code, 0, info.err);
			assert.doesNotMatch(info.out, /^hosts:/m);
			assert.equal(/^pi:/m.test(info.out), label.includes("pi"));
			assert.equal(/^vibe:/m.test(info.out), label.includes("vibe"));
			assert.equal(run(root, pi, vibe, "check", selector).code, 0);
		}
		writeFileSync(join(pi, "AGENTS.md"), "pi drift\n");
		writeFileSync(join(vibe, "AGENTS.md"), "vibe drift\n");
		const status = run(root, pi, vibe, "status", "pi,vibe");
		assert.match(status.out, /drifted \(pi\):/);
		assert.match(status.out, /drifted \(vibe\):/);
		const check = run(root, pi, vibe, "check", "pi,vibe");
		assert.equal(check.code, 1);
		assert.match(check.out, /the pi copy at/);
		assert.match(check.out, /the vibe copy at/);
		assert.equal(run(root, pi, vibe, "sync", "pi,vibe").code, 0);
		assert.equal(run(root, pi, vibe, "check", "pi,vibe").code, 0);

		const beforePi = readFileSync(join(pi, "AGENTS.md"));
		const beforeVibe = readFileSync(join(vibe, "AGENTS.md"));
		for (const selector of ["", "   ", "pi,,vibe", ",pi", "pi,", "pi,pi", "vibe,vibe", "vibe,pi", "unknown", "pi; vibe", "pi\nvibe"]) {
			const refused = run(root, pi, vibe, "sync", selector);
			assert.equal(refused.code, 1, `selector ${JSON.stringify(selector)} was accepted`);
			assert.match(refused.err, /AGENT_STATE_HOSTS/);
			assert.deepEqual(readFileSync(join(pi, "AGENTS.md")), beforePi);
			assert.deepEqual(readFileSync(join(vibe, "AGENTS.md")), beforeVibe);
			assert.equal(run(root, pi, vibe, "info", selector).code, 1);
			assert.equal(run(root, pi, vibe, "check", selector).code, 1);
			const status = run(root, pi, vibe, "status", selector);
			assert.equal(status.code, 0, `status changed its established exit compatibility for ${JSON.stringify(selector)}`);
			assert.match(status.out, /^clean$/m);
			assert.match(status.out, /cannot render: .*AGENT_STATE_HOSTS/);
		}
		assert.notEqual(run(root, pi, vibe, "hosts", "pi").code, 0);
		const empty = mkdtempSync(join(tmpdir(), "vibe-state-no-checkout-"));
		try {
			for (const selector of ["not-a-selector", "vibe,pi"]) {
				const missing = run(empty, pi, vibe, "check", selector);
				assert.equal(missing.code, 0);
				assert.equal(missing.out, "");
				assert.equal(missing.err, "");
			}
		} finally {
			rmSync(empty, { recursive: true, force: true });
		}
	} finally {
		cleanup(root, pi, vibe);
	}
});

test("host selector contract is closed and order-sensitive for strings and iterables", () => {
	const source = LOAD_STATE + String.raw`
import os
from pathlib import Path
assert m.selected_hosts({}) == ("pi",)
assert m.selected_hosts({"AGENT_STATE_HOSTS": "pi"}) == ("pi",)
assert m.selected_hosts({"AGENT_STATE_HOSTS": "vibe"}) == ("vibe",)
assert m.selected_hosts({"AGENT_STATE_HOSTS": " pi , vibe "}) == ("pi", "vibe")
for raw in ("vibe,pi", "pi,vibe,pi", "vibe,vibe"):
    try:
        m.selected_hosts({"AGENT_STATE_HOSTS": raw})
    except m.StateError:
        pass
    else:
        raise AssertionError(f"accepted invalid selector {raw!r}")
assert m._hosts_argument(["pi", "vibe"]) == ("pi", "vibe")
assert m._hosts_argument([" pi ", " vibe "]) == ("pi", "vibe")
for values in (["vibe", "pi"], ["pi,vibe"], ["pi", "vibe,pi"], ["pi", ""], ["pi", 1]):
    try:
        m._hosts_argument(values)
    except m.StateError:
        pass
    else:
        raise AssertionError(f"accepted invalid host iterable {values!r}")
os.environ["AGENT_STATE_HOSTS"] = "vibe,pi"
calls = []
def forbidden_plan(*args):
    calls.append(args)
    raise AssertionError("plan construction was called")
m.build_selected_plans = forbidden_plan
try:
    m.cmd_sync(Path("."))
except m.StateError:
    pass
else:
    raise AssertionError("cmd_sync accepted vibe,pi")
assert not calls, "vibe,pi reached plan construction"
print("closed selectors OK")
`;
	const result = probe(source);
	assert.equal(result.code, 0, result.err);
	assert.match(result.out, /closed selectors OK/);
});

test("combined plans validate before writes and reject every nesting direction", () => {
	const root = fixture();
	const { pi, vibe } = homes();
	try {
		writeFileSync(join(pi, "keep"), "pi sentinel\n");
		writeFileSync(join(vibe, "keep"), "vibe sentinel\n");
		writeFileSync(join(root, "vibe", "overlay.json"), "{not json\n");
		const refused = run(root, pi, vibe, "sync", "pi,vibe");
		assert.equal(refused.code, 1);
		assert.ok(!existsSync(join(pi, "AGENTS.md")), "pi wrote before the Vibe plan failed");
		assert.equal(readFileSync(join(pi, "keep"), "utf8"), "pi sentinel\n");
		assert.equal(readFileSync(join(vibe, "keep"), "utf8"), "vibe sentinel\n");
	} finally {
		cleanup(root, pi, vibe);
	}

	for (const mode of [
		"equal",
		"ancestor",
		"reverse-ancestor",
		"home-in-clone",
		"clone-in-home",
		"vibe-home-in-clone",
		"vibe-clone-in-home",
		"vibe-home-in-clone-both",
	]) {
		const original = fixture();
		const container = mkdtempSync(join(tmpdir(), `vibe-state-${mode}-`));
		const root = join(container, "clone");
		cpSync(original, root, { recursive: true });
		rmSync(original, { recursive: true, force: true });
		const pi = join(container, "pi");
		const vibe = join(container, "vibe");
		mkdirSync(pi, { recursive: true });
		mkdirSync(vibe, { recursive: true });
		try {
			let left = pi;
			let right = vibe;
			let selector = "pi,vibe";
			if (mode === "equal") right = pi;
			if (mode === "ancestor") right = join(pi, "nested");
			if (mode === "reverse-ancestor") left = join(vibe, "nested");
			if (mode === "home-in-clone") {
				left = join(root, "rendered-home");
				selector = "pi";
			}
			if (mode === "clone-in-home") {
				left = container;
				selector = "pi";
			}
			if (mode === "vibe-home-in-clone") {
				right = join(root, "rendered-vibe");
				selector = "vibe";
			}
			if (mode === "vibe-clone-in-home") {
				right = container;
				selector = "vibe";
			}
			if (mode === "vibe-home-in-clone-both") right = join(root, "rendered-vibe");
			const watched = [...new Set([pi, vibe, left, right])];
			const sentinels = new Map();
			for (const home of watched) {
				mkdirSync(home, { recursive: true });
				const sentinel = join(home, "sentinel");
				writeFileSync(sentinel, `keep:${home}\n`);
				sentinels.set(sentinel, readFileSync(sentinel));
			}
			const result = run(root, left, right, "sync", selector);
			assert.equal(result.code, 1, `${mode} was accepted`);
			for (const home of new Set([left, right])) {
				assert.ok(!existsSync(join(home, "AGENTS.md")), `${mode} wrote a contract`);
			}
			for (const [sentinel, contents] of sentinels) {
				assert.deepEqual(readFileSync(sentinel), contents, `${mode} changed a sentinel`);
			}
		} finally {
			rmSync(container, { recursive: true, force: true });
		}
	}
});

function homeSnapshot(home) {
	const entries = [];
	const visit = (directory, prefix = "") => {
		for (const name of readdirSync(directory).sort()) {
			const path = join(directory, name);
			const relative = prefix ? `${prefix}/${name}` : name;
			const info = lstatSync(path);
			if (info.isDirectory()) {
				entries.push([`${relative}/`, "dir", info.mode]);
				visit(path, relative);
			} else {
				entries.push([relative, "file", info.mode, readFileSync(path)]);
			}
		}
	};
	visit(home);
	return entries;
}

test("selected home roots and existing ancestors are directories before combined writes", async (t) => {
	const buildSelected = String.raw`
import importlib.util
import json
import sys
from pathlib import Path
spec = importlib.util.spec_from_file_location("agent_state_build_shape", sys.argv[1])
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
try:
    module.build_selected_plans(Path(sys.argv[2]), env=json.loads(sys.argv[3]))
except module.StateError as error:
    print(str(error))
    raise SystemExit(2)
raise SystemExit(0)
`;
	for (const mode of ["vibe-root", "vibe-ancestor", "pi-root", "pi-ancestor"]) {
		await t.test(mode, () => {
		const root = fixture();
		const container = mkdtempSync(join(tmpdir(), `vibe-state-${mode}-`));
		let pi = join(container, "pi");
		let vibe = join(container, "vibe");
		const files = new Map();
		try {
			if (mode.endsWith("root")) {
				const selected = mode.startsWith("pi") ? pi : vibe;
				writeFileSync(selected, `${mode} sentinel\n`);
				files.set(selected, readFileSync(selected));
			} else {
				const blocker = join(container, "blocker");
				writeFileSync(blocker, `${mode} sentinel\n`);
				files.set(blocker, readFileSync(blocker));
				if (mode.startsWith("pi")) pi = join(blocker, "pi");
				else vibe = join(blocker, "vibe");
			}
			const selected = mode.startsWith("pi") ? pi : vibe;
			const other = mode.startsWith("pi") ? vibe : pi;
			mkdirSync(other, { recursive: true });
			writeFileSync(join(other, "keep"), `keep:${other}\n`);
			const before = new Map([[other, homeSnapshot(other)]]);
			const home = join(container, "home");
			mkdirSync(home, { recursive: true });
			const buildEnv = {
				AGENT_STATE_TEST: "1",
				AGENT_STATE_HOSTS: "pi,vibe",
				AGENT_PI_HOME: pi,
				AGENT_VIBE_HOME: vibe,
				HOME: home,
				VIBE_HOME: join(container, "runtime"),
			};
			const build = spawnSync(
				"python3",
				["-I", "-c", buildSelected, MANAGER, root, JSON.stringify(buildEnv)],
				{ encoding: "utf8", env: environment(buildEnv) },
			);
			for (const [homePath, snapshot] of before) {
				assert.deepEqual(homeSnapshot(homePath), snapshot, `${mode} build changed ${homePath}`);
			}
			for (const [path, contents] of files) {
				assert.deepEqual(readFileSync(path), contents, `${mode} build changed ${path}`);
			}
			assert.equal(build.status, 2, `${mode} build accepted: ${build.stdout}${build.stderr}`);
			assert.match(build.stdout, /not a directory/i, `${mode} build diagnostic: ${build.stdout}`);
			const result = run(root, pi, vibe, "sync", "pi,vibe");
			assert.equal(result.code, 1, `${mode} was accepted`);
			assert.ok(!existsSync(join(selected, "AGENTS.md")), `${mode} wrote the selected home`);
			for (const [home, snapshot] of before) {
				assert.deepEqual(homeSnapshot(home), snapshot, `${mode} changed ${home}`);
			}
			for (const [path, contents] of files) {
				assert.deepEqual(readFileSync(path), contents, `${mode} changed ${path}`);
			}
			assert.match(result.err, /not a directory/i, `${mode}: ${result.err}`);
		} finally {
			rmSync(root, { recursive: true, force: true });
			rmSync(container, { recursive: true, force: true });
		}
		});
	}
});

test("missing selected homes stay creatable and unselected file overrides get relationship checks only", () => {
	const root = fixture();
	const container = mkdtempSync(join(tmpdir(), "vibe-state-home-controls-"));
	try {
		const pi = join(container, "missing", "pi");
		const vibe = join(container, "missing", "vibe");
		let result = run(root, pi, vibe, "sync", "pi,vibe");
		assert.equal(result.code, 0, result.err);
		assert.ok(existsSync(join(pi, "AGENTS.md")));
		assert.ok(existsSync(join(vibe, "AGENTS.md")));
		assert.equal(run(root, pi, vibe, "check", "pi,vibe").code, 0);

		const piOnly = join(container, "pi-only");
		const unrelatedVibeFile = join(container, "unrelated-vibe-file");
		writeFileSync(unrelatedVibeFile, "unselected vibe sentinel\n");
		result = run(root, piOnly, unrelatedVibeFile, "sync", "pi");
		assert.equal(result.code, 0, result.err);
		assert.ok(existsSync(join(piOnly, "AGENTS.md")));
		assert.equal(readFileSync(unrelatedVibeFile, "utf8"), "unselected vibe sentinel\n");

		const unrelatedPiFile = join(container, "unrelated-pi-file");
		const vibeOnly = join(container, "vibe-only");
		writeFileSync(unrelatedPiFile, "unselected pi sentinel\n");
		result = run(root, unrelatedPiFile, vibeOnly, "sync", "vibe");
		assert.equal(result.code, 0, result.err);
		assert.ok(existsSync(join(vibeOnly, "AGENTS.md")));
		assert.equal(readFileSync(unrelatedPiFile, "utf8"), "unselected pi sentinel\n");

		for (const selector of ["pi", "vibe"]) {
			const sandbox = join(container, `absent-${selector}`);
			const home = join(sandbox, "home");
			const selected = join(sandbox, "selected");
			mkdirSync(home, { recursive: true });
			const env = environment({
				AGENT_STATE_DIR: root,
				AGENT_STATE_TEST: "1",
				AGENT_STATE_HOSTS: selector,
				AGENT_PI_HOME: selector === "pi" ? selected : join(sandbox, "unset-pi"),
				AGENT_VIBE_HOME: selector === "vibe" ? selected : join(sandbox, "unset-vibe"),
				HOME: home,
				VIBE_HOME: join(sandbox, "runtime"),
			});
			if (selector === "pi") delete env.AGENT_VIBE_HOME;
			else delete env.AGENT_PI_HOME;
			const absent = spawnSync("python3", ["-I", MANAGER, "sync"], { encoding: "utf8", env });
			assert.equal(absent.status, 0, `${selector}: ${absent.stderr}`);
			assert.ok(existsSync(join(selected, "AGENTS.md")));
			const implicit = selector === "pi" ? join(home, ".vibe") : join(home, ".pi", "agent");
			assert.ok(!existsSync(implicit), `${selector} touched the unselected implicit home`);
		}
	} finally {
		rmSync(root, { recursive: true, force: true });
		rmSync(container, { recursive: true, force: true });
	}
});

test("every configured home is distinct and non-nested including unselected and implicit paths", () => {
	const script = String.raw`
import importlib.util
import os
import shutil
import stat
import sys
import tempfile
from pathlib import Path

spec = importlib.util.spec_from_file_location("agent_state_configured_homes", sys.argv[1])
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
root = Path(sys.argv[2])
failures = []

def snapshot(root):
    entries = []
    def visit(path, relative):
        info = path.lstat()
        mode = stat.S_IMODE(info.st_mode)
        if stat.S_ISLNK(info.st_mode):
            entries.append((relative, "link", mode, os.readlink(path)))
        elif stat.S_ISDIR(info.st_mode):
            entries.append((relative + "/" if relative else "", "dir", mode))
            for child in sorted(path.iterdir(), key=lambda item: item.name):
                child_relative = f"{relative}/{child.name}" if relative else child.name
                visit(child, child_relative)
        elif stat.S_ISREG(info.st_mode):
            entries.append((relative, "file", mode, path.read_bytes()))
        else:
            entries.append((relative, "other", mode))
    visit(root, "")
    return entries

def relationship_error(mode, error):
    text = str(error)
    if not any(word in text for word in ("distinct", "non-nested", "ancestor")):
        failures.append(f"{mode}: wrong refusal diagnostic: {text}")

for mode in ["nested", "equal", "parent", "implicit-vibe", "implicit-pi", "tilde-unselected"]:
    with tempfile.TemporaryDirectory() as temporary:
        base = Path(temporary)
        home = base / "home"
        home.mkdir()
        env = {
            "AGENT_STATE_TEST": "1",
            "HOME": str(home),
            "VIBE_HOME": str(base / "runtime"),
        }
        if mode in {"nested", "equal", "parent"}:
            env["AGENT_STATE_HOSTS"] = "vibe"
            vibe = base / "vibe"
            if mode == "nested":
                pi = vibe / "agents"
            elif mode == "equal":
                pi = vibe
            else:
                pi = base / "pi"
                vibe = pi / "nested" / "vibe"
            env["AGENT_PI_HOME"] = str(pi)
            env["AGENT_VIBE_HOME"] = str(vibe)
            selected = vibe
            sentinel = pi / "auth.json"
        elif mode == "implicit-vibe":
            env["AGENT_STATE_HOSTS"] = "vibe"
            selected = home / ".pi" / "agent"
            env["AGENT_VIBE_HOME"] = str(selected)
            sentinel = selected / "auth.json"
        elif mode == "implicit-pi":
            env["AGENT_STATE_HOSTS"] = "pi"
            selected = home / ".vibe" / "agents"
            env["AGENT_PI_HOME"] = str(selected)
            sentinel = selected / "agents" / "auth.json"
        else:
            env["AGENT_STATE_HOSTS"] = "pi"
            selected = home / "tmp" / "pi"
            env["AGENT_PI_HOME"] = str(selected)
            env["AGENT_VIBE_HOME"] = "~//tmp/pi"
            sentinel = selected / "auth.json"
        sentinel.parent.mkdir(parents=True, exist_ok=True)
        sentinel.write_text("fake-auth-sentinel", encoding="utf-8")
        before = snapshot(base)
        try:
            plans = module.build_selected_plans(root, env=env)
            module.apply_selected_plans(plans)
        except module.StateError as error:
            relationship_error(mode, error)
        except Exception as error:
            failures.append(f"{mode}: wrong error {type(error).__name__}: {error}")
        else:
            failures.append(f"{mode}: accepted equal or nested configured homes")
        if snapshot(base) != before:
            failures.append(f"{mode}: temporary tree changed before refusal")
        if not sentinel.exists():
            failures.append(f"{mode}: unselected sentinel was pruned")

with tempfile.TemporaryDirectory() as temporary:
    base = Path(temporary)
    home = base / "home"
    selected = base / "selected"
    home.mkdir()
    env = {
        "AGENT_STATE_TEST": "1",
        "AGENT_STATE_HOSTS": "pi",
        "AGENT_PI_HOME": str(selected),
        "HOME": str(home),
        "VIBE_HOME": str(base / "runtime"),
    }
    try:
        plans = module.build_selected_plans(root, env=env)
        module.apply_selected_plans(plans)
        if not (selected / "AGENTS.md").exists():
            failures.append("positive supplied-env control did not render selected pi")
        if (home / ".vibe").exists():
            failures.append("positive supplied-env control created the unselected default")
    except module.StateError as error:
        failures.append(f"positive supplied-env control acquired the selected-home guard: {error}")
    repeated = module.home_for("pi", {"AGENT_PI_HOME": "~//tmp/pi", "HOME": str(home)})
    if repeated != home / "tmp" / "pi":
        failures.append(f"selected repeated-slash home resolved to {repeated}")
    dotted = module.home_for("pi", {"AGENT_PI_HOME": "~/../outside", "HOME": str(home)})
    if dotted != base / "outside":
        failures.append(f"tilde dot-dot semantics changed: {dotted}")

for mode in ["clone-equal", "clone-descendant", "clone-ancestor"]:
    with tempfile.TemporaryDirectory() as cloneTemporary, tempfile.TemporaryDirectory() as selectedTemporary:
        base = Path(cloneTemporary)
        clone = base / "clone"
        shutil.copytree(root, clone)
        selectedBase = Path(selectedTemporary)
        selected = selectedBase / "selected"
        selected.mkdir()
        sentinel = selected / "auth.json"
        sentinel.write_text("fake-auth-sentinel", encoding="utf-8")
        home = base / "home"
        home.mkdir()
        unselected = {
            "clone-equal": clone,
            "clone-descendant": clone / "rendered",
            "clone-ancestor": base,
        }[mode]
        env = {
            "AGENT_STATE_TEST": "1",
            "AGENT_STATE_HOSTS": "pi",
            "AGENT_PI_HOME": str(selected),
            "AGENT_VIBE_HOME": str(unselected),
            "HOME": str(home),
            "VIBE_HOME": str(base / "runtime"),
        }
        beforeClone = snapshot(base)
        beforeSelected = snapshot(selectedBase)
        try:
            plans = module.build_selected_plans(clone, env=env)
            module.apply_selected_plans(plans)
        except module.StateError as error:
            if "clone" not in str(error):
                failures.append(f"{mode}: wrong clone diagnostic: {error}")
        except Exception as error:
            failures.append(f"{mode}: wrong error {type(error).__name__}: {error}")
        else:
            failures.append(f"{mode}: accepted unselected clone nesting")
        if snapshot(base) != beforeClone or snapshot(selectedBase) != beforeSelected:
            failures.append(f"{mode}: clone or selected tree changed before refusal")

if failures:
    print("\n".join(failures))
    raise SystemExit(1)
print("configured-home relationship probes OK")
`;
	const root = fixture();
	try {
		const result = probe(script, [root]);
		assert.equal(result.code, 0, result.out + result.err);
		assert.match(result.out, /configured-home relationship probes OK/);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("direct helpers and apply bind explicit homes and every action target", () => {
	const script = String.raw`
import importlib.util
import os
import stat
import sys
import tempfile
from pathlib import Path
from unittest import mock

spec = importlib.util.spec_from_file_location("agent_state_direct_binding", sys.argv[1])
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
root = Path(sys.argv[2])
failures = []

def snapshot(root):
    entries = []
    def visit(path, relative):
        info = path.lstat()
        mode = stat.S_IMODE(info.st_mode)
        if stat.S_ISLNK(info.st_mode):
            entries.append((relative, "link", mode, os.readlink(path)))
        elif stat.S_ISDIR(info.st_mode):
            entries.append((relative + "/" if relative else "", "dir", mode))
            for child in sorted(path.iterdir(), key=lambda item: item.name):
                visit(child, f"{relative}/{child.name}" if relative else child.name)
        elif stat.S_ISREG(info.st_mode):
            entries.append((relative, "file", mode, path.read_bytes()))
    visit(root, "")
    return entries

def env(base, pi, vibe, selector):
    return {
        "PATH": os.environ.get("PATH", ""),
        "AGENT_STATE_TEST": "1",
        "AGENT_STATE_HOSTS": selector,
        "AGENT_PI_HOME": str(pi),
        "AGENT_VIBE_HOME": str(vibe),
        "HOME": str(base / "home"),
        "VIBE_HOME": str(base / "runtime"),
    }

def refusal(label, function):
    try:
        function()
    except module.StateError as error:
        return str(error)
    except Exception as error:
        failures.append(f"{label}: wrong error {type(error).__name__}: {error}")
    else:
        failures.append(f"{label}: accepted an unbound or unsafe plan")
    return ""

for host in ["pi", "vibe"]:
    with tempfile.TemporaryDirectory() as temporary:
        base = Path(temporary)
        explicit = base / "explicit"
        ambient = base / "ambient"
        other = base / "other"
        alias = explicit / "agents"
        alias.mkdir(parents=True)
        sentinel = alias / "auth.json"
        sentinel.write_text("fake-auth-sentinel", encoding="utf-8")
        pi = alias if host == "vibe" else ambient
        vibe = alias if host == "pi" else ambient
        before = snapshot(base)
        with mock.patch.dict(os.environ, env(base, pi, vibe, host), clear=True):
            error = refusal(
                f"direct {host} unselected alias",
                lambda: module.render_pi(root, explicit) if host == "pi" else module.render_vibe(root, explicit),
            )
        if error and not any(word in error for word in ("distinct", "non-nested", "ancestor")):
            failures.append(f"direct {host}: wrong relationship diagnostic: {error}")
        if snapshot(base) != before:
            failures.append(f"direct {host}: trees changed before refusal")

for host in ["pi", "vibe"]:
    with tempfile.TemporaryDirectory() as temporary:
        base = Path(temporary)
        explicit = base / "explicit"
        ambientPi = base / "ambient-pi"
        ambientVibe = base / "ambient-vibe"
        ambientPi.mkdir()
        ambientVibe.mkdir()
        piSentinel = ambientPi / "keep"
        vibeSentinel = ambientVibe / "keep"
        piSentinel.write_text("pi ambient", encoding="utf-8")
        vibeSentinel.write_text("vibe ambient", encoding="utf-8")
        try:
            with mock.patch.dict(os.environ, env(base, ambientPi, ambientVibe, host), clear=True):
                if host == "pi":
                    module.render_pi(root, explicit)
                else:
                    module.render_vibe(root, explicit)
            if not (explicit / "AGENTS.md").exists():
                failures.append(f"direct {host}: explicit home did not render")
            if (ambientPi / "AGENTS.md").exists() or (ambientVibe / "AGENTS.md").exists():
                failures.append(f"direct {host}: ambient home replaced explicit home")
            if piSentinel.read_text(encoding="utf-8") != "pi ambient" or vibeSentinel.read_text(encoding="utf-8") != "vibe ambient":
                failures.append(f"direct {host}: ambient sentinel changed")
        except Exception as error:
            failures.append(f"direct {host} explicit/ambient control failed: {type(error).__name__}: {error}")

with tempfile.TemporaryDirectory() as temporary:
    base = Path(temporary)
    legacyHome = base / "legacy"
    legacyHome.mkdir()
    legacy = module.RenderPlan([], [], [], [], host="pi", home=legacyHome)
    before = snapshot(base)
    refusal("legacy manual plan", lambda: module.apply_selected_plans([legacy]))
    if snapshot(base) != before:
        failures.append("legacy manual plan changed its tree")

for mode in ["retargeted", "unconfined", "home-mismatch", "home-ancestor-mismatch"]:
    with tempfile.TemporaryDirectory() as temporary:
        base = Path(temporary)
        home = base / "home"
        other = base / "other"
        home.mkdir()
        other.mkdir()
        ambientPi = base / "ambient-pi"
        ambientVibe = base / "ambient-vibe"
        with mock.patch.dict(os.environ, env(base, ambientPi, ambientVibe, "pi"), clear=True):
            plan = module.render_plan(root, home)
            if mode == "retargeted":
                plan.files[0].target = home / "RETARGETED"
            elif mode == "unconfined":
                plan.files.append(module.FileAction(base / "outside" / "escape", "escape"))
            elif mode == "home-mismatch":
                plan.home = other
            else:
                plan.home = home.parent
            before = snapshot(base)
            refusal(mode, lambda: module.apply_selected_plans([plan]))
        if snapshot(base) != before:
            failures.append(f"{mode}: trees changed before refusal")

with tempfile.TemporaryDirectory() as temporary:
    base = Path(temporary)
    explicit = base / "explicit"
    ambientPi = base / "ambient-pi"
    ambientVibe = base / "ambient-vibe"
    with mock.patch.dict(os.environ, env(base, ambientPi, ambientVibe, "pi"), clear=True):
        plan = module.render_plan(root, explicit)
        try:
            module.apply_selected_plans([plan])
            if not (explicit / "AGENTS.md").exists():
                failures.append("bound explicit apply did not render explicit home")
            if (ambientPi / "AGENTS.md").exists():
                failures.append("bound explicit apply used ambient pi home")
        except Exception as error:
            failures.append(f"bound explicit apply control failed: {type(error).__name__}: {error}")

for host in ["pi", "vibe"]:
    with tempfile.TemporaryDirectory() as temporary:
        base = Path(temporary)
        home = base / "home"
        ambientPi = base / "ambient-pi"
        ambientVibe = base / "ambient-vibe"
        original = module.render_plan if host == "pi" else module.render_vibe_plan
        def retarget(*args, _original=original, **kwargs):
            plan = _original(*args, **kwargs)
            plan.files[0].target = plan.home / "RETARGETED"
            return plan
        before = snapshot(base)
        with mock.patch.dict(os.environ, env(base, ambientPi, ambientVibe, host), clear=True):
                if host == "pi":
                    module.render_plan = retarget
                    try:
                        refusal("direct pi apply route", lambda: module.render_pi(root, home))
                    finally:
                        module.render_plan = original
                else:
                    module.render_vibe_plan = retarget
                    try:
                        refusal("direct vibe apply route", lambda: module.render_vibe(root, home))
                    finally:
                        module.render_vibe_plan = original
        if snapshot(base) != before:
            failures.append(f"direct {host} apply-route mutant changed trees")

for mode in ["file", "remove"]:
    with tempfile.TemporaryDirectory() as temporary:
        base = Path(temporary)
        home = base / "home"
        home.mkdir()
        unselected = base / "unselected"
        unselected.mkdir()
        sentinel = unselected / "auth.json"
        sentinel.write_text("fake-auth-sentinel", encoding="utf-8")
        ambientPi = base / "ambient-pi"
        ambientVibe = base / "ambient-vibe"
        originalSeal = module._seal_render_context
        def unsafeSeal(plan, _original=originalSeal, _mode=mode):
            target = plan.home / ".." / "unselected" / "auth.json"
            plan.files = [module.FileAction(target, "unsafe")] if _mode == "file" else []
            plan.removes = [module.RemoveAction(target)] if _mode == "remove" else []
            plan.merges = []
            plan.trees = []
            _original(plan)
        with mock.patch.dict(os.environ, env(base, ambientPi, ambientVibe, "pi"), clear=True):
                module._seal_render_context = unsafeSeal
                try:
                    plan = module.render_plan(root, home)
                finally:
                    module._seal_render_context = originalSeal
                before = snapshot(base)
                refusal(f"matching-manifest .. {mode}", lambda: module.apply_selected_plans([plan]))
        if snapshot(base) != before:
            failures.append(f"matching-manifest .. {mode}: trees changed before refusal")
        if not sentinel.exists() or sentinel.read_text(encoding="utf-8") != "fake-auth-sentinel":
            failures.append(f"matching-manifest .. {mode}: credential sentinel changed")

with tempfile.TemporaryDirectory() as temporary:
    base = Path(temporary)
    home = base / "home"
    other = base / "other"
    home.mkdir()
    other.mkdir()
    sentinel = other / "auth.json"
    sentinel.write_text("fake-auth-sentinel", encoding="utf-8")
    ambientPi = base / "ambient-pi"
    ambientVibe = base / "ambient-vibe"
    with mock.patch.dict(os.environ, env(base, ambientPi, ambientVibe, "pi"), clear=True):
        plan = module.render_plan(root, home)
        plan.files = plan.files[:1]
        plan.removes = []
        plan.merges = []
        plan.trees = []
        before = snapshot(base)
        def rebindAndApply():
            plan.home = other
            plan.context.selected_homes = (("pi", other),)
            plan.context.targets = (("file", str(sentinel)),)
            plan.files[0].target = sentinel
            module.apply_selected_plans([plan])
        refusal("post-build coordinated context rebind", rebindAndApply)
    if snapshot(base) != before:
        failures.append("post-build coordinated context rebind changed trees")

with tempfile.TemporaryDirectory() as temporary:
    base = Path(temporary)
    other = base / "other"
    other.mkdir()
    sentinel = other / "auth.json"
    sentinel.write_text("fake-auth-sentinel", encoding="utf-8")
    ambientVibe = base / "ambient-vibe"
    with mock.patch.dict(os.environ, env(base, base / "ambient-pi", ambientVibe, "pi"), clear=True):
        context = module.RenderContext(
            root.resolve(),
            ("pi",),
            (("pi", other),),
            (("pi", other), ("vibe", ambientVibe)),
            os.environ,
            module._environment_fingerprint(os.environ),
        )
        plan = module.RenderPlan(
            [module.FileAction(sentinel, "forged")], [], [], [],
            host="pi", home=other, context=context,
        )
        context.targets = module._plan_target_manifest(plan)
        before = snapshot(base)
        refusal("caller-forged unsealed context", lambda: module.apply_selected_plans([plan]))
    if snapshot(base) != before:
        failures.append("caller-forged unsealed context changed trees")

if failures:
    print("\n".join(failures))
    raise SystemExit(1)
print("direct and target binding probes OK")
`;
	const root = fixture();
	try {
		const result = probe(script, [root]);
		assert.equal(result.code, 0, result.out + result.err);
		assert.match(result.out, /direct and target binding probes OK/);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("apply refuses stale environments, roots, and JSON merge bases before writing", () => {
	const script = String.raw`
import importlib.util
import json
import os
import shutil
import stat
import sys
import tempfile
from pathlib import Path
from unittest import mock

spec = importlib.util.spec_from_file_location("agent_state_freshness", sys.argv[1])
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
root = Path(sys.argv[2])
failures = []

def snapshot(root):
    entries = []
    def visit(path, relative):
        info = path.lstat()
        mode = stat.S_IMODE(info.st_mode)
        if stat.S_ISLNK(info.st_mode):
            entries.append((relative, "link", mode, os.readlink(path)))
        elif stat.S_ISDIR(info.st_mode):
            entries.append((relative + "/" if relative else "", "dir", mode))
            for child in sorted(path.iterdir(), key=lambda item: item.name):
                visit(child, f"{relative}/{child.name}" if relative else child.name)
        elif stat.S_ISREG(info.st_mode):
            entries.append((relative, "file", mode, path.read_bytes()))
    visit(root, "")
    return entries

def env(base, pi, vibe, selector="pi"):
    return {
        "PATH": os.environ.get("PATH", ""),
        "AGENT_STATE_TEST": "1",
        "AGENT_STATE_HOSTS": selector,
        "AGENT_PI_HOME": str(pi),
        "AGENT_VIBE_HOME": str(vibe),
        "HOME": str(base / "home-env"),
        "VIBE_HOME": str(base / "runtime"),
    }

def refusal(label, function, diagnostic=None):
    try:
        function()
    except module.StateError as error:
        if diagnostic and diagnostic not in str(error):
            failures.append(f"{label}: wrong diagnostic: {error}")
        return
    except Exception as error:
        failures.append(f"{label}: wrong error {type(error).__name__}: {error}")
    else:
        failures.append(f"{label}: accepted a stale plan")

with tempfile.TemporaryDirectory() as temporary:
    base = Path(temporary)
    home = base / "home"
    ambientPi = base / "ambient-pi"
    ambientVibe = base / "ambient-vibe"
    with mock.patch.dict(os.environ, env(base, ambientPi, ambientVibe), clear=True):
        plan = module.render_plan(root, home)
    before = snapshot(base)
    refusal("stale process environment", lambda: module.apply_selected_plans([plan]), "environment")
    if snapshot(base) != before:
        failures.append("stale process environment changed trees")

with tempfile.TemporaryDirectory() as temporary:
    base = Path(temporary)
    home = base / "home"
    other = base / "other"
    ambientVibe = base / "ambient-vibe"
    mapping = env(base, home, ambientVibe)
    plans = module.build_selected_plans(root, env=mapping)
    mapping["AGENT_PI_HOME"] = str(other)
    before = snapshot(base)
    refusal("mutated explicit environment", lambda: module.apply_selected_plans(plans), "environment")
    if snapshot(base) != before:
        failures.append("mutated explicit environment changed trees")

with tempfile.TemporaryDirectory() as temporary:
    base = Path(temporary)
    clone = base / "clone"
    shutil.copytree(root, clone)
    home = base / "home"
    ambientPi = base / "ambient-pi"
    ambientVibe = base / "ambient-vibe"
    with mock.patch.dict(os.environ, env(base, ambientPi, ambientVibe), clear=True):
        plan = module.render_plan(clone, home)
        clone.rename(base / "moved-clone")
        before = snapshot(base)
        refusal("stale clone root", lambda: module.apply_selected_plans([plan]), "root")
        if snapshot(base) != before:
            failures.append("stale clone root changed trees")

with tempfile.TemporaryDirectory() as temporary:
    base = Path(temporary)
    clone = base / "clone"
    shutil.copytree(root, clone)
    firstHome = base / "first"
    secondHome = base / "second"
    ambientPi = base / "ambient-pi"
    ambientVibe = base / "ambient-vibe"
    with mock.patch.dict(os.environ, env(base, ambientPi, ambientVibe), clear=True):
        first = module.render_plan(root, firstHome)
        second = module.render_plan(clone, secondHome)
        before = snapshot(base)
        refusal("mixed clone contexts", lambda: module.apply_selected_plans([first, second]), "mixed")
    if snapshot(base) != before:
        failures.append("mixed clone contexts changed trees")

with tempfile.TemporaryDirectory() as temporary:
    base = Path(temporary)
    pi = base / "pi"
    vibe = base / "vibe"
    mapping = env(base, pi, vibe, "pi,vibe")
    plans = module.build_selected_plans(root, env=mapping)
    before = snapshot(base)
    refusal("reversed bound hosts", lambda: module.apply_selected_plans(list(reversed(plans))), "hosts")
    refusal("duplicate bound hosts", lambda: module.apply_selected_plans([plans[0], plans[0]]), "hosts")
    if snapshot(base) != before:
        failures.append("invalid bound host batches changed trees")

with tempfile.TemporaryDirectory() as temporary:
    base = Path(temporary)
    cloneA = base / "clone-a"
    cloneB = base / "clone-b"
    shutil.copytree(root, cloneA)
    shutil.copytree(root, cloneB)
    home = base / "home"
    ambientPi = base / "ambient-pi"
    ambientVibe = base / "ambient-vibe"
    with mock.patch.dict(os.environ, env(base, ambientPi, ambientVibe), clear=True):
        plan = module.render_plan(cloneA, home)
        cloneA.rename(base / "original-a")
        cloneA.symlink_to(cloneB, target_is_directory=True)
        before = snapshot(base)
        refusal("retargeted clone root symlink", lambda: module.apply_selected_plans([plan]), "root")
        if snapshot(base) != before:
            failures.append("retargeted clone root symlink changed trees")

with tempfile.TemporaryDirectory() as temporary:
    base = Path(temporary)
    cloneA = base / "clone-a"
    cloneB = base / "clone-b"
    shutil.copytree(root, cloneA)
    shutil.copytree(root, cloneB)
    pi = base / "pi"
    vibe = base / "vibe"
    mapping = env(base, pi, vibe, "pi,vibe")
    plansA = module.build_selected_plans(cloneA, env=mapping)
    plansB = module.build_selected_plans(cloneB, env=mapping)
    before = snapshot(base)
    refusal("root-only mixed combined batch", lambda: module.apply_selected_plans([plansA[0], plansB[1]]), "mixed")
    if snapshot(base) != before:
        failures.append("root-only mixed combined batch changed trees")

with tempfile.TemporaryDirectory() as temporary:
    base = Path(temporary)
    selected = base / "selected"
    vibeA = base / "vibe-a"
    vibeB = base / "vibe-b"
    vibeA.mkdir()
    vibeB.mkdir()
    link = base / "vibe-link"
    link.symlink_to(vibeA, target_is_directory=True)
    mapping = env(base, selected, link, "pi")
    plan = module.build_selected_plans(root, env=mapping)[0]
    link.unlink()
    link.symlink_to(vibeB, target_is_directory=True)
    before = snapshot(base)
    refusal("retargeted unselected home link", lambda: module.apply_selected_plans([plan]), "Configured home paths")
    if snapshot(base) != before:
        failures.append("retargeted unselected home link changed trees")

for left, right, equal in [
    (True, 1, False),
    (False, 0, False),
    (1, 1.0, True),
    ({"nested": [True]}, {"nested": [1]}, False),
    ([1, 2], [2, 1], False),
    ({"a": 1, "b": 2}, {"b": 2, "a": 1}, True),
]:
    if (module._json_fingerprint(left) == module._json_fingerprint(right)) != equal:
        failures.append(f"fingerprint semantics failed for {left!r} and {right!r}")

cases = {
    "settings.json": (
        {"packages": ["npm:tracked"], "quietStartup": True},
        {"hostLocal": "keep"},
    ),
    "subagents.json": (
        {"defaultMaxTurns": 7},
        {"hostLocal": "keep"},
    ),
    "mcp-adapter.json": (
        {"mcpServers": {"tracked": {"url": "https://example.test"}}},
        {"hostLocal": "keep", "mcpServers": {}},
    ),
}
for kind, (tracked, current) in cases.items():
    with tempfile.TemporaryDirectory() as temporary:
        base = Path(temporary)
        clone = base / "clone"
        shutil.copytree(root, clone)
        home = base / "home"
        home.mkdir()
        (clone / "pi" / kind).write_text(json.dumps(tracked), encoding="utf-8")
        target = home / kind
        target.write_text(json.dumps(current), encoding="utf-8")
        ambientPi = base / "ambient-pi"
        ambientVibe = base / "ambient-vibe"
        with mock.patch.dict(os.environ, env(base, ambientPi, ambientVibe), clear=True):
            plan = module.render_plan(clone, home)
            mutated = dict(current)
            mutated["newHostKey"] = "fake-host-sentinel"
            target.write_text(json.dumps(mutated, indent=4) + "\n", encoding="utf-8")
            before = snapshot(base)
            refusal(f"mutated {kind} merge base", lambda: module.apply_selected_plans([plan]), "merge base")
            if snapshot(base) != before:
                failures.append(f"mutated {kind} merge base changed trees")

with tempfile.TemporaryDirectory() as temporary:
    base = Path(temporary)
    clone = base / "clone"
    shutil.copytree(root, clone)
    home = base / "home"
    home.mkdir()
    (clone / "pi" / "settings.json").write_text('{"quietStartup":true}\n', encoding="utf-8")
    target = home / "settings.json"
    target.write_text('{}\n', encoding="utf-8")
    outside = base / "outside.json"
    outside.write_text('{"fake":"sentinel"}\n', encoding="utf-8")
    ambientPi = base / "ambient-pi"
    ambientVibe = base / "ambient-vibe"
    with mock.patch.dict(os.environ, env(base, ambientPi, ambientVibe), clear=True):
        plan = module.render_plan(clone, home)
        target.unlink()
        target.symlink_to(outside)
        before = snapshot(base)
        refusal("symlink-swapped merge base", lambda: module.apply_selected_plans([plan]), "merge base")
        if snapshot(base) != before:
            failures.append("symlink-swapped merge base changed trees or its target")

for initialSymlink in [True, False]:
    with tempfile.TemporaryDirectory() as temporary:
        base = Path(temporary)
        clone = base / "clone"
        shutil.copytree(root, clone)
        home = base / "home"
        home.mkdir()
        (clone / "pi" / "settings.json").write_text('{"quietStartup":true}\n', encoding="utf-8")
        target = home / "settings.json"
        outside = base / "outside.json"
        outside.write_text('{"fake":"sentinel"}\n', encoding="utf-8")
        if initialSymlink:
            target.symlink_to(outside)
        else:
            target.write_text('{"hostLocal":"keep"}\n', encoding="utf-8")
        ambientPi = base / "ambient-pi"
        ambientVibe = base / "ambient-vibe"
        with mock.patch.dict(os.environ, env(base, ambientPi, ambientVibe), clear=True):
            plan = module.render_plan(clone, home)
            plan.merges[0].symlink = not initialSymlink
            before = snapshot(base)
            refusal(f"action symlink flag {initialSymlink} mutation", lambda: module.apply_selected_plans([plan]), "merge base")
            if snapshot(base) != before:
                failures.append(f"action symlink flag {initialSymlink} mutation changed trees or targets")

with tempfile.TemporaryDirectory() as temporary:
    base = Path(temporary)
    clone = base / "clone"
    shutil.copytree(root, clone)
    home = base / "home"
    home.mkdir()
    (clone / "pi" / "settings.json").write_text('{"quietStartup":true}\n', encoding="utf-8")
    target = home / "settings.json"
    target.write_text('{"hostLocal":"keep"}\n', encoding="utf-8")
    ambientPi = base / "ambient-pi"
    ambientVibe = base / "ambient-vibe"
    with mock.patch.dict(os.environ, env(base, ambientPi, ambientVibe), clear=True):
        plan = module.render_plan(clone, home)
        plan.merges[0].current["injected"] = "fake-host-sentinel"
        before = snapshot(base)
        refusal("action current mutation", lambda: module.apply_selected_plans([plan]), "merge base")
        if snapshot(base) != before:
            failures.append("action current mutation changed trees")

with tempfile.TemporaryDirectory() as temporary:
    base = Path(temporary)
    clone = base / "clone"
    shutil.copytree(root, clone)
    home = base / "home"
    home.mkdir()
    (clone / "pi" / "settings.json").write_text('{}\n', encoding="utf-8")
    outside = base / "outside.json"
    outside.write_text('{}\n', encoding="utf-8")
    target = home / "settings.json"
    target.symlink_to(outside)
    ambientPi = base / "ambient-pi"
    ambientVibe = base / "ambient-vibe"
    with mock.patch.dict(os.environ, env(base, ambientPi, ambientVibe), clear=True):
        plan = module.render_plan(clone, home)
        target.unlink()
        target.write_text('{}\n', encoding="utf-8")
        before = snapshot(base)
        refusal("reverse symlink merge-base swap", lambda: module.apply_selected_plans([plan]), "merge base")
        if snapshot(base) != before:
            failures.append("reverse symlink merge-base swap changed trees or former target")

with tempfile.TemporaryDirectory() as temporary:
    base = Path(temporary)
    clone = base / "clone"
    shutil.copytree(root, clone)
    home = base / "home"
    home.mkdir()
    (clone / "pi" / "settings.json").write_text('{"quietStartup":1.0,"packages":[1.0]}\n', encoding="utf-8")
    target = home / "settings.json"
    target.write_text('{"quietStartup":1,"packages":[1]}\n', encoding="utf-8")
    ambientPi = base / "ambient-pi"
    ambientVibe = base / "ambient-vibe"
    with mock.patch.dict(os.environ, env(base, ambientPi, ambientVibe), clear=True):
        plan = module.render_plan(clone, home)
        target.write_text(json.dumps({"quietStartup": 1.0, "packages": [1.0]}, indent=4) + "\n", encoding="utf-8")
        try:
            module.apply_selected_plans([plan])
        except Exception as error:
            failures.append(f"numeric/formatting merge control failed: {type(error).__name__}: {error}")
    if not target.read_text(encoding="utf-8").startswith('{\n    "quietStartup"'):
        failures.append("numeric/formatting merge control rewrote an equal base")

if failures:
    print("\n".join(failures))
    raise SystemExit(1)
print("freshness and merge-base probes OK")
`;
	const root = fixture();
	try {
		const result = probe(script, [root]);
		assert.equal(result.code, 0, result.out + result.err);
		assert.match(result.out, /freshness and merge-base probes OK/);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("apply tokens bind dynamic prune candidates and preserve every host-only canary", () => {
	const script = String.raw`
import contextlib
import copy
import importlib.util
import io
import os
import shutil
import stat
import sys
import tempfile
from pathlib import Path
from unittest import mock

spec = importlib.util.spec_from_file_location("agent_state_apply_token", sys.argv[1])
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
root = Path(sys.argv[2])
failures = []
refusalOutputs = []
canaryValues = []

def snapshot(root):
    entries = []
    def visit(path, relative):
        info = path.lstat()
        mode = stat.S_IMODE(info.st_mode)
        if stat.S_ISLNK(info.st_mode):
            entries.append((relative, "link", mode, os.readlink(path)))
        elif stat.S_ISDIR(info.st_mode):
            entries.append((relative + "/" if relative else "", "dir", mode))
            for child in sorted(path.iterdir(), key=lambda item: item.name):
                visit(child, f"{relative}/{child.name}" if relative else child.name)
        elif stat.S_ISREG(info.st_mode):
            entries.append((relative, "file", mode, path.read_bytes()))
    visit(root, "")
    return entries

def env(base, pi, vibe, selector="pi"):
    return {
        "PATH": os.environ.get("PATH", ""),
        "AGENT_STATE_TEST": "1",
        "AGENT_STATE_HOSTS": selector,
        "AGENT_PI_HOME": str(pi),
        "AGENT_VIBE_HOME": str(vibe),
        "HOME": str(base / "home-env"),
        "VIBE_HOME": str(base / "runtime"),
    }

def refusal(label, function, diagnostic=None):
    try:
        function()
    except module.StateError as error:
        text = str(error)
        refusalOutputs.append(text)
        if diagnostic and diagnostic not in text:
            failures.append(f"{label}: wrong diagnostic: {text}")
        return text
    except Exception as error:
        text = f"{type(error).__name__}: {error}"
        refusalOutputs.append(text)
        failures.append(f"{label}: wrong error {text}")
        return text
    else:
        refusalOutputs.append("")
        failures.append(f"{label}: accepted an unvalidated or stale apply")
        return ""

with tempfile.TemporaryDirectory() as temporary:
    base = Path(temporary)
    home = base / "home"
    ambientPi = base / "ambient-pi"
    ambientVibe = base / "ambient-vibe"
    with mock.patch.dict(os.environ, env(base, ambientPi, ambientVibe), clear=True):
        plan = module.render_plan(root, home)
        before = snapshot(base)
        refusal("direct apply without token", lambda: module._apply_plan(plan), "validated")
        if snapshot(base) != before:
            failures.append("direct apply without token changed trees")

for mode in ["target", "dynamic", "environment", "symlink-add", "symlink-retarget", "wrong-batch"]:
    with tempfile.TemporaryDirectory() as temporary:
        base = Path(temporary)
        home = base / "home"
        ambientPi = base / "ambient-pi"
        ambientVibe = base / "ambient-vibe"
        with mock.patch.dict(os.environ, env(base, ambientPi, ambientVibe), clear=True):
            plan = module.render_plan(root, home)
            candidate = plan
            link = None
            if mode == "symlink-retarget":
                outsideA = base / "outside-a"
                outsideB = base / "outside-b"
                outsideA.write_text("outside a", encoding="utf-8")
                outsideB.write_text("outside b", encoding="utf-8")
                link = home / "agents" / "late-link"
                link.parent.mkdir(parents=True, exist_ok=True)
                link.symlink_to(outsideA)
            if mode in {"dynamic", "symlink-add", "symlink-retarget"}:
                (home / "agents").mkdir(parents=True, exist_ok=True)
            validated = module._validate_plan_batch([plan])
            if mode == "target":
                plan.files[0].target = home / "RETARGETED"
            elif mode == "dynamic":
                orphan = home / "agents" / "late-orphan"
                orphan.parent.mkdir(parents=True, exist_ok=True)
                orphan.write_text("late orphan", encoding="utf-8")
            elif mode == "environment":
                os.environ["HOME"] = str(base / "changed-home")
            elif mode == "symlink-add":
                outside = base / "outside"
                outside.write_text("outside sentinel", encoding="utf-8")
                link = home / "agents" / "late-link"
                link.parent.mkdir(parents=True, exist_ok=True)
                link.symlink_to(outside)
            elif mode == "symlink-retarget":
                link.unlink()
                link.symlink_to(outsideB)
            else:
                candidate = copy.copy(plan)
            before = snapshot(base)
            refusal(f"stale token {mode}", lambda: module._apply_plan(candidate, validated), "validated")
            if snapshot(base) != before:
                failures.append(f"stale token {mode} changed trees or link targets")

with tempfile.TemporaryDirectory() as temporary:
    base = Path(temporary)
    clone = base / "clone"
    shutil.copytree(root, clone)
    home = base / "home"
    home.mkdir()
    (clone / "pi" / "settings.json").write_text('{"quietStartup":true}\n', encoding="utf-8")
    target = home / "settings.json"
    target.write_text('{}\n', encoding="utf-8")
    ambientPi = base / "ambient-pi"
    ambientVibe = base / "ambient-vibe"
    with mock.patch.dict(os.environ, env(base, ambientPi, ambientVibe), clear=True):
        plan = module.render_plan(clone, home)
        validated = module._validate_plan_batch([plan])
        target.write_text('{"newHostKey":"fake-host-sentinel"}\n', encoding="utf-8")
        canaryValues.append("fake-host-sentinel")
        before = snapshot(base)
        refusal("post-token merge-base mutation", lambda: module._apply_plan(plan, validated), "validated")
        if snapshot(base) != before:
            failures.append("post-token merge-base mutation changed trees")

for mode in ["missing-to-empty", "empty-to-missing", "mode"]:
    with tempfile.TemporaryDirectory() as temporary:
        base = Path(temporary)
        home = base / "home"
        home.mkdir()
        pruneRoot = home / "prompts"
        if mode != "missing-to-empty":
            pruneRoot.mkdir()
        ambientPi = base / "ambient-pi"
        ambientVibe = base / "ambient-vibe"
        with mock.patch.dict(os.environ, env(base, ambientPi, ambientVibe), clear=True):
            plan = module.render_plan(root, home)
            validated = module._validate_plan_batch([plan])
            if mode == "missing-to-empty":
                pruneRoot.mkdir()
            elif mode == "empty-to-missing":
                pruneRoot.rmdir()
            else:
                pruneRoot.chmod(0o700)
            before = snapshot(base)
            refusal(f"root transition {mode}", lambda: module._apply_plan(plan, validated), "validated")
            if snapshot(base) != before:
                failures.append(f"root transition {mode} changed trees")

with tempfile.TemporaryDirectory() as temporary:
    base = Path(temporary)
    home = base / "home"
    orphan = home / "agents" / "auth.json"
    orphan.parent.mkdir(parents=True)
    orphan.write_text("fake-key-canary", encoding="utf-8")
    canaryValues.append("fake-key-canary")
    ambientPi = base / "ambient-pi"
    ambientVibe = base / "ambient-vibe"
    with mock.patch.dict(os.environ, env(base, ambientPi, ambientVibe), clear=True):
        plan = module.render_plan(root, home)
        tree = next(tree for tree in plan.trees if tree.root.name == "agents")
        key = sorted(tree.files)[0]
        action = tree.files.pop(key)
        tree.files["auth.json"] = action
        before = snapshot(base)
        refusal("tree-key mutation", lambda: module.apply_selected_plans([plan]))
        if snapshot(base) != before:
            failures.append("tree-key mutation changed trees or orphan canary")

with tempfile.TemporaryDirectory() as temporary:
    base = Path(temporary)
    home = base / "home"
    orphan = home / "agents" / "auth.json"
    orphan.parent.mkdir(parents=True)
    orphan.write_text("fake-key-canary", encoding="utf-8")
    outside = base / "outside" / "auth.json"
    outside.parent.mkdir(parents=True)
    outside.write_text("fake-owned-tree-canary", encoding="utf-8")
    canaryValues.extend(["fake-key-canary", "fake-owned-tree-canary"])
    ambientPi = base / "ambient-pi"
    ambientVibe = base / "ambient-vibe"
    with mock.patch.dict(os.environ, env(base, ambientPi, ambientVibe), clear=True):
        plan = module.render_plan(root, home)
        tree = next(tree for tree in plan.trees if tree.root.name == "skills")
        tree.dirs.remove("agent-state")
        tree.dirs.add("./agent-state")
        protected = {orphan, outside}
        protectedReads = []
        originalReadText = Path.read_text
        originalReadBytes = Path.read_bytes
        originalOpen = Path.open
        originalIoOpen = io.open
        def guard(path):
            if Path(path) in protected:
                protectedReads.append(str(path))
                raise AssertionError(f"content read guard tripped for {path}")
        def guardedText(path, *args, **kwargs):
            guard(path)
            return originalReadText(path, *args, **kwargs)
        def guardedBytes(path, *args, **kwargs):
            guard(path)
            return originalReadBytes(path, *args, **kwargs)
        def guardedOpen(path, *args, **kwargs):
            guard(path)
            return originalOpen(path, *args, **kwargs)
        def guardedIoOpen(path, *args, **kwargs):
            guard(path)
            return originalIoOpen(path, *args, **kwargs)
        def contentGuards():
            stack = contextlib.ExitStack()
            stack.enter_context(mock.patch.object(Path, "read_text", guardedText))
            stack.enter_context(mock.patch.object(Path, "read_bytes", guardedBytes))
            stack.enter_context(mock.patch.object(Path, "open", guardedOpen))
            stack.enter_context(mock.patch.object(io, "open", guardedIoOpen))
            return stack
        before = snapshot(base)
        with contentGuards():
            refusal("aliased directory key", lambda: module.apply_selected_plans([plan]))
        if protectedReads:
            failures.append("aliased directory key read protected orphan/outside content")
        if snapshot(base) != before:
            failures.append("aliased directory key changed trees or orphan/outside canaries")
        for method in ["read_text", "read_bytes", "open", "io.open"]:
            for path in protected:
                try:
                    with contentGuards():
                        if method == "open":
                            path.open("rb")
                        elif method == "io.open":
                            io.open(path, "rb")
                        else:
                            getattr(path, method)()
                except AssertionError:
                    pass
                else:
                    failures.append(f"directory-key {method} guard did not trip for {path}")

with tempfile.TemporaryDirectory() as temporary:
    base = Path(temporary)
    home = base / "home"
    ambientPi = base / "ambient-pi"
    ambientVibe = base / "ambient-vibe"
    with mock.patch.dict(os.environ, env(base, ambientPi, ambientVibe), clear=True):
        plan = module.render_plan(root, home)
        try:
            written = module.apply_selected_plans([plan])
            if not isinstance(written, list) or not all(isinstance(item, str) for item in written):
                failures.append("public apply did not preserve list[str]")
        except Exception as error:
            failures.append(f"public apply list control failed: {type(error).__name__}: {error}")

def writeCanaries(home):
    values = []
    for index, entry in enumerate(module.HOST_ONLY):
        relative = entry.rstrip("/")
        path = home / relative
        value = f"fake-canary-{index}-DO-NOT-EMIT"
        if entry.endswith("/"):
            path.mkdir(parents=True, exist_ok=True)
            path = path / "canary.txt"
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(value, encoding="utf-8")
        values.append(value)
    canaryValues.extend(values)
    return values

with tempfile.TemporaryDirectory() as temporary:
    base = Path(temporary)
    selected = base / "selected-vibe"
    unselected = base / "unselected-pi"
    unselected.mkdir()
    canaries = writeCanaries(unselected)
    orphan = selected / "agents" / "auth.json"
    orphan.parent.mkdir(parents=True)
    orphan.write_text("fake-owned-tree-canary", encoding="utf-8")
    canaryValues.append("fake-owned-tree-canary")
    orphanLink = selected / "agents" / "orphan-link"
    orphanLink.symlink_to(unselected / "auth.json")
    mapping = env(base, unselected, selected, "vibe")
    beforeUnselected = snapshot(unselected)
    protected = {orphan, orphanLink, unselected / "auth.json"}
    originalReadText = Path.read_text
    originalReadBytes = Path.read_bytes
    originalOpen = Path.open
    originalIoOpen = io.open
    def guard(path):
        if Path(path) in protected:
            raise AssertionError(f"content read guard tripped for {path}")
    def guardedText(path, *args, **kwargs):
        guard(path)
        return originalReadText(path, *args, **kwargs)
    def guardedBytes(path, *args, **kwargs):
        guard(path)
        return originalReadBytes(path, *args, **kwargs)
    def guardedOpen(path, *args, **kwargs):
        guard(path)
        return originalOpen(path, *args, **kwargs)
    def guardedIoOpen(path, *args, **kwargs):
        guard(path)
        return originalIoOpen(path, *args, **kwargs)
    def contentGuards():
        stack = contextlib.ExitStack()
        stack.enter_context(mock.patch.object(Path, "read_text", guardedText))
        stack.enter_context(mock.patch.object(Path, "read_bytes", guardedBytes))
        stack.enter_context(mock.patch.object(Path, "open", guardedOpen))
        stack.enter_context(mock.patch.object(io, "open", guardedIoOpen))
        return stack
    try:
        with contentGuards():
            plans = module.build_selected_plans(root, env=mapping)
            written = module.apply_selected_plans(plans)
        if orphan.exists() or orphanLink.exists() or orphanLink.is_symlink():
            failures.append("owned-tree orphan or orphan symlink was not pruned")
        if any(str(unselected) in item for item in written):
            failures.append("selected Vibe apply wrote into the unselected pi home")
        for method in ["read_text", "read_bytes", "open", "io.open"]:
            for path in protected:
                try:
                    with contentGuards():
                        if method == "open":
                            path.open("rb")
                        elif method == "io.open":
                            io.open(path, "rb")
                        else:
                            getattr(path, method)()
                except AssertionError:
                    pass
                else:
                    failures.append(f"{method} guard did not trip for {path}")
    except Exception as error:
        failures.append(f"dynamic prune/canary control failed: {type(error).__name__}: {error}")
    if snapshot(unselected) != beforeUnselected:
        failures.append("dynamic prune changed an unselected host-only canary or symlink target")

with tempfile.TemporaryDirectory() as temporary:
    base = Path(temporary)
    selected = base / "selected-file"
    selected.write_text("selected sentinel", encoding="utf-8")
    unselected = base / "unselected-pi"
    unselected.mkdir()
    canaries = writeCanaries(unselected)
    mapping = env(base, unselected, selected, "vibe")
    beforeUnselected = snapshot(unselected)
    error = refusal("credential-safe selected-root refusal", lambda: module.apply_selected_plans(module.build_selected_plans(root, env=mapping)), "not a directory")
    if any(value in error for value in canaries):
        failures.append("refusal emitted a host-only canary value")
    if snapshot(unselected) != beforeUnselected:
        failures.append("selected-root refusal changed unselected canaries")
    if selected.read_text(encoding="utf-8") != "selected sentinel":
        failures.append("selected-root refusal changed the selected file")

for value in canaryValues:
    if any(value in output for output in refusalOutputs):
        failures.append("refusal output leaked a fake canary")
        break

if failures:
    print("\n".join(failures))
    raise SystemExit(1)
print("apply-token, dynamic-prune, and canary probes OK")
`;
	const root = fixture();
	try {
		const scanOutput = (candidate) => assert.doesNotMatch(
			candidate.out + candidate.err,
			/fake-canary-\d+-DO-NOT-EMIT|fake-owned-tree-canary|fake-key-canary|fake-host-sentinel|fake-auth-sentinel/,
		);
		const result = probe(script, [root]);
		assert.equal(result.code, 0, result.out + result.err);
		assert.match(result.out, /apply-token, dynamic-prune, and canary probes OK/);
		scanOutput(result);
		const leakScript = script.replace(
			'for value in canaryValues:\n    if any(value in output for output in refusalOutputs):',
			'refusalOutputs.append("fake-canary-0-DO-NOT-EMIT")\nprint("fake-canary-0-DO-NOT-EMIT")\nfor value in canaryValues:\n    if any(value in output for output in refusalOutputs):',
		);
		assert.notEqual(leakScript, script, "leak control did not alter the probe");
		const leaked = probe(leakScript, [root]);
		assert.notEqual(leaked.code, 0, "internal exception-text leak scan did not trip");
		assert.match(leaked.out, /refusal output leaked a fake canary/);
		assert.throws(() => scanOutput(leaked), "complete stdout/stderr leak scan did not trip");
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("Vibe overlay targets refuse unknown roles and skill files before combined writes", () => {
	const cases = [
		["role", { role_overlays: { typo: [{ old: "not present", new: "x" }] } }],
		["normalized role file", { role_overlays: { "typo.md": [{ old: "not present", new: "x" }] } }],
		["normalized role path", { role_overlays: { "agents/typo.md": [{ old: "not present", new: "x" }] } }],
		["skill", { skill_overlays: { typo: [{ old: "not present", new: "x" }] } }],
		["excluded skill", { skill_overlays: { "browser-sessions/SKILL.md": [{ old: "not present", new: "x" }] } }],
		["skill file", { skill_overlays: { "agent-state/TYPO.md": [{ old: "not present", new: "x" }] } }],
	];
	for (const [label, overlay] of cases) {
		const root = fixture();
		const { pi, vibe } = homes();
		try {
			writeFileSync(join(pi, "keep"), `pi ${label}\n`);
			writeFileSync(join(vibe, "keep"), `vibe ${label}\n`);
			const beforePi = homeSnapshot(pi);
			const beforeVibe = homeSnapshot(vibe);
			writeFileSync(join(root, "vibe", "overlay.json"), JSON.stringify(overlay) + "\n");
			const result = run(root, pi, vibe, "sync", "pi,vibe");
			assert.equal(result.code, 1, `${label} was accepted: ${result.out}${result.err}`);
			assert.match(result.err, /unknown/i);
			assert.deepEqual(homeSnapshot(pi), beforePi, `${label} changed pi`);
			assert.deepEqual(homeSnapshot(vibe), beforeVibe, `${label} changed vibe`);
		} finally {
			cleanup(root, pi, vibe);
		}
	}
});

test("Vibe overlay target validation accepts intentional lookup forms and distinct roles", () => {
	const controls = [
		{
			label: "wildcard",
			overlay: {
				role_overlays: { "*": [{ old: "Pi body.", new: "Wildcard body." }] },
				skill_overlays: { "*": [{ old: "Pi manager", new: "Wildcard manager." }] },
			},
			role: "Wildcard body.",
			skill: "Wildcard manager.",
		},
		{
			label: "group",
			overlay: { skill_overlays: { "agent-state": [{ old: "Pi manager", new: "Group manager." }] } },
			skill: "Group manager.",
		},
		{
			label: "qualified per-file",
			overlay: { skill_overlays: { "agent-state/SKILL.md": [{ old: "Pi manager", new: "Qualified manager." }] } },
			skill: "Qualified manager.",
		},
		{
			label: "relative per-file",
			overlay: { skill_overlays: { "SKILL.md": [{ old: "Pi manager", new: "Relative manager." }] } },
			skill: "Relative manager.",
		},
	];
	for (const control of controls) {
		const root = fixture();
		const { pi, vibe } = homes();
		try {
			writeFileSync(join(root, "vibe", "overlay.json"), JSON.stringify(control.overlay) + "\n");
			const result = run(root, pi, vibe, "sync", "vibe");
			assert.equal(result.code, 0, `${control.label}: ${result.err}`);
			if (control.role !== undefined) {
				assert.match(readFileSync(join(vibe, "agents", "worker.toml"), "utf8"), new RegExp(control.role));
			}
			assert.match(
				readFileSync(join(vibe, "skills", "agent-state", "SKILL.md"), "utf8"),
				new RegExp(control.skill),
			);
		} finally {
			cleanup(root, pi, vibe);
		}
	}

	const root = fixture();
	const { pi, vibe } = homes();
	try {
		const worker = readFileSync(join(root, "pi", "agents", "worker.md"));
		writeFileSync(join(root, "pi", "agents", "helper.md"), worker);
		git(root, "add", "pi/agents/helper.md");
		git(root, "commit", "-qm", "add helper");
		writeFileSync(
			join(root, "vibe", "overlay.json"),
			JSON.stringify({
				role_overlays: {
					worker: [{ old: "Pi body.", new: "Worker body." }],
					helper: [{ old: "Pi body.", new: "Helper body." }],
				},
			}) + "\n",
		);
		const result = run(root, pi, vibe, "sync", "vibe");
		assert.equal(result.code, 0, result.err);
		assert.match(readFileSync(join(vibe, "agents", "worker.toml"), "utf8"), /Worker body\./);
		assert.match(readFileSync(join(vibe, "agents", "helper.toml"), "utf8"), /Helper body\./);
	} finally {
		cleanup(root, pi, vibe);
	}
});

test("missing Vibe sources fail closed for stale named overlays and prune otherwise", () => {
	const overlays = {
			role: { role_overlays: { worker: [{ old: "Pi body.", new: "x" }] } },
			"role wildcard": { role_overlays: { "*": [{ old: "Pi body.", new: "x" }] } },
			skill: { skill_overlays: { "agent-state/SKILL.md": [{ old: "Pi manager", new: "x" }] } },
			"skill group": { skill_overlays: { "agent-state": [{ old: "Pi manager", new: "x" }] } },
			"skill wildcard": { skill_overlays: { "*": [{ old: "Pi manager", new: "x" }] } },
			"skill wildcard no text": { skill_overlays: { "*": [{ old: "Pi manager", new: "x" }] } },
			"skill group no text": { skill_overlays: { "agent-state": [{ old: "Pi manager", new: "x" }] } },
		};
	for (const kind of ["role", "role wildcard", "skill", "skill group", "skill wildcard", "skill wildcard no text", "skill group no text"]) {
		const root = fixture();
		const { pi, vibe } = homes();
		try {
			writeFileSync(join(pi, "keep"), `pi ${kind}\n`);
			writeFileSync(join(vibe, "keep"), `vibe ${kind}\n`);
			const beforePi = homeSnapshot(pi);
			const beforeVibe = homeSnapshot(vibe);
			const relative = kind.startsWith("role") ? "pi/agents/worker.md" : "pi/skills/agent-state/SKILL.md";
			if (kind.endsWith("no text")) {
				writeFileSync(join(root, "pi", "skills", "agent-state", "asset.bin"), Buffer.from([0, 1, 2]));
				git(root, "add", "pi/skills/agent-state/asset.bin");
				git(root, "commit", "-qm", "add binary skill asset");
			}
			git(root, "rm", "-q", "--", relative);
			const overlay = overlays[kind];
			writeFileSync(join(root, "vibe", "overlay.json"), JSON.stringify(overlay) + "\n");
			const result = run(root, pi, vibe, "sync", "pi,vibe");
			assert.equal(result.code, 1, `${kind} stale overlay was accepted: ${result.out}${result.err}`);
			assert.match(result.err, /unknown/i);
			assert.deepEqual(homeSnapshot(pi), beforePi, `${kind} changed pi`);
			assert.deepEqual(homeSnapshot(vibe), beforeVibe, `${kind} changed vibe`);
		} finally {
			cleanup(root, pi, vibe);
		}
	}

	for (const kind of ["role", "skill"]) {
		const root = fixture();
		const { pi, vibe } = homes();
		try {
			writeFileSync(join(root, "vibe", "overlay.json"), "{}\n");
			let result = run(root, pi, vibe, "sync", "vibe");
			assert.equal(result.code, 0, result.err);
			const output = kind === "role"
				? join(vibe, "agents", "worker.toml")
				: join(vibe, "skills", "agent-state", "SKILL.md");
			const unrelated = kind === "role"
				? join(vibe, "skills", "agent-state", "SKILL.md")
				: join(vibe, "agents", "worker.toml");
			assert.ok(existsSync(output), `${kind} initial output is missing`);
			assert.ok(existsSync(unrelated), `${kind} unrelated output is missing`);
			writeFileSync(join(vibe, "keep"), "keep\n");
			const relative = kind === "role" ? "pi/agents/worker.md" : "pi/skills/agent-state/SKILL.md";
			git(root, "rm", "-q", "--", relative);
			result = run(root, pi, vibe, "sync", "vibe");
			assert.equal(result.code, 0, `${kind} ordinary missing source failed: ${result.err}`);
			assert.ok(!existsSync(output), `${kind} mapped output was not pruned`);
			assert.ok(existsSync(unrelated), `${kind} pruned an unrelated output`);
			assert.equal(readFileSync(join(vibe, "keep"), "utf8"), "keep\n");
		} finally {
			cleanup(root, pi, vibe);
		}
	}
});

test("missing Vibe HARNESS refuses targeted overlays and prunes only without targets", () => {
	const root = fixture();
	const { pi, vibe } = homes();
	try {
		let result = run(root, pi, vibe, "sync", "pi,vibe");
		assert.equal(result.code, 0, result.err);
		const output = join(vibe, "HARNESS.md");
		assert.ok(existsSync(output), "initial HARNESS output is missing");
		writeFileSync(join(pi, "keep"), "pi keep\n");
		writeFileSync(join(vibe, "keep"), "vibe keep\n");
		const overlayPath = join(root, "vibe", "overlay.json");
		const overlay = JSON.parse(readFileSync(overlayPath, "utf8"));
		overlay.harness_overlays = [{ old: "# Synthetic Vibe harness", new: "# Changed harness" }];
		writeFileSync(overlayPath, JSON.stringify(overlay) + "\n");
		git(root, "rm", "-q", "--", "vibe/HARNESS.md");
		const beforePi = homeSnapshot(pi);
		const beforeVibe = homeSnapshot(vibe);
		result = run(root, pi, vibe, "sync", "pi,vibe");
		assert.equal(result.code, 1, `targeted missing HARNESS was accepted: ${result.out}${result.err}`);
		assert.match(result.err, /harness/i);
		assert.match(result.err, /missing|stale|unknown/i);
		assert.deepEqual(homeSnapshot(pi), beforePi, "targeted refusal changed pi");
		assert.deepEqual(homeSnapshot(vibe), beforeVibe, "targeted refusal changed Vibe");

		overlay.harness_overlays = [];
		writeFileSync(overlayPath, JSON.stringify(overlay) + "\n");
		result = run(root, pi, vibe, "sync", "pi,vibe");
		assert.equal(result.code, 0, `untargeted missing HARNESS failed: ${result.err}`);
		assert.ok(!existsSync(output), "untargeted missing HARNESS was not pruned");
		assert.equal(readFileSync(join(vibe, "keep"), "utf8"), "vibe keep\n");
		assert.deepEqual(homeSnapshot(pi), beforePi, "untargeted pruning changed pi");
	} finally {
		cleanup(root, pi, vibe);
	}
});

test("clone sources refuse traversal and original-path symlinks before outside reads", () => {
	const source = LOAD_STATE + String.raw`
from pathlib import Path
import tempfile
with tempfile.TemporaryDirectory(prefix="task77-ac1-node-") as raw:
    base = Path(raw)
    root = base / "clone"
    root.mkdir()
    sentinel = "AC1-NODE-OUTSIDE-SENTINEL-51bc"
    outside = base / "outside.md"
    outside.write_text(sentinel)
    original = Path.read_text
    def guarded(self, *args, **kwargs):
        try:
            self.resolve().relative_to(root.resolve())
        except ValueError as error:
            raise AssertionError("outside content access") from error
        return original(self, *args, **kwargs)
    Path.read_text = guarded
    try:
        for candidate in (Path("../outside.md"), root / ".." / "outside.md", outside):
            try:
                m._read_clone_text(candidate, root)
            except m.StateError as error:
                assert sentinel not in str(error)
            else:
                raise AssertionError(f"accepted clone escape {candidate}")
        (root / "linked").symlink_to(base, target_is_directory=True)
        try:
            m._read_clone_text(root / "linked" / "outside.md", root)
        except m.StateError:
            pass
        else:
            raise AssertionError("accepted ancestor symlink")
        (root / "leaf.md").symlink_to(outside)
        try:
            m._read_clone_text(root / "leaf.md", root)
        except m.StateError:
            pass
        else:
            raise AssertionError("accepted leaf symlink")
        allowed = root / "allowed.md"
        allowed.write_text("allowed\n")
        assert m._read_clone_text(Path("allowed.md"), root) == "allowed\n"
        assert m._read_clone_text(allowed, root) == "allowed\n"
    finally:
        Path.read_text = original
print("clone confinement OK")
`;
	const result = probe(source);
	assert.equal(result.code, 0, result.err);
	assert.match(result.out, /clone confinement OK/);
});

test("overlay identities are canonical and generic aliases require exact raw repeats", () => {
	const source = LOAD_STATE + String.raw`
def frag():
    return [{"old": "a", "new": "b"}]

def refuse(data):
    try:
        m.Overlay(data)
    except m.StateError:
        return
    except Exception as error:
        raise AssertionError(f"wrong error type: {type(error).__name__}") from error
    raise AssertionError("accepted invalid overlay identity")

for data in (
    {"role_overlays": {"agents/../reviewer.md": frag()}},
    {"role_overlays": {"agents\\reviewer.md": frag(), "reviewer": frag()}},
    {"skill_overlays": {"./foo": frag()}},
    {"skill_overlays": {"": {}}},
    {"overlays": [
        {"path": "AGENTS.md", "old": "a", "new": "b"},
        {"file": "AGENTS.md", "old": "c", "new": "d"},
    ]},
    {"overlays": [
        {"path": "AGENTS.md", "old": "a", "new": "b"},
        {"path": "pi/AGENTS.md", "old": "c", "new": "d"},
    ]},
    {1: []},
    {"role_overlays": {"reviewer": {"instruction_overlays": [], "bad": 1, 2: []}}},
):
    refuse(data)

for spelling in ("reviewer", "reviewer.md", "agents/reviewer.md", "pi\\agents\\reviewer.md"):
    overlay = m.Overlay({"role_overlays": {spelling: frag()}})
    assert set(overlay.role_overlays) == {"reviewer"}
for spelling in ("skills/agent-state/SKILL.md", "pi\\skills\\agent-state\\SKILL.md"):
    overlay = m.Overlay({"skill_overlays": {spelling: frag()}})
    assert set(overlay.skill_overlays) == {"agent-state/SKILL.md"}
assert m.Overlay({"skill_overlays": {"agent-state": {}}}).skill_overlays == {}
repeat = m.Overlay({"overlays": [
    {"path": "AGENTS.md", "old": "a", "new": "b"},
    {"path": "AGENTS.md", "old": "c", "new": "d"},
]})
assert repeat.contract_overlays == (("a", "b"), ("c", "d"))
distinct = m.Overlay({"overlays": [
    {"path": "agents/reviewer.md", "old": "a", "new": "b"},
    {"file": "agents/other.md", "old": "c", "new": "d"},
]})
assert set(distinct.role_overlays) == {"reviewer", "other"}
print("canonical overlay identities OK")
`;
	const result = probe(source);
	assert.equal(result.code, 0, result.err);
	assert.match(result.out, /canonical overlay identities OK/);
});

test("duplicate overlay targets refuse across aliases and normalized names", () => {
	const source = LOAD_STATE + String.raw`
def expect_duplicate(data):
    try:
        m.Overlay(data)
    except m.StateError as error:
        assert "duplicate" in str(error).lower(), str(error)
    else:
        raise AssertionError(f"accepted duplicate overlay target: {data!r}")

cases = [
    {
        "contract_overlays": [{"old": "a", "new": "b"}],
        "overlays": {"AGENTS.md": [{"old": "c", "new": "d"}]},
    },
    {
        "overlays": {
            "agents/foo.md": [{"old": "a", "new": "b"}],
            "roles": {"foo": [{"old": "c", "new": "d"}]},
        },
    },
    {
        "overlays": {"agents/foo.md": [{"old": "a", "new": "b"}]},
        "role_overlays": {"foo.md": [{"old": "c", "new": "d"}]},
    },
    {
        "overlays": {"skills/agent-state/SKILL.md": [{"old": "a", "new": "b"}]},
        "skill_overlays": {"agent-state/SKILL.md": [{"old": "c", "new": "d"}]},
    },
    {
        "files": {"AGENTS.md": [{"old": "a", "new": "b"}]},
        "replacements": {"contract": [{"old": "c", "new": "d"}]},
    },
    {
        "contract_overlays": [{"old": "a", "new": "b"}],
        "contract": [{"old": "c", "new": "d"}],
    },
    {
        "skill_overlays": {"skills/agent-state/SKILL.md": [{"old": "e", "new": "f"}]},
        "overlays": {"skills/agent-state/SKILL.md": [{"old": "g", "new": "h"}]},
    },
]
for case in cases:
    expect_duplicate(case)

grouped = m.Overlay({
    "contract_overlays": [{"old": "a", "new": "b"}, {"old": "c", "new": "d"}],
})
assert grouped.contract_overlays == (("a", "b"), ("c", "d"))
assert m.apply_exact_overlays("a c", grouped.contract_overlays) == "b d"
listed = m.Overlay({
    "overlays": [
        {"path": "AGENTS.md", "old": "a", "new": "b"},
        {"path": "AGENTS.md", "old": "c", "new": "d"},
    ],
})
assert listed.contract_overlays == (("a", "b"), ("c", "d"))
assert m.apply_exact_overlays("a c", listed.contract_overlays) == "b d"
# Distinct normalized targets remain valid across generic forms.
distinct = m.Overlay({
    "overlays": {
        "agents/foo.md": [{"old": "a", "new": "b"}],
        "agents/bar.md": [{"old": "c", "new": "d"}],
    },
})
assert set(distinct.role_overlays) == {"foo", "bar"}
print("duplicate overlay targets OK")
`;
	const result = probe(source);
	assert.equal(result.code, 0, result.err);
	assert.match(result.out, /duplicate overlay targets OK/);
});

test("AC3 profile bytes and LF-only frontmatter preserve exact body text", () => {
	const source = LOAD_STATE + String.raw`
import typing
assert typing.get_type_hints(m.parse_vibe_profile)["text"] == (str | bytes)
profile = b'description = "worker"\nagent_type = "subagent"\nenabled_tools = ["read_file"]\ninstructions = "body"\n'
card = m.parse_vibe_profile(profile)
assert card.description == "worker" and card.tools == ["read_file"]
try:
    m.parse_vibe_profile(b"\xff")
except m.StateError as error:
    assert "UTF-8" in str(error)
else:
    raise AssertionError("accepted invalid UTF-8")
valid = "---\ndescription: >-\n  Does work\ntools: read, bash\n---\n\nBody\n"
for boundary in ("\r", "\u2028", "\u2029", "\u0085"):
    malformed = valid.replace("tools: read, bash\n---", "tools: read, bash" + boundary + "---", 1)
    try:
        m.read_card_frontmatter(malformed)
    except m.StateError:
        pass
    else:
        raise AssertionError(f"accepted boundary U+{ord(boundary):04X}")
unicode_body = "\nBody\u2028next\u2029line\u0085next\r\n"
_keys, body = m.read_card_frontmatter(valid.replace("\nBody\n", unicode_body))
assert body == unicode_body
print("AC3 profile and frontmatter OK")
`;
	const result = probe(source);
	assert.equal(result.code, 0, result.err);
	assert.match(result.out, /AC3 profile and frontmatter OK/);
});

test("strict folded frontmatter accepts only the canonical subset", () => {
	const source = LOAD_STATE + String.raw`
from pathlib import Path

def card(front, body="\nBody\n"):
    return "---\n" + front + "\n---\n" + body

valid = card("description: >-\n  Does the work\n  with spaces.\ntools: read, bash\nexclude_extensions: builtin:codemode\nthinking: medium")
keys, body = m.read_card_frontmatter(valid)
assert keys["description"] == "Does the work with spaces."
assert keys["tools"] == "read, bash"
assert body == "\nBody\n"
colon = card("description: >-\n  Review: carefully\ntools: read")
assert m.read_card_frontmatter(colon)[0]["description"] == "Review: carefully"
bad = [
    "not frontmatter\n",
    "---\ndescription: >-\n  Missing close\ntools: read\n",
    card("description: >\n  Bad\ntools: read"),
    card("description: |\n  Bad\ntools: read"),
    card("description: >-\n  Good\ntools: read\ntools: bash"),
    card("description: >-\n  Good\ntools: read\nunknown: x"),
    card("description: >-\n  Good\ntools: [read]"),
    card("description: >-\n  Good\ntools: read\nthinking: true"),
    card("description: >-\n  Good\ntools: read\nthinking: low # comment"),
    card("description: >-\n  Good\ntools:\tread"),
    card("description: >-\n  &bad\ntools: read"),
    card("description: >-\n  [bad]\ntools: read"),
    card("description: >-\n  Good\n tools: read"),
    card("description: >-\n  Good\ntools: read", "\n"),
    card("tools: read"),
    card("description: >-\n  Good\ntools: unknown"),
    card("description: >-\n  Good\ntools: 42"),
    card("description: >-\n  Good\ntools: read\nexclude_extensions: [x]"),
]
for index, text in enumerate(bad):
    try:
        m.read_card_frontmatter(text)
    except m.StateError:
        pass
    else:
        raise AssertionError(f"accepted malformed frontmatter case {index}")
print("strict frontmatter OK")
`;
	const result = probe(source);
	assert.equal(result.code, 0, result.err);
	assert.match(result.out, /strict frontmatter OK/);
});

test("exact overlays are unique non-overlapping and simultaneous", () => {
	const source = LOAD_STATE + String.raw`
fragments = [{"old": "x", "new": "y"}, {"old": "y", "new": "z"}]
expected = m.apply_exact_overlays("x y", fragments)
assert expected == "y z", expected
assert m.apply_exact_overlays("x y", list(reversed(fragments))) == expected
for text, bad in [
    ("a b c", [{"old": "a b", "new": "X"}, {"old": "b c", "new": "Y"}]),
    ("a a", [{"old": "a", "new": "b"}]),
    ("a", [{"old": "b", "new": "c"}]),
    ("a", [{"old": "", "new": "c"}]),
    ("x", [{"old": "x", "new": "y"}, {"old": "y", "new": "z"}]),
]:
    try:
        m.apply_exact_overlays(text, bad)
    except m.StateError:
        pass
    else:
        raise AssertionError(f"accepted invalid overlays for {text!r}")
print("exact overlays OK")
`;
	const result = probe(source);
	assert.equal(result.code, 0, result.err);
	assert.match(result.out, /exact overlays OK/);
});

test("TOML basic strings round-trip exactly and enforce schema and instruction limits", () => {
	const source = LOAD_STATE + String.raw`
card = m.AgentCard(
    "quote \" \\ \n\r\t\b\f\x00\x1f\x7f é 😀",
    ["read_file", "bash"],
    "first\nsecond\x00\\{{include: .rig/x}} é 😀",
)
encoded = m.encode_vibe_profile(card)
assert encoded == m.encode_vibe_profile(card)
assert encoded.isascii()
assert m.parse_vibe_profile(encoded) == card
assert set(m.tomllib.loads(encoded)) == {"description", "agent_type", "enabled_tools", "instructions"}
m.encode_vibe_profile(m.AgentCard("d", ["bash"], "x" * 65536))
try:
    m.encode_vibe_profile(m.AgentCard("d", ["bash"], "x" * 65537))
except m.StateError as error:
    assert "65537" in str(error)
else:
    raise AssertionError("accepted 65537 instructions")
try:
    m.parse_vibe_profile('description = "d"\nagent_type = "subagent"\nenabled_tools = ["bash"]\ninstructions = "x"\nextra = true\n')
except m.StateError:
    pass
else:
    raise AssertionError("accepted an unknown profile key")
print("TOML round-trip and limits OK")
`;
	const result = probe(source);
	assert.equal(result.code, 0, result.err);
	assert.match(result.out, /TOML round-trip and limits OK/);
});

test("all canonical roles compile to twelve fixed-schema Vibe profiles", () => {
	const source = LOAD_STATE + String.raw`
from pathlib import Path
root = Path(sys.argv[2])
paths = sorted((root / "pi" / "agents").glob("*.md"))
assert len(paths) == 12
lengths = []
for path in paths:
    card = m.compile_role(root, path, m.Overlay({}))
    encoded = m.encode_vibe_profile(card)
    data = m.tomllib.loads(encoded)
    assert set(data) == {"description", "agent_type", "enabled_tools", "instructions"}
    assert data["agent_type"] == "subagent"
    assert "model" not in data and "thinking" not in data
    assert "skill" in data["enabled_tools"]
    if path.stem == "implementer":
        assert "write_file" in data["enabled_tools"] and "edit" in data["enabled_tools"]
    else:
        assert "write_file" not in data["enabled_tools"] and "edit" not in data["enabled_tools"]
    lengths.append(len(data["instructions"]))
assert (min(lengths), max(lengths)) == (7406, 37488), (min(lengths), max(lengths))
print("12 canonical roles OK")
`;
	const root = new URL("..", import.meta.url).pathname;
	const result = probe(source, [root]);
	assert.equal(result.code, 0, result.err);
	assert.match(result.out, /12 canonical roles OK/);
});

test("Vibe drift preserves host files and shares mode orphan and symlink safety", () => {
	const root = fixture();
	const { pi, vibe } = homes();
	const outside = mkdtempSync(join(tmpdir(), "vibe-state-outside-"));
	const outsideFile = join(outside, "keep.txt");
	writeFileSync(outsideFile, "outside sentinel\n");
	try {
		assert.equal(run(root, pi, vibe, "sync", "vibe").code, 0);
		assert.deepEqual(readdirSync(pi), []);
		for (const [name, text] of [["config.toml", "host config\n"], ["hooks.toml", "host hooks\n"], [".env", "HOST=1\n"], ["unknown.root", "unknown\n"]]) {
			writeFileSync(join(vibe, name), text);
		}
		mkdirSync(join(vibe, "logs"), { recursive: true });
		writeFileSync(join(vibe, "logs", "keep.log"), "log\n");
		mkdirSync(join(vibe, "skills", "other"), { recursive: true });
		writeFileSync(join(vibe, "skills", "other", "KEEP.md"), "other skill\n");
		writeFileSync(join(vibe, "agents", "orphan.toml"), "orphan\n");
		writeFileSync(join(vibe, "skills", "agent-state", "orphan.txt"), "orphan\n");
		const drift = run(root, pi, vibe, "check", "vibe");
		assert.equal(drift.code, 1);
		assert.match(drift.out, /the vibe copy at/);
		assert.match(drift.out, /orphan\.toml/);
		assert.equal(run(root, pi, vibe, "sync", "vibe").code, 0);
		for (const name of ["config.toml", "hooks.toml", ".env", "unknown.root", "logs/keep.log", "skills/other/KEEP.md"]) {
			assert.ok(existsSync(join(vibe, name)), `${name} was removed`);
		}
		assert.ok(!existsSync(join(vibe, "agents", "orphan.toml")));
		assert.ok(!existsSync(join(vibe, "skills", "agent-state", "orphan.txt")));

		const profile = join(vibe, "agents", "worker.toml");
		const sourceMode = statSync(join(root, "pi", "agents", "worker.md")).mode & 0o777;
		chmodSync(profile, 0o755);
		assert.equal(run(root, pi, vibe, "check", "vibe").code, 1);
		assert.equal(run(root, pi, vibe, "sync", "vibe").code, 0);
		assert.equal(statSync(profile).mode & 0o777, sourceMode);
		rmSync(profile);
		symlinkSync(outsideFile, profile);
		assert.equal(run(root, pi, vibe, "check", "vibe").code, 1);
		assert.equal(run(root, pi, vibe, "sync", "vibe").code, 0);
		assert.ok(!lstatSync(profile).isSymbolicLink());
		assert.equal(readFileSync(outsideFile, "utf8"), "outside sentinel\n");

		rmSync(join(vibe, "agents"), { recursive: true, force: true });
		symlinkSync(outside, join(vibe, "agents"), { type: "dir" });
		const refused = run(root, pi, vibe, "sync", "vibe");
		assert.equal(refused.code, 1);
		assert.match(refused.err, /symlink/);
		assert.equal(readFileSync(outsideFile, "utf8"), "outside sentinel\n");
	} finally {
		cleanup(root, pi, vibe);
		rmSync(outside, { recursive: true, force: true });
	}
});

test("inspect_json refuses invalid caller paths and preserves safe canonical controls", () => {
	const source = LOAD_STATE + String.raw`
from pathlib import Path
import os
import tempfile
with tempfile.TemporaryDirectory(prefix="agent-state-inspect-") as raw:
    root = Path(raw)
    nested = root / "nested"
    nested.mkdir()
    safe = nested / "safe.toml"
    safe.write_text('token = "$SAFE"\n')
    assert m.inspect_json(root, ["nested/safe.toml"]) == []
    if os.name == "posix":
        odd = root / "nested\\notes.txt"
        odd.write_text("not JSON [")
        assert m.inspect_json(root, ["nested\\notes.txt"]) == []
    assert m.inspect_json(root, [""]) == []
    invalid = [
        str(safe),
        "../outside.toml",
        "nested/../safe.toml",
        "./nested/safe.toml",
        "nested//safe.toml",
        "nested/./safe.toml",
        "nested/\x00.toml",
        "C:\\outside.toml",
        "..\\outside.toml",
        "nested\\safe.toml",
        None,
        b"nested/safe.toml",
    ]
    for rel in invalid:
        try:
            m.inspect_json(root, [rel])
        except m.StateError:
            pass
        else:
            raise AssertionError(f"accepted invalid candidate {rel!r}")
    original_read_bytes = Path.read_bytes
    reads = []
    def recording_read_bytes(path):
        reads.append(path)
        return original_read_bytes(path)
    Path.read_bytes = recording_read_bytes
    try:
        try:
            m.inspect_json(root, ["nested/safe.toml", "../outside.toml"])
        except m.StateError:
            pass
        else:
            raise AssertionError("accepted a traversal after a safe candidate")
        assert not reads, f"read before validating every candidate: {reads}"
    finally:
        Path.read_bytes = original_read_bytes
    original_resolve = Path.resolve
    outside_resolved = root.parent / "outside.toml"
    def outside_resolve(path, strict=False):
        if path == root / "nested" / "safe.toml":
            return outside_resolved
        return original_resolve(path, strict=strict)
    Path.resolve = outside_resolve
    try:
        issues = m.inspect_json(root, ["nested/safe.toml"])
    finally:
        Path.resolve = original_resolve
    assert issues == ["nested/safe.toml: refused JSON/TOML outside checkout"], issues
    target = root / "target.toml"
    target.write_text('token = "$SAFE"\n')
    leaf = root / "leaf.toml"
    leaf.symlink_to(target)
    issues = m.inspect_json(root, ["leaf.toml"])
    assert len(issues) == 1 and "refused symlinked" in issues[0], issues
print("canonical candidate paths OK")
`;
	const result = probe(source);
	assert.equal(result.code, 0, result.err);
	assert.match(result.out, /canonical candidate paths OK/);
});

test("snapshot refuses symlink ancestors without reading outside TOML or changing index", () => {
	const root = fixture();
	const { pi, vibe } = homes();
	const outside = mkdtempSync(join(tmpdir(), "vibe-state-inspect-outside-"));
	try {
		mkdirSync(join(root, "dir"), { recursive: true });
		writeFileSync(join(root, "dir", "file.toml"), 'token = "$SAFE"\n');
		git(root, "add", "dir/file.toml");
		git(root, "commit", "-qm", "add canonical toml");
		const safe = run(root, pi, vibe, ["snapshot", "chore: safe canonical"], "pi");
		assert.equal(safe.code, 0, safe.err);

		const secret = "outside-sentinel-secret";
		const outsideFile = join(outside, "file.toml");
		const outsideSentinel = join(outside, "sentinel");
		writeFileSync(outsideFile, `token = "${secret}"\n`);
		writeFileSync(outsideSentinel, "outside sentinel\n");
		rmSync(join(root, "dir"), { recursive: true, force: true });
		symlinkSync(outside, join(root, "dir"), { type: "dir" });
		const index = readFileSync(join(root, ".git", "index"));
		const refused = run(root, pi, vibe, ["snapshot", "chore: symlink refusal"], "pi");
		assert.equal(refused.code, 1, refused.out);
		assert.match(refused.err, /refused symlinked JSON\/TOML/);
		assert.doesNotMatch(refused.err, /outside-sentinel-secret|\$\.token|invalid TOML/);
		assert.ok(!refused.out.includes(secret));
		assert.equal(readFileSync(outsideFile, "utf8"), `token = "${secret}"\n`);
		assert.equal(readFileSync(outsideSentinel, "utf8"), "outside sentinel\n");
		assert.ok(index.equals(readFileSync(join(root, ".git", "index"))), "snapshot changed the index");
	} finally {
		cleanup(root, pi, vibe);
		rmSync(outside, { recursive: true, force: true });
	}
});

test("snapshot scans tracked modified and new-untracked JSON TOML without index changes", () => {
	const cases = [
		["modified-json", "vibe/overlay.json", '{"token":"literal-modified-json"}\n', "literal-modified-json", /Literal secrets/],
		["new-json", "new-untracked.json", '{"password":"literal-new-json"}\n', "literal-new-json", /Literal secrets/],
		["malformed-json", "new-untracked.json", "{not json\n", "not json", /invalid JSON/],
		["modified-toml", "tracked.toml", 'token = "literal-modified-toml"\n', "literal-modified-toml", /Literal secrets/],
		["new-toml", "new-untracked.toml", 'api_key = "literal-new-toml"\n', "literal-new-toml", /Literal secrets/],
		["malformed-toml", "new-untracked.toml", "token = [\n", "token", /invalid TOML/],
	];
	for (const [label, relative, text, secret, pattern] of cases) {
		const root = fixture();
		const { pi, vibe } = homes();
		try {
			if (label === "modified-toml") {
				writeFileSync(join(root, relative), "token = \"$SAFE\"\n");
				git(root, "add", relative);
				git(root, "commit", "-qm", "add toml");
			}
			writeFileSync(join(root, relative), text);
			const index = readFileSync(join(root, ".git", "index"));
			const result = run(root, pi, vibe, ["snapshot", "chore: refusal"], "pi");
			assert.equal(result.code, 1, `${label} was accepted: ${result.out}`);
			assert.match(result.err, pattern, `${label}: ${result.err}`);
			assert.ok(!result.err.includes(secret), `${label} echoed its input`);
			assert.ok(!result.out.includes(secret), `${label} echoed its input to stdout`);
			assert.ok(index.equals(readFileSync(join(root, ".git", "index"))), `${label} changed the index`);
		} finally {
			cleanup(root, pi, vibe);
		}
	}
});

test("snapshot refuses host-only paths before parsing and allows canonical JSON and TOML", () => {
	const root = fixture();
	const { pi, vibe } = homes();
	try {
		writeFileSync(join(root, "config.toml"), "not valid TOML [\n");
		const index = readFileSync(join(root, ".git", "index"));
		const refused = run(root, pi, vibe, ["snapshot", "chore: host only"], "pi");
		assert.equal(refused.code, 1);
		assert.match(refused.err, /host-only/);
		assert.doesNotMatch(refused.err, /invalid TOML/);
		assert.ok(index.equals(readFileSync(join(root, ".git", "index"))));
		rmSync(join(root, "config.toml"));
		mkdirSync(join(root, "agents"), { recursive: true });
		writeFileSync(join(root, "agents", "worker.toml"), 'description = "worker"\nagent_type = "subagent"\nenabled_tools = ["bash"]\ninstructions = "body"\n');
		const accepted = run(root, pi, vibe, ["snapshot", "chore: safe profiles"], "pi");
		assert.equal(accepted.code, 0, accepted.err);
	} finally {
		cleanup(root, pi, vibe);
	}
});

test("Vibe ignore rules cover root backups and preserve nested canonical sources", () => {
	const repo = new URL("..", import.meta.url).pathname;
	const ignored = (path) => spawnSync("git", ["-C", repo, "check-ignore", "--no-index", "-q", path], {
		encoding: "utf8",
		env: environment(),
	}).status === 0;
	for (const path of [
		"config.toml",
		"hooks.toml",
		"trusted_folders.toml",
		"vibehistory",
		"logs/host.log",
		"plugin-data/host",
		"worktrees/host",
		"config.toml.bak",
		"hooks.toml.bak",
		"trusted_folders.toml.bak",
		"vibehistory.bak",
		"whoami_cache.json.bak",
		".trusted_folders.toml.lock.bak",
		".connector_bootstrap_cache.json.lock.bak",
		"hooks.toml.bak.20261119144853",
	]) {
		assert.ok(ignored(path), `${path} is not ignored`);
	}
	for (const path of [
		"vibe/overlay.json",
		"vibe/HARNESS.md",
		"agents/worker.toml",
		"pi/agents/worker.md",
		"nested/config.toml.bak",
		"pi/agents/worker.md.bak",
	]) {
		assert.ok(!ignored(path), `${path} was incorrectly ignored`);
	}
	const source = LOAD_STATE + String.raw`
names = (
    "config.toml.bak",
    "hooks.toml.bak",
    "trusted_folders.toml.bak",
    "vibehistory.bak",
    "whoami_cache.json.bak",
    ".trusted_folders.toml.lock.bak",
    ".connector_bootstrap_cache.json.lock.bak",
    "hooks.toml.bak.20261119144853",
)
for name in names:
    assert m.is_forbidden(name), name
    assert m.is_forbidden(name.upper()), name
for name in ("vibe/overlay.json", "nested/config.toml.bak", "pi/agents/worker.md.bak"):
    assert not m.is_forbidden(name), name
print("backup refusals OK")
`;
	const direct = probe(source);
	assert.equal(direct.code, 0, direct.err);
	assert.match(direct.out, /backup refusals OK/);
});

test("round-1 canonical identities cannot be normalized twice", () => {
	const source = LOAD_STATE + String.raw`
def frag():
    return [{"old": "a", "new": "b"}]

class Hostile:
    def __repr__(self):
        raise AssertionError("arbitrary value echoed")

def refuse(data):
    calls = [lambda: m.Overlay(data)]
    if "role_overlays" in data:
        calls.append(lambda: m._role_overlays(data["role_overlays"], "direct helper"))
    if "skill_overlays" in data:
        calls.append(lambda: m._skill_overlays(data["skill_overlays"], "direct helper"))
    for call in calls:
        try:
            call()
        except m.StateError:
            continue
        except Exception as error:
            raise AssertionError(f"wrong error type: {type(error).__name__}") from error
        raise AssertionError(f"accepted non-idempotent identity: {data!r}")

for data in (
    {"role_overlays": {"reviewer.md.md": []}},
    {"role_overlays": {"agents/reviewer.md.md": []}},
    {"skill_overlays": {"skills/skills/agent-state/SKILL.md": frag()}},
    {"skill_overlays": {"pi/skills/skills/agent-state/SKILL.md": frag()}},
    {"skill_overlays": {"agent-state": {"skills/skills/SKILL.md": frag()}}},
    {"skill_overlays": {"pi": {"skills/SKILL.md": frag()}}},
    {"skill_overlays": {"skills": {"pi/SKILL.md": frag()}}},
    {"overlays": {"agents/reviewer.md.md": frag()}},
    {"overlays": {"skills/skills/agent-state/SKILL.md": frag()}},
    {"overlays": [{"path": "agents/reviewer.md.md", "old": "a", "new": "b"}]},
    {"overlays": [{"path": "skills/skills/agent-state/SKILL.md", "old": "a", "new": "b"}]},
    {"overlays": {Hostile(): []}},
    {"overlays": {"pi/agent-state/SKILL.md": frag()}},
):
    refuse(data)

for spelling in ("reviewer", "reviewer.md", "agents/reviewer.md", "pi/agents/reviewer.md"):
    overlay = m.Overlay({"role_overlays": {spelling: []}})
    identity = next(iter(overlay.role_overlays))
    assert identity == "reviewer"
    assert m._role_identity(identity, "stability") == identity
    direct = m._role_overlays({spelling: []}, "stability helper")
    assert set(direct) == {"reviewer"}
for spelling in ("agent-state/SKILL.md", "skills/agent-state/SKILL.md", "pi/skills/agent-state/SKILL.md", "pi/agent-state/SKILL.md"):
    overlay = m.Overlay({"skill_overlays": {spelling: frag()}})
    identity = next(iter(overlay.skill_overlays))
    assert identity == "agent-state/SKILL.md"
    assert m._skill_identity(identity, "stability") == identity
    direct = m._skill_overlays({spelling: frag()}, "stability helper")
    assert set(direct) == {identity}
overlay = m.Overlay({"skill_overlays": {"pi/agent-state": frag()}})
assert set(overlay.skill_overlays) == {"agent-state"}
assert m._skill_identity("agent-state", "stability") == "agent-state"
print("round-1 identity stability OK")
`;
	const result = probe(source);
	assert.equal(result.code, 0, result.err);
	assert.match(result.out, /round-1 identity stability OK/);
});

test("TASK-78 terminal repeated prefixes refuse at every direct boundary", () => {
	const source = LOAD_STATE + String.raw`
def frag():
    return [{"old": "a", "new": "b"}]

failures = []

def refuse(label, call):
    try:
        call()
    except m.StateError:
        return
    except Exception as error:
        raise AssertionError(f"{label}: wrong error type {type(error).__name__}") from error
    failures.append(label)

def accepted_overlay(label, data, expected):
    try:
        value = m.Overlay(data)
    except Exception as error:
        raise AssertionError(f"{label}: refused preserved form: {error}") from error
    assert set(value.skill_overlays) == set(expected), (label, value.skill_overlays)

collection_forms = ("pi/pi", "skills/skills", "pi/skills/skills", "pi\\pi", "skills\\skills", "pi\\skills\\skills")
for spelling in collection_forms:
    data = {"skill_overlays": {spelling: frag()}}
    refuse(f"collection overlay {spelling}", lambda data=data: m.Overlay(data))
    refuse(f"collection direct {spelling}", lambda spelling=spelling: m._skill_overlays({spelling: frag()}, "TASK-78 direct"))
    refuse(f"identity direct {spelling}", lambda spelling=spelling: m._skill_identity(spelling, "TASK-78 identity"))

for spelling in ("pi/pi", "skills/skills", "pi/skills/skills"):
    refuse(
        f"normalized items {spelling}",
        lambda spelling=spelling: list(m._skill_items({spelling: frag()}, "TASK-78 normalized", normalized=True)),
    )
    refuse(
        f"normalized overlays {spelling}",
        lambda spelling=spelling: m._skill_overlays({spelling: frag()}, "TASK-78 normalized", normalized=True),
    )

for spelling in ("skills/skills", "pi/skills/skills", "skills\\skills", "pi\\skills\\skills"):
    refuse(
        f"generic mapping {spelling}",
        lambda spelling=spelling: m.Overlay({"overlays": {spelling: frag()}}),
    )
    for field in ("path", "file", "target"):
        refuse(
            f"generic list {field} {spelling}",
            lambda spelling=spelling, field=field: m.Overlay({"overlays": [{field: spelling, "old": "a", "new": "b"}]}),
        )

grouped_forms = (
    ("pi", "pi"),
    ("skills", "skills"),
    ("pi/agent-state", "pi"),
    ("pi/agent-state", "skills/pi"),
    ("skills/agent-state", "skills"),
    ("pi\\agent-state", "pi"),
    ("skills\\agent-state", "skills"),
)
for outer, child in grouped_forms:
    group = {outer: {child: frag()}}
    refuse(f"group overlay {outer} + {child}", lambda group=group: m.Overlay({"skill_overlays": group}))
    refuse(f"group direct {outer} + {child}", lambda group=group: m._skill_overlays(group, "TASK-78 group"))

accepted_forms = {
    "pi": "pi",
    "skills": "skills",
    "skills/pi": "pi",
    "pi/agent-state": "agent-state",
    "skills/agent-state/SKILL.md": "agent-state/SKILL.md",
    "pi/skills/agent-state/SKILL.md": "agent-state/SKILL.md",
}
for spelling, identity in accepted_forms.items():
    assert m._skill_identity(spelling, "TASK-78 accepted identity") == identity
    accepted_overlay(f"accepted collection {spelling}", {"skill_overlays": {spelling: frag()}}, {identity})
    direct = m._skill_overlays({spelling: frag()}, "TASK-78 accepted direct")
    assert set(direct) == {identity}, (spelling, direct)

for name in ("pi", "skills", "agent-state/pi", "agent-state/SKILL.md", "*"):
    items = list(m._skill_items({name: frag()}, "TASK-78 accepted normalized", normalized=True))
    assert [item[0] for item in items] == [name]
    direct = m._skill_overlays({name: frag()}, "TASK-78 accepted normalized", normalized=True)
    assert set(direct) == {name}

for outer, child, identity in (
    ("agent-state", "pi", "agent-state/pi"),
    ("agent-state", "SKILL.md", "agent-state/SKILL.md"),
    ("agent-state", "agent-state/SKILL.md", "agent-state/SKILL.md"),
    ("agent-state/pi", "agent-state/pi/SKILL.md", "agent-state/pi/SKILL.md"),
    ("agent-state/skills", "agent-state/skills/SKILL.md", "agent-state/skills/SKILL.md"),
    ("agent-state/pi", "pi/agent-state", "agent-state/pi/agent-state"),
    ("pi/agent-state", "pi/agent-state", "agent-state"),
):
    group = {outer: {child: frag()}}
    accepted_overlay(f"accepted group {outer} + {child}", {"skill_overlays": group}, {identity})
    direct = m._skill_overlays(group, "TASK-78 accepted group")
    assert set(direct) == {identity}

for outer in ("agent-state", "pi", "skills", "pi/skills/agent-state"):
    accepted_overlay(f"accepted empty group {outer}", {"skill_overlays": {outer: {}}}, set())

wildcard = m.Overlay({"role_overlays": {"*": []}, "skill_overlays": {"*": []}})
assert set(wildcard.role_overlays) == {"*"}
assert set(wildcard.skill_overlays) == {"*"}
repeated = m.Overlay({"overlays": [
    {"path": "AGENTS.md", "old": "a", "new": "b"},
    {"path": "AGENTS.md", "old": "c", "new": "d"},
]})
assert repeated.contract_overlays == (("a", "b"), ("c", "d"))
assert m.Overlay({}).skill_allowlist == ("agent-state",)

assert not failures, f"accepted {len(failures)} terminal forms:\n" + "\n".join(failures)
print("TASK-78 terminal prefix controls OK")
`;
	const result = probe(source);
	assert.equal(result.code, 0, result.err);
	assert.match(result.out, /TASK-78 terminal prefix controls OK/);
});

test("TASK-78 terminal overlay refusals leave both homes unchanged", () => {
	const root = fixture();
	const { pi, vibe } = homes();
	const snapshot = (directory) => {
		const entries = [];
		const walk = (current, prefix = "") => {
			for (const name of readdirSync(current).sort()) {
				const path = join(current, name);
				const relative = join(prefix, name);
				const stat = lstatSync(path);
				if (stat.isDirectory()) {
					entries.push([relative + "/", "directory", stat.mode]);
					walk(path, relative);
				} else {
					entries.push([relative, "file", stat.mode, readFileSync(path).toString("base64")]);
				}
			}
		};
		walk(directory);
		return entries;
	};
	try {
		writeFileSync(join(pi, "keep.txt"), "pi sentinel\n");
		writeFileSync(join(vibe, "keep.txt"), "vibe sentinel\n");
		mkdirSync(join(vibe, "agents"), { recursive: true });
		writeFileSync(join(vibe, "agents", "orphan.toml"), "orphan sentinel\n");
		mkdirSync(join(vibe, "skills", "agent-state"), { recursive: true });
		writeFileSync(join(vibe, "skills", "agent-state", "orphan.txt"), "skill sentinel\n");
		const piBefore = snapshot(pi);
		const vibeBefore = snapshot(vibe);
		const validOverlay = readFileSync(join(root, "vibe", "overlay.json"), "utf8");
		const fragment = [{ old: "Pi manager", new: "Vibe manager" }];
		const invalidOverlays = [
			[{ skill_overlays: { "pi/pi": fragment } }, "repeated terminal skill prefix"],
			[{ overlays: { "skills/skills": fragment } }, "Unknown Vibe overlay target."],
			[{ overlays: [{ path: "pi/skills/skills", old: "Pi manager", new: "Vibe manager" }] }, "Unknown Vibe overlay target."],
			[{ skill_overlays: { pi: { pi: fragment } } }, "repeated skill prefix in grouped target"],
			[{ skill_overlays: { "pi/agent-state": { pi: fragment } } }, "repeated skill prefix in grouped target"],
		];
		for (const [overlay, diagnostic] of invalidOverlays) {
			writeFileSync(join(root, "vibe", "overlay.json"), JSON.stringify({ skill_allowlist: ["agent-state"], ...overlay }));
			const refused = run(root, pi, vibe, "sync", "pi,vibe");
			assert.equal(refused.code, 1, JSON.stringify(overlay));
			// Distinguish target validation from the older unknown-derived-target drift refusal.
			assert.ok(refused.err.includes(diagnostic), JSON.stringify({ overlay, error: refused.err }));
			assert.deepEqual(snapshot(pi), piBefore, JSON.stringify(overlay));
			assert.deepEqual(snapshot(vibe), vibeBefore, JSON.stringify(overlay));
		}
		writeFileSync(join(root, "vibe", "overlay.json"), validOverlay);
		const allowed = run(root, pi, vibe, "sync", "pi,vibe");
		assert.equal(allowed.code, 0, allowed.err);
		assert.ok(existsSync(join(pi, "AGENTS.md")));
		assert.ok(existsSync(join(vibe, "AGENTS.md")));
	} finally {
		cleanup(root, pi, vibe);
	}
});

test("round-1 duplicate diagnostics retain raw owners", () => {
	const source = LOAD_STATE + String.raw`
def frag():
    return [{"old": "a", "new": "b"}]

def exact(data, expected):
    try:
        m.Overlay(data)
    except m.StateError as error:
        assert str(error) == expected, (str(error), expected)
    else:
        raise AssertionError(f"accepted duplicate: {data!r}")

exact(
    {"role_overlays": {"agents/reviewer.md": [], "reviewer": []}},
    "Duplicate overlay target 'reviewer' for role: top-level roles.agents/reviewer.md and top-level roles.reviewer.",
)
exact(
    {"skill_overlays": {"skills/agent-state/SKILL.md": [], "agent-state/SKILL.md": []}},
    "Duplicate overlay target 'agent-state/SKILL.md' for skill: top-level skill_overlays.skills/agent-state/SKILL.md and top-level skill_overlays.agent-state/SKILL.md.",
)
exact(
    {"overlays": {"roles": {"foo": []}, "agents": {"bar": []}}},
    "Duplicate overlay alias for role collection: generic roles and generic agents.",
)
exact(
    {"contract_overlays": frag(), "overlays": {"AGENTS.md": frag()}},
    "Duplicate overlay target 'contract' for contract: top-level contract and generic AGENTS.md.",
)
exact(
    {"contract_overlays": frag(), "overlays": [{"path": "AGENTS.md", "old": "c", "new": "d"}]},
    "Duplicate overlay target 'contract' for contract: top-level contract and generic list AGENTS.md.",
)
print("round-1 raw owner diagnostics OK")
`;
	const result = probe(source);
	assert.equal(result.code, 0, result.err);
	assert.match(result.out, /round-1 raw owner diagnostics OK/);
});

test("round-1 frontmatter rejects every non-LF boundary with the established diagnostic", () => {
	const source = LOAD_STATE + String.raw`
valid = "---\ndescription: >-\n  Does work\ntools: read, bash\n---\n\nBody\n"
boundaries = ("\r", "\u2028", "\u2029", "\u0085", "\v", "\f", "\x1c", "\x1d", "\x1e")
for boundary in boundaries:
    malformed_forms = (
        valid.replace("Does work", "Does" + boundary + "work", 1),
        valid.replace("tools: read, bash\n---", "tools: read, bash" + boundary + "---", 1),
    )
    for malformed in malformed_forms:
        try:
            m.read_card_frontmatter(malformed)
        except m.StateError as error:
            assert "frontmatter allows only LF lines and no tabs" in str(error), (repr(boundary), str(error))
        else:
            raise AssertionError(f"accepted non-LF boundary {boundary!r}")
unicode_body = "\nBody\r\n\v\f\x1c\x1d\x1e\u2028\u2029\u0085end\n"
_keys, body = m.read_card_frontmatter(valid.replace("\nBody\n", unicode_body))
assert body == unicode_body
print("round-1 LF boundaries OK")
`;
	const result = probe(source);
	assert.equal(result.code, 0, result.err);
	assert.match(result.out, /round-1 LF boundaries OK/);
});

test("snapshot scans tracked-unmodified JSON before staging an unrelated change", () => {
	const root = fixture();
	const { pi, vibe } = homes();
	try {
		mkdirSync(join(root, "backlog", "tasks"), { recursive: true });
		writeFileSync(join(root, "backlog", "tasks", "task-1 - Test.md"), "---\nid: TASK-1\n---\n");
		writeFileSync(join(root, "tracked-secret.json"), '{"token":"literal-tracked-unmodified"}\n');
		git(root, "add", "-A");
		git(root, "commit", "-qm", "add tracked fixture");
		writeFileSync(join(root, "unrelated.txt"), "unrelated change\n");
		const index = readFileSync(join(root, ".git", "index"));
		const result = run(root, pi, vibe, ["snapshot", "TASK-1 refusal"], "pi");
		assert.equal(result.code, 1, result.out);
		assert.match(result.err, /Literal secrets/);
		assert.match(result.err, /tracked-secret\.json/);
		assert.ok(!result.err.includes("literal-tracked-unmodified"), "snapshot echoed its input");
		assert.ok(!result.out.includes("literal-tracked-unmodified"), "snapshot echoed its input to stdout");
		assert.ok(index.equals(readFileSync(join(root, ".git", "index"))), "snapshot changed the index");
	} finally {
		cleanup(root, pi, vibe);
	}
});

test("snapshot refuses invalid UTF-8 with one clean diagnostic", () => {
	const root = fixture();
	const { pi, vibe } = homes();
	try {
		writeFileSync(join(root, "new-untracked.json"), Buffer.from([0xff, 0xfe]));
		const index = readFileSync(join(root, ".git", "index"));
		const result = run(root, pi, vibe, ["snapshot", "chore: refusal"], "pi");
		assert.equal(result.code, 1, result.out);
		assert.match(result.err, /invalid UTF-8/);
		assert.equal(result.err.trim().split("\n").length, 1, result.err);
		assert.doesNotMatch(result.err, /Traceback/);
		assert.ok(index.equals(readFileSync(join(root, ".git", "index"))), "snapshot changed the index");
	} finally {
		cleanup(root, pi, vibe);
	}
});

test("Vibe overlay closed skill and tool surfaces refuse invalid additions", () => {
	const source = LOAD_STATE + String.raw`
def refuse(data, expected):
    try:
        m.Overlay(data)
    except m.StateError as error:
        assert expected in str(error), (expected, str(error))
    else:
        raise AssertionError(f"accepted {data!r}")

refuse({"skill_allowlist": ["agent-state", "other"]}, "minimal Vibe surface")
refuse({"skill_allowlist": ["agent-state", "agent-state"]}, "contains duplicates")
refuse({"skill_allowlist": []}, "non-empty array")
refuse({"tool_map": {"unknown": ["bash"]}}, "unknown canonical tool")
refuse({"tool_map": {"bash": 1}}, "must be a string or array")
refuse({"tool_map": {"bash": [""]}}, "contains an invalid name")
refuse({"tool_map": {"bash": ["bash", "bash"]}}, "contains duplicates")
print("closed skill and tool surfaces OK")
`;
	const result = probe(source);
	assert.equal(result.code, 0, result.err);
	assert.match(result.out, /closed skill and tool surfaces OK/);
});
