---
id: TASK-95
title: Add rig diagrams and explicit item lists
status: Done
assignee: []
created_date: '2026-12-28T02:14:59Z'
updated_date: '2026-12-28T02:15:09Z'
labels: []
dependencies: []
ordinal: 95000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Add three SVG diagrams under framework/diagrams/ and embed them in framework/architecture.md and framework/harness.md; spell out grouped rules and the seven-layer order as explicit items; update CHANGELOG.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 #1 Three valid ASCII SVG diagrams embedded with working links
- [x] #2 #2 Grouped rules and layer order listed item by item
- [x] #3 #3 tsc, 23 check groups, link/ASCII checks, git diff --check pass
<!-- AC:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Three SVG diagrams embedded, all grouped rules and seven-layer order listed explicitly, docs and CHANGELOG aligned; tsc, 23 check groups, SVG XML, link, ASCII, and diff checks pass.
<!-- SECTION:FINAL_SUMMARY:END -->

TASK-101 retirement note (2026-12-30): TASK-99 replaced the seven-layer model with five jobs, leaving `framework/diagrams/rig-layers.svg` unembedded; TASK-101 removed the orphan file. This record and the CHANGELOG entries keep their original wording as history.
