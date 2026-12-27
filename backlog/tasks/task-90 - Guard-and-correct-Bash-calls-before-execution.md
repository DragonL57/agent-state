---
id: TASK-90
title: Guard and correct Bash calls before execution
status: Done
assignee: []
created_date: '2026-12-27T08:27:02Z'
updated_date: '2026-12-27T08:40:37Z'
labels: []
dependencies: []
ordinal: 85000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Enable refuse_call in agent-rig: pre-execution bash syntax and policy validation with fail-closed bash -n, destructive/root-traversal blocking, bounded tool refusals, and use-edit-tools tell to correct cheap-model shell mistakes in one turn.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Malformed bash blocked before execution with parser reason
- [x] #2 Destructive and broad root-traversal commands blocked with owner-gate reason
- [x] #3 Style refusals bounded at 5/session, 1 per unresolved state; safety denials always block
- [x] #4 tsc and expanded check.mjs pass; docs aligned
<!-- AC:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Pre-execution Bash guard in guard.ts with fail-closed bash -n on stdin, tokenizer-based destructive and root-traversal policy (wrappers, quoted flags, heredocs covered), redact.ts shared redaction, refuse_call enabled, 21 check groups, docs aligned.
<!-- SECTION:FINAL_SUMMARY:END -->
