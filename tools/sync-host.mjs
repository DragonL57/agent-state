#!/usr/bin/env node
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { homedir } from "node:os";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const home = homedir();
const hostRoot = join(home, ".pi", "agent");
const manifestPath = join(repo, "host-manifest.json");

function usage() {
  return "Usage: node tools/sync-host.mjs --check | --apply --backup <dir>";
}

function assertSafeRelative(rel) {
  if (!rel || rel.startsWith("/") || rel.includes("\\")) throw new Error(`Unsafe path: ${rel}`);
  const parts = rel.split("/");
  if (parts.some((p) => p === "" || p === "." || p === "..")) throw new Error(`Unsafe path: ${rel}`);
}

function safeJoin(base, rel) {
  assertSafeRelative(rel);
  let cur = base;
  for (const part of rel.split("/")) {
    cur = join(cur, part);
    if (existsSync(cur) && lstatSync(cur).isSymbolicLink()) throw new Error(`Refuse symlink: ${cur}`);
  }
  return cur;
}

function parseArgs(argv) {
  const opts = { mode: null, backup: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--check" || a === "--apply") {
      if (opts.mode) throw new Error("Choose one mode");
      opts.mode = a.slice(2);
    } else if (a === "--backup") {
      opts.backup = argv[++i];
      if (!opts.backup) throw new Error("--backup needs a directory");
    } else if (a === "--help" || a === "-h") {
      console.log(usage());
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${a}\n${usage()}`);
    }
  }
  if (!opts.mode) throw new Error(usage());
  return opts;
}

function loadManifest() {
  const m = JSON.parse(readFileSync(manifestPath, "utf8"));
  if (m.version !== 1 || !Array.isArray(m.managed)) throw new Error("Invalid manifest");
  const seen = new Set();
  for (const e of m.managed) {
    if (!e.source || !e.target || seen.has(e.target)) throw new Error(`Invalid or duplicate manifest entry: ${e.target}`);
    assertSafeRelative(e.source);
    assertSafeRelative(e.target);
    const allowed = e.target.startsWith(".pi/agent/skills/") || e.target.startsWith(".pi/agent/agents/");
    if (!allowed) throw new Error(`Target outside managed roots: ${e.target}`);
    seen.add(e.target);
  }
  return m.managed;
}

function listHostFiles() {
  const out = new Set();
  for (const dir of ["skills", "agents"]) {
    const base = safeJoin(hostRoot, dir);
    if (!existsSync(base)) continue;
    function walk(cur) {
      for (const name of readdirSync(cur)) {
        const p = join(cur, name);
        const st = lstatSync(p);
        if (st.isSymbolicLink()) throw new Error(`Refuse symlink: ${p}`);
        if (st.isDirectory()) walk(p);
        else out.add(relative(home, p).split(sep).join("/"));
      }
    }
    walk(base);
  }
  return out;
}

function sameBytes(a, b) {
  if (!existsSync(a) || !existsSync(b)) return false;
  return readFileSync(a).equals(readFileSync(b));
}

function assertNoSymlinkAncestors(p) {
  let cur = resolve(p);
  while (true) {
    if (existsSync(cur) && lstatSync(cur).isSymbolicLink()) throw new Error(`Refuse symlink in backup path: ${cur}`);
    const parent = dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
}
function main() {
  const opts = parseArgs(process.argv.slice(2));
  const entries = loadManifest();
  const hostFiles = listHostFiles();
  const managedTargets = new Set(entries.map((e) => e.target));

  const missing = [];
  const stale = [];
  for (const e of entries) {
    const src = safeJoin(repo, e.source);
    const dst = safeJoin(home, e.target);
    if (!existsSync(src)) throw new Error(`Missing canonical source: ${e.source}`);
    if (!existsSync(dst)) missing.push(e.target);
    else if (!sameBytes(src, dst)) stale.push(e.target);
  }
  const unknown = [...hostFiles].filter((f) => !managedTargets.has(f)).sort();

  if (opts.mode === "check") {
    console.log(`check: ${entries.length} managed, ${entries.length - missing.length - stale.length} match, ${missing.length} missing, ${stale.length} stale, ${unknown.length} unknown (left untouched)`);
    for (const f of missing.slice(0, 20)) console.log(`  missing: ${f}`);
    for (const f of stale.slice(0, 20)) console.log(`  stale: ${f}`);
    if (unknown.length) console.log(`  unknown: ${unknown.slice(0, 20).join(", ")}`);
    return missing.length || stale.length || unknown.length ? 1 : 0;
  }

  if (!opts.backup) throw new Error("--apply requires --backup <dir>");
  const backup = resolve(opts.backup);
  const hostReal = realpathSync(hostRoot);
  assertNoSymlinkAncestors(backup);
  mkdirSync(backup, { recursive: true });
  if (lstatSync(backup).isSymbolicLink()) throw new Error("Backup must not be a symlink");
  const backupReal = realpathSync(backup);
  if (backupReal === hostReal || backupReal.startsWith(hostReal + sep)) throw new Error("Backup must be outside ~/.pi/agent");
  if (readdirSync(backupReal).length > 0) throw new Error("Backup directory must be empty");

  let copied = 0;
  let backedUp = 0;
  for (const e of entries) {
    const src = safeJoin(repo, e.source);
    const dst = safeJoin(home, e.target);
    if (sameBytes(src, dst)) continue;
    if (existsSync(dst)) {
      const b = safeJoin(backup, e.target);
      mkdirSync(dirname(b), { recursive: true });
      copyFileSync(dst, b);
      backedUp++;
    }
    mkdirSync(dirname(dst), { recursive: true });
    copyFileSync(src, dst);
    copied++;
  }
  console.log(`apply: ${copied} copied, ${backedUp} backed up to ${backup}, ${unknown.length} unknown left untouched`);
  return 0;
}

try {
  process.exitCode = main();
} catch (err) {
  console.error(`sync-host: ${err.message}`);
  process.exitCode = 1;
}
