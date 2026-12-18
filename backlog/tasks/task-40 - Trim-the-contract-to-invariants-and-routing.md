---
id: TASK-40
title: Trim the contract to invariants and routing
status: To Do
assignee: []
created_date: '2026-12-18T04:00:34Z'
labels: []
dependencies: []
priority: medium
type: docs
ordinal: 40000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
shared/AGENTS.md is 31 KB and carries procedure that playbooks could hold. Shrinking it to invariants and routing is a sensitive-path change: the user reads the diff before it lands. Do not start until the user has read it.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 shared/AGENTS.md holds only invariants and routing; procedure lives in playbooks
- [ ] #2 The user has read the diff before it lands
<!-- AC:END -->
