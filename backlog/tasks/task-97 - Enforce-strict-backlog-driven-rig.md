---
id: TASK-97
title: Enforce strict backlog-driven rig
status: Done
assignee: []
created_date: '2026-12-29T15:00:00Z'
updated_date: '2026-12-29T15:00:00Z'
labels: []
dependencies: []
ordinal: 97000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Restore strict backlog-driven work in this repository. TASK-84 dropped the rule that `backlog/` owns every code change, leaving the skip-commit fallback in the contract; commits TASK-95 and TASK-96 have no task records. One canonical rule in `framework/workflow.md` owns backlog task creation, acceptance criteria, commit codes, and hand off; every other document links to it. Enforce the commit-code rule at the runtime hook layer with token-based parsing and a behavioral check.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 `framework/workflow.md` owns the strict backlog rule: when `backlog/config.yml` exists, every code change starts from a task file under `backlog/tasks/` with a derived task code, description, and acceptance criteria before the first edit; hand off records final summary, evidence, and status Done; the local commit subject starts with that code. No skip-commit fallback for backlog repos.
- [x] #2 Every other document that named backlog or commit codes links to that single home and contains no contradictory optional-record or skip-commit wording; `framework/README.md`, `framework/harness.md`, root `AGENTS.md`, `CONTRIBUTING.md`, `README.md`, `skills/agent-state/SKILL.md`, `extensions/agent-rig/README.md`, `~/.pi/agent/AGENTS.md`, and `~/.pi/agent/HARNESS.md` are aligned.
- [x] #3 `extensions/agent-rig/backlog.ts` derives the next task code from `backlog/config.yml` `task_prefix`, frontmatter `id:` in `backlog/tasks/*.md`, and `pi.exec("git", ["log", "--format=%s", "-n", "200"])`, and validates a task file's id/filename, status, acceptance criteria, and final summary when Done; `/rig-task-code` wires derivation to `pi.exec("git", ["log", "--format=%s", "-n", "200"])`.
- [x] #4 `extensions/agent-rig/guard.ts` exports token-based `commitSubjects(command)` built on `parseShell`, `extractHeredocs`, and `allInlineScripts`; `extensions/agent-rig/hooks.ts` adds `backlog-guard` (`refuse_call`), uncapped on `tool_call`, refusing `git commit` when the code is missing or has no matching task file, and no-op in repos without `backlog/config.yml`.
- [x] #5 `extensions/agent-rig/check.mjs` group 35 proves code derivation, task-file validation, commit-subject parsing, guard blocking and allowance, and non-backlog no-op behavior on a synthetic backlog fixture; `tsc -p tsconfig.json`, `node --experimental-strip-types check.mjs`, `node tools/sync-host.mjs --check`, and `git diff --check` pass on the current revision.
- [x] #6 CHANGELOG entry under `[Unreleased]` carries `TASK-97`; pre-edit copies of `~/.pi/agent/AGENTS.md` and `~/.pi/agent/HARNESS.md` sit in `/home/thelong/Projects/pi-setup-backups/2026-12-29-strict-backlog/`; TASK-95 and TASK-96 are recorded as historical pre-fix exceptions.
<!-- SECTION:AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Created this task before editing (derived as TASK-97 from task files ≤94 and git subjects ≤96). Independent plan review and three review rounds (security, spec, test) plus a follow-up security verification ran on the whole diff; accepted must-fixes were applied in one pass: fail-closed git global/wrapper flag, env assignment, heredoc, stdin-to-interpreter, command-substitution, shell-function, and git-alias forms; parent-directory backlog root resolution; owner gate on `backlog/config.yml` writes and symlinks; secret redaction; runtime `/rig-task-code` wiring via `pi.exec`. Pre-edit host contract backups: `/home/thelong/Projects/pi-setup-backups/2026-12-29-strict-backlog/`. TASK-95 and TASK-96 are historical pre-fix exceptions with no task files.

Review-fix pass under this same task (no new task code): narrowed `writesBacklogConfig` to mutation targets with `cd` tracking (including `cd --` and subshell fail-closed, in-place `perl`/`ruby`/`awk`); fail-closed `commitSubjects` on external wrappers with quoted `git`; linear `allInlineScripts` restoring nested destructive-script inspection and `-e`/`-r` coverage; `findBacklogRoot` git-root boundary and symlink checks on `backlog` and `backlog/tasks`; removed subject echo and doubled rule name; repaired `skills/agent-state/SKILL.md` link for the synced host skill; aligned `~/.pi/agent/AGENTS.md` and `HARNESS.md` wording; added group 35 regression cases and restored `execResult` in the check fixture; added review-fix continuity rule to `framework/workflow.md` and observation `observations/2026-12-29-review-fixes-stay-under-the-same-task.md`.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Scope: restore strict backlog-driven work across the canonical rule home, host contract, docs, and runtime guard.
Documents and files read: `framework/workflow.md`, `framework/README.md`, `framework/harness.md`, `framework/harness-engineering.md`, `framework/security.md`, `framework/design.md`, `framework/playbooks/README.md`, `framework/playbooks/plan.md`, `framework/playbooks/review.md`, root `AGENTS.md`, `CONTRIBUTING.md`, `README.md`, `CHANGELOG.md`, `~/.pi/agent/AGENTS.md`, `~/.pi/agent/HARNESS.md`, `skills/agent-state/SKILL.md`, `extensions/agent-rig/*`, `backlog/config.yml`, `backlog/tasks/task-94 - Add-native-web-search-and-remove-upstream-compaction.md`, and git history.
Checks run and actual results: `node --experimental-strip-types check.mjs` -> `agent-rig: 36 groups passed` (including 256 KiB hot-path latency < 1500 ms, measured ~175 ms); `cd extensions/agent-rig && ../../node_modules/.bin/tsc -p tsconfig.json` clean; `node tools/sync-host.mjs --check` -> 153 managed, 153 match, 0 missing, 0 stale, 0 unknown; `git diff --check` clean; live `evaluateBacklogCommit` on this checkout blocks a code-less subject and allows `TASK-97 feat: align backlog config docs`, `cat backlog/config.yml`, and `git diff backlog/config.yml`.
Real task and observable result: `framework/workflow.md` → "Backlog owns the work" is the single rule home, including review fixes staying under the same task code; `~/.pi/agent/AGENTS.md` dropped the skip-commit fallback; `backlog.ts` + `commitSubjects` + `backlog-guard` derive, validate, and enforce task codes on `git commit`, including parent-directory cwd, external wrappers, and owner-gating mutations (not reads) of `backlog/config.yml`; `/rig-task-code` derives the next code via `pi.exec`; CHANGELOG and host HARNESS.md record the change.
Independent reviews and verdicts: Plan reviewer (16 findings, all adopted), security/spec/test/docs/taste/performance reviewers on both landed commits, a security verification of the first fix pass (6 must-fix findings, all applied), and 22 concrete bypass/allowance probes on the current revision; accepted must-fixes applied and verified.
Criteria met: #1, #2, #3, #4, #5, #6.
Criteria unmet or UNVERIFIED: live nudge efficacy of the runtime guard in a fresh Pi session is UNVERIFIED; aliases and dynamic command names remain outside the zero-dependency parser (documented ceiling in `extensions/agent-rig/README.md`, requires OS containment).
Next action: implement the owner's complex-bash detection under the next derived code, TASK-98.
<!-- SECTION:FINAL_SUMMARY:END -->
