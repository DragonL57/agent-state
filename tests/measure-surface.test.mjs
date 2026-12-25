import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import test from "node:test";

const SCRIPT = new URL("../tools/measure_surface.py", import.meta.url).pathname;
const ROOT = new URL("..", import.meta.url).pathname;
const read = (path) => readFileSync(join(ROOT, path), "utf8");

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
			env: { ...process.env, AGENT_PI_HOME: fakePi },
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
