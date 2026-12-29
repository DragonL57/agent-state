#!/usr/bin/env node
import { spawn } from "node:child_process";
import { readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { constants as osConstants, homedir } from "node:os";
import { delimiter, dirname, isAbsolute, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ENTRY_SUFFIX = "chrome-devtools-mcp/out/Default/gen/src/bin/chrome-devtools-mcp.js";
const WINDOWS_ROOT = "/mnt/c";
const SYSTEM_MODULE_ROOTS = ["/usr/local/lib/node_modules", "/usr/lib/node_modules"];
const FIXED_CHROME_PATHS = ["/opt/google/chrome/chrome", "/snap/bin/chromium"];
const LINUX_CHROME_NAMES = [
	"google-chrome-stable",
	"google-chrome",
	"chromium",
	"chromium-browser",
	"chrome",
];
const WINDOWS_ENTRY_PATH = `AppData/Roaming/npm/node_modules/${ENTRY_SUFFIX}`;
const WINDOWS_CHROME_PROFILE_PATH = "AppData/Local/Google/Chrome/Application/chrome.exe";

function isFile(path) {
	try {
		return statSync(path).isFile();
	} catch (error) {
		if (error.code === "ENOENT" || error.code === "ENOTDIR") return false;
		throw error;
	}
}

function readProcVersion() {
	try {
		return readFileSync("/proc/version", "utf8");
	} catch (error) {
		// Non-Linux hosts have no /proc, and absence there means "not WSL".
		if (error.code === "ENOENT" && process.platform !== "linux") return "";
		throw error;
	}
}

function windowsNodeLocations(home, windowsRoot) {
	return [
		join(windowsRoot, "Program Files/nodejs/node.exe"),
		join(windowsRoot, "Program Files (x86)/nodejs/node.exe"),
		join(home, ".local/bin/node-win"),
	];
}

export function sortWindowsProfiles(profileNames) {
	return [...profileNames].sort();
}

function listWindowsProfiles(windowsRoot, profiles) {
	if (profiles !== undefined) return sortWindowsProfiles(profiles);
	const usersDirectory = join(windowsRoot, "Users");
	let entries;
	try {
		entries = readdirSync(usersDirectory, { withFileTypes: true });
	} catch (error) {
		if (error.code === "ENOENT" || error.code === "ENOTDIR") return [];
		throw error;
	}
	return sortWindowsProfiles(
		entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name),
	);
}

function windowsProfileLocations(windowsRoot, suffix, profiles) {
	const names = listWindowsProfiles(windowsRoot, profiles);
	if (names.length === 0) return [join(windowsRoot, "Users/*", suffix)];
	return names.map((profile) => join(windowsRoot, "Users", profile, suffix));
}

function windowsEntryLocations({ windowsRoot, profiles }) {
	return windowsProfileLocations(windowsRoot, WINDOWS_ENTRY_PATH, profiles);
}

function windowsChromeLocations({ windowsRoot, profiles }) {
	return [
		join(windowsRoot, "Program Files/Google/Chrome/Application/chrome.exe"),
		join(windowsRoot, "Program Files (x86)/Google/Chrome/Application/chrome.exe"),
		...windowsProfileLocations(windowsRoot, WINDOWS_CHROME_PROFILE_PATH, profiles),
	];
}

function linuxEntryLocations({ home, execPath, systemModuleRoots }) {
	const nodePrefix = dirname(dirname(execPath));
	const moduleRoots = [
		join(nodePrefix, "lib/node_modules"),
		join(home, ".local/lib/node_modules"),
		...systemModuleRoots,
	];
	return {
		entries: moduleRoots.map((root) => join(root, ENTRY_SUFFIX)),
		npxDirectory: join(home, ".npm/_npx"),
		npxPattern: join(home, ".npm/_npx/*/node_modules", ENTRY_SUFFIX),
	};
}

function linuxChromeCandidates({ pathEnv, fixedChromePaths }) {
	const directories = pathEnv.split(delimiter).filter(Boolean);
	const fromPath = LINUX_CHROME_NAMES.flatMap((name) =>
		directories.map((directory) => join(directory, name)),
	);
	return [...fromPath, ...fixedChromePaths];
}

function windowsNodeError({ home, windowsRoot }) {
	const locations = windowsNodeLocations(home, windowsRoot);
	throw new Error(
		`Windows node not found; searched ${locations.join(", ")}; install Node.js for Windows or create $HOME/.local/bin/node-win (or set PI_CHROME_TARGET=linux)`,
	);
}

function windowsEntryError({ windowsRoot }) {
	const locations = windowsEntryLocations({ windowsRoot });
	throw new Error(
		`Windows chrome-devtools-mcp entry not found; searched ${locations.join(", ")}; run "npm i -g chrome-devtools-mcp@1.16.0" in Windows or set PI_CHROME_TARGET=linux`,
	);
}

function windowsChromeError({ windowsRoot }) {
	const locations = windowsChromeLocations({ windowsRoot });
	throw new Error(
		`Windows Chrome not found; searched ${locations.join(", ")}; install Google Chrome for Windows or set PI_CHROME_TARGET=linux`,
	);
}

function linuxEntryError(layout) {
	throw new Error(
		`Linux chrome-devtools-mcp entry not found; searched ${layout.entries.join(", ")}, ${layout.npxPattern}; run "npm i -g chrome-devtools-mcp@1.16.0" to install it`,
	);
}

function linuxChromeError({ pathEnv, fixedChromePaths }) {
	const locations = linuxChromeCandidates({ pathEnv, fixedChromePaths });
	throw new Error(
		`Linux Chrome not found; searched ${locations.join(", ") || "PATH (empty)"}; install Google Chrome or Chromium (or set PI_CHROME_TARGET=windows on WSL)`,
	);
}

function isInsideDirectory(root, target) {
	const inside = relative(root, target);
	return inside !== "" && !inside.startsWith("..") && !isAbsolute(inside);
}

function resolveHostedWindowsNode(candidate, { windowsRoot }) {
	const resolved = realpathSync(candidate);
	let resolvedRoot;
	try {
		resolvedRoot = realpathSync(windowsRoot);
	} catch (error) {
		if (error.code === "ENOENT" || error.code === "ENOTDIR") return candidate;
		throw error;
	}
	// node-win may be a symlink to the mounted node.exe or an executable wrapper script.
	return isInsideDirectory(resolvedRoot, resolved) ? resolved : candidate;
}

export function detectWsl({ env = process.env, procVersion = readProcVersion() } = {}) {
	if (env.WSL_DISTRO_NAME) return true;
	return /microsoft/i.test(procVersion);
}

export function resolveTarget({ env = process.env, wsl } = {}) {
	const requested = env.PI_CHROME_TARGET === undefined ? "auto" : env.PI_CHROME_TARGET.trim().toLowerCase();
	if (requested === "windows" || requested === "linux") return requested;
	if (requested === "auto") return wsl ? "windows" : "linux";
	throw new Error(
		`invalid PI_CHROME_TARGET ${JSON.stringify(env.PI_CHROME_TARGET)}; expected auto, windows, linux`,
	);
}

export function linuxToWindowsPath(linuxPath) {
	const match = /^\/mnt\/([a-zA-Z])(?:\/(.*))?$/.exec(linuxPath);
	if (!match) {
		throw new Error(
			`cannot convert ${linuxPath} to a Windows path; expected /mnt/<drive>/...`,
		);
	}
	const [, drive, rest = ""] = match;
	return `${drive.toUpperCase()}:\\${rest.replaceAll("/", "\\")}`;
}

export function buildServerArgs(chrome) {
	return ["--headless=false", "--isolated", `--executablePath=${chrome}`];
}

export function buildWindowsLaunch({ node, entry, chrome, toWindowsPath = linuxToWindowsPath }) {
	return {
		target: "windows",
		command: node,
		args: [toWindowsPath(entry), ...buildServerArgs(toWindowsPath(chrome))],
	};
}

export function buildLinuxLaunch({ execPath, entry, chrome }) {
	return {
		target: "linux",
		command: execPath,
		args: [entry, ...buildServerArgs(chrome)],
	};
}

export function findWindowsNode({ home = homedir(), windowsRoot = WINDOWS_ROOT } = {}) {
	return windowsNodeLocations(home, windowsRoot).find((candidate) => isFile(candidate));
}

export function findWindowsEntry({ windowsRoot = WINDOWS_ROOT, profiles } = {}) {
	return windowsEntryLocations({ windowsRoot, profiles }).find((candidate) => isFile(candidate));
}

export function findWindowsChrome({ windowsRoot = WINDOWS_ROOT, profiles } = {}) {
	return windowsChromeLocations({ windowsRoot, profiles }).find((candidate) => isFile(candidate));
}

function compareNpxEntries(a, b) {
	if (b.mtimeMs !== a.mtimeMs) return b.mtimeMs - a.mtimeMs;
	if (a.path < b.path) return -1;
	if (a.path > b.path) return 1;
	return 0;
}

export function findLinuxEntry({
	home = homedir(),
	execPath = process.execPath,
	systemModuleRoots = SYSTEM_MODULE_ROOTS,
} = {}) {
	const layout = linuxEntryLocations({ home, execPath, systemModuleRoots });
	for (const candidate of layout.entries) {
		if (isFile(candidate)) return candidate;
	}
	let npxEntries;
	try {
		npxEntries = readdirSync(layout.npxDirectory, { withFileTypes: true });
	} catch (error) {
		if (error.code === "ENOENT" || error.code === "ENOTDIR") return undefined;
		throw error;
	}
	const cached = npxEntries
		.map((entry) => join(layout.npxDirectory, entry.name, "node_modules", ENTRY_SUFFIX))
		.filter((candidate) => isFile(candidate))
		.map((path) => ({ path, mtimeMs: statSync(path).mtimeMs }))
		.sort(compareNpxEntries);
	return cached[0]?.path;
}

export function findLinuxChrome({
	env = process.env,
	pathEnv = env.PATH ?? env.Path ?? "",
	fixedChromePaths = FIXED_CHROME_PATHS,
} = {}) {
	return linuxChromeCandidates({ pathEnv, fixedChromePaths }).find((candidate) => isFile(candidate));
}

export function resolveLaunch({
	env = process.env,
	procVersion = readProcVersion(),
	home = homedir(),
	windowsRoot = WINDOWS_ROOT,
	execPath = process.execPath,
	pathEnv = env.PATH ?? env.Path ?? "",
	systemModuleRoots = SYSTEM_MODULE_ROOTS,
	fixedChromePaths = FIXED_CHROME_PATHS,
	toWindowsPath = linuxToWindowsPath,
} = {}) {
	const wsl = detectWsl({ env, procVersion });
	const target = resolveTarget({ env, wsl });
	if (target === "windows") {
		const nodeCandidate = findWindowsNode({ home, windowsRoot });
		if (!nodeCandidate) windowsNodeError({ home, windowsRoot });
		const node = resolveHostedWindowsNode(nodeCandidate, { windowsRoot });
		const entry = findWindowsEntry({ windowsRoot });
		if (!entry) windowsEntryError({ windowsRoot });
		const chrome = findWindowsChrome({ windowsRoot });
		if (!chrome) windowsChromeError({ windowsRoot });
		return buildWindowsLaunch({ node, entry, chrome, toWindowsPath });
	}
	const entry = findLinuxEntry({ home, execPath, systemModuleRoots });
	if (!entry) linuxEntryError(linuxEntryLocations({ home, execPath, systemModuleRoots }));
	const chrome = findLinuxChrome({ env, pathEnv, fixedChromePaths });
	if (!chrome) linuxChromeError({ pathEnv, fixedChromePaths });
	return buildLinuxLaunch({ execPath, entry, chrome });
}

function main() {
	let launch;
	try {
		launch = resolveLaunch({ env: process.env, procVersion: readProcVersion() });
	} catch (error) {
		process.stderr.write(`chrome-devtools-mcp: ${error.message}\n`);
		process.exit(1);
	}
	const child = spawn(launch.command, launch.args, { stdio: "inherit" });
	child.on("error", (error) => {
		process.stderr.write(
			`chrome-devtools-mcp: failed to start ${launch.command}: ${error.message}\n`,
		);
		process.exit(1);
	});
	for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"]) {
		process.on(signal, () => {
			child.kill(signal);
		});
	}
	child.on("exit", (code, signal) => {
		if (signal) {
			const signalNumber = osConstants.signals[signal];
			process.exit(signalNumber === undefined ? 1 : 128 + signalNumber);
		}
		process.exit(code === null ? 1 : code);
	});
}

function isDirectExecution() {
	const argument = process.argv[1];
	if (!argument) return false;
	let argumentPath;
	try {
		argumentPath = realpathSync(argument);
	} catch (error) {
		if (error.code === "ENOENT" || error.code === "ENOTDIR") return false;
		throw error;
	}
	return argumentPath === realpathSync(fileURLToPath(import.meta.url));
}

if (isDirectExecution()) main();
