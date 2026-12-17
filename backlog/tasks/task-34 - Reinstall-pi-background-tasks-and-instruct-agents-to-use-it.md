---
id: TASK-34
title: Reinstall pi-background-tasks and instruct agents to use it
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-16T14:20:03Z'
updated_date: '2026-12-17T01:30:16Z'
labels: []
dependencies: []
priority: high
ordinal: 34000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The owner removed the background task extension after earlier cleanup, then clarified they still need it. Reinstall `npm:pi-background-tasks` from npm, wire it into the tracked pi settings alongside the live install, and add lean contract guidance so agents use its process, delegate, and Fusion workflows as designed.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 `npm:pi-background-tasks` is installed globally in pi, listed in `hosts/pi/settings.json`, and live `pi list` and settings include it
- [x] #2 `shared/AGENTS.md` adds a lean `# Background work` section covering foreground `bash` when the next step needs output, `timeoutSeconds` for hang-prone `bg_run`, Fusion opt-in, `bg_kill` cleanup before done, reporting real terminal states, and no child fan-out, while package-injected prompt guidelines own the per-tool mechanics
- [x] #3 `tests/state.test.mjs` asserts the tracked pi settings include `npm:pi-background-tasks`, and `CHANGELOG.md` records TASK-34 under `[Unreleased]`
- [x] #4 `npm run check`, `state.py sync`, `state.py check`, `state.py hosts`, preservation checks, and the live RPC command-registration check pass; the sensitive `shared/AGENTS.md` and `hosts/pi/settings.json` changes are presented for owner read
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-34 plan: reinstall pi-background-tasks and instruct agents

## Intent

The owner still needs `pi-background-tasks` for long shell jobs, read-only delegated investigation, and fixed-purpose Fusion workflows. It was removed during the earlier cleanup, so reinstall `npm:pi-background-tasks` globally and make the tracked rig carry both the package declaration and lean agent guidance for using it as the package designs. The package injects its own `promptGuidelines` for `bg_run`, `bg_status`, `bg_logs`, `bg_kill`, `bg_delegate`, `bg_result`, `fusion_*`, and `bg_run_pi_attested` into pi's system prompt, and its tool schemas carry fields, defaults, and limits. The contract adds only the decisions those do not own.

Working tree already carries uncommitted TASK-33 changes plus the codegraph/ollama/arnab removal edits; preserve them. In particular `hosts/pi/settings.json`, `shared/AGENTS.md`, `tests/state.test.mjs`, and `CHANGELOG.md` already have uncommitted changes.

## Interpretation and defaults

- The extension is the standalone `npm:pi-background-tasks` package (currently 2.6.10, Node engine `>=22.19`), installed user-scope with `pi install npm:pi-background-tasks`. The tracked settings entry is unpinned like the other packages, so `pi update` can move it.
- Agent guidance goes once in `shared/AGENTS.md` as a `# Background work` section after `# Workflow`. All hosts are pi-only, so a separate host-append copy would be a second home. Role files are not edited.
- The section holds only rules the injected package guidelines and schemas do not own: foreground `bash` when the next step needs the output, `timeoutSeconds` when a `bg_run` command can hang, Fusion opt-in, `bg_kill` cleanup before reporting done, real terminal-state reporting, and no child fan-out. The per-tool launch, notification, no-polling, `bg_result`, delegate-boundary, and `surviveReload` mechanics stay in the package's prompt guidelines and schemas; do not copy them into the contract.
- Fusion tools (`fusion_reason`, `fusion_investigate`, `fusion_research`, `fusion_validate`) stay opt-in: use them when the user asks for a multi-model workflow. This keeps token spend deliberate while the tools remain available as designed. `bg_run_pi_attested` is already opt-in in its injected guideline.
- Live install first, then `state.py sync`: `pi install` adds the package to `~/.pi/agent/settings.json`, the tracked subset adds the same entry, and the additive merge keeps both files stable. Installing the package also activates its ambient Anthropic attribution provider (`/claude-cache`), footer dock, and one-shot update check; `PI_BG_FEATURES` and `PI_BG_DISABLE_UPDATE_CHECK` stay unset by choice, and the RPC check uses `PI_OFFLINE=1` only to skip the update lookup.
- `tests/state.test.mjs` gets one assertion that the tracked subset includes `npm:pi-background-tasks`, beside the existing `npm:pi-commandcode-provider` assertion. No new test file: this is a settings/instruction change, and the assertion protects the tracked package entry from silent removal.
- `CHANGELOG.md` gets a `### TASK-34 ...` entry under `[Unreleased]`, above TASK-33 to keep newest-first order.
- No README or `docs/design.md` change: neither inventories installed packages, and no repository architecture changes. The package's own docs cover its fields, caps, and workflows.

## Files

- `hosts/pi/settings.json` (sensitive): add `"npm:pi-background-tasks"` to `packages`, preserving the pending TASK-33 extension path and the earlier removals.
- `shared/AGENTS.md` (sensitive): add `# Background work` after `# Workflow` with six short bullets; preserve the pending caller-search wording.
- `tests/state.test.mjs`: add `assert.ok(tracked.packages.includes("npm:pi-background-tasks"));` beside the commandcode assertion; preserve existing TASK-33 assertions.
- `CHANGELOG.md`: add the TASK-34 section under `[Unreleased]`; preserve the TASK-33 entry.
- Backlog: record this plan, checks, review findings, and the owner-read stop on TASK-34.

## Sketch

Tracked settings diff:

```json
   "packages": [
     "npm:pi-mcp-adapter",
     "npm:@juicesharp/rpiv-todo",
     "npm:pi-hashline-edit-pro",
     "npm:pi-commandcode-provider",
+    "npm:pi-background-tasks",
     "npm:pi-permission-system@0.8.0",
```

Contract section:

```markdown
# Background work

- When the next step needs the command output, run it in the foreground with `bash`.
- When a `bg_run` command can hang, set `timeoutSeconds`.
- When the user asks for a multi-model workflow, use `fusion_*`.
- Before reporting done, use `bg_kill` to stop any server, watcher, or other task you started.
- When a task fails, times out, or is killed, report its real terminal state.
- Do not fan out one child per file or per guess; every child spends tokens.
```

Test assertion:

```js
assert.ok(tracked.packages.includes("npm:pi-commandcode-provider"));
assert.ok(tracked.packages.includes("npm:pi-background-tasks"));
```

## Slices and steps

Slices: S1 only, because the change is four small wiring edits in one coherent config-and-instruction pass; splitting it would cost more in agent setup than it saves, and the dirty files already carry TASK-33 context.

0. Snapshot the current diff of the four touched files to `/tmp/task34-before.diff` before editing, and confirm the baseline lines that must survive: `extensions/pi-compact-at/index.ts` in `hosts/pi/settings.json`, `find every caller of the function` in `shared/AGENTS.md`, `pi-compact-at` in `tests/state.test.mjs`, and `### TASK-33` in `CHANGELOG.md`. Check: those four greps exit 0.
1. Edit `hosts/pi/settings.json`: insert `"npm:pi-background-tasks",` after the `"npm:pi-commandcode-provider",` line. Check: `python3 -m json.tool hosts/pi/settings.json`.
2. Edit `shared/AGENTS.md`: insert the six-bullet `# Background work` section after `# Workflow` and before `# Output discipline: the no-refusal surface`. Check: `git diff --check` and read-back of the section.
3. Edit `tests/state.test.mjs`: insert the tracked package assertion beside the commandcode assertion. Check: `node --test tests/state.test.mjs`.
4. Edit `CHANGELOG.md`: insert `### TASK-34 Install pi-background-tasks and instruct agents to use it` under `[Unreleased]` above TASK-33, with bullets for the package wiring, the contract section, and the test/changelog coverage. Check: `grep -n 'TASK-34' CHANGELOG.md`.
5. Host action: run `pi install npm:pi-background-tasks` (user scope). Check: `pi list` shows `npm:pi-background-tasks`, `~/.pi/agent/settings.json` has the package, and `~/.pi/agent/npm/node_modules/pi-background-tasks/package.json` reports the installed version.
6. Render and verify: run `python3 -I tools/state.py sync`, `python3 -I tools/state.py check`, `python3 -I tools/state.py hosts`, the RPC command check below, and the preservation check. The RPC check expects the extension commands from the package: `bg`, `bg-clear`, `bg-tasks`, `bg-update`, `claude-cache`, `fusion`, `fusion-models`, `jobs`, `kill`, `logs`, and `tasks`; the presence of `claude-cache` also shows the default ambient attribution capability loaded. The preservation check confirms the four baseline lines from step 0 are still present after the edits.
7. Review the landed diff with `spec-reviewer` (scope and correctness), `taste-reviewer` (lean instruction prose), and `docs-reviewer` (documented rule and changelog truthfulness). Fix valid findings and run the checks again.
8. Prepare the sensitive-path diff for `shared/AGENTS.md` and `hosts/pi/settings.json`, label the TASK-34-only hunks separately from the preserved TASK-33/removal hunks, update TASK-34 notes, and leave TASK-34 In Progress until the owner reads that diff.

RPC command check:

```bash
printf '%s\n' '{"type":"get_commands"}' | PI_OFFLINE=1 timeout 60 pi --mode rpc --no-session --no-context-files --no-skills --no-prompt-templates 2>/dev/null | python3 -c 'import json,sys; cmds=set(); [cmds.update(c["name"] for c in json.loads(l).get("data",{}).get("commands",[])) for l in sys.stdin if l.startswith("{")]; need={"bg","bg-clear","bg-tasks","bg-update","claude-cache","fusion","fusion-models","jobs","kill","logs","tasks"}; assert need <= cmds, need-cmds'
```

Preservation check:

```bash
grep -q 'extensions/pi-compact-at/index.ts' hosts/pi/settings.json && grep -q 'find every caller of the function' shared/AGENTS.md && grep -q 'pi-compact-at' tests/state.test.mjs && grep -q '### TASK-33' CHANGELOG.md
```

## Review plan

Before any edit, send this plan to `spec-reviewer` and `taste-reviewer` with 12-turn budgets. The later diff review uses the baseline `spec-reviewer` and `taste-reviewer` plus `docs-reviewer` because the change edits a documented rule; `test-reviewer` is not warranted because only one existing test assertion is added and no shipping code changes.

## Exit condition

Done when:

```bash
npm run check && python3 -I tools/state.py sync && python3 -I tools/state.py check && python3 -I tools/state.py hosts && pi list | grep -q 'npm:pi-background-tasks' && grep -q 'npm:pi-background-tasks' hosts/pi/settings.json && grep -q 'npm:pi-background-tasks' ~/.pi/agent/settings.json && grep -q '^# Background work' shared/AGENTS.md && grep -q '^# Background work' ~/.pi/agent/AGENTS.md && grep -q 'TASK-34' CHANGELOG.md && grep -q 'extensions/pi-compact-at/index.ts' hosts/pi/settings.json && grep -q 'find every caller of the function' shared/AGENTS.md && grep -q 'pi-compact-at' tests/state.test.mjs && grep -q '### TASK-33' CHANGELOG.md && printf '%s\n' '{"type":"get_commands"}' | PI_OFFLINE=1 timeout 60 pi --mode rpc --no-session --no-context-files --no-skills --no-prompt-templates 2>/dev/null | python3 -c 'import json,sys; cmds=set(); [cmds.update(c["name"] for c in json.loads(l).get("data",{}).get("commands",[])) for l in sys.stdin if l.startswith("{")]; need={"bg","bg-clear","bg-tasks","bg-update","claude-cache","fusion","fusion-models","jobs","kill","logs","tasks"}; assert need <= cmds, need-cmds' && backlog task view TASK-34 --plain | grep -q 'Status: ✔ Done'
```

The final `Status: ✔ Done` clause waits on the owner's read of the sensitive diff.

## Out of scope

- No version pin, environment configuration, new extension code, or change to the package's own files.
- No change to TASK-33 code or its pending review state beyond preserving the existing working-tree edits.
- No README or design-doc rewrite, no new skill or per-agent instruction copies.
- No commit or push.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Implementation: added npm:pi-background-tasks to hosts/pi/settings.json, added the six-bullet # Background work section after # Workflow in shared/AGENTS.md, added the tracked package assertion in tests/state.test.mjs, and added the TASK-34 changelog entry. Live install: pi install npm:pi-background-tasks installed version 2.6.10 (live packages 12). Preservation confirmed: the TASK-33 extension path, the generic caller-search wording, and the removal edits remain.

Plan review: spec-reviewer changes needed and taste-reviewer changes needed; all findings fixed. Correction checks: spec-reviewer clean (4 of 8 turns), taste-reviewer clean (4 of 8 turns).

Diff review: spec-reviewer clean; taste-reviewer reported 3 minors; docs-reviewer reported 2 minors. Fixed 4 bullets (timeout wording, fusion opt-in constraint, bg_kill wording, group related files into one child); one docs minor (fusion-bullet phrasing) left open. No must-fix remained.

Final verification before commit: python3 -m json.tool hosts/pi/settings.json passed; node --test tests/state.test.mjs passed 29 tests; pi list shows npm:pi-background-tasks 2.6.10; npm run check passed 139 tests with typecheck clean and observations 0/0; state.py sync rendered 21 files; state.py check exit 0; state.py hosts prints pi only; live RPC get_commands included all 11 expected package commands with PI_OFFLINE=1; preservation greps passed; git diff --check clean. The sensitive hosts/pi/settings.json and shared/AGENTS.md hunks were included under the owner's push instruction.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Reinstalled npm:pi-background-tasks in live pi and tracked settings, added the lean # Background work contract section, the tracked-package test assertion, and the TASK-34 changelog entry. Verified with npm run check (139 tests), typecheck, live pi list and RPC command registration (all 11 commands), state.py sync/check/hosts, preservation greps, and git diff --check. Sensitive diffs were shown before the owner instructed push. One optional fusion-bullet wording minor remains.
<!-- SECTION:FINAL_SUMMARY:END -->
