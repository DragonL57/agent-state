---
id: TASK-62
title: Track the mcp-adapter override in the pi source tree
status: Done
assignee:
  - '@orchestrator'
created_date: '2026-12-23T14:51:54Z'
updated_date: '2026-12-23T16:02:10Z'
labels: []
dependencies: []
priority: high
ordinal: 61000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The chrome-devtools lifecycle override lives only in host-local ~/.pi/agent/mcp-adapter.json, so a fresh clone or another host does not get lazy-keep-alive from sync. The lifecycle setting is adapter-only and portable, so keep its tracked subset under pi/ and render it with a field-preserving merge like settings.json and subagents.json. Pi host server entries stay in the host-local ~/.pi/agent/mcp.json.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 pi/mcp-adapter.json sets mcpServers.chrome-devtools.lifecycle to lazy-keep-alive, and state.py sync merges it into ~/.pi/agent/mcp-adapter.json while preserving host top-level keys, other mcpServers entries, and other fields of the chrome-devtools entry.
- [x] #2 state.py check reports drift for a changed or missing tracked adapter field, sync repairs it, a missing tracked source leaves the home file untouched, malformed or mis-shaped JSON exits 1 with one error line and writes no home file, and a home file symlink is replaced by sync.
- [x] #3 tests/state.test.mjs and tests/measure-surface.test.mjs cover adapter merge preservation, drift repair, missing source, malformed and mis-shaped refusal, symlink repair, and the tracked adapter source.
- [x] #4 docs/rendering.md, docs/design.md, docs/security.md, README.md, pi/skills/agent-state/SKILL.md, decision-11, and CHANGELOG.md describe the tracked adapter subset and the host-local mcp.json server list.
- [x] #5 One local commit starts with TASK-62; host ~/.pi/agent/mcp-adapter.json matches the tracked merge and ~/.pi/agent/mcp.json stays unstaged; the user has read the sensitive tools/state.py diff before sync and commit.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
## Intent

The chrome-devtools lifecycle override is portable (the server name and `lazy-keep-alive` setting do not depend on one machine), while `~/.pi/agent/mcp-adapter.json` is currently host-local and absent from a fresh clone. TASK-63 added the override in the host file and TASK-63's follow-up documented the split between Pi's host-local `mcp.json` and the adapter file. This change moves the adapter subset into the tracked source tree `pi/mcp-adapter.json` and renders it into `~/.pi/agent/mcp-adapter.json` through `tools/state.py`. The host-local `~/.pi/agent/mcp.json` stays untracked because its server commands and URLs are host-specific and it holds `llm-wiki`.

## Architecture sketch

- **Components and owners.** `pi/mcp-adapter.json` is the tracked subset owned by the repository. `tools/state.py` owns reading, validating, merging, drift detection, and writing `~/.pi/agent/mcp-adapter.json`. `pi-mcp-adapter` owns the meaning of the file, and the host owns the untracked home copy. `~/.pi/agent/mcp.json` remains a host-local file with the `chrome-devtools` and `llm-wiki` entries.
- **Public surface.** The existing `sync`, `check`, and `status` verbs gain one optional tracked JSON merge source. No command, flag, or file path changes for callers. `tools/state.py` gets `MCP_ADAPTER = "mcp-adapter.json"` beside `SETTINGS` and `SUBAGENTS`.
- **Data flow.** `_read_json_object` reads the tracked file, rewrites `{{AGENT_STATE}}`, and parses it. `_validate_mcp_adapter` checks when present that `mcpServers` is an object and every server entry is an object, following `_validate_subagents`'s present-key rule. `_merge_action` keeps host top-level keys, replaces other tracked top-level keys, and delegates `mcpServers` to a module-level `_merge_mcp_servers(target, source, current_servers, tracked_servers)` beside `_merge_additive`. That helper builds a new server-entry dict for each merged server (copying the fields it does not change) and never mutates `current`, so `_merge_stale` still detects a changed home field. A tracked field replaces the same field on the same server, while other servers and other fields on that server stay as the host wrote them. If `_merge_action` still carries more than ten decision points, it moves its top-level subset loop to a small helper too. `_apply_merge` writes only when the merged object differs, `drift` uses the same probe, and a symlink at the home file is drift and sync unlinks it without touching its target. A missing tracked source skips the merge; malformed or mis-shaped JSON on either side raises one `StateError` line before any home write.
- **Dependency direction.** Only `tools/state.py` reads the tracked source and the home file; the render plan validates both before any write. Pi reads the rendered home file through pi-mcp-adapter. Nothing reaches across the rendered or clone boundary.
- **Rejected simpler option.** Copying the entire tracked file to the home would erase host-only servers, host top-level adapter keys, and host fields on `chrome-devtools`. A tracked template with no renderer would still need manual merging and drift would not detect a missing lifecycle. Redirecting project `.pi/mcp-adapter.json` is project-local and does not set the user-global server override.

## Merge rule

`pi/mcp-adapter.json` is the tracked subset:

```json
{
  "mcpServers": {
    "chrome-devtools": {
      "lifecycle": "lazy-keep-alive"
    }
  }
}
```

- A missing tracked source is skipped and leaves the home file untouched; it is not drift.
- A missing home file starts from `{}`; a missing home `mcpServers` starts from `{}` inside the new object.
- Top-level keys other than `mcpServers` replace the home key when the tracked subset names them, matching `settings.json`.
- Under `mcpServers`, server names merge: a tracked server entry updates an existing same-name entry field by field and adds a new entry when absent; servers the tracked source omits stay untouched. Fields the tracked source omits on a merged server stay untouched. Each merged server entry is a new dict copied from the home entry, not a mutation of `current`.
- Malformed JSON, non-object files, non-object `mcpServers` when present, and non-object server entries when present are refused with one error line naming the file and the field or server, and no home file is written. The tracked subset and home file are both shape-checked before any write; a present home file without `mcpServers` is valid and starts `mcpServers` from `{}`.
- A symlink at the home file is drift; `sync` unlinks the link and writes a regular merged file without touching its target. Source symlinks remain refused by `_check_source_path`.
- `{{AGENT_STATE}}` in the tracked source resolves to the clone root before parsing, like the other JSON sources.

## Interpretation and defaults

- Track the adapter subset only. `~/.pi/agent/mcp.json` stays host-local and manual; its commands, `llm-wiki` URL, and per-machine entries are not portable. `pi/mcp-adapter.json` carries only the portable `mcpServers.chrome-devtools.lifecycle` override.
- `mcpServers` merges per server name and per field at the server-entry level; nested objects inside a server field are replaced as a whole field. The current subset has only a scalar `lifecycle` field, so deep object merging is unnecessary; document the per-field boundary.
- Keep host top-level keys such as adapter `settings`, `imports`, `claudePlugins`, and `scriptTools` untouched because the tracked subset does not name them. If a future tracked key names one, it replaces the host value like `settings.json`.
- Update `decision-11` in place: its host-config bullet currently says both files stay local, and TASK-62 keeps `mcp.json` local while tracking the adapter subset. No new decision is needed.
- The repository's `HOST_ONLY` list and secret scan stay unchanged: the tracked file lives under `pi/`, like `pi/settings.json`, and must stay secret-free. `pi/HARNESS.md` is not touched because no sensitive-path rule changes.
- Project `.pi/mcp-adapter.json` files, per-project server overrides, and pi-mcp-adapter's own merge semantics are out of scope.
- No new dependency, no CLI option, and no performance claim. `sync` reads one extra small JSON file.

## Files

- `pi/mcp-adapter.json` (new): the tracked adapter subset.
- `tools/state.py`: `MCP_ADAPTER`; shape validation for `mcp-adapter.json`; per-server `mcpServers` merge in `_merge_action`; merge source registration; refusal messages.
- `tests/state.test.mjs`: merge preservation, drift and repair, missing source, malformed and mis-shaped refusal with whole-home atomicity, and symlink repair.
- `tests/measure-surface.test.mjs`: assert the throwaway home renders the tracked `mcp-adapter.json` and does not copy the fake host's server entry.
- `README.md`: sync description, what sync renders, never-edit list, tree listing.
- `docs/rendering.md`: render map row, missing-source rule, token rewrite list, adapter merge rule, drift coverage, symlink list, troubleshooting.
- `docs/design.md`: tracked pi source list and merge mention.
- `docs/security.md`: tracked source list and host-only distinction.
- `pi/skills/agent-state/SKILL.md`: tracked source list, host-only list, render/merge/drift/never-edit lists.
- `tests/rig-routing.test.mjs`: update the pinned `docs/rendering.md` ownership sentence when the intro names the adapter merge.
- `backlog/decisions/decision-11 - One-isolated-chrome-devtools-browser-per-Pi-session-with-host-detected-target.md` (via `backlog decision edit`): host-config bullet and consequences describe the tracked adapter subset and host-local `mcp.json`.
- `CHANGELOG.md`: new `### TASK-62 Track the mcp-adapter override in the pi source tree` entry under `[Unreleased]`.
- `backlog/tasks/task-62 - Track-the-mcp-adapter-override-in-the-pi-source-tree.md`: the task record and review/verification notes.

### Graph
```rig-graph
A | files=pi/mcp-adapter.json,tools/state.py,tests/state.test.mjs,tests/measure-surface.test.mjs | waits=none | check=node --test tests/state.test.mjs tests/measure-surface.test.mjs | isolation=shared | turns=50
B | files=docs/rendering.md,docs/design.md,docs/security.md,README.md,pi/skills/agent-state/SKILL.md,tests/rig-routing.test.mjs,CHANGELOG.md,backlog/decisions/decision-11 - One-isolated-chrome-devtools-browser-per-Pi-session-with-host-detected-target.md | waits=none | check=node --test tests/rig-routing.test.mjs | isolation=shared | turns=50
```

Fan-out: A, B in one message.

## Unit A: merge, source, and tests (implementer)

1. `pi/mcp-adapter.json`: write the tracked subset shown in Merge rule with a trailing newline.
2. `tests/state.test.mjs`: add the failing invariants first and watch them fail before editing `tools/state.py`. Use temporary fixture roots and homes like the existing settings and subagents tests:
   - Merge preserves a host-only top-level key (for example `settings`), a host-only server entry (`llm-wiki`), and another field on the `chrome-devtools` entry (`directTools`) while setting `chrome-devtools.lifecycle` to `lazy-keep-alive`. A tracked server absent from the home is added; a home missing `mcp-adapter.json` starts from the tracked subset; a present home file with top-level host keys but no `mcpServers` starts `mcpServers` from `{}` and keeps the host keys.
   - `check` reports `mcp-adapter.json` as stale when the home lifecycle differs or the tracked entry is missing; `sync` repairs it and `check` is then clean. Host-only keys and fields are not drift.
   - A missing `pi/mcp-adapter.json` leaves a host file untouched and is not drift.
   - Malformed JSON, non-object home or tracked files, non-object `mcpServers` on either side, and a non-object server entry on either side each exit 1 with one error line and no traceback; assert the error names `mcp-adapter.json` and `mcpServers` or the offending server name; another home file (for example `AGENTS.md`) stays byte-identical across the refusal.
   - A symlink at the home `mcp-adapter.json` is drift; `sync` unlinks it, writes the merged regular file, and leaves the link target unchanged.
   - The real tracked `pi/mcp-adapter.json` has the chrome-devtools lifecycle value.
3. `tests/measure-surface.test.mjs`: remove `mcp-adapter.json` from the host-only-not-in-home assertion. Assert the rendered throwaway home contains `mcp-adapter.json` with the tracked chrome-devtools lifecycle and does not contain the fake host's `fake` server, while `mcp.json` still does not appear from the host.
4. `tools/state.py`: implement the merge rule with `MCP_ADAPTER`, present-key shape validation, and the module-level `_merge_mcp_servers` helper; keep `_merge_action` within ten decision points by delegating the top-level subset merge if needed; never mutate `current`; integrate the source into `render_plan`, `drift`, and the merge registration; keep one-line errors and atomic validation. Then run `node --test tests/state.test.mjs tests/measure-surface.test.mjs` and report output.

## Unit B: docs, skill, decision, and changelog (implementer)

1. `docs/rendering.md`: add the `~/.pi/agent/mcp-adapter.json` / `pi/mcp-adapter.json` row, skipped-when-absent list, token rewrite mention, a merge section describing present-key validation, per-server field preservation, copying merged entries without mutating the home object, refusal/symlink rules, drift coverage, symlink leaf list, and troubleshooting wording for the new errors. Update the intro sentence that lists settings merge to include the adapter merge, and update the matching pinned phrase in `tests/rig-routing.test.mjs`.
2. `docs/design.md`, `docs/security.md`, `README.md`, `pi/skills/agent-state/SKILL.md`: update every tracked-source, host-only, render/merge, drift, never-edit, and tree listing sentence that currently omits `pi/mcp-adapter.json`. README should say `sync` merges the tracked `mcp-adapter.json` subset and still says host-local MCP server entries in `mcp.json` stay local. Do not list `pi/mcp-adapter.json` as host-only.
3. `backlog/decisions/decision-11 - One-isolated-chrome-devtools-browser-per-Pi-session-with-host-detected-target.md`: via `backlog decision edit decision-11 --plain` (read it first with `backlog decision view decision-11 --plain`), replace the "Host config stays local" decision bullet with a bullet saying the adapter lifecycle override is tracked in `pi/mcp-adapter.json` and merged into `~/.pi/agent/mcp-adapter.json` by `sync`, preserving host-only entries and fields, while `~/.pi/agent/mcp.json` stays host-local and manual. Update the matching consequences bullet, and add a clause to the Context paragraph naming the tracked `pi/mcp-adapter.json` subset; the current Context mentions only `~/.pi/agent/mcp.json`. Keep every other bullet and section unchanged.
4. `CHANGELOG.md`: add the TASK-62 entry at the top of `[Unreleased]` naming the tracked source, merge behavior, docs/tests, and the host-local `mcp.json` boundary.
5. Run `node --test tests/rig-routing.test.mjs` and `python3 -I tools/observe.py check`, and report output.

## Verification and done

- Targeted tests: `node --test tests/state.test.mjs tests/measure-surface.test.mjs` exit 0; `node --test tests/rig-token-surface.test.mjs` exit 0 if skill text changes touch pinned surfaces; `node --test tests/rig-routing.test.mjs` exit 0 for the updated docs ownership pin.
- Global: `npm run check` exits 0 (tests, typecheck, observation check).
- Render and host read-back after the user's own read of the `tools/state.py` diff: `python3 -I tools/state.py sync`, `python3 -I tools/state.py check` exit 0, and the host `~/.pi/agent/mcp-adapter.json` contains the tracked lifecycle while host-only entries stay.
- Sensitive-path gate: the change touches `tools/state.py` in `pi/HARNESS.md`; stop for the user's own read of that diff before running `sync` against the real home and before the local commit. Host `~/.pi/agent/mcp.json` stays unstaged and unchanged.
- Commit: one local commit subject starting `TASK-62`, containing the tracked subset, state.py, tests, docs, decision, changelog, and task file.
- Plan gate: `python3 -I tools/riglog.py check-plan TASK-62` exits 0.

Done when: `npm run check && python3 -I tools/state.py check && python3 -I tools/riglog.py check-plan TASK-62 && test -f "$HOME/.pi/agent/mcp-adapter.json" && node -e 'const fs=require("fs"); const a=JSON.parse(fs.readFileSync(process.env.HOME+"/.pi/agent/mcp-adapter.json","utf8")); if(a.mcpServers?.["chrome-devtools"]?.lifecycle!=="lazy-keep-alive") process.exit(1)'` (the `sync`, real-home check, and commit steps wait for the user's read of the `tools/state.py` diff).
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
## Plan review (2026-12-23)
- Round 1: spec-reviewer changes needed, 1 must-fix, 2 minor, 1 user decision, turns 12/12; taste-reviewer changes needed, 1 must-fix, 1 minor, turns 6/12.
- Outcomes: fixed — add tests/rig-routing.test.mjs to Unit B and its check/pin update; add present-key mcpServers validation and the home-without-mcpServers case; assert refused errors name the file and field/server; move server merge to module-level _merge_mcp_servers with copied entry dicts and no current mutation; clarify Context edit and keep HARNESS.md unchanged as the recommended default.
- Plan mark: plan-review recorded after fixes; check-plan passes.

## Review round 1 (2026-12-23)
- E1 batch: working diff 253+ lines under the 400-line cap; reviewers spec-reviewer, taste-reviewer, docs-reviewer, test-reviewer launched in one message, 20-turn budget.
- spec-reviewer: changes needed; 2 must-fix (TASK-62 missing priority; raw JSON server name in error text could split the one-line error with a newline), 1 minor pre-existing (cmd_snapshot inspect_json runs on git ls-files before git add -A, so a brand-new JSON file is not scanned on the first snapshot), turns 13/20, ~6.0 min, timed-out none. Outcomes: fixed priority (High) and json.dumps(name) escaping plus newline-key refusal regression; pre-existing minor waived as out of scope and reported to the user.
- taste-reviewer: clean; 2 minor (duplicate mcpServers validation inside _merge_mcp_servers; single-use _merge_rule/_merge_home helpers), turns 9/20, ~5.4 min, timed-out none. Outcomes: both fixed (typed _merge_mcp_servers contract without re-validation; inlined rule dispatch/home read while keeping _merge_fields).
- docs-reviewer: changes needed; 1 must-fix (stale TASK-63 CHANGELOG bullet still claimed both mcp.json and mcp-adapter.json stay host-local/unstaged), 1 minor (docs/rendering.md shape-check wording ambiguous between "both sides" and "either side"), turns 9/20, ~3.3 min, timed-out none. Outcomes: both fixed.
- test-reviewer: changes needed; 1 must-fix (present-key guard survived deletion because only [] mis-shaped values were tested; home {"mcpServers":null} and malformed home when tracked omits mcpServers were untested), 2 minor (top-level adapter key replacement not tested; tracked-source pin did not reject extra tracked keys/servers), turns 9/20, ~11.7 min, timed-out none. Outcomes: all fixed with home null/[] refusal cases, top-level settings replacement case, exact tracked object pin.
- Correction check (all delta-only, 8-turn budget): spec-reviewer clean, 2/8 turns, ~0.9 min; test-reviewer clean, 6/8 turns, ~3.1 min; docs-reviewer clean, 4/8 turns, ~0.9 min; taste-reviewer clean, 7/8 turns, ~3.4 min; timed-out none. All must-fix closed; all valid minors fixed; pre-existing minor remains reported.

## Verification (2026-12-23, pre-sensitive-gate)
- `npm run check` exit 0: 412 tests pass, 0 fail, tsc --noEmit clean, observations 6 file(s) 0 problem(s).
- Targeted `node --test tests/state.test.mjs tests/measure-surface.test.mjs tests/rig-routing.test.mjs tests/rig-token-surface.test.mjs` exit 0: 63 pass, 0 fail.
- `python3 -I tools/riglog.py check-plan TASK-62` exit 0; `backlog doctor` reports no duplicate IDs, self-references, or cycles.
- `python3 -I tools/state.py check` exit 1: only `~/.pi/agent/skills/agent-state/SKILL.md` is stale because the host is not synced yet; the sensitive-path gate in pi/HARNESS.md waits for the user own read of the tools/state.py diff before sync and commit. `npm run check` and targeted tests leave the real home untouched.
- Host sync/read-back, `state.py check` after sync, and the local commit remain pending that read. `~/.pi/agent/mcp.json` is unchanged and unstaged.

## Final verification and sensitive-path gate (2026-12-23)
- User read gate cleared before host sync and commit. `python3 -I tools/state.py sync` rendered 1 file (`~/.pi/agent/skills/agent-state/SKILL.md`); `python3 -I tools/state.py check` exits 0.
- Host `~/.pi/agent/mcp-adapter.json` matches the tracked `pi/mcp-adapter.json` merge with `mcpServers.chrome-devtools.lifecycle = lazy-keep-alive`; `~/.pi/agent/mcp.json` is unchanged and stays unstaged.
- Done when command exits 0: `npm run check` 412 tests pass, 0 fail, typecheck clean, observations 7 file(s), 0 problem(s); `state.py check` clean; `riglog.py check-plan TASK-62` exit 0; host adapter lifecycle read-back ok.
- Targeted tests exit 0 (63 pass): `tests/state.test.mjs`, `tests/measure-surface.test.mjs`, `tests/rig-routing.test.mjs`, `tests/rig-token-surface.test.mjs`.
- Pre-existing `cmd_snapshot` first-snapshot secret-scan gap reported to user and entered local observation `observations/local/20261223T160154Z-secret-scan-skips-a-new-json-file-on-its-first-snapshot.md`.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
TASK-62 tracks the portable `pi/mcp-adapter.json` subset and merges it into `~/.pi/agent/mcp-adapter.json` field by field, preserving host top-level keys, other servers, and other fields on chrome-devtools; it covers drift, refusal atomicity, symlink repair, docs/skill/decision-11/changelog, and tests. Verified with 412 passing npm checks, clean state and plan checks, host merge read-back, and four clean review correction checks; host-local mcp.json stays manual/unstaged.
<!-- SECTION:FINAL_SUMMARY:END -->
