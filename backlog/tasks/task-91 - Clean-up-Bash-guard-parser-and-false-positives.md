---
id: TASK-91
title: Clean up Bash guard parser and false positives
status: Done
assignee: []
created_date: '2026-12-27T09:41:31Z'
updated_date: '2026-12-27T10:08:03Z'
labels: []
dependencies: []
ordinal: 86000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Replace ad-hoc tokenizers with one zero-dependency shell parser in guard.ts, fix live false positives (2>&1 use-edit-tools, python3 -c, curl|python3 data pipe), opt-in ShellCheck error gate, two-sided check corpus, aligned docs.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Benign commands (2>&1, python3 -c, curl|python3) pass the guard without false refusal
- [x] #2 One zero-dependency parser drives destructive/root policy and source-write detection while `bash -n` decides syntax; all TASK-90 adversarial cases still block
- [x] #3 Opt-in ShellCheck error gate fails closed with actionable message
- [x] #4 tsc and expanded check.mjs pass; real Pi loads clean; docs aligned
<!-- AC:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Unified shell parser in guard.ts, fixed 2>&1/python3 -c/curl|python3 false positives, added eval and find -exec literal checks, opt-in fail-closed LEAN_HARNESS_SHELLCHECK=1 gate, 22 check groups, docs aligned.
<!-- SECTION:FINAL_SUMMARY:END -->
