---
id: TASK-98
title: Detect and block complex bash inline
status: Done
assignee: []
created_date: '2026-12-29T16:30:00Z'
updated_date: '2026-12-29T16:30:00Z'
labels: []
dependencies: []
ordinal: 98000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Agents keep attempting complex, script-like commands in the `bash` tool. Add a `bash-complex` safety detection in `extensions/agent-rig/guard.ts` that refuses execution before side effects and warns that the command looks like a complex dangerous script, directing the agent to write a script file with the write tool and review it before running. Keep short one-liners and existing benign fixtures allowed, and prove the behavior with a behavioral check group.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 `validateBash` returns a `bash-complex` safety verdict (`safety: true`, always blocked under `bash-guard`) for script-like commands by structure and size: >10 meaningful lines, >4 KiB, >8 shell segments or operators, loop/function control keywords, multi-line or chained conditionals, and large embedded interpreter scripts (`-c`/`-e`/`-r`, `eval`, heredocs fed to an interpreter).
- [x] #2 The refusal reason names the complexity trigger, warns that this is a complex dangerous script for the bash tool, and tells the agent to write a script file with the write tool, review it first, then execute the file as one short command.
- [x] #3 Existing benign commands (short chains, quoted metacharacters, 3-line `cat` heredocs, `python3 -c 'print(1)'`, source-write owner-gate cases) still pass `bash-complex` unchanged; destructive and root-traversal owner gates keep priority.
- [x] #4 `extensions/agent-rig/check.mjs` group 36 proves both complex refusals and benign allowances through `tool_call`, including safety-denial behavior after the style-refusal budget exhausts and a 256 KiB hot-path latency bound; `node --experimental-strip-types check.mjs`, `cd extensions/agent-rig && ../../node_modules/.bin/tsc -p tsconfig.json`, `node tools/sync-host.mjs --check`, and `git diff --check` pass on the current revision.
- [x] #5 Docs and CHANGELOG under `[Unreleased]` carry `TASK-98` and the 36-group count, with no false links.
<!-- SECTION:AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Created this task before editing using the derived next code TASK-98. Independent plan review, spec/security/test review on the whole diff, and a final security verification ran; accepted must-fixes applied in one pass: combined `-lc`/`-ec` flags, command-position-only `interpreterScript`, POSIX `name() { ... }` functions, `source`/`.`/`eval` heredocs, here-strings, process substitution, `env -S`, `exec`/`builtin` wrappers, `bash-complex` priority over the capped `cd;` style rule, line-scoped heredoc feeding, and comment-aware operator counting. Host skill synced with backup in `/home/thelong/Projects/pi-setup-backups/2026-12-29-strict-backlog/skills-task98`.

Review-fix pass under this same task (no new task code): linear `allInlineScripts` + command-position `commandScripts` removed the O(W²) per-word scan (~115 s → ~175 ms on 256 KiB) and restored `-e`/`-r` interpreter scripts and nested destructive-script inspection under unlisted prefixes; added `xargs`/`find -exec`, wrapper, `env -S` line continuation, `$(...)` script arguments, fd-redirected and output process substitution, `printf … | source /dev/stdin`, chained single-branch `if`, and comment-aware segment coverage; refusal now names the bash tool with less repetition. Group 36 gained 13 complex and 1 benign regression cases plus the latency bound.

Final confirmation review on commit `028607d` (spec/test reviewers plus 22 bypass probes): no must-fix defects; closed the minor vacuous latency assertion by creating a real `backlog/config.yml` fixture for the timed `evaluateBacklogCommit` call and added a `TASK-999` missing-task-file assertion in group 35.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Scope: detect and refuse script-like inline bash before execution with a write-file-and-review remedy.
Documents and files read: `extensions/agent-rig/guard.ts`, `hooks.ts`, `check.mjs`, `README.md`, `framework/harness.md`, `framework/workflow.md`, `framework/security.md`, `skills/agent-state/SKILL.md`, `CHANGELOG.md`, `~/.pi/agent/HARNESS.md`, `backlog/tasks/task-98 - Detect-and-block-complex-bash-inline.md`, and the plan/security/spec/test reviews.
Checks run and actual results: `node --experimental-strip-types check.mjs` -> `agent-rig: 36 groups passed` (38 complex refusals, 14 benign allowances in group 36, 256 KiB hot-path ~175 ms); `cd extensions/agent-rig && ../../node_modules/.bin/tsc -p tsconfig.json` clean; `node tools/sync-host.mjs --check` -> 153 managed, 153 match, 0 missing, 0 stale, 0 unknown; `git diff --check` clean.
Real task and observable result: `validateBash` returns the `bash-complex` safety verdict (`safety: true`, dispatched under `bash-guard`, not a `RIG_RULES` entry) after destructive/root-traversal owner gates and before the capped `cd;` style check, with a refusal naming the trigger, warning that the bash tool refuses a complex dangerous script, and directing the agent to write a script file, review it, then run the file; group 36 proves complex refusals, benign allowances, priority ordering, uncapped safety after style-budget exhaustion, and linear hot-path latency.
Independent reviews and verdicts: Plan reviewer (5 findings adopted), spec/security/test/docs/taste/performance reviewers on both landed commits, a security verification of the first fix pass (6 must-fix findings, all applied), and 22 concrete bypass/allowance probes on the current revision; accepted must-fixes applied and verified.
Criteria met: #1, #2, #3, #4, #5.
Criteria unmet or UNVERIFIED: live refusal efficacy inside a fresh Pi session is UNVERIFIED; aliases, variable-built command names, and encoded/dynamic stdin delivery remain outside the zero-dependency parser (documented ceiling in `extensions/agent-rig/README.md`, requires OS containment); a pre-existing command-wide `interpreterPipe` false refusal in `policyReason` is noted as residual.
Next action: owner verification in the active session after `/reload`; optional cleanup of the pre-existing `policyReason` heredoc-pipe scoping.
<!-- SECTION:FINAL_SUMMARY:END -->
