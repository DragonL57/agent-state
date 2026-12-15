---
id: TASK-29
title: Restore Pi provider and model settings and stop sync clobbering them
status: Done
assignee: []
created_date: '2026-12-15T08:46:35Z'
updated_date: '2026-12-15T11:15:39Z'
labels: []
dependencies: []
ordinal: 29000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
TASK-28 synced the Pi host settings by overwriting ~/.pi/agent/settings.json with the tracked hosts/pi/settings.json whole. That removed npm:pi-commandcode-provider, reset defaultProvider/defaultModel/defaultThinkingLevel to stale mistral values, and reset Pi changelog state. The user reported that Pi lost all providers and models and asked to add https://pi.dev/packages/pi-commandcode-provider.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 hosts/pi/settings.json includes npm:pi-commandcode-provider and drops host-written keys: defaultProvider, defaultModel, defaultThinkingLevel, lastChangelogVersion, extensionChangelogVersions
- [x] #2 Pi settings sync merges the tracked subset into the home settings, keeps host-local keys and additive packages/extensions entries, and refuses malformed JSON with one error line
- [x] #3 check reports missing or changed tracked Pi settings, and state tests cover the merge, additive entries, drift and malformed input
- [x] #4 The restored Pi home settings select the commandcode provider and deepseek/deepseek-v4.1-flash model, Pi RPC get_available_models returns commandcode models, and state.py check exits 0
- [x] #5 docs/design.md and README describe the Pi settings merge
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add pi_settings_sync in tools/state.py: merge tracked hosts/pi/settings.json into home settings, treat packages and extensions as additive lists, refuse non-object/malformed JSON, wire into _render_pi and drift.
2. Update hosts/pi/settings.json: add npm:pi-commandcode-provider; remove Pi-written provider/model/changelog keys; keep rig-owned packages, extensions, tools and UI keys.
3. Add state tests for host-local keys surviving sync, additive packages/extensions, drift detection and malformed tracked/home JSON.
4. Restore ~/.pi/agent/settings.json host selection (commandcode/deepseek/deepseek-v4.1-flash, thinking max), run state.py sync/check, and verify Pi RPC lists commandcode models.
5. Update docs/design.md and README; run the state test suite and check the live home.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Implementation: added host_settings_sync, _read_json_object and _merge_additive in tools/state.py; wired pi_settings_sync into _render_pi and drift; hosts/pi/settings.json adds npm:pi-commandcode-provider and drops five host-written keys; docs/design.md, README.md, CHANGELOG.md and HARNESS.md updated; tests cover fresh home, host-local survival, additive packages/extensions, non-additive and additive drift, malformed/mis-shaped/invalid-UTF-8 one-line refusals, and real tracked subset keys.
Review round 1: spec-reviewer changes needed (invalid UTF-8 traceback, explicit null additive key); taste-reviewer clean, provisional (complexity and missing Callable annotation); test-reviewer changes needed (missing real tracked-subset test; fresh-home, tracked malformed, non-additive drift coverage); docs-reviewer changes needed (CHANGELOG absent, README overwrite warning inaccurate, HARNESS pi drift wording stale). All fixed. Correction checks: spec-reviewer clean (3/8 turns), test-reviewer clean (1/8), docs-reviewer clean (2/8).
Verification after final edit: node --test tests/state.test.mjs tests/statusline.test.mjs 54/54; python3 -I tools/state.py sync and check exit 0; live ~/.pi/agent/settings.json has commandcode/deepseek/deepseek-v4.1-flash/max thinking, lastChangelogVersion 1.10.0, npm:pi-commandcode-provider; Pi RPC get_available_models lists deepseek/deepseek-v4.1-flash, -fast, -ultrafast under commandcode with no no-models warning; pi list resolves the provider package.
User review: hosts/** and tools/state.py are sensitive paths under HARNESS.md and need the user own read. No commit made.

Review round 2 (2026-12-15): docs-reviewer clean, taste-reviewer clean; spec-reviewer/test-reviewer flagged missing TASK-28 guard in the tracked-subset test, missing home-untouched assertion for malformed tracked settings, exact additive array-order assertions, and the README settings-exception contradiction. All fixed in tests/state.test.mjs and README.md; CHANGELOG.md now carries the TASK-28 entry. Re-ran node --test tests/state.test.mjs tests/statusline.test.mjs 54/54 and state.py check exit 0. Sensitive path: the agent read hosts/pi/settings.json and tools/state.py in full on 2026-12-15; the owner's own read remains required before commit under HARNESS.md.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Fixed the root cause and restored Pi: hosts/pi/settings.json now adds npm:pi-commandcode-provider and stops tracking host-owned provider/model/thinking/changelog keys. Pi settings sync merges the tracked subset into ~/.pi/agent/settings.json, keeps host-local keys, treats packages/extensions additively, refuses malformed or unreadable JSON with one line, and check now reports Pi settings drift. Docs and changelog updated. Verified with 54/54 state and statusline tests, live sync/check exit 0, and Pi RPC returning commandcode deepseek models. Live host restored to commandcode/deepseek/deepseek-v4.1-flash/max. No commit made; hosts/pi/settings.json and tools/state.py need the user own read.
<!-- SECTION:FINAL_SUMMARY:END -->
