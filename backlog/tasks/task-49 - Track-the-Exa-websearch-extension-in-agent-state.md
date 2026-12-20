---
id: TASK-49
title: Track the Exa websearch extension in agent-state
status: Done
assignee: []
created_date: '2026-12-20T16:34:00Z'
updated_date: '2026-12-20T17:25:00Z'
labels: []
dependencies: []
references:
  - https://github.com/DragonL57/agent-state/issues/1
priority: high
ordinal: 49000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
pi keeps the Exa web search extension as an untracked local file at `~/.pi/agent/extensions/websearch.ts`, so cleaning the pi home to the agent-state render or onboarding another machine loses the `websearch` tool. Track the extension in the clone so `sync` wires it into the pi home everywhere the clone is rendered. Host-local values (Exa key, default provider, default model, thinking level) stay in the home `settings.json` and are not tracked.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The Exa websearch extension is tracked under `extensions/websearch/` and registers the `websearch` tool plus the `/websearch on|off|status` command.
- [x] #2 `package.json` `files` and `pi.extensions` include the websearch extension, and `hosts/pi/settings.json` `extensions` lists its clone path so `sync` wires it into pi.
- [x] #3 The Exa key stays host-local, resolved from `EXA_API_KEY` or `exa.apiKey` in the pi home `settings.json`, never committed.
- [x] #4 Automated tests cover key resolution, Exa request and response formatting, and the `/websearch` toggle; `npm run check` exits 0.
- [x] #5 `README.md` documents the extension and `CHANGELOG.md` has an entry under `[Unreleased]` with the task id.
- [x] #6 After sync on a machine, the `websearch` tool loads from the clone path with no websearch file under `~/.pi/agent/extensions/`.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
## Plan

Working tree: `/home/thelong/Projects/agent-state`, branch `main`, clean at `5750cd9` apart from the TASK-50 agent-model edits.
Route: `product.md` (new user-visible extension in the install flow), `design.md` and `architecture.md` (new module interface), `testing.md` (shipping code and tests), `writing.md` and `docs.md` (README, CHANGELOG, docs/design.md). No loop: no grant names a longer run and no numeric metric exists.

### Product sketch

- User and job: the owner and any machine rendered from the clone need the `websearch` tool available in pi sessions to search the web with Exa.
- What they do now instead: the tool lives only at the untracked `~/.pi/agent/extensions/websearch.ts`, so cleaning the pi home to the agent-state render or onboarding another machine loses it and the model cannot search.
- Smallest end-to-end outcome: the extension is tracked under `extensions/websearch/`, `sync` points pi at its clone path, `/websearch on|off|status` controls it, and the Exa key stays in the host env or pi home settings.
- Non-goals: changing the Exa query options, formatting, timeout, or retry behavior; changing the renderer; adding a second key store.
- Success signal: after `sync`, a fresh pi extension load from the synced settings registers the `websearch` tool and `/websearch` command from the clone path, and `~/.pi/agent/extensions/` holds no websearch file.
- Failure path: no key shows the existing setup text naming `EXA_API_KEY` and `exa.apiKey`; an unreadable or malformed host settings file names the file and reason instead of pretending no key exists; an Exa HTTP failure or malformed success body returns a named error from the tool.

### Design and architecture sketch

Call sites (design.md):
- `index.ts`: `const key = readApiKey(join(getAgentDir(), "settings.json"), process.env);`
- `index.ts`: `const data = await exaSearch(params, apiKey, signal);` and `formatResults(data)`.
- `tests/websearch.test.mjs`: imports `EXA_ENDPOINT`, `TOOL_NAME`, `STATE_ENTRY`, `readApiKey`, `buildSearchBody`, `exaSearch`, `formatResults` from `core.ts`, and the default extension factory from `index.ts`.

Components and owners:
- `extensions/websearch/core.ts` owns Exa API key resolution, request body building (with `buildContents` for content-mode mapping), the HTTP call and its errors, response formatting (split into `formatResult`, `formatOutput`, `formatCost`), and shared constants/types. It imports only node builtins and types. Public surface: `EXA_ENDPOINT`, `SEARCH_TYPES`, `CATEGORIES`, `CONTENT_MODES`, `TOOL_NAME`, `STATE_ENTRY`, `readApiKey(settingsPath, env)`, `buildSearchBody(params)`, `exaSearch(params, apiKey, signal, fetchImpl)`, `formatResults(data)`, and the param/result types.
- `extensions/websearch/index.ts` owns the pi wiring: the `websearch` tool schema and execute, the `/websearch on|off|status` command, active-tool toggling, the footer status indicator, and session state replay. It imports `core.ts`; its public surface is the default extension factory.
- Tests own no state. They drive `core.ts` through temp settings files and an injected fake fetch, and drive `index.ts` through a fake pi harness modeled on `tests/compact-at.test.mjs`.

Dependency direction: `index.ts -> core.ts`; `core.ts` imports no pi runtime and does not import `index.ts`. Only pi and tests import `index.ts`.

Data flow: tool call -> `index.ts` execute -> `readApiKey(join(getAgentDir(), "settings.json"), process.env)` -> `exaSearch` POSTs `https://api.exa.ai/search` -> `formatResults` text returned to the model. Command flow: `/websearch on|off` changes the active tool list, appends a `websearch-state` custom entry, and updates the footer indicator; `session_start` and `session_tree` replay the last saved branch entry.

Stored facts: the Exa key belongs to the host (`EXA_API_KEY` or `~/.pi/agent/settings.json`) and is never tracked. The toggle choice belongs to the pi session branch (`websearch-state` entry). No new store, service, or dependency.

Rejected simpler options: keep one file with all pi wiring (key/request/response logic cannot be tested without the pi runtime); add an Exa SDK dependency (the existing `fetch` covers the one endpoint); copy the file into the pi home during sync (the issue requires the clone path and no home copy); keep the untracked file's project `.pi/settings.json` key fallback (contradicts the issue's host-local key rule); pass a list of settings paths (one home path is the rule, a loop is speculative).

Failure paths:
- `readApiKey(settingsPath, env)` returns `{ ok: true, apiKey?: string } | { ok: false, problem: string }`. A set env key wins and trims. A missing file (ENOENT), absent `exa`, absent `apiKey`, or blank key means no key (`ok: true`). A read error, invalid JSON, non-object root, non-object `exa`, or non-string `apiKey` returns `ok: false` with the path and reason. The tool returns the existing setup text for no key and an error naming the problem for `ok: false`.
- `exaSearch`: a non-OK response throws `Exa search failed (<status>): <parsed error or HTTP status>`; an OK response with an unparseable body throws `Exa search failed: invalid JSON response`; network and other errors are caught by the tool and returned as `Web search failed: <message>`; a well-formed response with no results returns the existing no-result text.

### Files

- `extensions/websearch/core.ts` new: key resolution, request body and contents helpers, fetch call and errors, response formatters, constants and types.
- `extensions/websearch/index.ts` new: tool schema, command, toggle, indicator, session state restore.
- `tests/websearch.test.mjs` new: invariants for key resolution, request and response formatting, errors, toggle and restore, and manifest/settings wiring.
- `package.json` edit: add `extensions/websearch/` to `files`, `./extensions/websearch/index.ts` to `pi.extensions`.
- `tsconfig.json` edit: include `extensions/websearch/**/*.ts`.
- `hosts/pi/settings.json` edit (sensitive path): add `{{AGENT_STATE}}/extensions/websearch/index.ts` to `extensions`.
- `README.md` edit: add a Web search section and update the layout and npm package sentences.
- `CHANGELOG.md` edit: add the TASK-49 entry under `[Unreleased]`.
- `docs/design.md` edit: add a short websearch paragraph naming the component, host-local key owner, and session toggle owner, and fix the "other pi extension" line.

### Slices

- `C` code and tests: `extensions/websearch/core.ts`, `extensions/websearch/index.ts`, `tests/websearch.test.mjs`, `package.json`, `tsconfig.json`, `hosts/pi/settings.json`. Steps: (1) orchestrator writes the failing test file and exported-signature stubs before handoff; (2) implementer replaces the stubs with the real core.ts, then index.ts; (3) edits package.json, tsconfig.json, hosts/pi/settings.json. Check: `node --test tests/websearch.test.mjs`, `npm test`, `npm run typecheck`.
- `D` docs: `README.md`, `CHANGELOG.md`, `docs/design.md`. Steps: one edit per file. Check: read-back of each changed section. Runs in parallel with `C`.

Slices: C, D in parallel. Before the wave, the orchestrator lands the failing test file and exported-signature stubs in the C files as workflow step 4's first edit, then C continues from it.

### Steps and checks

1. Write `tests/websearch.test.mjs` invariants and the exported-signature stubs in `extensions/websearch/core.ts` and `index.ts`; run `node --test tests/websearch.test.mjs` and confirm failures come from behavior, not imports.
2. Implement code slice C in `extensions/websearch/` and the wiring files; run `node --test tests/websearch.test.mjs`, `npm test`, and `npm run typecheck`.
3. Write docs slice D; read each section back.
4. Run `npm run check` and `git diff --check`; read the diff; run the one review round.
5. Stop for the user's own read of the `hosts/pi/settings.json` change before sync or commit (HARNESS.md sensitive path). After the go-ahead: run `python3 -I tools/state.py sync`, remove `~/.pi/agent/extensions/websearch.ts`, run `python3 -I tools/state.py check`, run a fresh-node `DefaultResourceLoader` check with `SettingsManager.create(cwd, ~/.pi/agent)` over the synced home settings asserting errors empty, exactly one extension whose resolved path is the clone's `extensions/websearch/index.ts` with the `websearch` tool and `/websearch` command, and no websearch file under `~/.pi/agent/extensions/`, finalize and close TASK-49, then commit TASK-49 and report issue #1 for closing.

### Invariants (tests)

- Key: `EXA_API_KEY` wins and trims; whitespace-only env falls through; `exa.apiKey` in the given settings file is used when env is empty; a missing file, absent `exa`, absent `apiKey`, and blank key return `ok: true` with no key; a read error, invalid JSON, non-object root, non-object `exa`, and non-string `apiKey` return `ok: false` naming the path and reason.
- Key wiring: with `PI_CODING_AGENT_DIR` at a temp home holding `exa.apiKey`, the registered tool executes with that key; with env unset and a project `.pi/settings.json` holding a key in the cwd, the tool returns the missing-key setup text (project settings are not consulted).
- Request: default body is `{query, type:"auto", numResults:10, contents:{highlights:true}}`; only set optional fields are included; `text` carries `maxCharacters` when set; `summary` sets summary; `none` omits `contents`; `maxAgeHours` rides on a present contents object; POST URL, JSON content type, and bearer header are exact.
- Errors: a non-OK response with a JSON `error` throws `Exa search failed (<status>): <error>`; a non-OK response with an unparseable body throws `Exa search failed (<status>): HTTP <status>`; an OK response with an unparseable body throws `Exa search failed: invalid JSON response`; an OK response with a non-object JSON body throws `Exa search failed: unexpected response shape`; an OK response with a non-empty string `error` throws `Exa search failed: <error>`.
- Response: numbered results with title, URL, published, author, highlights, summary, and text truncated at 6000 chars; results with `output.content` append the synthesized output section; results with `costDollars.total` append the cost line; empty results with no `output.content` return `No results found.`; empty results with `output.content` return `No page results, but synthesized output:\n\n<content>`.
- Toggle: the extension registers `websearch` and `/websearch`; `status` reports on/off; `off` removes the tool from active tools, shows the `websearch off` status, and appends `websearch-state` `{enabled:false}`; `on` restores the tool and clears the indicator; `on` when already active does not duplicate the tool; `session_start` and `session_tree` restore the last branch choice without appending; restore with no saved entry leaves the active state and shows the indicator without appending; a branch with several `websearch-state` entries picks the last valid one and ignores entries with another `customType`, another entry type, or a non-boolean `enabled`; invalid arguments warn with usage.
- Wiring: `package.json` `files` and `pi.extensions`, `hosts/pi/settings.json` `extensions`, and `tsconfig.json` include the extension.

### Defaults and decisions

- Key sources are exactly `EXA_API_KEY`, then `<pi home>/settings.json` `exa.apiKey`; drop the untracked file's project `.pi/settings.json` fallback.
- Keep the local extension's tool schema, query options, formatted result text, indicator, command copy, and session replay behavior unchanged.
- Review after: baseline `spec-reviewer` and `taste-reviewer` (architecture sketch), plus `test-reviewer` (behavior and tests), and `docs-reviewer` (docs/design.md and README product truth changed). No `uiux-reviewer`: the command and indicator are copied unchanged and no new surface is added.

### Out of scope

- Exa query options or formatted result changes; timeouts or retries beyond pi's AbortSignal; renderer and manager changes; push, remote operations, or closing the GitHub issue without the user's word.

### Exit condition

Done when: `npm run check` exits 0 and the wiring tests pass; after the user's read and go-ahead, `python3 -I tools/state.py sync` and `check` pass, a fresh-node `DefaultResourceLoader` check with `SettingsManager.create(cwd, ~/.pi/agent)` shows errors empty and the `websearch` tool and `/websearch` command loading from the clone path with no websearch file under `~/.pi/agent/extensions/`, and TASK-49 is closed and committed.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Plan review round 1 (plan only, budget 12 turns each): spec-reviewer 12/12 turns (~5.5 min), taste-reviewer 11/12 turns (~3.6 min), no timed-out commands. Fixed in plan: AC-6 verification command and close-before-commit order; product sketch and product.md route; empty-results synthesized-output invariant; key wiring test through the tool execute path; priority high; slice structure and design.md route; docs/design.md update in docs slice; toggle edge cases. Taste must-fix accepted: separate no-key from unreadable/malformed settings result, surface as error; malformed HTTP 200 body throws invalid JSON instead of No results returned. Taste minors accepted: split buildSearchBody/buildContents and formatResults/formatResult/formatOutput/formatCost; single settingsPath. Rejected: none.

Review round 2 (working diff vs 5750cd9, TASK-49 paths, budget 20 turns each): spec-reviewer 12/20 turns (~4.6 min), taste-reviewer 10/20 turns (~3.6 min), test-reviewer 9/20 turns (~4.5 min), docs-reviewer 9/20 turns (~2.1 min); no timed-out commands. Outcomes: spec must-fix fixed (plan step 5 and exit condition now check AC-6 with DefaultResourceLoader + SettingsManager.create(cwd, ~/.pi/agent) over the synced home settings); test must-fix fixed (literal endpoint URL and literal websearch-state assertions/fixtures, status after off, tool 500 failure path, restore decoy entries, 6000-char boundary, abort signal behavior, malformed 200 responses); taste minors: formatResult complexity reduced with stringField/highlightLines, malformed 200 shapes rejected with named errors, shared-helper extraction rejected as unnecessary coupling for local 2-5 line helpers; docs minor fixed (README now says malformed response body). No user decisions.
Correction check (delta only, budget 8 turns): spec-reviewer 6/8 turns (68.0s), test-reviewer 5/8 turns (101.9s); no timed-out commands; both verdicts clean. Spec confirmed AC-6 must-fix settled and AC-1..5 unbroken. Test confirmed all four round-2 must-fixes settled; its minor (signal identity assertion brittle under a behavior-preserving wrapper) was fixed after the check by replacing the identity assertion with an abort-propagation behavior test; the duplicate EXA_ENDPOINT literal assert was kept as harmless. Final local checks after that fix: node --test tests/websearch.test.mjs exit 0 (12 pass), npm run check exit 0 (193 pass, typecheck clean, observations 0 problems), git diff --check exit 0.

AC-6 post-sync check: python3 -I tools/state.py sync rendered 19 files and added /home/thelong/Projects/agent-state/extensions/websearch/index.ts to ~/.pi/agent/settings.json; removed ~/.pi/agent/extensions/websearch.ts; python3 -I tools/state.py check exit 0; fresh-node DefaultResourceLoader with SettingsManager.create(cwd, ~/.pi/agent) returned errors [], exactly one websearch extension at /home/thelong/Projects/agent-state/extensions/websearch/index.ts with tools [websearch] and commands [websearch], and no websearch file under ~/.pi/agent/extensions/.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Tracked the Exa websearch extension under extensions/websearch/ with host-local key resolution, /websearch on|off|status, session replay, tests, package/settings wiring, and docs. Verified with npm run check (193 tests pass, tsc clean, observations 0 problems), node --test tests/websearch.test.mjs (12 pass), git diff --check, python3 -I tools/state.py sync (19 files rendered), python3 -I tools/state.py check exit 0, and a fresh-node DefaultResourceLoader load over the synced pi settings (errors [], websearch tool and /websearch command from /home/thelong/Projects/agent-state/extensions/websearch/index.ts, no websearch file under ~/.pi/agent/extensions/). Follow-up: push and closing GitHub issue #1 remain pending the user's word; TASK-50 subagent model fix is separate and uncommitted.
<!-- SECTION:FINAL_SUMMARY:END -->
