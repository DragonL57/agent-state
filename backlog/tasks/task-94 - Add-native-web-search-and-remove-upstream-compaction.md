---
id: TASK-94
title: Add native web_search and remove upstream compaction package
status: Done
assignee: []
created_date: '2026-12-27T19:30:00Z'
updated_date: '2026-12-27T19:30:00Z'
labels: []
dependencies: []
ordinal: 94000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Add a native Exa `web_search` tool to the tracked `agent-rig` extension and remove the upstream `@lll9p/pi-better-compaction` package so compaction config and summarization stay native to agent-rig and Pi core. Keep remaining host/platform packages pending owner decision.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 `web_search` is registered by `extensions/agent-rig/index.ts`, calls `https://api.exa.ai/search`, and reads auth from `EXA_API_KEY` or host `exa.apiKey` without logging or committing the key
- [x] #2 `npm:@lll9p/pi-better-compaction` is removed from `~/.pi/agent/settings.json` `packages` and no upstream compaction config is seeded
- [x] #3 `../../node_modules/.bin/tsc -p tsconfig.json` and the 23-group `check.mjs` pass, including stubbed-fetch coverage for `web_search`
- [x] #4 canonical repo commit records the change

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Added `extensions/agent-rig/web-search.ts` and registered it from `index.ts`; replaced upstream compaction config seeding with `~/.pi/agent/rig-compact-summarizer.json` and removed `npm:@lll9p/pi-better-compaction` from host `settings.json` packages. Backed up host `settings.json` to `/home/thelong/Projects/pi-setup-backups/2026-12-27-task94-native/` and tightened its mode to 0600. The owner-supplied Exa Search API documentation set the request and response shape. Five independent reviewers (spec, security, taste, test, docs) ran on the whole diff; accepted must-fixes and advisory fixes were applied in one pass before verification.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Scope: native `web_search` tool in `agent-rig` plus removal of upstream `@lll9p/pi-better-compaction`.
Documents or files read: `framework/workflow.md`, `roles.md`, `security.md`, `verification.md`, `architecture.md`, `compaction.md`, `extensions/agent-rig/*`, `~/.pi/agent/settings.json`, `~/.pi/agent/HARNESS.md`, `~/.pi/agent/pi-permissions.jsonc`, Pi 1.12.0 `ToolDefinition` / `AgentToolResult` types, and the owner-supplied Exa Search API docs.
Checks run and actual results: `../../node_modules/.bin/tsc -p tsconfig.json` clean; `node --experimental-strip-types check.mjs` -> `agent-rig: 23 groups passed`; `git diff --check` clean; `pi --verbose --list-models hy4-flash` loaded cleanly; `pi list` shows 15 packages with no `@lll9p/pi-better-compaction`. No real paid Exa API call was made.
Real task and observable result: added native `web_search` registered by `index.ts` with stubbed-fetch coverage for auth precedence, request/body mapping, validation, key redaction, URL sanitization, abort propagation, and malformed responses; seeded `~/.pi/agent/rig-compact-summarizer.json` (`compactionModel: null`) and removed the stale upstream config from `~/.pi/agent/extensions/`.
Independent reviews and verdicts: spec, security, taste, test, docs. Accepted must-fixes: key redaction on fetch/body-read failures, URL line-injection sanitization, env-auth/abort/validation/malformed-response check coverage, and non-object result guard. Advisory fixes: removed unused stub helper, deduplicated schema constraints, interpolated actual settings path, renamed stale upstream status strings, chmod 600 host settings.
Criteria met: #1, #2, #3, #4.
Criteria unmet or UNVERIFIED: live Exa API response shape is UNVERIFIED without a real paid call; the remaining 15 `packages` entries stay pending owner decision on full upstream removal.
Next action: owner decision on removing or natively replacing the remaining host/platform `packages`.
<!-- SECTION:FINAL_SUMMARY:END -->
