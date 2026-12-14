---
id: TASK-20
title: Build the observation capture loop
status: Done
assignee: []
created_date: '2026-12-14T08:56:31Z'
updated_date: '2026-12-14T09:23:22Z'
labels: []
dependencies: []
priority: high
ordinal: 20000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Phase 1 of the skill-observer design: the observations store, tools/observe.py (new, list, check), tests, and the skill that tells an agent when and how to log. The contract clause stays out for the owner's own read.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 observations/README.md documents the TOML header, statuses, and privacy rule
- [x] #2 tools/observe.py creates, lists, and validates observations; invalid targets and empty bodies are refused
- [x] #3 tests/observe.test.mjs covers creation, validation failures, and the empty-parse guard
- [x] #4 shared/skills/skill-observer/SKILL.md tells an agent when and how to log
- [x] #5 npm run check passes
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Write the store README and the tool; add the test; add the skill; run npm run check; commit locally.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Added observations/README.md (TOML header, statuses, privacy), tools/observe.py (new/list/check; contract-heading and tool target resolution; strict dates; control/UTF-8 rejection; empty-parse guard), 16 tests, shared/skills/skill-observer/SKILL.md, /observations/local/ in .gitignore, the README layout line, and the CHANGELOG entry. npm run check: 79 tests, typecheck clean. Review: spec, taste, test, and final clean after two correction rounds. The shared/AGENTS.md activation clause is prepared for the owner's read and not applied.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
The capture loop is built: observations/README.md defines one TOML-headed file per finding; tools/observe.py creates, lists, and validates the store with resolved targets and strict headers; 16 tests cover creation, refusal paths, the broken-scan guard, filters, local/archive scanning, and UTF-8; shared/skills/skill-observer/SKILL.md tells an agent when and how to log. The contract activation clause is ready for the owner's read.
<!-- SECTION:FINAL_SUMMARY:END -->
