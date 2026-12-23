import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
	chmodSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	statSync,
	symlinkSync,
	utimesSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, relative } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
	buildLinuxLaunch,
	buildServerArgs,
	buildWindowsLaunch,
	detectWsl,
	findLinuxChrome,
	findLinuxEntry,
	findWindowsChrome,
	findWindowsEntry,
	findWindowsNode,
	linuxToWindowsPath,
	resolveLaunch,
	resolveTarget,
	sortWindowsProfiles,
} from "../pi/skills/browser-sessions/assets/chrome-devtools-mcp.mjs";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const launcher = join(repoRoot, "pi/skills/browser-sessions/assets/chrome-devtools-mcp.mjs");
const entrySuffix = "chrome-devtools-mcp/out/Default/gen/src/bin/chrome-devtools-mcp.js";
const convertedWindowsEntry =
	"Z:\\Users\\alice\\AppData\\Roaming\\npm\\node_modules\\chrome-devtools-mcp\\out\\Default\\gen\\src\\bin\\chrome-devtools-mcp.js";
const convertedWindowsChrome = "Z:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

function tempDir(t) {
	const dir = mkdtempSync(join(tmpdir(), "chrome-devtools-"));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	return dir;
}

function fixtureFile(path, content = "// fixture\n", mode = 0o644) {
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, content);
	chmodSync(path, mode);
	return path;
}

function fixtureExecutable(path) {
	return fixtureFile(path, "#!/bin/sh\nexit 0\n", 0o755);
}

function windowsEntryPath(windowsRoot, user) {
	return join(windowsRoot, "Users", user, "AppData/Roaming/npm/node_modules", entrySuffix);
}

function windowsChromePath(windowsRoot, user) {
	return join(windowsRoot, "Users", user, "AppData/Local/Google/Chrome/Application/chrome.exe");
}

function windowsPathConverter(windowsRoot) {
	return (path) => `Z:\\${relative(windowsRoot, path).replaceAll("/", "\\")}`;
}

function resolveFixture(t) {
	const root = tempDir(t);
	const home = join(root, "home");
	const windowsRoot = join(root, "win");
	const execPath = join(root, "node/bin/node");
	const systemModuleRoot = join(root, "usr/lib/node_modules");
	const pathDir = join(root, "bin");
	const emptyDir = join(root, "empty");
	mkdirSync(home, { recursive: true });
	mkdirSync(windowsRoot, { recursive: true });
	mkdirSync(emptyDir, { recursive: true });
	return { root, home, windowsRoot, execPath, systemModuleRoot, pathDir, emptyDir };
}

test("target selection detects WSL and honours PI_CHROME_TARGET", () => {
	assert.equal(
		detectWsl({
			env: {},
			procVersion: "Linux version 6.18.58.1-microsoft-standard-WSL2",
		}),
		true,
	);
	assert.equal(
		detectWsl({
			env: {},
			procVersion: "Linux version 6.18.58.1-Microsoft-standard-WSL2",
		}),
		true,
	);
	assert.equal(detectWsl({ env: {}, procVersion: "Linux version 6.8.0-generic" }), false);
	assert.equal(
		detectWsl({
			env: { WSL_DISTRO_NAME: "Ubuntu-26.04" },
			procVersion: "Linux version 6.8.0-generic",
		}),
		true,
	);
	assert.equal(
		detectWsl({
			env: { WSL_DISTRO_NAME: "" },
			procVersion: "Linux version 6.8.0-generic",
		}),
		false,
	);
	assert.equal(resolveTarget({ env: {}, wsl: true }), "windows");
	assert.equal(resolveTarget({ env: {}, wsl: false }), "linux");
	assert.equal(resolveTarget({ env: { PI_CHROME_TARGET: " LINUX " }, wsl: true }), "linux");
	assert.equal(resolveTarget({ env: { PI_CHROME_TARGET: "windows" }, wsl: false }), "windows");
	assert.throws(
		() => resolveTarget({ env: { PI_CHROME_TARGET: "mac" }, wsl: false }),
		(error) => /auto, windows, linux/.test(error.message),
	);
});

test("Windows and Linux launch builders always isolate the browser", () => {
	assert.deepEqual(buildServerArgs("/x/chrome"), [
		"--headless=false",
		"--isolated",
		"--executablePath=/x/chrome",
	]);

	const windows = buildWindowsLaunch({
		node: "/mnt/c/Program Files/nodejs/node.exe",
		entry: "/mnt/c/Users/u/AppData/Roaming/npm/node_modules/chrome-devtools-mcp/out/Default/gen/src/bin/chrome-devtools-mcp.js",
		chrome: "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe",
	});
	assert.equal(windows.target, "windows");
	assert.equal(windows.command, "/mnt/c/Program Files/nodejs/node.exe");
	assert.deepEqual(windows.args, [
		"C:\\Users\\u\\AppData\\Roaming\\npm\\node_modules\\chrome-devtools-mcp\\out\\Default\\gen\\src\\bin\\chrome-devtools-mcp.js",
		"--headless=false",
		"--isolated",
		"--executablePath=C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
	]);

	const linux = buildLinuxLaunch({
		execPath: "/opt/node/bin/node",
		entry: "/pkg/chrome-devtools-mcp.js",
		chrome: "/bin/google-chrome-stable",
	});
	assert.deepEqual(linux, {
		target: "linux",
		command: "/opt/node/bin/node",
		args: [
			"/pkg/chrome-devtools-mcp.js",
			"--headless=false",
			"--isolated",
			"--executablePath=/bin/google-chrome-stable",
		],
	});

	for (const plan of [windows, linux]) {
		assert.ok(
			!plan.args.some((argument) => /userDataDir/i.test(argument)),
			`launch must not pass a shared profile: ${plan.args.join(" ")}`,
		);
		assert.ok(plan.args.includes("--isolated"), "launch must pass --isolated");
	}
});

test("linuxToWindowsPath converts mounted drives and rejects other paths", () => {
	assert.equal(
		linuxToWindowsPath("/mnt/c/Program Files/nodejs/node.exe"),
		"C:\\Program Files\\nodejs\\node.exe",
	);
	assert.equal(linuxToWindowsPath("/mnt/d/work/app.js"), "D:\\work\\app.js");
	assert.throws(() => linuxToWindowsPath("/tmp/chrome"), /Windows path/);
});

test("Windows discovery follows path order and sorted profiles", (t) => {
	const root = tempDir(t);
	const windowsRoot = join(root, "win");
	const home = join(root, "home");
	const programFilesNode = fixtureExecutable(join(windowsRoot, "Program Files/nodejs/node.exe"));
	const programFilesX86Node = fixtureExecutable(join(windowsRoot, "Program Files (x86)/nodejs/node.exe"));
	const homeNode = fixtureExecutable(join(home, ".local/bin/node-win"));

	assert.equal(findWindowsNode({ home, windowsRoot }), programFilesNode);
	rmSync(programFilesNode);
	assert.equal(findWindowsNode({ home, windowsRoot }), programFilesX86Node);
	rmSync(programFilesX86Node);
	assert.equal(findWindowsNode({ home, windowsRoot }), homeNode);
	rmSync(homeNode);
	assert.equal(findWindowsNode({ home, windowsRoot }), undefined);

	const programFilesChrome = fixtureExecutable(
		join(windowsRoot, "Program Files/Google/Chrome/Application/chrome.exe"),
	);
	assert.equal(findWindowsChrome({ windowsRoot }), programFilesChrome);
	rmSync(programFilesChrome);
	const programFilesX86Chrome = fixtureExecutable(
		join(windowsRoot, "Program Files (x86)/Google/Chrome/Application/chrome.exe"),
	);
	assert.equal(findWindowsChrome({ windowsRoot }), programFilesX86Chrome);
	rmSync(programFilesX86Chrome);

	fixtureExecutable(windowsChromePath(windowsRoot, "bob"));
	const aliceChrome = fixtureExecutable(windowsChromePath(windowsRoot, "alice"));
	assert.equal(findWindowsChrome({ windowsRoot }), aliceChrome);

	fixtureFile(windowsEntryPath(windowsRoot, "bob"));
	const aliceEntry = fixtureFile(windowsEntryPath(windowsRoot, "alice"));
	fixtureFile(join(windowsRoot, "Users/Public/readme.txt"));
	assert.equal(findWindowsEntry({ windowsRoot }), aliceEntry);
});

test("Windows profile discovery uses the sorted profile list", (t) => {
	const root = tempDir(t);
	const windowsRoot = join(root, "win");
	fixtureFile(windowsEntryPath(windowsRoot, "bob"));
	const aliceEntry = fixtureFile(windowsEntryPath(windowsRoot, "alice"));
	fixtureExecutable(windowsChromePath(windowsRoot, "bob"));
	const aliceChrome = fixtureExecutable(windowsChromePath(windowsRoot, "alice"));
	const profileNames = ["bob", "alice"];

	assert.deepEqual(sortWindowsProfiles(profileNames), ["alice", "bob"]);
	assert.deepEqual(profileNames, ["bob", "alice"]);
	assert.equal(findWindowsEntry({ windowsRoot, profiles: profileNames }), aliceEntry);
	assert.equal(findWindowsChrome({ windowsRoot, profiles: profileNames }), aliceChrome);
	assert.equal(findWindowsEntry({ windowsRoot }), aliceEntry);
	assert.equal(findWindowsChrome({ windowsRoot }), aliceChrome);
});

test("Linux entry discovery prefers global installs and the newest npx cache", (t) => {
	const root = tempDir(t);
	const home = join(root, "home");
	const execPath = join(root, "node/bin/node");
	const systemModuleRoot = join(root, "usr/lib/node_modules");
	const nodeEntry = fixtureFile(join(root, "node/lib/node_modules", entrySuffix));
	const homeEntry = fixtureFile(join(home, ".local/lib/node_modules", entrySuffix));
	const systemEntry = fixtureFile(join(systemModuleRoot, entrySuffix));
	const oldNpx = fixtureFile(join(home, ".npm/_npx/aaa/node_modules", entrySuffix));
	const newNpx = fixtureFile(join(home, ".npm/_npx/bbb/node_modules", entrySuffix));
	utimesSync(oldNpx, new Date("2026-01-01T00:00:00Z"), new Date("2026-01-01T00:00:00Z"));
	utimesSync(newNpx, new Date("2026-06-01T00:00:00Z"), new Date("2026-06-01T00:00:00Z"));
	const options = () => ({
		home,
		execPath,
		systemModuleRoots: [systemModuleRoot],
	});

	assert.equal(findLinuxEntry(options()), nodeEntry);
	rmSync(nodeEntry);
	assert.equal(findLinuxEntry(options()), homeEntry);
	rmSync(homeEntry);
	assert.equal(findLinuxEntry(options()), systemEntry);
	rmSync(systemEntry);
	assert.equal(findLinuxEntry(options()), newNpx);
	rmSync(newNpx);
	assert.equal(findLinuxEntry(options()), oldNpx);
	rmSync(oldNpx);
	assert.equal(findLinuxEntry(options()), undefined);
});

test("Linux Chrome discovery prefers name order on PATH and falls back to fixed paths", (t) => {
	const root = tempDir(t);
	const firstPathDir = join(root, "first-bin");
	const secondPathDir = join(root, "second-bin");
	const emptyDir = join(root, "empty");
	mkdirSync(emptyDir, { recursive: true });
	const fixedChrome = fixtureExecutable(join(root, "opt/google/chrome/chrome"));
	const stableChrome = fixtureExecutable(join(secondPathDir, "google-chrome-stable"));
	const googleChrome = fixtureExecutable(join(firstPathDir, "google-chrome"));
	const chromiumBrowser = fixtureExecutable(join(firstPathDir, "chromium-browser"));
	const pathEnv = `${firstPathDir}${delimiter}${secondPathDir}${delimiter}${emptyDir}`;
	const options = () => ({ env: {}, pathEnv, fixedChromePaths: [fixedChrome] });

	assert.equal(findLinuxChrome(options()), stableChrome);
	rmSync(stableChrome);
	assert.equal(findLinuxChrome(options()), googleChrome);
	rmSync(googleChrome);
	assert.equal(findLinuxChrome(options()), chromiumBrowser);
	rmSync(chromiumBrowser);
	assert.equal(findLinuxChrome(options()), fixedChrome);
	rmSync(fixedChrome);
	assert.equal(findLinuxChrome(options()), undefined);
});

test("resolveLaunch builds a Linux launch", (t) => {
	const f = resolveFixture(t);
	const moduleEntry = fixtureFile(join(f.systemModuleRoot, entrySuffix));
	const chrome = fixtureExecutable(join(f.pathDir, "google-chrome-stable"));

	const linux = resolveLaunch({
		env: { PI_CHROME_TARGET: "linux" },
		procVersion: "Linux version 6.8.0-generic",
		home: f.home,
		windowsRoot: f.windowsRoot,
		execPath: f.execPath,
		pathEnv: f.pathDir,
		systemModuleRoots: [f.systemModuleRoot],
		fixedChromePaths: [],
	});

	assert.equal(linux.target, "linux");
	assert.equal(linux.command, f.execPath);
	assert.deepEqual(linux.args, [
		moduleEntry,
		"--headless=false",
		"--isolated",
		`--executablePath=${chrome}`,
	]);
});

test("resolveLaunch resolves an explicit Windows target through a fixture path converter", (t) => {
	const f = resolveFixture(t);
	const node = fixtureExecutable(join(f.windowsRoot, "Program Files/nodejs/node.exe"));
	fixtureFile(windowsEntryPath(f.windowsRoot, "alice"));
	fixtureExecutable(join(f.windowsRoot, "Program Files/Google/Chrome/Application/chrome.exe"));

	const launch = resolveLaunch({
		env: { PI_CHROME_TARGET: "windows" },
		procVersion: "Linux version 6.8.0-generic",
		home: f.home,
		windowsRoot: f.windowsRoot,
		execPath: f.execPath,
		pathEnv: f.emptyDir,
		systemModuleRoots: [f.systemModuleRoot],
		fixedChromePaths: [],
		toWindowsPath: windowsPathConverter(f.windowsRoot),
	});

	assert.deepEqual(launch, {
		target: "windows",
		command: node,
		args: [
			convertedWindowsEntry,
			"--headless=false",
			"--isolated",
			`--executablePath=${convertedWindowsChrome}`,
		],
	});
});

test("resolveLaunch auto-selects Windows on WSL and Linux otherwise", (t) => {
	const f = resolveFixture(t);
	const node = fixtureExecutable(join(f.windowsRoot, "Program Files/nodejs/node.exe"));
	fixtureFile(windowsEntryPath(f.windowsRoot, "alice"));
	fixtureExecutable(join(f.windowsRoot, "Program Files/Google/Chrome/Application/chrome.exe"));
	const linuxEntry = fixtureFile(join(f.systemModuleRoot, entrySuffix));
	const linuxChrome = fixtureExecutable(join(f.pathDir, "google-chrome-stable"));
	const wslProcVersion = "Linux version 6.18.58.1-microsoft-standard-WSL2";
	const baseOptions = {
		home: f.home,
		windowsRoot: f.windowsRoot,
		execPath: f.execPath,
		pathEnv: f.pathDir,
		systemModuleRoots: [f.systemModuleRoot],
		fixedChromePaths: [],
		toWindowsPath: windowsPathConverter(f.windowsRoot),
	};
	const windowsLaunch = {
		target: "windows",
		command: node,
		args: [
			convertedWindowsEntry,
			"--headless=false",
			"--isolated",
			`--executablePath=${convertedWindowsChrome}`,
		],
	};

	assert.deepEqual(
		resolveLaunch({ ...baseOptions, env: {}, procVersion: wslProcVersion }),
		windowsLaunch,
	);
	assert.deepEqual(
		resolveLaunch({
			...baseOptions,
			env: { PI_CHROME_TARGET: "auto" },
			procVersion: wslProcVersion,
		}),
		windowsLaunch,
	);

	const linuxLaunch = resolveLaunch({
		...baseOptions,
		env: {},
		procVersion: "Linux version 6.8.0-generic",
	});
	assert.equal(linuxLaunch.target, "linux");
	assert.equal(linuxLaunch.command, f.execPath);
	assert.deepEqual(linuxLaunch.args, [
		linuxEntry,
		"--headless=false",
		"--isolated",
		`--executablePath=${linuxChrome}`,
	]);
	assert.equal(
		resolveLaunch({
			...baseOptions,
			env: { PI_CHROME_TARGET: "auto" },
			procVersion: "Linux version 6.8.0-generic",
		}).target,
		"linux",
	);
});

test("resolveLaunch accepts a Windows node wrapper outside the Windows root", (t) => {
	const f = resolveFixture(t);
	const wrapper = fixtureExecutable(join(f.home, ".local/bin/node-win"));
	fixtureFile(windowsEntryPath(f.windowsRoot, "alice"));
	fixtureExecutable(join(f.windowsRoot, "Program Files/Google/Chrome/Application/chrome.exe"));

	const launch = resolveLaunch({
		env: { PI_CHROME_TARGET: "windows" },
		procVersion: "Linux version 6.8.0-generic",
		home: f.home,
		windowsRoot: f.windowsRoot,
		execPath: f.execPath,
		pathEnv: f.emptyDir,
		systemModuleRoots: [f.systemModuleRoot],
		fixedChromePaths: [],
		toWindowsPath: windowsPathConverter(f.windowsRoot),
	});

	assert.deepEqual(launch, {
		target: "windows",
		command: wrapper,
		args: [
			convertedWindowsEntry,
			"--headless=false",
			"--isolated",
			`--executablePath=${convertedWindowsChrome}`,
		],
	});
});

test("resolveLaunch resolves a Windows node symlink inside the Windows root", (t) => {
	const f = resolveFixture(t);
	const target = fixtureExecutable(join(f.windowsRoot, "custom-node/node.exe"));
	const link = join(f.home, ".local/bin/node-win");
	mkdirSync(dirname(link), { recursive: true });
	symlinkSync(target, link);
	fixtureFile(windowsEntryPath(f.windowsRoot, "alice"));
	fixtureExecutable(join(f.windowsRoot, "Program Files/Google/Chrome/Application/chrome.exe"));

	const launch = resolveLaunch({
		env: { PI_CHROME_TARGET: "windows" },
		procVersion: "Linux version 6.8.0-generic",
		home: f.home,
		windowsRoot: f.windowsRoot,
		execPath: f.execPath,
		pathEnv: f.emptyDir,
		systemModuleRoots: [f.systemModuleRoot],
		fixedChromePaths: [],
		toWindowsPath: windowsPathConverter(f.windowsRoot),
	});

	assert.equal(launch.target, "windows");
	assert.equal(launch.command, realpathSync(target));
});

test("resolveLaunch names a missing Linux package with searched paths and action", (t) => {
	const f = resolveFixture(t);
	const absentModules = join(f.root, "absent-modules");

	assert.throws(
		() =>
			resolveLaunch({
				env: { PI_CHROME_TARGET: "linux" },
				procVersion: "Linux version 6.8.0-generic",
				home: f.home,
				windowsRoot: f.windowsRoot,
				execPath: f.execPath,
				pathEnv: f.emptyDir,
				systemModuleRoots: [absentModules],
				fixedChromePaths: [],
			}),
		(error) => {
			assert.match(error.message, /Linux chrome-devtools-mcp entry not found/);
			assert.ok(error.message.includes(join(f.root, "node/lib/node_modules", entrySuffix)));
			assert.ok(error.message.includes(join(f.home, ".local/lib/node_modules", entrySuffix)));
			assert.ok(error.message.includes(join(absentModules, entrySuffix)));
			assert.ok(error.message.includes(join(f.home, ".npm/_npx/*/node_modules", entrySuffix)));
			assert.match(error.message, /npm i -g chrome-devtools-mcp@1\.16\.0/);
			return true;
		},
	);
});

test("resolveLaunch names missing Linux Chrome with searched paths and action", (t) => {
	const f = resolveFixture(t);
	fixtureFile(join(f.systemModuleRoot, entrySuffix));
	const fixedChromePath = join(f.root, "opt/google/chrome/chrome");

	assert.throws(
		() =>
			resolveLaunch({
				env: { PI_CHROME_TARGET: "linux" },
				procVersion: "Linux version 6.8.0-generic",
				home: f.home,
				windowsRoot: f.windowsRoot,
				execPath: f.execPath,
				pathEnv: f.emptyDir,
				systemModuleRoots: [f.systemModuleRoot],
				fixedChromePaths: [fixedChromePath],
			}),
		(error) => {
			assert.match(error.message, /Linux Chrome not found/);
			assert.ok(error.message.includes(join(f.emptyDir, "google-chrome-stable")));
			assert.ok(error.message.includes(join(f.emptyDir, "chrome")));
			assert.ok(error.message.includes(fixedChromePath));
			assert.match(error.message, /install Google Chrome or Chromium/);
			assert.match(error.message, /PI_CHROME_TARGET=windows/);
			return true;
		},
	);
});

test("resolveLaunch names a missing Windows entry with searched path and action", (t) => {
	const f = resolveFixture(t);
	fixtureExecutable(join(f.windowsRoot, "Program Files/nodejs/node.exe"));
	mkdirSync(join(f.windowsRoot, "Users/alice"), { recursive: true });
	const searchedEntry = windowsEntryPath(f.windowsRoot, "alice");

	assert.throws(
		() =>
			resolveLaunch({
				env: { PI_CHROME_TARGET: "windows" },
				procVersion: "Linux version 6.18.58.1-microsoft-standard-WSL2",
				home: f.home,
				windowsRoot: f.windowsRoot,
				execPath: f.execPath,
				pathEnv: f.emptyDir,
				systemModuleRoots: [f.systemModuleRoot],
				fixedChromePaths: [],
			}),
		(error) => {
			assert.match(error.message, /Windows chrome-devtools-mcp entry not found/);
			assert.ok(error.message.includes(searchedEntry));
			assert.match(error.message, /npm i -g chrome-devtools-mcp@1\.16\.0/);
			assert.match(error.message, /PI_CHROME_TARGET=linux/);
			return true;
		},
	);
});

test("resolveLaunch names a missing Windows node with searched paths and action", (t) => {
	const f = resolveFixture(t);
	const emptyWin = join(f.root, "empty-win");
	const emptyHome = join(f.root, "empty-home");
	mkdirSync(emptyWin, { recursive: true });
	mkdirSync(emptyHome, { recursive: true });

	assert.throws(
		() =>
			resolveLaunch({
				env: { PI_CHROME_TARGET: "windows" },
				procVersion: "Linux version 6.18.58.1-microsoft-standard-WSL2",
				home: emptyHome,
				windowsRoot: emptyWin,
				execPath: f.execPath,
				pathEnv: f.emptyDir,
				systemModuleRoots: [f.systemModuleRoot],
				fixedChromePaths: [],
			}),
		(error) => {
			assert.match(error.message, /Windows node not found/);
			assert.ok(error.message.includes(join(emptyWin, "Program Files/nodejs/node.exe")));
			assert.ok(error.message.includes(join(emptyWin, "Program Files (x86)/nodejs/node.exe")));
			assert.ok(error.message.includes(join(emptyHome, ".local/bin/node-win")));
			assert.match(error.message, /install Node\.js for Windows/);
			assert.match(error.message, /PI_CHROME_TARGET=linux/);
			return true;
		},
	);
});

test("resolveLaunch names missing Windows Chrome with searched paths and action", (t) => {
	const f = resolveFixture(t);
	fixtureExecutable(join(f.windowsRoot, "Program Files/nodejs/node.exe"));
	fixtureFile(windowsEntryPath(f.windowsRoot, "alice"));

	assert.throws(
		() =>
			resolveLaunch({
				env: { PI_CHROME_TARGET: "windows" },
				procVersion: "Linux version 6.18.58.1-microsoft-standard-WSL2",
				home: f.home,
				windowsRoot: f.windowsRoot,
				execPath: f.execPath,
				pathEnv: f.emptyDir,
				systemModuleRoots: [f.systemModuleRoot],
				fixedChromePaths: [],
			}),
		(error) => {
			assert.match(error.message, /Windows Chrome not found/);
			assert.ok(
				error.message.includes(
					join(f.windowsRoot, "Program Files/Google/Chrome/Application/chrome.exe"),
				),
			);
			assert.ok(
				error.message.includes(
					join(f.windowsRoot, "Program Files (x86)/Google/Chrome/Application/chrome.exe"),
				),
			);
			assert.ok(error.message.includes(windowsChromePath(f.windowsRoot, "alice")));
			assert.match(error.message, /install Google Chrome for Windows/);
			assert.match(error.message, /PI_CHROME_TARGET=linux/);
			return true;
		},
	);
});

test("the launcher is executable with a shebang and validates the target directly", () => {
	const source = readFileSync(launcher, "utf8");
	assert.ok(source.startsWith("#!/usr/bin/env node\n"), "launcher needs a node shebang");
	assert.notEqual(statSync(launcher).mode & 0o111, 0, "launcher needs an execute bit");

	const result = spawnSync(launcher, [], {
		env: { ...process.env, PI_CHROME_TARGET: "bogus" },
		encoding: "utf8",
	});
	assert.notEqual(result.status, 0, "an invalid target must exit non-zero");
	assert.match(result.stderr, /auto, windows, linux/);
	assert.equal((result.stderr.match(/chrome-devtools-mcp:/g) ?? []).length, 1);
	assert.doesNotMatch(result.stderr, /chrome-devtools-mcp: chrome-devtools-mcp:/);
});

test("the launcher imports cleanly when process.argv[1] is not a file", () => {
	const result = spawnSync(process.execPath, ["--input-type=module", "-"], {
		input: `import ${JSON.stringify(pathToFileURL(launcher).href)};\n`,
		encoding: "utf8",
	});
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
});
