---
id: TASK-59
title: >-
  Raise default compaction threshold to 30% and configure the compaction model
  from settings
status: Done
assignee:
  - '@orchestrator'
created_date: '2026-12-23T03:09:00Z'
updated_date: '2026-12-23T03:43:00Z'
labels: []
dependencies: []
priority: high
type: enhancement
ordinal: 58000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The pi-compact-at default compaction threshold is 20% of the active model context window (200,000 tokens on a 1M model); the owner wants it at 300,000 tokens (30%). The compaction summarization model is also unset on this host after the host-local extension config was dropped, so compaction uses the chat model; the owner wants compaction on commandcode/deepseek/deepseek-v4.1-flash-fast with high thinking and configured through settings rather than an extension source edit. @lll9p/pi-better-compaction already reads compactionModel and compactionThinkingLevel from host-local config.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Default threshold is 30% used context (300,000 tokens on a 1M window), with CLI hints, config errors, completions, docs, decision, and tests updated and percent/token math unchanged
- [x] #2 Host-local @lll9p/pi-better-compaction config selects commandcode/deepseek/deepseek-v4.1-flash-fast with compactionThinkingLevel high and disables native Responses compaction so the configured model is used
- [x] #3 README and design docs explain the host-local compaction model config path and settings, including that no extension source edit is required
- [x] #4 npm run check passes, state.py sync/check pass, and the live config file and rendered native threshold are verified
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
## Intent
Raise the pi-compact-at built-in threshold default from 20% used context (200,000 tokens on a 1M window) to 30% used context (300,000 tokens on a 1M window), preserving percent resolution and the 50,000-token floor. Configure @lll9p/pi-better-compaction on this host to summarize with commandcode/deepseek/deepseek-v4.1-flash-fast at thinking level high through its host-local config file, without editing extension source code, and document that config path.
This is host tuning plus one default change, not a new product flow. User/job: the owner wants longer runs before compaction on the 1M model and cheaper/faster summaries on a selected model. Current workaround: hard-coded/absent config means the default 20% and current chat model. Success signal: pi-compact-at reports 30% (300k on 1M), native reserve 700001, and better-compaction compact() receives the configured model with thinking high. Failure path: an invalid model spec or failed compact warns through better-compaction and falls open to pi default compaction; malformed config files keep their existing refusal/last-valid behavior.

## Interpretation and defaults
- 300,000 tokens on the 1M default window maps to the existing percent threshold default, so DEFAULT_THRESHOLD changes from percent 20 to percent 30. Exact percent/token resolution math stays unchanged, including the 50,000-token floor.
- Derive static default-naming hints/completions from formatThreshold(DEFAULT_THRESHOLD) instead of repeating the literal, so future default changes cannot drift. Explicit user-facing threshold inputs like 20% remain example inputs and are not rewritten in tests that verify pure math.
- @lll9p/pi-better-compaction already reads compactionModel and compactionThinkingLevel from ~/.pi/agent/extensions/pi-better-compaction/config.json. No extension source edit is needed. Create that host-local file with compactionModel "commandcode/deepseek/deepseek-v4.1-flash-fast", compactionThinkingLevel "high", and responsesCompactApis [] so openai-responses does not take the native compact path before the configured fallback model runs. Native Responses compact ignores model and thinking config, so [] trades opaque native checkpoint continuity for the selected compaction model; the package falls open to pi default compaction on failure.
- Host-local config stays untracked per the existing clone-first design. README and docs/design.md document the path, keys, allowed thinking levels, why responsesCompactApis is [], that each host chooses its own model, that the package source is unchanged, and that state.py sync does not create or prune this extensions config file.
- Out of scope: editing installed @lll9p/pi-better-compaction source, tracking host-local compaction model config in Git, changing percent range or 50k floor, changing compaction model for other hosts automatically.

## Files and units
Unit A (shared checkout, implementer, budget 20 turns): extensions/pi-compact-at/core.ts, extensions/pi-compact-at/config.ts, extensions/pi-compact-at/index.ts, tests/compact-at.test.mjs. Change DEFAULT_THRESHOLD to percent 30; derive default-naming hints/completions/error hints/descriptions from formatThreshold(DEFAULT_THRESHOLD); update tests. Update default-derived expectations (resolved 300k on 1M, native reserve 700001 for 1M default, 299999 vs 300000 settled trigger, completions). Keep pure-math tests for explicit percent values including 20%. Check: node --test tests/compact-at.test.mjs && npm run typecheck.
Unit B (shared checkout, implementer, budget 15 turns): README.md, docs/design.md, CHANGELOG.md, backlog/decisions/decision-1, backlog/decisions/decision-8. Update default 30% and 300k in current docs and decision-1, config schema example {"default":"30%"} and global default wording. Add the compaction model settings subsection with config example, path, host-local/untracked caveat, thinking values, and responsesCompactApis [] rationale; label commandcode/deepseek/deepseek-v4.1-flash-fast as this host selection. Fill decision-8 Context/Decision/Consequences (reasoning, source-edit rejection, and tradeoff). Add TASK-59 CHANGELOG entry above older entries; leave historical TASK-33 entries unchanged. Check: read back changed sections and grep the new defaults.
Unit C (orchestrator, outside repo): create ~/.pi/agent/extensions/pi-better-compaction/config.json with the requested compactionModel, high thinking level, and empty responsesCompactApis array; verify JSON parse and keys. After Unit A, run the live native-threshold sync helper for commandcode/deepseek/deepseek-v4.1-flash at window 1M with the new default so settings.json reserveTokens becomes 700001 and sidecar applied becomes 700001, preserving previous null. Check: node -e JSON assertions.

## Steps
1. Unit A and Unit B launch in one message. Unit A updates defaults/hints/tests and runs focused tests/typecheck. Unit B updates README, design, CHANGELOG, decision-1, and fills decision-8, then verifies read-back.
2. Orchestrator creates host-local better-compaction config and verifies exact values.
3. Orchestrator applies live native threshold via extension helper and verifies settings.json reserveTokens 700001 and sidecar previous null/applied 700001.
4. Integrate: run npm run check, python3 -I tools/state.py sync, python3 -I tools/state.py check, and verify live settings/native config.
5. Review landed diff with spec-reviewer, taste-reviewer, test-reviewer, docs-reviewer, uiux-reviewer (behavior, tests, docs, CLI copy changed); fix must-fixes and re-run checks.
6. Finalize TASK-59 notes/final summary, commit TASK-59, and run observation brief.

## Fan-out
Fan-out: A, B in one message; C by orchestrator after plan review.

## Exit condition
Done when: npm run check passes; python3 -I tools/state.py sync and check pass; node assertions confirm live ~/.pi/agent/extensions/pi-better-compaction/config.json has compactionModel commandcode/deepseek/deepseek-v4.1-flash-fast, compactionThinkingLevel high, responsesCompactApis []; node assertions confirm ~/.pi/agent/settings.json compaction.modelOverrides["commandcode/deepseek/deepseek-v4.1-flash"].reserveTokens == 700001 and ~/.pi/agent/pi-compact-at-native.json models["commandcode/deepseek/deepseek-v4.1-flash"] == {previous: null, applied: 700001}; grep confirms README.md, docs/design.md, decision-1, and the new TASK-59 CHANGELOG entry use 30%/300k as current default (historical TASK-33 CHANGELOG entries stay as history); TASK-59 is Done.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Starting TASK-59 from user request: bump default compaction threshold from 200k to 300k and set compaction model to deepseek-v4.1-flash-fast with high thinking configured from settings without source edits.

Plan review round 1: spec-reviewer, taste-reviewer, uiux-reviewer all changes needed. Fixed: exit condition verified native reserve 700001 and sidecar via live helper; historical CHANGELOG TASK-33 wording preserved; task priority/type set; product-gate fields added; decision-8 created for model config; default hints derived from formatThreshold; docs list config details and tradeoff; completions tests updated. Reviewer minutes: spec ~15 (12/12), taste ~8 (12/12), uiux ~4 (10/12).

Implementation: Units A/B completed by implementers in shared checkout; Unit C host config and live native apply by orchestrator. Checks: npm run check passes (233 tests, tsc --noEmit, observations); python3 -I tools/state.py sync and check pass. Review round 2: spec-reviewer changes needed (live native threshold was reverted to 800001 by reviewer subagent session_start from the unreloaded parent pi process; resolved by re-applying the extension helper after all subagents completed and verifying reserve 700001 and sidecar {previous: null, applied: 700001}); docs-reviewer changes needed (decision-8 warning behavior, README both Responses APIs, CHANGELOG claims; fixed and docs re-review clean); taste-reviewer clean; test-reviewer clean with optional hint assertions added; uiux-reviewer clean with the same optional hint assertions added. Final live verification: host better-compaction config exact, settings reserve 700001, sidecar applied 700001. A reload/new session is needed for the running pi process to load the 30% extension code.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Raised the pi-compact-at built-in default threshold from 20% to 30% used context (300,000 tokens on a 1M window, 700001 native reserve) with default-naming hints, completions, error copy, and tests derived or updated, preserving percent/token math and the 50,000-token floor. Configured @lll9p/pi-better-compaction on this host through ~/.pi/agent/extensions/pi-better-compaction/config.json to use commandcode/deepseek/deepseek-v4.1-flash-fast with high thinking and responsesCompactApis [] so Responses APIs use the configured fallback model; package source unchanged, config host-local and untracked. Updated README, docs/design.md, decision-1, new decision-8, and CHANGELOG. Verified with npm run check (233 tests, typecheck, observations), state.py sync/check, live JSON assertions (config exact; settings reserveTokens 700001; sidecar previous null/applied 700001), and spec/taste/test/docs/uiux review rounds; docs re-review clean. Follow-up: reload or start a new pi session to activate the 30% extension code in the currently running process; the host config is not created by state.py sync on other hosts.
<!-- SECTION:FINAL_SUMMARY:END -->
