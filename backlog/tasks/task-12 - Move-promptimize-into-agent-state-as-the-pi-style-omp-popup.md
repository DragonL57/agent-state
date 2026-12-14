---
id: TASK-12
title: Move promptimize into agent-state as the pi-style omp popup
status: Done
assignee:
  - '@orchestrator'
created_date: '2026-12-13T16:44:27Z'
updated_date: '2026-12-14T01:25:48Z'
labels: []
dependencies: []
priority: medium
ordinal: 12000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The omp promptimize extension lives outside the repo, at ~/.omp/agent/extensions/promptimize, and uses a dialog chain instead of the pi popup. Port the pi popup to omp's custom-UI rows object, use the branch session context by default like the pi context builder, and keep the source under extensions/promptimize with omp loading it from the clone.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 extensions/promptimize holds index.ts, core.ts and LICENSE, all tracked
- [x] #2 The popup mirrors the pi stages: compose with model picker, prompt editor, size radios, context toggle and Generate; interview with default and skip; result with use, scroll, regenerate, other size and edit; Tab and Esc transitions as in the pi original
- [x] #3 Session context is on by default and is the branch's last 10 messages serialized and capped at 16000 characters
- [x] #4 omp loads the clone copy through its host-only config.yml; the old home copy is removed
- [x] #5 A PTY smoke test opens the popup and completes compose to result
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Write the popup port and core under extensions/promptimize. 2. Point the host config at the clone and remove the old copy. 3. Verify in a PTY and with a config load. 4. Snapshot the tracked files.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
index.ts is a custom-UI rows object (omp removed pi-tui's Editor/SelectList and overlay positioning). PTY runs verified: compose renders, the context toggle starts [x], size keys and Tab/Enter work, Generate runs the interview (2 questions with 'fix it'; Tab accepts defaults), the result stage uses the prompt, the model picker opens with Shift+Tab+Enter and filters. Session context uses convertToLlm/serializeConversation over the branch's last 10 messages, 16k cap (probe: 2 messages, 631 chars). Text from the model and pastes is stripped of escape/control sequences before rendering. omp binds alt+p to its temporary-model selector, so the shortcut is alt+u; the command always works. The pi package's settings.json promptimize block is not read: omp exposes no settings getter; choices are remembered per process. The file stays outside tsconfig (include is extensions/pi-state); its boundary casts name the streamSimple parameter types, not never. The alt+u shortcut was verified in a PTY. Node 22 runs two pre-existing suite failures (ERR_UNKNOWN_FILE_EXTENSION/ERR_NO_TYPESCRIPT for .ts imports in core and translate tests).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
extensions/promptimize/ now tracks the omp popup port: the pi compose/model picker/interview/result stages, the MIT prompt core, and the license. Context is on by default. omp loads the clone copy through the host-only config.yml; the home copy is gone.
<!-- SECTION:FINAL_SUMMARY:END -->
