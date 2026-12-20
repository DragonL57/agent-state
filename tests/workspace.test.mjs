import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	statSync,
	symlinkSync,
	unlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import test from "node:test";

const MANAGER = new URL("../tools/workspace.py", import.meta.url).pathname;
const IDENTITY = {
	GIT_AUTHOR_NAME: "t",
	GIT_AUTHOR_EMAIL: "t@example.com",
	GIT_COMMITTER_NAME: "t",
	GIT_COMMITTER_EMAIL: "t@example.com",
};

function git(root, ...args) {
	const result = spawnSync("git", ["-C", root, ...args], {
		encoding: "utf8",
		env: { ...process.env, ...IDENTITY },
	});
	assert.equal(result.status, 0, `git ${args.join(" ")} failed: ${result.stderr}`);
	return result.stdout.trim();
}


function adapterScript() {
	return `#!/bin/sh
verb="$1"
printf '%s\\n' "$verb" >> "$RIG_STATE_DIR/invocations"
env | grep '^RIG_' | LC_ALL=C sort > "$RIG_STATE_DIR/env.$verb"
if [ -n "\${TEST_MARKER:-}" ]; then printf '%s %s\\n' "$verb" "$RIG_SLUG" >> "$TEST_MARKER"; fi
case "$verb" in
  setup)
    printf '%s\\n' "setup-\${RIG_SLUG}"
    if [ "$RIG_SLUG" = "setup-slow" ]; then sleep 5; fi
    if [ "$RIG_SLUG" = "fail-always" ]; then printf '%s\\n' "boom-setup" >&2; exit 3; fi
    if [ "$RIG_SLUG" = "faildirty" ]; then printf '%s\\n' "dirt" >> README.md; printf '%s\\n' "boom-dirty" >&2; exit 4; fi
    if [ -n "\${TEST_FAIL_ONCE:-}" ] && [ "$RIG_SLUG" = "fail-once" ] && [ -f "$TEST_FAIL_ONCE" ]; then
      rm -f "$TEST_FAIL_ONCE"
      printf '%s\\n' "boom-once" >&2
      exit 5
    fi
    : > "$RIG_STATE_DIR/up"
    printf '%s\\n' "URL="
    printf '%s\\n' "URL=http://first"
    printf '%s\\n' "CHECK=check-1"
    printf '%s\\n' "URL=http://\${RIG_HOST}:\${RIG_PORT_BASE}"
    printf '%s\\n' "CHECK=bin/test"
    printf '%s\\n' "other=ignored"
    printf '%s\\n' "URL="
    printf '%s\\n' "CHECK="
    ;;
  status)
    if [ -f "$RIG_STATE_DIR/unhealthy" ]; then exit 1; fi
    exit 0
    ;;
  teardown)
    printf '%s\\n' "teardown-\${RIG_SLUG}"
    if [ -n "\${TEST_TEARDOWN_COMMIT:-}" ]; then
      printf '%s\\n' "moved" >> "$RIG_WORKSPACE/moved.txt"
      git -C "$RIG_WORKSPACE" add moved.txt
      git -C "$RIG_WORKSPACE" -c user.name=t -c user.email=t@example.com commit -qm moved
    fi
    if [ -f "$RIG_STATE_DIR/teardown_fail" ]; then
      printf '%s\\n' "teardown-boom" >&2
      exit 1
    fi
    : > "$RIG_STATE_DIR/down"
    ;;
  *)
    exit 2
    ;;
esac
`;
}


function projectSlug(name) {
	const cleaned = name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");
	return cleaned || "project";
}

function projectIdFor(root) {
	const hash = createHash("sha256").update(realpathSync(root)).digest("hex").slice(0, 8);
	return `${projectSlug(basename(realpathSync(root)))}-${hash}`;
}

function initRepo(base, name, { adapter = null, adapterMode = null, manifest = null } = {}) {
	const root = join(base, name);
	mkdirSync(root, { recursive: true });
	git(root, "init", "-q", "-b", "main");
	writeFileSync(join(root, "README.md"), `# ${name}\n`);
	if (adapter !== null) {
		writeFileSync(join(root, ".rig-env.sh"), adapter);
		chmodSync(join(root, ".rig-env.sh"), adapterMode ?? 0o755);
	}
	if (manifest !== null) {
		writeFileSync(
			join(root, ".rig-env.json"),
			typeof manifest === "string" ? manifest : JSON.stringify(manifest),
		);
	}
	git(root, "add", "-A");
	git(root, "commit", "-qm", "init");
	return root;
}

function sharedBase() {
	const base = mkdtempSync(join(tmpdir(), "rig-ws-"));
	const stateRoot = join(base, "state");
	const workspaceRoot = join(base, "workspaces");
	mkdirSync(stateRoot, { recursive: true });
	return { base, stateRoot, workspaceRoot };
}

function fixture(options = {}) {
	const shared = sharedBase();
	const { name = "repo", ...repoOptions } = options;
	const root = initRepo(shared.base, name, repoOptions);
	const projectId = projectIdFor(root);
	return { ...shared, root, projectId, head: git(root, "rev-parse", "HEAD") };
}

function addRepo(shared, name, options = {}) {
	const root = initRepo(shared.base, name, options);
	return { ...shared, root, projectId: projectIdFor(root), head: git(root, "rev-parse", "HEAD") };
}

function run(fx, args, options = {}) {
	const env = {
		...process.env,
		...IDENTITY,
		RIG_WORKSPACE_STATE: fx.stateRoot,
		RIG_WORKSPACE_ROOT: fx.workspaceRoot,
		...fx.env,
	};
	delete env.RIG_MAX_WORKSPACES;
	delete env.RIG_ADAPTER_TIMEOUT;
	if (options.defaultWorkspaceRoot) delete env.RIG_WORKSPACE_ROOT;
	for (const [key, value] of Object.entries(options.env ?? {})) {
		if (value === undefined) delete env[key];
		else env[key] = value;
	}
	const result = spawnSync("python3", ["-I", MANAGER, ...args], {
		cwd: options.cwd ?? fx.root,
		env,
		encoding: "utf8",
	});
	return { code: result.status, out: result.stdout, err: result.stderr };
}

function runAsync(fx, args, options = {}) {
	const env = {
		...process.env,
		...IDENTITY,
		RIG_WORKSPACE_STATE: fx.stateRoot,
		RIG_WORKSPACE_ROOT: fx.workspaceRoot,
		...fx.env,
		...options.env,
	};
	delete env.RIG_MAX_WORKSPACES;
	delete env.RIG_ADAPTER_TIMEOUT;
	return new Promise((resolve) => {
		const child = spawn("python3", ["-I", MANAGER, ...args], {
			cwd: options.cwd ?? fx.root,
			env,
		});
		let out = "";
		let err = "";
		child.stdout.on("data", (chunk) => {
			out += chunk;
		});
		child.stderr.on("data", (chunk) => {
			err += chunk;
		});
		child.on("close", (code) => resolve({ code, out, err }));
	});
}

function parseKeyValues(out) {
	const values = {};
	for (const line of out.trim().split("\n")) {
		if (!line) continue;
		const index = line.indexOf("=");
		if (index === -1) throw new Error(`not key=value: ${line}`);
		values[line.slice(0, index)] = line.slice(index + 1);
	}
	return values;
}

function create(fx, slug, args = [], options = {}) {
	const result = run(fx, ["create", slug, ...args], options);
	return { ...result, values: result.code === 0 ? parseKeyValues(result.out) : null };
}

function list(fx, options = {}) {
	const result = run(fx, ["list"], options);
	return {
		...result,
		lines: result.code === 0 ? result.out.split("\n").filter((line) => line.length > 0) : [],
	};
}

function status(fx, slug, options = {}) {
	return run(fx, ["status", ...(slug ? [slug] : [])], options);
}

function registryPath(fx) {
	return join(fx.stateRoot, "workspaces.json");
}

function readRegistry(fx) {
	return JSON.parse(readFileSync(registryPath(fx), "utf8"));
}

function writeRegistry(fx, registry) {
	writeFileSync(registryPath(fx), `${JSON.stringify(registry, null, 2)}\n`);
}

function entryFor(fx, slug) {
	const registry = readRegistry(fx);
	return registry.projects[realpathSync(fx.root)]?.workspaces?.[slug];
}

function modifyEntry(fx, slug, mutate) {
	const registry = readRegistry(fx);
	const entry = registry.projects[realpathSync(fx.root)]?.workspaces?.[slug];
	assert.ok(entry, `missing registry entry ${slug}`);
	mutate(entry);
	writeRegistry(fx, registry);
}

function validEntry(slug, overrides = {}) {
	return {
		branch: `branch-${slug}`,
		base: "0".repeat(40),
		path: `/other/path/${slug}`,
		state: "worktree",
		port_base: 20000,
		state_dir: `/other/state/${slug}`,
		host: `${slug}.other.localhost`,
		adapter: false,
		exclusive: [],
		teardown_done: false,
		created: "2026-01-01T00:00:00Z",
		updated: "2026-01-01T00:00:00Z",
		...overrides,
	};
}

function invocations(stateDir) {
	const path = join(stateDir, "invocations");
	if (!existsSync(path)) return [];
	return readFileSync(path, "utf8").trim().split("\n").filter(Boolean);
}

function envValues(stateDir, verb) {
	return parseKeyValues(readFileSync(join(stateDir, `env.${verb}`), "utf8"));
}

test("create without an adapter makes a worktree and list prints the documented line", () => {
	const fx = fixture();
	try {
		assert.equal(list(fx).code, 0);
		assert.equal(list(fx).out, "");

		const plain = create(fx, "plain", [], { defaultWorkspaceRoot: true });
		assert.equal(plain.code, 0, plain.err);
		assert.deepEqual(Object.keys(plain.values), [
			"slug",
			"state",
			"branch",
			"base",
			"path",
			"state_dir",
			"port_base",
			"host",
			"url",
			"check",
		]);
		const expectedPath = join(fx.base, "repo-workspaces", fx.projectId, "plain");
		assert.equal(plain.values.slug, "plain");
		assert.equal(plain.values.state, "worktree");
		assert.equal(plain.values.branch, "plain");
		assert.equal(plain.values.base, fx.head);
		assert.equal(plain.values.path, expectedPath);
		assert.equal(plain.values.state_dir, join(fx.stateRoot, "projects", fx.projectId, "plain"));
		assert.equal(plain.values.port_base, "20000");
		assert.equal(plain.values.host, `plain.${fx.projectId}.localhost`);
		assert.equal(plain.values.url, "-");
		assert.equal(plain.values.check, "-");
		assert.ok(existsSync(join(expectedPath, "README.md")));
		assert.equal(git(fx.root, "branch", "--list", "plain").trim(), "+ plain");

		const listed = list(fx);
		assert.equal(listed.code, 0, listed.err);
		assert.deepEqual(listed.lines, [
			`slug=plain state=worktree branch=plain base=${fx.head} port_base=20000 host=plain.${fx.projectId}.localhost path=${expectedPath} url=- check=-`,
		]);
	} finally {
		rmSync(fx.base, { recursive: true, force: true });
	}
});

test("concurrent creates keep distinct allocations and all entries; two projects allocate host-wide", async () => {
	const fx = fixture();
	try {
		const [first, second] = await Promise.all([
			runAsync(fx, ["create", "alpha"]),
			runAsync(fx, ["create", "bravo"]),
		]);
		assert.equal(first.code, 0, first.err);
		assert.equal(second.code, 0, second.err);
		const a = parseKeyValues(first.out);
		const b = parseKeyValues(second.out);
		assert.notEqual(a.port_base, b.port_base);
		assert.notEqual(a.host, b.host);
		assert.notEqual(a.path, b.path);
		assert.notEqual(a.state_dir, b.state_dir);
		const registry = readRegistry(fx);
		const entries = registry.projects[realpathSync(fx.root)].workspaces;
		assert.deepEqual(Object.keys(entries).sort(), ["alpha", "bravo"]);
	} finally {
		rmSync(fx.base, { recursive: true, force: true });
	}

	const shared = sharedBase();
	try {
		const one = addRepo(shared, "repo-a");
		const two = addRepo(shared, "repo-b");
		const a = create(one, "same");
		const b = create(two, "same");
		assert.equal(a.code, 0, a.err);
		assert.equal(b.code, 0, b.err);
		assert.notEqual(a.values.port_base, b.values.port_base);
		assert.notEqual(a.values.host, b.values.host);
		assert.notEqual(a.values.path, b.values.path);
		assert.notEqual(a.values.state_dir, b.values.state_dir);
		assert.notEqual(one.projectId, two.projectId);
		assert.ok(a.values.path.includes(one.projectId));
		assert.ok(b.values.path.includes(two.projectId));
	} finally {
		rmSync(shared.base, { recursive: true, force: true });
	}
});

test("adapter setup receives the exact env contract, creates the state dir, parses URL and CHECK, and logs", () => {
	const fx = fixture({ adapter: adapterScript() });
	try {
		const created = create(fx, "alpha", ["--branch", "task/upl-123"]);
		assert.equal(created.code, 0, created.err);
		const stateDir = created.values.state_dir;
		assert.equal(created.values.state, "ready");
		assert.equal(created.values.url, `http://alpha.${fx.projectId}.localhost:20000`);
		assert.equal(created.values.check, "bin/test");
		assert.equal(statSync(stateDir).mode & 0o777, 0o700);

		const env = envValues(stateDir, "setup");
		assert.equal(env.RIG_ROOT, realpathSync(fx.root));
		assert.equal(env.RIG_WORKSPACE, created.values.path);
		assert.equal(env.RIG_SLUG, "alpha");
		assert.equal(env.RIG_PROJECT, fx.projectId);
		assert.equal(env.RIG_BRANCH, "task/upl-123");
		assert.equal(env.RIG_BASE, fx.head);
		assert.equal(env.RIG_STATE_DIR, stateDir);
		assert.equal(env.RIG_PORT_BASE, "20000");
		assert.equal(env.RIG_HOST, `alpha.${fx.projectId}.localhost`);
		assert.deepEqual(invocations(stateDir), ["setup"]);
		assert.equal(readFileSync(join(stateDir, "setup.log"), "utf8").includes("setup-alpha"), true);
		assert.ok(existsSync(join(stateDir, "up")));
		assert.equal(existsSync(join(fx.root, "up")), false);
		const registry = readRegistry(fx);
		assert.equal(registry.projects[realpathSync(fx.root)].workspaces.alpha.adapter, true);
	} finally {
		rmSync(fx.base, { recursive: true, force: true });
	}
});

test("setup failure leaves a failed entry, runs teardown, prints the log, and recovers through destroy", () => {
	const fx = fixture({ adapter: adapterScript() });
	const once = join(fx.base, "fail-once-flag");
	writeFileSync(once, "fail\n");
	try {
		const created = create(fx, "fail-once", [], { env: { TEST_FAIL_ONCE: once } });
		assert.equal(created.code, 1);
		assert.match(created.err, /setup\.log/);
		assert.ok(created.err.includes(join(fx.stateRoot, "projects", fx.projectId, "fail-once")));
		const entry = entryFor(fx, "fail-once");
		assert.equal(entry.state, "failed");
		assert.ok(existsSync(entry.path));
		assert.ok(readFileSync(join(entry.state_dir, "setup.log"), "utf8").includes("boom-once"));
		assert.ok(invocations(entry.state_dir).includes("teardown"));
		assert.ok(existsSync(join(entry.state_dir, "teardown.log")));

		const listAfter = list(fx);
		assert.match(listAfter.out, /^slug=fail-once state=failed /m);

		assert.equal(run(fx, ["destroy", "fail-once", "--force", "--delete-branch"]).code, 0);
		assert.equal(entryFor(fx, "fail-once"), undefined);
		assert.equal(existsSync(entry.path), false);
		assert.equal(existsSync(entry.state_dir), false);
		assert.equal(git(fx.root, "branch", "--list", "fail-once"), "");

		const retried = create(fx, "fail-once");
		assert.equal(retried.code, 0, retried.err);
		assert.equal(retried.values.state, "ready");
	} finally {
		rmSync(fx.base, { recursive: true, force: true });
	}
});

test("setup timeout is killed and recorded as a failed entry", () => {
	const fx = fixture({ adapter: adapterScript() });
	try {
		const started = Date.now();
		const created = create(fx, "setup-slow", [], { env: { RIG_ADAPTER_TIMEOUT: "1" } });
		const elapsed = Date.now() - started;
		assert.equal(created.code, 1);
		assert.match(created.err, /setup\.log/);
		assert.ok(elapsed < 4000, `timeout took ${elapsed}ms`);
		const entry = entryFor(fx, "setup-slow");
		assert.equal(entry.state, "failed");
		assert.ok(existsSync(join(entry.state_dir, "setup.log")));
	} finally {
		rmSync(fx.base, { recursive: true, force: true });
	}
});

test("invalid slug, branch, base, duplicate, existing branch, settings, and port exhaustion change nothing", () => {
	const fx = fixture();
	try {
		const cases = [
			["create", "Bad"],
			["create", "--", "-bad"],
			["create", "bad_slug"],
			["create", "a".repeat(33)],
			["create", "alpha", "--branch="],
			["create", "alpha", "--branch=-x"],
			["create", "alpha", "--branch=bad..name"],
			["create", "alpha", "--branch=has space"],
			["create", "alpha", "--base=nope"],
		];
		for (const args of cases) {
			const result = run(fx, args);
			assert.equal(result.code, 1, `${args.join(" ")} should fail: ${result.out}`);
			assert.match(result.err, /^workspace: /m);
		}
		assert.equal(list(fx).out, "");
		assert.equal(existsSync(join(fx.workspaceRoot, fx.projectId, "alpha")), false);

		git(fx.root, "branch", "taken");
		const existing = create(fx, "alpha", ["--branch", "taken"]);
		assert.equal(existing.code, 1);
		assert.match(existing.err, /taken/);
		const checkedOut = create(fx, "alpha", ["--branch", "main"]);
		assert.equal(checkedOut.code, 1);
		assert.match(checkedOut.err, /main/);

		const ok = create(fx, "alpha");
		assert.equal(ok.code, 0, ok.err);
		const duplicate = create(fx, "alpha");
		assert.equal(duplicate.code, 1);
		assert.match(duplicate.err, /alpha/);
		assert.equal(list(fx).lines.length, 1);

		for (const [name, value] of [
			["RIG_MAX_WORKSPACES", "0"],
			["RIG_MAX_WORKSPACES", "-1"],
			["RIG_MAX_WORKSPACES", "many"],
			["RIG_MAX_WORKSPACES", ""],
			["RIG_ADAPTER_TIMEOUT", "0"],
			["RIG_ADAPTER_TIMEOUT", "x"],
		]) {
			const result = run(fx, ["create", "bravo"], { env: { [name]: value } });
			assert.equal(result.code, 1, `${name}=${value}`);
			assert.ok(result.err.includes(name), `${name}=${value} err: ${result.err}`);
		}
		assert.equal(list(fx).lines.length, 1);
	} finally {
		rmSync(fx.base, { recursive: true, force: true });
	}

	const full = fixture();
	try {
		const projects = {};
		const workspaces = {};
		for (let index = 0; index < 450; index += 1) {
			workspaces[`taken-${String(index).padStart(3, "0")}`] = validEntry(`taken-${index}`, {
				port_base: 20000 + index * 100,
			});
		}
		projects["/other/project"] = { workspaces };
		mkdirSync(full.stateRoot, { recursive: true });
		writeRegistry(full, { version: 1, projects });
		const before = readFileSync(registryPath(full), "utf8");
		const exhausted = create(full, "alpha");
		assert.equal(exhausted.code, 1);
		assert.match(exhausted.err, /20000/);
		assert.match(exhausted.err, /64900/);
		assert.equal(readFileSync(registryPath(full), "utf8"), before);
		assert.equal(existsSync(join(full.workspaceRoot, full.projectId, "alpha")), false);
	} finally {
		rmSync(full.base, { recursive: true, force: true });
	}
});

test("the cap defaults to three, counts failed entries, names holders, and yields to destroy", () => {
	const fx = fixture({ adapter: adapterScript() });
	try {
		assert.equal(create(fx, "fail-always").code, 1);
		assert.equal(create(fx, "alpha").code, 0);
		assert.equal(create(fx, "bravo").code, 0);
		const capped = create(fx, "charlie");
		assert.equal(capped.code, 1);
		assert.ok(capped.err.includes("3"), capped.err);
		assert.ok(capped.err.includes("fail-always"), capped.err);
		assert.ok(capped.err.includes("alpha"), capped.err);
		assert.ok(capped.err.includes("bravo"), capped.err);
		assert.equal(list(fx).lines.length, 3);

		const destroyed = run(fx, ["destroy", "fail-always", "--force", "--delete-branch"]);
		assert.equal(destroyed.code, 0, destroyed.err);
		const charlie = create(fx, "charlie");
		assert.equal(charlie.code, 0, charlie.err);
		assert.equal(list(fx).lines.length, 3);
	} finally {
		rmSync(fx.base, { recursive: true, force: true });
	}

	const single = fixture();
	try {
		const one = create(single, "alpha", [], { env: { RIG_MAX_WORKSPACES: "1" } });
		assert.equal(one.code, 0, one.err);
		const two = create(single, "bravo", [], { env: { RIG_MAX_WORKSPACES: "1" } });
		assert.equal(two.code, 1);
		assert.ok(two.err.includes("1"), two.err);
		assert.ok(two.err.includes("alpha"), two.err);
	} finally {
		rmSync(single.base, { recursive: true, force: true });
	}
});

test("exclusive resources are host-global, read from the base commit, and validated before any worktree", () => {
	const shared = sharedBase();
	try {
		const one = addRepo(shared, "repo-a", { manifest: { exclusive: ["oauth-callback"] } });
		const two = addRepo(shared, "repo-b", { manifest: { exclusive: ["oauth-callback"] } });
		const first = create(one, "alpha");
		assert.equal(first.code, 0, first.err);
		const blocked = create(two, "bravo");
		assert.equal(blocked.code, 1);
		assert.ok(blocked.err.includes(realpathSync(one.root)), blocked.err);
		assert.ok(blocked.err.includes("alpha"), blocked.err);
		assert.equal(existsSync(join(shared.workspaceRoot, two.projectId, "bravo")), false);

		const destroyed = run(one, ["destroy", "alpha"]);
		assert.equal(destroyed.code, 0, destroyed.err);
		const second = create(two, "bravo");
		assert.equal(second.code, 0, second.err);
	} finally {
		rmSync(shared.base, { recursive: true, force: true });
	}

	for (const manifest of [
		{ exclusive: ["ok"], other: true },
		{ exclusive: "nope" },
		{ exclusive: [""] },
		{ exclusive: [1] },
		"{not json",
	]) {
		const fx = fixture({ manifest });
		try {
			const result = create(fx, "alpha");
			assert.equal(result.code, 1, JSON.stringify(manifest));
			assert.equal(list(fx).out, "");
			assert.equal(existsSync(join(fx.workspaceRoot, fx.projectId, "alpha")), false);
		} finally {
			rmSync(fx.base, { recursive: true, force: true });
		}
	}

	const sharedWorking = sharedBase();
	try {
		const one = addRepo(sharedWorking, "repo-a");
		const two = addRepo(sharedWorking, "repo-b", { manifest: { exclusive: ["oauth-callback"] } });
		writeFileSync(
			join(one.root, ".rig-env.json"),
			JSON.stringify({ exclusive: ["oauth-callback"] }),
		);
		const alpha = create(one, "alpha");
		assert.equal(alpha.code, 0, alpha.err);
		assert.deepEqual(entryFor(one, "alpha").exclusive, []);
		const bravo = create(two, "bravo");
		assert.equal(bravo.code, 0, bravo.err);
	} finally {
		rmSync(sharedWorking.base, { recursive: true, force: true });
	}
});

test("base config comes from the chosen base commit, not the working tree or HEAD", () => {
	const fx = fixture({ adapter: adapterScript(), manifest: { exclusive: ["base-only"] } });
	try {
		const baseSha = fx.head;
		rmSync(join(fx.root, ".rig-env.sh"));
		rmSync(join(fx.root, ".rig-env.json"));
		git(fx.root, "add", "-A");
		git(fx.root, "commit", "-qm", "remove adapter");
		const fromBase = create(fx, "frombase", ["--base", baseSha]);
		assert.equal(fromBase.code, 0, fromBase.err);
		const baseEntry = entryFor(fx, "frombase");
		assert.equal(baseEntry.adapter, true);
		assert.deepEqual(baseEntry.exclusive, ["base-only"]);
		assert.equal(baseEntry.state, "ready");
		const fromHead = create(fx, "fromhead");
		assert.equal(fromHead.code, 0, fromHead.err);
		const headEntry = entryFor(fx, "fromhead");
		assert.equal(headEntry.adapter, false);
		assert.deepEqual(headEntry.exclusive, []);
		assert.equal(headEntry.state, "worktree");
	} finally {
		rmSync(fx.base, { recursive: true, force: true });
	}
});

test("destroy refuses a dirty worktree without running teardown, and force recovers a dirty failed entry", () => {
	const fx = fixture({ adapter: adapterScript() });
	try {
		const created = create(fx, "alpha");
		assert.equal(created.code, 0, created.err);
		writeFileSync(join(created.values.path, "README.md"), "dirty\n");
		const refused = run(fx, ["destroy", "alpha"]);
		assert.equal(refused.code, 1);
		assert.match(refused.err, /README\.md/);
		assert.equal(invocations(created.values.state_dir).includes("teardown"), false);
		assert.ok(entryFor(fx, "alpha"));

		const forced = run(fx, ["destroy", "alpha", "--force"]);
		assert.equal(forced.code, 0, forced.err);
		assert.match(forced.out, /^destroyed=alpha branch=kept$/m);
		assert.equal(existsSync(created.values.state_dir), false);
		assert.ok(existsSync(created.values.path) === false);
		assert.equal(entryFor(fx, "alpha"), undefined);
	} finally {
		rmSync(fx.base, { recursive: true, force: true });
	}

	const dirtyFail = fixture({ adapter: adapterScript() });
	try {
		const failed = create(dirtyFail, "faildirty");
		assert.equal(failed.code, 1);
		const entry = entryFor(dirtyFail, "faildirty");
		assert.equal(entry.state, "failed");
		assert.match(readFileSync(join(entry.path, "README.md"), "utf8"), /dirt/);
		const refused = run(dirtyFail, ["destroy", "faildirty", "--delete-branch"]);
		assert.equal(refused.code, 1);
		assert.match(refused.err, /README\.md/);
		assert.ok(entryFor(dirtyFail, "faildirty"));
		const forced = run(dirtyFail, ["destroy", "faildirty", "--force", "--delete-branch"]);
		assert.equal(forced.code, 0, forced.err);
		assert.match(forced.out, /^destroyed=faildirty branch=deleted$/m);
		assert.equal(git(dirtyFail.root, "branch", "--list", "faildirty"), "");
		assert.equal(entryFor(dirtyFail, "faildirty"), undefined);
	} finally {
		rmSync(dirtyFail.base, { recursive: true, force: true });
	}
});

test("destroy keeps branches by default and only deletes merged or base-equal branches with --delete-branch", () => {
	const fx = fixture({ adapter: adapterScript() });
	try {
		const keep = create(fx, "keep");
		assert.equal(keep.code, 0, keep.err);
		const kept = run(fx, ["destroy", "keep"]);
		assert.equal(kept.code, 0, kept.err);
		assert.match(kept.out, /^destroyed=keep branch=kept$/m);
		assert.equal(git(fx.root, "branch", "--list", "keep"), "keep");
		assert.equal(existsSync(keep.values.state_dir), false);

		const merged = create(fx, "merged");
		assert.equal(merged.code, 0, merged.err);
		const deleted = run(fx, ["destroy", "merged", "--delete-branch"]);
		assert.equal(deleted.code, 0, deleted.err);
		assert.match(deleted.out, /^destroyed=merged branch=deleted$/m);
		assert.equal(git(fx.root, "branch", "--list", "merged"), "");

		const unmerged = create(fx, "unmerged");
		assert.equal(unmerged.code, 0, unmerged.err);
		writeFileSync(join(unmerged.values.path, "change.txt"), "change\n");
		git(unmerged.values.path, "add", "change.txt");
		git(unmerged.values.path, "commit", "-qm", "change");
		const refused = run(fx, ["destroy", "unmerged", "--delete-branch"]);
		assert.equal(refused.code, 1);
		assert.match(refused.err, /unmerged/);
		assert.match(refused.err, /merge|ancestor/i);
		assert.equal(invocations(unmerged.values.state_dir).includes("teardown"), false);
		assert.ok(entryFor(fx, "unmerged"));
		assert.match(git(fx.root, "merge", "--ff-only", "unmerged"), /Fast-forward/);
		const afterMerge = run(fx, ["destroy", "unmerged", "--delete-branch"]);
		assert.equal(afterMerge.code, 0, afterMerge.err);
		assert.equal(git(fx.root, "branch", "--list", "unmerged"), "");

		const orphan = git(fx.root, "commit-tree", `${fx.head}^{tree}`, "-m", "orphan");
		const atBase = create(fx, "atbase", ["--base", orphan]);
		assert.equal(atBase.code, 0, atBase.err);
		const deletedBase = run(fx, ["destroy", "atbase", "--delete-branch"]);
		assert.equal(deletedBase.code, 0, deletedBase.err);
		assert.equal(git(fx.root, "branch", "--list", "atbase"), "");
		const moving = create(fx, "moving");
		assert.equal(moving.code, 0, moving.err);
		const moved = run(fx, ["destroy", "moving", "--delete-branch"], {
			env: { TEST_TEARDOWN_COMMIT: "1" },
		});
		assert.equal(moved.code, 1);
		assert.match(moved.err, /branch/);
		assert.equal(git(fx.root, "branch", "--list", "moving"), "moving");
		assert.ok(entryFor(fx, "moving"));
		assert.equal(entryFor(fx, "moving").teardown_done, true);
		assert.equal(existsSync(moving.values.path), false);
	} finally {
		rmSync(fx.base, { recursive: true, force: true });
	}
});

test("teardown failures keep the entry for retry; a teardown_done entry clears a missing worktree without force", () => {
	const fx = fixture({ adapter: adapterScript() });
	try {
		const retry = create(fx, "retry");
		assert.equal(retry.code, 0, retry.err);
		writeFileSync(join(retry.values.state_dir, "teardown_fail"), "fail\n");
		const failed = run(fx, ["destroy", "retry"]);
		assert.equal(failed.code, 1);
		assert.match(failed.err, /teardown\.log/);
		assert.ok(readFileSync(join(retry.values.state_dir, "teardown.log"), "utf8").includes("teardown-boom"));
		assert.ok(entryFor(fx, "retry"));
		assert.ok(existsSync(retry.values.path));

		unlinkSync(join(retry.values.state_dir, "teardown_fail"));
		const retried = run(fx, ["destroy", "retry"]);
		assert.equal(retried.code, 0, retried.err);
		assert.equal(entryFor(fx, "retry"), undefined);
		assert.equal(git(fx.root, "branch", "--list", "retry"), "retry");

		const done = create(fx, "done");
		assert.equal(done.code, 0, done.err);
		modifyEntry(fx, "done", (entry) => {
			entry.teardown_done = true;
		});
		rmSync(done.values.path, { recursive: true, force: true });
		const cleared = run(fx, ["destroy", "done"]);
		assert.equal(cleared.code, 0, cleared.err);
		assert.equal(existsSync(done.values.state_dir), false);
		assert.equal(entryFor(fx, "done"), undefined);
		assert.equal(git(fx.root, "branch", "--list", "done"), "done");
		const listed = git(fx.root, "worktree", "list", "--porcelain");
		assert.equal(listed.includes(done.values.path), false);
		const skipped = create(fx, "skipped");
		assert.equal(skipped.code, 0, skipped.err);
		modifyEntry(fx, "skipped", (entry) => {
			entry.teardown_done = true;
		});
		const marker = join(fx.base, "skip-marker");
		const skipDestroyed = run(fx, ["destroy", "skipped"], { env: { TEST_MARKER: marker } });
		assert.equal(skipDestroyed.code, 0, skipDestroyed.err);
		assert.equal(existsSync(marker), false);
		assert.equal(entryFor(fx, "skipped"), undefined);
	} finally {
		rmSync(fx.base, { recursive: true, force: true });
	}
});

test("status reports every state with the documented line and exit code", () => {
	const fx = fixture({ adapter: adapterScript() });
	const env = { RIG_MAX_WORKSPACES: "10" };
	try {
		const alpha = create(fx, "alpha", [], { env });
		const bravo = create(fx, "bravo", [], { env });
		const alphaEntry = entryFor(fx, "alpha");
		const healthy = status(fx, undefined, { env });
		assert.equal(healthy.code, 0, healthy.err);
		assert.deepEqual(healthy.out.trim().split("\n"), [
			`slug=alpha state=ready healthy=yes branch=alpha path=${alpha.values.path}`,
			`slug=bravo state=ready healthy=yes branch=bravo path=${bravo.values.path}`,
		]);

		writeFileSync(join(alphaEntry.state_dir, "unhealthy"), "1\n");
		const bad = status(fx, "alpha", { env });
		assert.equal(bad.code, 1);
		assert.ok(bad.err.includes(join(alphaEntry.state_dir, "status.log")), bad.err);
		assert.match(bad.out, /^slug=alpha state=ready healthy=no /m);
		unlinkSync(join(alphaEntry.state_dir, "unhealthy"));

		const failedCreate = create(fx, "fail-always", [], { env });
		assert.equal(failedCreate.code, 1);
		const failedEntry = entryFor(fx, "fail-always");
		const failedStatus = status(fx, "fail-always", { env });
		assert.equal(failedStatus.code, 1);
		assert.match(failedStatus.out, /^slug=fail-always state=failed healthy=no /m);
		assert.equal(invocations(failedEntry.state_dir).includes("status"), false);

		modifyEntry(fx, "alpha", (entry) => {
			entry.state = "creating";
		});
		const creating = status(fx, "alpha", { env });
		assert.equal(creating.code, 1);
		assert.match(creating.out, /^slug=alpha state=creating healthy=creating /m);

		rmSync(alpha.values.path, { recursive: true, force: true });
		const creatingMissing = status(fx, "alpha", { env });
		assert.equal(creatingMissing.code, 1);
		assert.match(creatingMissing.out, /^slug=alpha state=creating healthy=creating /m);
		const unknown = status(fx, "nope", { env });
		assert.equal(unknown.code, 1);
		assert.match(unknown.err, /nope/);
	} finally {
		rmSync(fx.base, { recursive: true, force: true });
	}

	const plain = fixture();
	try {
		const created = create(plain, "plain");
		assert.equal(created.code, 0, created.err);
		const worktreeOnly = status(plain, "plain");
		assert.equal(worktreeOnly.code, 0, worktreeOnly.err);
		assert.equal(
			worktreeOnly.out.trim(),
			`slug=plain state=worktree healthy=worktree-only branch=plain path=${created.values.path}`,
		);
		rmSync(created.values.path, { recursive: true, force: true });
		const missing = status(plain, "plain");
		assert.equal(missing.code, 1);
		assert.match(missing.out, /^slug=plain state=worktree healthy=missing /m);
	} finally {
		rmSync(plain.base, { recursive: true, force: true });
	}
});

test("list and status sort entries by slug regardless of creation order", () => {
	const fx = fixture();
	try {
		assert.equal(create(fx, "zeta").code, 0);
		assert.equal(create(fx, "alpha").code, 0);
		const listed = list(fx);
		assert.equal(listed.code, 0, listed.err);
		assert.deepEqual(
			listed.lines.map((line) => line.match(/^slug=([^ ]+)/)?.[1]),
			["alpha", "zeta"],
		);
		const current = status(fx);
		assert.equal(current.code, 0, current.err);
		assert.deepEqual(
			current.out
				.trim()
				.split("\n")
				.map((line) => line.match(/^slug=([^ ]+)/)?.[1]),
			["alpha", "zeta"],
		);
	} finally {
		rmSync(fx.base, { recursive: true, force: true });
	}
});

test("gc destroys only merged clean ready worktrees and reports kept or failed entries", () => {
	const fx = fixture({ adapter: adapterScript() });
	const env = { RIG_MAX_WORKSPACES: "10" };
	try {
		const clean = create(fx, "clean", [], { env });
		const dirty = create(fx, "dirty", [], { env });
		const unmerged = create(fx, "unmerged", [], { env });
		assert.equal(clean.code, 0, clean.err);
		assert.equal(dirty.code, 0, dirty.err);
		assert.equal(unmerged.code, 0, unmerged.err);
		assert.equal(create(fx, "fail-always", [], { env }).code, 1);
		const stale = create(fx, "stale", [], { env });
		assert.equal(stale.code, 0, stale.err);
		const missing = create(fx, "missing", [], { env });
		assert.equal(missing.code, 0, missing.err);
		const gcfail = create(fx, "gcfail", [], { env });
		assert.equal(gcfail.code, 0, gcfail.err);

		writeFileSync(join(dirty.values.path, "README.md"), "dirty\n");
		writeFileSync(join(unmerged.values.path, "change.txt"), "change\n");
		git(unmerged.values.path, "add", "change.txt");
		git(unmerged.values.path, "commit", "-qm", "change");
		modifyEntry(fx, "stale", (entry) => {
			entry.state = "creating";
		});
		rmSync(missing.values.path, { recursive: true, force: true });
		writeFileSync(join(gcfail.values.state_dir, "teardown_fail"), "fail\n");

		const first = run(fx, ["gc"], { env });
		assert.equal(first.code, 1);
		assert.match(first.out, /^gc=clean result=destroyed reason=/m);
		assert.match(first.out, /^gc=gcfail result=failed reason=/m);
		for (const slug of ["dirty", "unmerged", "fail-always", "stale", "missing"]) {
			assert.match(first.out, new RegExp(`^gc=${slug} result=kept reason=`, "m"), slug);
			assert.ok(entryFor(fx, slug), `${slug} should remain`);
		}
		assert.equal(entryFor(fx, "clean"), undefined);
		assert.equal(git(fx.root, "branch", "--list", "clean"), "");
		assert.equal(existsSync(clean.values.path), false);
		assert.equal(existsSync(clean.values.state_dir), false);

		unlinkSync(join(gcfail.values.state_dir, "teardown_fail"));
		const second = run(fx, ["gc"], { env });
		assert.equal(second.code, 0, second.err);
		assert.match(second.out, /^gc=gcfail result=destroyed reason=/m);
		for (const slug of ["dirty", "unmerged", "fail-always", "stale", "missing"]) {
			assert.match(second.out, new RegExp(`^gc=${slug} result=kept reason=`, "m"), slug);
		}
		assert.equal(entryFor(fx, "gcfail"), undefined);
		assert.equal(git(fx.root, "branch", "--list", "gcfail"), "");
	} finally {
		rmSync(fx.base, { recursive: true, force: true });
	}
});

test("gc destroys merged clean worktree-state entries and keeps dirty ones", () => {
	const fx = fixture();
	try {
		const clean = create(fx, "clean");
		const dirty = create(fx, "dirty");
		assert.equal(clean.code, 0, clean.err);
		assert.equal(dirty.code, 0, dirty.err);
		assert.equal(entryFor(fx, "clean").state, "worktree");
		writeFileSync(join(dirty.values.path, "README.md"), "dirty\n");
		const result = run(fx, ["gc"]);
		assert.equal(result.code, 0, result.err);
		assert.match(result.out, /^gc=clean result=destroyed reason=merged$/m);
		assert.match(result.out, /^gc=dirty result=kept reason=dirty$/m);
		assert.equal(entryFor(fx, "clean"), undefined);
		assert.equal(git(fx.root, "branch", "--list", "clean"), "");
		assert.equal(existsSync(clean.values.path), false);
		assert.ok(entryFor(fx, "dirty"));
	} finally {
		rmSync(fx.base, { recursive: true, force: true });
	}
});

test("a stale creating entry counts toward the cap, refuses destroy without force, and a missing worktree needs force", () => {
	const fx = fixture({ adapter: adapterScript() });
	const env = { RIG_MAX_WORKSPACES: "2" };
	try {
		const alpha = create(fx, "alpha", [], { env });
		assert.equal(alpha.code, 0, alpha.err);
		assert.equal(create(fx, "bravo", [], { env }).code, 0);
		modifyEntry(fx, "alpha", (entry) => {
			entry.state = "creating";
		});
		const capped = create(fx, "charlie", [], { env });
		assert.equal(capped.code, 1);
		assert.ok(capped.err.includes("alpha"), capped.err);
		assert.ok(capped.err.includes("bravo"), capped.err);

		const refused = run(fx, ["destroy", "alpha"], { env });
		assert.equal(refused.code, 1);
		assert.match(refused.err, /force|creating/i);
		const forced = run(fx, ["destroy", "alpha", "--force", "--delete-branch"], { env });
		assert.equal(forced.code, 0, forced.err);
		assert.equal(existsSync(alpha.values.state_dir), false);
		assert.equal(entryFor(fx, "alpha"), undefined);
		assert.equal(create(fx, "charlie", [], { env }).code, 0);
		const freed = run(fx, ["destroy", "bravo"], { env });
		assert.equal(freed.code, 0, freed.err);

		const missing = create(fx, "missing", [], { env });
		assert.equal(missing.code, 0, missing.err);
		rmSync(missing.values.path, { recursive: true, force: true });
		const missingStatus = status(fx, "missing", { env });
		assert.equal(missingStatus.code, 1);
		assert.match(missingStatus.out, /^slug=missing state=ready healthy=missing /m);
		const noForce = run(fx, ["destroy", "missing"], { env });
		assert.equal(noForce.code, 1);
		assert.match(noForce.err, /force/i);
		assert.ok(entryFor(fx, "missing"));

		const cleared = run(fx, ["destroy", "missing", "--force"], { env });
		assert.equal(cleared.code, 0, cleared.err);
		assert.match(`${cleared.out}${cleared.err}`, /warn/i);
		assert.equal(entryFor(fx, "missing"), undefined);
		assert.equal(git(fx.root, "worktree", "list", "--porcelain").includes(missing.values.path), false);
		assert.equal(git(fx.root, "branch", "--list", "missing"), "missing");
	} finally {
		rmSync(fx.base, { recursive: true, force: true });
	}
});

test("malformed registries fail closed and a tampered state dir is never deleted", () => {
	const fx = fixture();
	try {
		mkdirSync(fx.stateRoot, { recursive: true });
		const malformed = [
			"{not json\n",
			JSON.stringify({ version: 2, projects: {} }),
			JSON.stringify({
				version: 1,
				projects: { [realpathSync(fx.root)]: { workspaces: { alpha: validEntry("alpha") } } },
			}).replace('"port_base":20000', '"port_base":"20000"'),
			JSON.stringify({
				version: 1,
				projects: { [realpathSync(fx.root)]: { workspaces: { alpha: validEntry("alpha") } } },
			}).replace('"branch":"branch-alpha",', ""),
		];
		for (const bytes of malformed) {
			writeFileSync(registryPath(fx), bytes);
			for (const args of [["list"], ["create", "beta"]]) {
				const result = run(fx, args);
				assert.equal(result.code, 1, `${args.join(" ")}`);
				assert.ok(result.err.includes(registryPath(fx)), result.err);
				assert.equal(readFileSync(registryPath(fx), "utf8"), bytes);
			}
		}
	} finally {
		rmSync(fx.base, { recursive: true, force: true });
	}

	const guarded = fixture({ adapter: adapterScript() });
	try {
		const created = create(guarded, "alpha");
		assert.equal(created.code, 0, created.err);
		const stateDir = created.values.state_dir;
		const outside = join(guarded.base, "outside");
		mkdirSync(outside, { recursive: true });
		writeFileSync(join(outside, "sentinel"), "keep\n");
		rmSync(stateDir, { recursive: true, force: true });
		symlinkSync(outside, stateDir);
		const viaSymlink = run(guarded, ["destroy", "alpha", "--force", "--delete-branch"]);
		assert.equal(viaSymlink.code, 1);
		assert.ok(viaSymlink.err.includes(stateDir), viaSymlink.err);
		assert.ok(existsSync(join(outside, "sentinel")));
		assert.ok(entryFor(guarded, "alpha"));

		const outsideTwo = join(guarded.base, "outside-two");
		mkdirSync(outsideTwo, { recursive: true });
		writeFileSync(join(outsideTwo, "sentinel"), "keep\n");
		modifyEntry(guarded, "alpha", (entry) => {
			entry.state_dir = outsideTwo;
		});
		const viaRegistry = run(guarded, ["destroy", "alpha", "--force", "--delete-branch"]);
		assert.equal(viaRegistry.code, 1);
		assert.ok(viaRegistry.err.includes(outsideTwo), viaRegistry.err);
		assert.ok(existsSync(join(outsideTwo, "sentinel")));
		assert.ok(entryFor(guarded, "alpha"));
	} finally {
		rmSync(guarded.base, { recursive: true, force: true });
	}
});

test("a non-executable base adapter fails before create; a later missing adapter reports unhealthy and needs force", () => {
	const base = mkdtempSync(join(tmpdir(), "rig-ws-"));
	try {
		const root = initRepo(base, "repo", { adapter: adapterScript(), adapterMode: 0o644 });
		const stateRoot = join(base, "state");
		mkdirSync(stateRoot, { recursive: true });
		const fx = { base, stateRoot, workspaceRoot: join(base, "workspaces"), root, projectId: projectIdFor(root) };
		const result = create(fx, "alpha");
		assert.equal(result.code, 1);
		assert.match(result.err, /chmod \+x/);
		assert.equal(list(fx).out, "");
		assert.equal(existsSync(join(fx.workspaceRoot, fx.projectId, "alpha")), false);
	} finally {
		rmSync(base, { recursive: true, force: true });
	}

	const fx = fixture({ adapter: adapterScript() });
	try {
		const created = create(fx, "alpha");
		assert.equal(created.code, 0, created.err);
		const stateDir = created.values.state_dir;
		assert.equal(status(fx, "alpha").code, 0);
		assert.ok(invocations(stateDir).includes("status"));
		const statusCount = invocations(stateDir).filter((verb) => verb === "status").length;
		unlinkSync(join(created.values.path, ".rig-env.sh"));
		const unhealthy = status(fx, "alpha");
		assert.equal(unhealthy.code, 1);
		assert.match(unhealthy.out, /^slug=alpha state=ready healthy=no /m);
		assert.equal(invocations(stateDir).filter((verb) => verb === "status").length, statusCount);
		const refused = run(fx, ["destroy", "alpha"]);
		assert.equal(refused.code, 1);
		assert.match(refused.err, /adapter|force/i);
		assert.equal(invocations(stateDir).includes("teardown"), false);
		const forced = run(fx, ["destroy", "alpha", "--force", "--delete-branch"]);
		assert.equal(forced.code, 0, forced.err);
		assert.match(`${forced.out}${forced.err}`, /warn/i);
		assert.equal(invocations(stateDir).includes("teardown"), false);

		const second = create(fx, "bravo");
		assert.equal(second.code, 0, second.err);
		chmodSync(join(second.values.path, ".rig-env.sh"), 0o644);
		const notExecutable = status(fx, "bravo");
		assert.equal(notExecutable.code, 1);
		assert.match(notExecutable.out, /^slug=bravo state=ready healthy=no /m);
		const secondForced = run(fx, ["destroy", "bravo", "--force"]);
		assert.equal(secondForced.code, 0, secondForced.err);
		assert.equal(invocations(second.values.state_dir).includes("teardown"), false);
	} finally {
		rmSync(fx.base, { recursive: true, force: true });
	}
});

test("project resolution is stable from subdirectories, symlinked checkouts, and linked worktrees", () => {
	const fx = fixture();
	try {
		const alpha = create(fx, "alpha");
		assert.equal(alpha.code, 0, alpha.err);
		const expectedLine = `slug=alpha state=worktree branch=alpha base=${fx.head} port_base=20000 host=alpha.${fx.projectId}.localhost path=${alpha.values.path} url=- check=-`;

		const subdir = join(fx.root, "sub", "dir");
		mkdirSync(subdir, { recursive: true });
		assert.deepEqual(list(fx, { cwd: subdir }).lines, [expectedLine]);
		const beta = create(fx, "beta", [], { cwd: subdir });
		assert.equal(beta.code, 0, beta.err);
		assert.ok(beta.values.path.includes(fx.projectId));
		assert.ok(beta.values.state_dir.includes(fx.projectId));

		const link = join(fx.base, "link");
		symlinkSync(fx.root, link);
		assert.equal(list(fx, { cwd: link }).code, 0);
		assert.equal(list(fx, { cwd: link }).lines.length, 2);
		const duplicate = create(fx, "alpha", [], { cwd: link });
		assert.equal(duplicate.code, 1);
		assert.match(duplicate.err, /alpha/);

		const linked = list(fx, { cwd: alpha.values.path });
		assert.equal(linked.code, 0, linked.err);
		assert.equal(linked.lines.length, 2);

		const outside = run(fx, ["list"], { cwd: fx.base });
		assert.equal(outside.code, 1);
		assert.ok(outside.err.includes(fx.base), outside.err);
	} finally {
		rmSync(fx.base, { recursive: true, force: true });
	}
});

test("state root falls back to XDG_STATE_HOME when RIG_WORKSPACE_STATE is unset", () => {
	const fx = fixture();
	const xdg = join(fx.base, "xdg");
	try {
		const created = create(fx, "alpha", [], {
			env: { RIG_WORKSPACE_STATE: undefined, XDG_STATE_HOME: xdg },
		});
		assert.equal(created.code, 0, created.err);
		assert.ok(existsSync(join(xdg, "rig", "workspaces.json")));
		assert.equal(existsSync(join(fx.stateRoot, "workspaces.json")), false);
	} finally {
		rmSync(fx.base, { recursive: true, force: true });
	}
});
