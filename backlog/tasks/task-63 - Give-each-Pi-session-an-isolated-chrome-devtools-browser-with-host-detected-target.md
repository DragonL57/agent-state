---
id: TASK-63
title: >-
  Give each Pi session an isolated chrome-devtools browser with host-detected
  target
status: Done
assignee:
  - '@orchestrator'
created_date: '2026-12-23T12:26:15Z'
updated_date: '2026-12-23T15:10:09Z'
labels:
  - rig
  - mcp
dependencies: []
priority: high
ordinal: 60000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Two Pi sessions that use the chrome-devtools MCP collide on one fixed Chrome profile: the second launch fails with "The browser is already running". The host-local mcp.json also hard-codes Windows node and Chrome paths, so a Pi session under WSL opens only Windows Chrome and a native Linux session cannot use its own Chrome. Give each Pi session its own isolated chrome-devtools browser and let one launcher pick the Windows or native Linux Chrome target from the host.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A launcher at pi/skills/browser-sessions/assets/chrome-devtools-mcp.mjs starts chrome-devtools-mcp with one isolated Chrome per session (--isolated, no shared userDataDir), choosing Windows node and Chrome under WSL and native Linux node and Chrome otherwise, with PI_CHROME_TARGET=windows|linux overriding auto detection and a named error when a required tool is missing.
- [x] #2 Tests in tests/chrome-devtools-mcp.test.mjs cover target selection, Windows path conversion, isolation args, tool discovery, and missing-tool errors; npm run check passes.
- [x] #3 The browser-sessions skill and uiux-reviewer describe one isolated browser per session, target routing, PI_CHROME_TARGET override, and no instance claim; tests/rig-token-surface.test.mjs pins the new text; decision-11 records the choice and CHANGELOG.md carries the TASK-63 entry.
- [x] #4 Two concurrent MCP servers launched through the wrapper on this host each open their own Windows Chrome and answer a browser tool call without the already-running error.
- [x] #5 One local commit starts with TASK-63; host-local ~/.pi/agent/mcp.json points chrome-devtools at the launcher with no args, and host-local ~/.pi/agent/mcp-adapter.json sets lifecycle lazy-keep-alive.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
## Intent

Two Pi sessions that use the `chrome-devtools` MCP currently collide on one fixed Windows Chrome profile because `~/.pi/agent/mcp.json` passes `--userDataDir=C:\Users\vmthe\AppData\Local\chrome-devtools-mcp\profile`. The second server fails with `The browser is already running ... Use --isolated to run multiple browser instances.` The same host-local config hard-codes Windows node and Chrome paths, so a Pi session on WSL can only launch Windows Chrome, while a Pi session on a native Linux host needs its own Linux Chrome. This change gives every Pi session its own isolated `chrome-devtools` browser and routes the browser to Windows Chrome under WSL and to native Linux Chrome otherwise.

## Launcher shape

- One executable Node ESM launcher at `pi/skills/browser-sessions/assets/chrome-devtools-mcp.mjs`, rendered to `~/.pi/agent/skills/browser-sessions/assets/chrome-devtools-mcp.mjs`. `state.py` copies a skill file's source mode; the source carries `#!/usr/bin/env node` on line 1 and mode `0755` (set with `chmod +x` in Unit A), so the rendered file is directly executable.
- The launcher is an MCP stdio pass-through. It writes no stdout; JSON-RPC stays on inherited stdin/stdout. Diagnostics go to stderr. It spawns the chosen `chrome-devtools-mcp` entry with inherited stdio and forwards SIGTERM, SIGINT, and SIGHUP to the child. A spawn `error` event writes a named stderr line and exits 1. On child exit, a numeric status is passed to `process.exit`, a signal death maps to `128 + os.constants.signals[signal]` (or 1 for an unknown signal) rather than a null status, and nothing treats a killed child as a clean exit.
- Exported helpers take data parameters with production defaults so tests use temporary trees: `env`, `procVersion` (defaults to the `/proc/version` text read once at launch, empty only when the file is absent on a non-Linux platform; other read errors propagate), `home`, `windowsRoot`, `execPath`, `pathEnv`, `systemModuleRoots` (default `["/usr/local/lib/node_modules", "/usr/lib/node_modules"]`), and `fixedChromePaths` (default `["/opt/google/chrome/chrome", "/snap/bin/chromium"]`). Discovery reads the real filesystem with `node:fs`; no filesystem call is injected. The exports cover WSL detection, `PI_CHROME_TARGET` resolution, `/mnt/<drive>/...` to Windows path conversion, Windows and Linux discovery for node, the `chrome-devtools-mcp` entry, and Chrome, launch builders for discovered paths, and full launch resolution.
- Target selection: `PI_CHROME_TARGET` accepts `auto` (default), `windows`, or `linux`, trimmed and case-folded; any other value throws an error naming the three accepted values. `auto` selects `windows` when WSL is detected and `linux` otherwise. WSL detection is true when `WSL_DISTRO_NAME` is set or `/proc/version` contains `microsoft` case-insensitively (this host reports `Linux version 6.18.58.1-microsoft-standard-WSL2`).
- Server arguments are always `--headless=false`, `--isolated`, and `--executablePath=<chrome path>`. The launcher never passes `--userDataDir`, so each `chrome-devtools-mcp` server process (one per Pi session) gets its own temporary Chrome profile and cleans it up on close. This is the `--isolated` fix that the error itself names.
- Windows target discovery under `/mnt/c`: node in order at `Program Files/nodejs/node.exe`, `Program Files (x86)/nodejs/node.exe`, then `$HOME/.local/bin/node-win` (a symlink resolving inside `windowsRoot` is resolved to its target, and an executable wrapper script at that path is spawned as-is); Chrome in order at `Program Files/Google/Chrome/Application/chrome.exe`, `Program Files (x86)/Google/Chrome/Application/chrome.exe`, then the first profile in sorted `Users/*` order that holds `AppData/Local/Google/Chrome/Application/chrome.exe`; the `chrome-devtools-mcp` entry at the first profile in sorted `Users/*` order that holds `AppData/Roaming/npm/node_modules/chrome-devtools-mcp/out/Default/gen/src/bin/chrome-devtools-mcp.js`. Paths passed to the Windows node are converted from `/mnt/<drive>/...` to `<DRIVE>:\...`; a non-`/mnt` path throws a named conversion error.
- Linux target discovery: the entry from the node's own `lib/node_modules`, `$HOME/.local/lib/node_modules`, then `systemModuleRoots`, then the newest `$HOME/.npm/_npx/*/node_modules/chrome-devtools-mcp/out/Default/gen/src/bin/chrome-devtools-mcp.js` (mtime descending, path ascending for ties); Chrome from `google-chrome-stable`, `google-chrome`, `chromium`, `chromium-browser`, or `chrome` on PATH, then `fixedChromePaths`.
- Every missing tool throws one error naming the item, the searched locations, and the action: missing Linux package says run `npm i -g chrome-devtools-mcp@1.16.0`; missing Linux Chrome says install Google Chrome or Chromium (or set `PI_CHROME_TARGET=windows` on WSL); missing Windows node says install Node.js for Windows or create `$HOME/.local/bin/node-win` (or set `PI_CHROME_TARGET=linux`); missing Windows entry says run `npm i -g chrome-devtools-mcp@1.16.0` in Windows or set `PI_CHROME_TARGET=linux`; missing Windows Chrome says install Google Chrome for Windows or set `PI_CHROME_TARGET=linux`. No network install and no new dependency.

## Performance sketch

- workload: one `chrome-devtools` MCP server startup per Pi session on this WSL host (`~/.pi/agent/mcp.json` command, auto target, wrapper starts the Windows `chrome-devtools-mcp` entry); input is one host path tree: 2 node locations, one `Users/*` scan (6 entries here), 1 npx cache scan, and about 8 PATH directories, with no data payload.
- baseline: UNVERIFIED — no before/after startup timing was taken; the pre-change config launched Windows node directly, and no baseline wall time, CPU, peak memory, command, or environment number is recorded.
- budget: the launcher runs only on first browser use (`lifecycle: lazy-keep-alive`); TASK-63 sets no separate latency or memory target; the recorded scale limit is one discovery scan per server start.
- hot path: unmeasured; added work is one Node launcher process plus synchronous `/proc/version` read, `realpathSync`, `statSync`, `readdirSync`, and path checks before the existing server starts; its share is UNVERIFIED.
- order: structural shape first — one launcher with direct path checks, sorted `Users/*` listing, and no per-call work after launch; no tuning or cache because there is no measured cost.
- scale: targets one start per Pi session with a handful of profile, PATH, module-root, and npx entries; 10x entries grows the single linear scan linearly, bounded by the existing host directories and npx cache; no queues, pools, retries, or payloads exist.
- evidence: the functional runtime probe passed (two concurrent servers through the rendered launcher; initialize, `new_page`, `list_pages`; stop exit 143; no matching Chrome left); startup timing, warmup, run count, noise interval, and memory check are UNVERIFIED; no performance claim is made.

## Host config (host-local, not committed)

Unit A edits the host-local Pi config `~/.pi/agent/mcp.json` (never staged) to point the existing `chrome-devtools` server at the rendered launcher with no `args`, and creates host-local `~/.pi/agent/mcp-adapter.json` (never staged) to set the adapter-only `lifecycle: lazy-keep-alive`, because pi-mcp-adapter ignores adapter-only keys in Pi's `mcp.json`:

```json
"chrome-devtools": {
  "command": "~/.pi/agent/skills/browser-sessions/assets/chrome-devtools-mcp.mjs",
  "description": "Chrome DevTools in one isolated browser per session: Windows Chrome on WSL, native Linux Chrome otherwise."
}
```

```json
"mcpServers": {
  "chrome-devtools": {
    "lifecycle": "lazy-keep-alive"
  }
}
```

The `~` in `command` expands to the home directory in `pi-mcp-adapter`. `lazy-keep-alive` starts the server on the first browser call and stops the adapter's idle shutdown, so one isolated browser lasts the Pi session. Both files stay host-local, so the same entries must be applied on other hosts after sync.

## Interpretation and defaults

- Auto detection uses WSL as the signal for Windows Chrome and non-WSL Linux as the signal for native Linux Chrome. `PI_CHROME_TARGET` overrides it for one Pi session because the MCP child inherits the Pi process environment.
- Scope excludes Windows-native Pi, macOS, persistent profile reuse across Pi sessions or restarts, a login/profile option, headless selection, Chrome channel selection, and automatic package installation.
- The server name stays `chrome-devtools`; the proxy stays `mcp__chrome_devtools`. The old `chrome-devtools-2`, `chrome-devtools-3`, and `pi-1`..`pi-3` instance claim is removed because each session is automatically isolated.
- `browser-sessions` owns the agent procedure; `decision-11` records the routing and isolation choice; `CHANGELOG.md` records the change. `README.md` needs no new row because the skills row already names `browser-sessions`, and this repository has no `docs/knowledge.md`, so no knowledge file is added or updated.
- decision-11 is created with `backlog decision create` and records context (the profile collision and hard-coded Windows paths), decision (`--isolated` per server process plus host-detected target and `PI_CHROME_TARGET`), alternatives (fixed profile slots, persistent per-session profiles, shell wrapper per machine), and consequences.
- The open observation `observations/local/20261223T052223Z-browser-ui-reviews-need-an-isolated-chrome-profile-and-measu.md` stays open: TASK-63 removes the shared-profile collision in its What happened section, while its proposed measured-tooltip rule for `ui.md` is a separate UI change. Step 9 records that outcome and leaves the observation open rather than resolving it with this commit.
- No sensitive path in `pi/HARNESS.md` is touched; no dependency is added.

## Files

- `pi/skills/browser-sessions/assets/chrome-devtools-mcp.mjs` (new): target detection, discovery, path conversion, launch builders, stdio spawn wrapper.
- `tests/chrome-devtools-mcp.test.mjs` (new): node:test checks for target rules, path conversion, discovery order, isolation arguments, direct execution, and missing-tool errors.
- `pi/skills/browser-sessions/SKILL.md`: update frontmatter description and body: one isolated per-session browser, launcher path, target routing, `PI_CHROME_TARGET`.
- `pi/agents/uiux-reviewer.md`: replace the claim sentence with the per-session isolated browser rule and target routing.
- `tests/rig-token-surface.test.mjs`: replace old proxy `_2`/`_3` assertions with the new skill and uiux-reviewer phrases and absence checks.
- `backlog/decisions/decision-11 - One-isolated-chrome-devtools-browser-per-Pi-session-with-host-detected-target.md` (created through the Backlog CLI): the recorded choice.
- `CHANGELOG.md`: `TASK-63` entry under `[Unreleased]`.
- `backlog/tasks/task-63 - Give-each-Pi-session-an-isolated-chrome-devtools-browser-with-host-detected-target.md`: the task record, staged with the commit.

### Graph
```rig-graph
A | files=pi/skills/browser-sessions/assets/chrome-devtools-mcp.mjs,tests/chrome-devtools-mcp.test.mjs | waits=none | check=node --test tests/chrome-devtools-mcp.test.mjs | isolation=shared | turns=50
B | files=pi/skills/browser-sessions/SKILL.md,pi/agents/uiux-reviewer.md,tests/rig-token-surface.test.mjs,backlog/decisions/decision-11 - One-isolated-chrome-devtools-browser-per-Pi-session-with-host-detected-target.md,CHANGELOG.md | waits=none | check=node --test tests/rig-token-surface.test.mjs | isolation=shared | turns=50
```

Fan-out: A, B in one message.

## Unit A: launcher, tests, and host config (implementer)

1. `pi/skills/browser-sessions/assets/chrome-devtools-mcp.mjs`: write the file with `#!/usr/bin/env node` on line 1 and run `chmod +x` on it. Implement the exported helpers and `main()` guard described in Launcher shape with Node built-ins only (`node:child_process`, `node:fs`, `node:os`, `node:path`, `node:url`). Discovery reads the real filesystem; the only injectable values are the data parameters listed in Launcher shape. `linuxToWindowsPath` is exported and called directly by the Windows launch builder. The Windows launch command is the mounted Windows node executable path; its arguments are the converted Windows entry script and the server args. The Linux launch command is `process.execPath`; its arguments are the Linux entry script and the server args. Handle child `error` and signal-death exit status as Launcher shape states. Verify no `--userDataDir` appears anywhere in the built arguments and `--isolated` always does.
2. Host-local config: replace the `chrome-devtools` entry in `~/.pi/agent/mcp.json` with the command/description snippet (no `args`, no `lifecycle`), keep `llm-wiki` unchanged, and leave the file unstaged; create `~/.pi/agent/mcp-adapter.json` with the `mcpServers.chrome-devtools.lifecycle` override and leave it unstaged; read both back.
3. `tests/chrome-devtools-mcp.test.mjs`: cover with temporary fixture directories and `node:test`:
   - `auto` on WSL selects `windows`; `auto` on native Linux selects `linux`; explicit `PI_CHROME_TARGET=linux` on WSL and `windows` on non-WSL override it; an unknown value throws and names `auto, windows, linux`; WSL detection with `WSL_DISTRO_NAME` unset and procVersion `Linux version 6.18.58.1-microsoft-standard-WSL2` returns true; a non-Microsoft procVersion returns false.
   - Windows discovery resolves the fixture node, entry, and Chrome; `buildWindowsLaunch` converts `/mnt/c` paths and builds `[entry, "--headless=false", "--isolated", "--executablePath=<chrome>"]`; Linux launch resolves the fixture entry and Chrome, uses `execPath`, and builds the same isolated args. Assert neither launch has `userDataDir` anywhere.
   - Discovery order: Linux prefers a global package in the node prefix or `$HOME/.local/lib/node_modules` over `systemModuleRoots` and `_npx`, falls back to the newest `_npx` cache entry (mtime-controlled fixtures), and falls back to a fixture `fixedChromePaths` entry when no Chrome is on the fixture PATH; Windows picks node in `Program Files/nodejs/node.exe` → `Program Files (x86)/nodejs/node.exe` → `$HOME/.local/bin/node-win` order (one fixture case for each precedence pair), finds the profile package and Chrome, and with two matching `Users/*` profiles picks the sorted-first one. Missing Linux package, missing Linux Chrome, and missing Windows node/entry/Chrome each throw a named error with the searched path and the action to take; pass fixture `systemModuleRoots` and `fixedChromePaths` so host tools cannot satisfy or break the missing cases.
   - `/mnt/c/Program Files/nodejs/node.exe` converts to `C:\Program Files\nodejs\node.exe`, `/mnt/d/work/app.js` to `D:\work\app.js`, and a non-`/mnt` path throws.
   - The launcher has an executable mode bit and its first line is `#!/usr/bin/env node`; spawning the source file directly with `PI_CHROME_TARGET=bogus` exits non-zero and writes the accepted-values error to stderr.
4. Run `node --test tests/chrome-devtools-mcp.test.mjs` and report the command output.

## Unit B: skill, reviewer rule, decision, and changelog (implementer)

1. `pi/skills/browser-sessions/SKILL.md`: update the frontmatter `description` to describe one isolated per-session `chrome-devtools` browser and remove `Claims a free chrome-devtools MCP instance`. Rewrite the claim/instance section for the new behavior. Keep the namespace proxy example, the `tool: "evaluate_script"` example, the `mcp({ server: "chrome-devtools" })` cold-cache fallback, the rendered-UI rule against Playwright, the screenshot rule, and the other-tool profiles bullet (`Do not point Pi at the Command Code profiles ... or the Claude profiles ...`). Remove the `pi-1`..`pi-3` loop, the instance map, the `Claim an instance` heading, the `profile already has a live Chrome` bullet, and the `chrome-devtools-mcp server process as a busy profile` bullet. State the launcher path `~/.pi/agent/skills/browser-sessions/assets/chrome-devtools-mcp.mjs`, that the server opens one isolated Chrome per Pi session with `--isolated`, that WSL selects Windows Chrome while native Linux selects native Linux Chrome, that `PI_CHROME_TARGET=windows` or `linux` overrides one session, and that `--userDataDir` must not be added to the server args.
2. `pi/agents/uiux-reviewer.md`: in "Measure in a browser", replace the claim sentence with: each session gets its own isolated browser and no claim is needed; on WSL it opens Windows Chrome and on native Linux it opens native Linux Chrome; `PI_CHROME_TARGET=windows` or `linux` overrides the detected side; the skill's `SKILL.md` still describes the proxy call.
3. `tests/rig-token-surface.test.mjs`: update the browser-sessions test to assert the skill includes `mcp__chrome_devtools`, `tool: "evaluate_script"`, `mcp({ server: "chrome-devtools" })`, `cold cache`, `--isolated`, `PI_CHROME_TARGET`, `Windows Chrome`, `native Linux`, and `~/.pi/agent/skills/browser-sessions/assets/chrome-devtools-mcp.mjs`, and excludes `mcp__chrome_devtools_2`, `mcp__chrome_devtools_3`, `Claims a free`, `Claim an instance`, and `pi-1`. Also assert `pi/agents/uiux-reviewer.md` includes `isolated browser`, `Windows Chrome`, `native Linux Chrome`, and `PI_CHROME_TARGET`, and excludes `claim a free instance`.
4. Create decision-11 with `backlog decision create "One isolated chrome-devtools browser per Pi session with host-detected target" -s accepted --plain` and set its Context, Decision, Alternatives, and Consequences with `backlog decision edit decision-11` from the content in Interpretation and defaults; do not hand-edit the Backlog file.
5. `CHANGELOG.md`: add a `### TASK-63 Give each Pi session an isolated chrome-devtools browser with host-detected target` entry at the top of `[Unreleased]` covering the launcher, the host-local `mcp.json` entry, the updated skill and reviewer, decision-11, and the tests.

## Verification and done

- Unit checks: `node --test tests/chrome-devtools-mcp.test.mjs` and `node --test tests/rig-token-surface.test.mjs`.
- Global check: `npm run check` exits 0.
- Plan gate: `python3 -I tools/riglog.py check-plan TASK-63` exits 0.
- Render check: `python3 -I tools/state.py sync` and `python3 -I tools/state.py check` exit 0; `test -x ~/.pi/agent/skills/browser-sessions/assets/chrome-devtools-mcp.mjs` passes.
- Runtime probe on this host: spawn two `chrome-devtools` MCP servers through the rendered launcher at once, initialize both, and call a browser tool (`new_page` for `about:blank` then `list_pages`) in each; both calls succeed with separate browsers and no already-running error. Stop both servers and report their exit and cleanup.
- Host config read-back: `~/.pi/agent/mcp.json` has the launcher command and description with no `args` and no `lifecycle`, `~/.pi/agent/mcp-adapter.json` has `chrome-devtools.lifecycle: lazy-keep-alive`, and both stay unstaged; the local commit contains only tracked files, includes `backlog/tasks/task-61 ...md` and decision-11, and its subject starts with `TASK-63`.
- Observation: the open browser UI review observation stays open with the Step 9 note that TASK-63 closes its profile-collision cause but not its proposed `ui.md` geometry rule.

Done when: `npm run check && python3 -I tools/state.py check && python3 -I tools/riglog.py check-plan TASK-63 && test -x "$HOME/.pi/agent/skills/browser-sessions/assets/chrome-devtools-mcp.mjs" && node -e 'const fs=require("fs"); const m=JSON.parse(fs.readFileSync(process.env.HOME+"/.pi/agent/mcp.json","utf8")).mcpServers["chrome-devtools"]; const a=JSON.parse(fs.readFileSync(process.env.HOME+"/.pi/agent/mcp-adapter.json","utf8")).mcpServers["chrome-devtools"]; if (m.command!=="~/.pi/agent/skills/browser-sessions/assets/chrome-devtools-mcp.mjs" || m.args!==undefined || m.lifecycle!==undefined || a.lifecycle!=="lazy-keep-alive") process.exit(1)'`
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
## Plan review
- Round 1 (2026-12-23): spec-reviewer changes needed, 3 must-fix, 4 minor, turns 12/12, ~10 min; taste-reviewer changes needed provisional, 1 must-fix, 4 minor, turns 16/12, ~7 min. Findings fixed in the plan: host-local mcp.json edit step and read-back; explicit chmod +x and shebang with mode/direct-exec tests; uiux-reviewer routing text and both-file test pins; task file in commit; case-insensitive /proc/version fixture; sorted Windows profile tie-break; observation outcome; child spawn error and signal-death exit handling; missing-tool actions; no injected filesystem; shebang direct-execution check.
- Round 2 (2026-12-23): spec-reviewer changes needed, 2 must-fix, 3 minor, turns 9/12, ~8 min; taste-reviewer clean, 2 minor, turns 8/12, ~3 min. Findings fixed: procVersion data parameter; injectable systemModuleRoots and fixedChromePaths for host-independent fixtures; frontmatter description and launcher path in SKILL.md with absence pins; exact SKILL.md bullets to keep/remove; Windows node precedence and Linux fixed Chrome fallback tests; dropped toWindowsPath injection.
- Correction check (2026-12-23): spec-reviewer clean, turns 4/8, ~4 min; taste-reviewer clean, turns 5/8, ~2 min. Outcomes: all fixed; none waived or wrong.

## Review round 1 (2026-12-23)
- E1 batches: launcher 320 lines (spec-reviewer + taste-reviewer), tests 396 lines (taste-reviewer + test-reviewer), docs/decision/changelog/rig-token 89 lines (spec-reviewer + docs-reviewer + test-reviewer); 7 agents under the cap of 8.
- spec-reviewer launcher: changes needed; 1 must-fix (S8 performance sketch missing), 2 minor (module guard on non-file argv[1], duplicated diagnostic prefix), 1 user decision (node-win containment); turns 11/20, ~10.7 min, timed-out none. Outcomes: must-fix fixed (plan `## Performance sketch` added with workload, baseline UNVERIFIED, budget, hot path UNVERIFIED, order, scale, evidence UNVERIFIED and no performance claim); guard fixed; prefix fixed; user decision applied recommended default (a): a symlink resolving inside windowsRoot is resolved, an executable wrapper outside is spawned as-is.
- taste-reviewer launcher: clean; 4 minor (duplicate prefix, discovery/error duplication, nested ternary comparator, unreachable return); turns 6/20, ~3.8 min, timed-out none. Outcomes: all fixed.
- taste-reviewer tests: clean; 3 minor (split resolveLaunch test, rename Linux Chrome test, unused tempDir prefix); turns 7/20, ~4.0 min, timed-out none. Outcomes: all fixed.
- test-reviewer tests: changes needed; 4 must-fix (auto target through resolveLaunch, successful Windows launch composition, false missingEntryWindows protection, sorted profiles not discriminated), 4 minor (WSL casing/empty env, Linux Chrome names, main lifecycle seam, exact-order args); turns 8/20, ~10.2 min, timed-out none. Outcomes: 4 must-fix fixed (auto and Windows converter tests, fixture node so entry error is reached plus searched-path assertions on all five errors, sortWindowsProfiles plus profiles seam); WSL casing, Chrome names, and test split fixed; exact-order waived (plan specifies args order); main lifecycle seam waived (runtime probe exercises startup and stop exit 143; injected seam disproportionate).
- docs-reviewer docs: clean; 3 minor (CHANGELOG blank line, SKILL action-first wording, decision-11 missing-tool action wording); turns 4/20, ~2.2 min, timed-out none. Outcomes: all fixed.
- test-reviewer rig test: clean; 2 minor (pin no-claim and empty-args phrases, add stale claim phrases); turns 8/20, ~3.3 min, timed-out none. Outcomes: both fixed.
- spec-reviewer docs: clean; 0 findings; turns 10/20, ~4.5 min, timed-out none.

## Correction check (2026-12-23)
- spec-reviewer launcher: clean; 0 findings (performance sketch, guard, prefix, node-win default fixed); turns 2/8, ~1.0 min, timed-out none.
- test-reviewer tests: clean; 0 must-fix (all 4 must-fix closed); 1 new minor (profiles injection not discriminated on this filesystem); turns 2/8, ~2.1 min, timed-out none. Outcome: minor waived: `profiles` is a test-only seam, the production sorted-order behavior is guarded by sortWindowsProfiles copy-sort assertions, and no production path depends on passing profiles.

## Verification (2026-12-23)
- Done when command exit 0: `npm run check` exited 0 with 294 tests pass, 0 fail, `tsc --noEmit` clean, and `observations: 5 file(s), 0 problem(s)`; `python3 -I tools/state.py check` exit 0; `python3 -I tools/riglog.py check-plan TASK-63` exit 0; `test -x "$HOME/.pi/agent/skills/browser-sessions/assets/chrome-devtools-mcp.mjs"` passed (mode 755); host `~/.pi/agent/mcp.json` chrome-devtools has command `~/.pi/agent/skills/browser-sessions/assets/chrome-devtools-mcp.mjs`, lifecycle `lazy-keep-alive`, and no `args`.
- Targeted tests: `node --test tests/chrome-devtools-mcp.test.mjs tests/rig-token-surface.test.mjs` 24 pass, 0 fail (19 launcher tests + 5 token-surface tests).
- Render: `python3 -I tools/state.py sync` rendered 2 files; rendered launcher executable mode 755; `state.py check` exit 0.
- Runtime probe (post-fix): two concurrent MCP servers through the rendered launcher each initialized with 37 tools; each answered `new_page` for `about:blank`, `list_pages`, a second data page, and `list_pages`; each listed only its own `session-one` or `session-two` page, with no already-running error; both stopped with exit code 143; PowerShell filter for Chrome with `remote-debugging-pipe` or isolated Temp/chrome-devtools user-data-dir reported `MATCH_COUNT=0` after stop.
- Host config: `~/.pi/agent/mcp.json` keeps `llm-wiki` unchanged, has no `args` for `chrome-devtools`, and stays host-local (not in `git status`).
- Performance: the plan sketch's baseline, hot path, timing, interval, memory, and speedup are UNVERIFIED; no performance claim is made; the runtime probe covers functional startup and stop only.
- Observation: `observe.py brief` reported 3 open, oldest 1 day, review due: no; the browser UI review observation stays open by plan default.
- All 5 acceptance criteria were checked against the code, tests, read-backs, and runtime probe; task status is Done.

## Host config correction (2026-12-23)
- The user reported the reload warning `~/.pi/agent/mcp.json: Ignored settings ... "chrome-devtools": lifecycle`. pi-mcp-adapter translates Pi `mcp.json` and ignores adapter-only keys such as `lifecycle`.
- Host fix: removed `lifecycle` from host-local `~/.pi/agent/mcp.json` and created host-local `~/.pi/agent/mcp-adapter.json` with `mcpServers.chrome-devtools.lifecycle = lazy-keep-alive`; `pi-mcp-adapter doctor --json` reports `chrome-devtools` ok with 37 tools and `llm-wiki` ok with 18.
- Updated decision-11, CHANGELOG, AC #5, plan Host config, Unit A step 2, host read-back, and Done when to name both host-local files. Follow-up commit subject starts TASK-63.

## ID collision after pull (2026-12-23)
- origin/main already carried TASK-61 Background precompute for pi-compact-at and decision-10 Background precompute for pi-compact-at, both created earlier.
- On pull, backlog doctor repaired the duplicate task file to TASK-63 and this decision moved from decision-10 to decision-11. Rebased commits 322c7e9 and 597e210 retain their original TASK-61 subjects from before the collision.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
TASK-63 adds a Node ESM chrome-devtools launcher that gives each Pi session one isolated browser with host-detected Windows-on-WSL or native Linux target and PI_CHROME_TARGET override; updates the skill, uiux-reviewer, decision-11, changelog, tests, and host-local mcp.json/mcp-adapter.json; verified by 294 passing tests, state/plan checks, a two-concurrent-browser probe, and pi-mcp-adapter doctor.
<!-- SECTION:FINAL_SUMMARY:END -->
