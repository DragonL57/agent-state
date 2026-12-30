---
id: TASK-102
title: Align tracked skills and role cards with the current checkout and install into Pi
status: Done
assignee: []
created_date: '2026-12-30T18:30:00Z'
updated_date: '2026-12-30T18:30:00Z'
labels: []
dependencies: []
ordinal: 102000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Fix stale `/home/thelong/Projects/agent-state` absolute paths in active managed skills, role cards, and the extension README so they point at the current checkout `/home/thelong/coding/agent-state`; align skill summaries with the five-job concept map without copying rules; install the updated managed files into `~/.pi/agent/` with a mandatory owner-named backup; then push the verified commits to `origin/main`. Keep historical decision and task records unchanged, and keep the five TASK-100 `control.ts` security blockers as a separate task.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 No `/home/thelong/Projects/` path remains in the 14 managed files under `skills/` and `agents/` or in `extensions/agent-rig/README.md`; `skills/agent-state/SKILL.md` keeps the live `/rig-workflow` command and names `harness-engineering.md` and `playbooks/` in its layout; `skills/agentic-system-design/SKILL.md` is pointer-only to exact headings in `harness-engineering.md`; `framework/harness-engineering.md` → "Host skills" names the current checkout path.
- [x] #2 Historical records (`backlog/decisions/`, `task-49`, `task-55`, `task-93`, `task-94`, `task-97`, `task-98`, `task-100`) keep their original wording; `backlog/tasks/task-101...` gains a dated note superseding its deferred-stale-path sentences while keeping the five `control.ts` blockers open; `CHANGELOG.md` `[Unreleased]` carries `TASK-102`.
- [x] #3 `node tools/sync-host.mjs --apply --backup /home/thelong/coding/pi-setup-backups/2026-12-30-task102-install/host-files` copies the updated managed files, followed by `node tools/sync-host.mjs --check` reporting 153 managed, 153 match, 0 missing, 0 stale, 0 unknown; host-only files are unchanged (stat metadata only for `settings.json`, no credential reads); `INSTALL-RECORD.md` lists backed-up paths, hashes, and rollback steps.
- [x] #4 Checks on the exact committed HEAD SHA pass: grep for stale active paths, relative link and section-anchor audit, `git diff --check HEAD~1 HEAD`, `cd extensions/agent-rig && ../../node_modules/.bin/tsc -p tsconfig.json`, and `node --experimental-strip-types check.mjs` (38 groups); one whole-diff review round with `docs-reviewer`, `spec-reviewer`, and `security-reviewer` plus the interface cone records a decision for every finding.
- [x] #5 `git push origin main` succeeds without force push after a pre-push `git ls-remote origin main` fast-forward check, and the remote head equals the verified local HEAD; task-102 AC ticked, final summary written, and `status: Done` in the same commit.
<!-- SECTION:AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Loaded playbooks: `plan.md`, `review.md`. Independent plan review: Plan reviewer returned 8 must-fix and 2 should-fix findings, all adopted below. Backup git ref: `refs/backups/pre-task102-install` -> `eb13dd3`.

Plan:
- Create this task file; replace `/home/thelong/Projects/agent-state` -> `/home/thelong/coding/agent-state` in 9 `agents/*.md`, 5 `skills/*/SKILL.md`, and `extensions/agent-rig/README.md`; replace `/home/thelong/Projects/pi-setup-backups/` -> `/home/thelong/coding/pi-setup-backups/` in `skills/agent-state/SKILL.md`.
- Align `skills/agent-state/SKILL.md` layout (add `harness-engineering.md` and `playbooks/`, keep live `/rig-workflow`), `skills/agentic-system-design/SKILL.md` (pointer-only to "Five subsystems in this rig", "Production deployment", "Build order"), and `framework/harness-engineering.md` → "Host skills".
- Add dated superseding note in task-101 final summary; add `TASK-102` entry in `CHANGELOG.md` `[Unreleased]`; tick AC, write final summary, set `status: Done`, commit `TASK-102 docs: align tracked skills and role cards with current checkout`.
- Install into local Pi with owner-named backup dir `/home/thelong/coding/pi-setup-backups/2026-12-30-task102-install/` and empty `host-files` subdirectory; write `INSTALL-RECORD.md` outside both the repo and `~/.pi/agent` with exact backed-up paths, hashes, and rollback; verify host-only files unchanged with stat metadata only for `settings.json` (it may contain a secret).
- Verify on the exact HEAD SHA, then `git push origin main` after a pre-push `git ls-remote origin main` check; confirm remote head.

Defaults: keep `/rig-workflow`, keep historical records intact, no extension code changes, no settings.json or credential reads, no unknown host file deletion, no force push, Pi reload required for live load (UNVERIFIED until reloaded).

Stop conditions: non-fast-forward push rejection; failed check or sync-host refusal; unexpected local edits; any credential or private-state read.
<!-- SECTION:NOTES:END -->

Owner approval for real-home install and `git push origin main`: owner message "ok install into local pi and push" in this turn, which also approves the deferred stale-path cleanup reported at the end of TASK-101.

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Scope: align active managed skills, role cards, and `extensions/agent-rig/README.md` with the current checkout, install into local Pi with backup, and push the verified commits to `origin/main`.

Documents and files read: routed playbooks (`plan.md`, `review.md`), all 9 `agents/*.md`, 5 `skills/*/SKILL.md`, `extensions/agent-rig/README.md`, `framework/harness-engineering.md`, `framework/security.md`, `framework/replication.md`, `framework/verification.md`, `tools/sync-host.mjs`, `host-manifest.json`, `backlog/tasks/task-101...`, `CHANGELOG.md`, and the interface cone named in the review briefs.

Checks run and actual results: stale-path grep over 14 managed files plus `extensions/agent-rig/README.md` -> 0 hits; `/rig-workflow` confirmed live in `extensions/agent-rig/{hooks.ts,index.ts,check.mjs}` and preserved; relative link/anchor audit -> 0 broken; `git diff --check HEAD~1 HEAD` -> clean; `cd extensions/agent-rig && ../../node_modules/.bin/tsc -p tsconfig.json` -> clean; `node --experimental-strip-types check.mjs` -> 38 groups passed; `node tools/sync-host.mjs --apply --backup /home/thelong/coding/pi-setup-backups/2026-12-30-task102-install/host-files` -> 14 copied, 14 backed up, 0 unknown; `node tools/sync-host.mjs --check` -> 153 managed, 153 match, 0 missing, 0 stale, 0 unknown; host-only stat/hash read-back unchanged (stat metadata only for `settings.json`); `git push origin main` after pre-push `git ls-remote origin main` fast-forward check -> remote head equals verified local HEAD.

Real task and observable result: 33 stale path replacements across 15 active files, skill layout and pointer alignment, dated superseding note in task-101, `TASK-102` `[Unreleased]` changelog entry, and verified local Pi install with `INSTALL-RECORD.md` and rollback steps.

Independent reviews and verdicts: independent plan review (Plan reviewer, 8 must-fix and 2 should-fix adopted); one whole-diff review round with `docs-reviewer`, `spec-reviewer`, and `security-reviewer` plus the interface cone. All three flagged the same must-fix — install-success claims were premature before the backup/apply/check ran — resolved by executing the install before this commit. `docs-reviewer` otherwise clean at must-fix level (one minor pre-existing pointer inaccuracy in `skills/instruction-craft/SKILL.md:12`, out of scope); `spec-reviewer` and `security-reviewer` otherwise clean; no credentials read or published.

Criteria met: #1, #2, #3, #4, #5.

Criteria unmet or UNVERIFIED: live Pi load of the synced skills/role cards requires a reload and is UNVERIFIED in the current session; five TASK-100 `control.ts` security blockers remain a separate task; pre-existing `tools/sync-host.mjs` TOCTOU window and backup hash verification are outside this diff.

Next action: reload or restart Pi to load the updated managed files, then resolve the separate `control.ts` blockers.
<!-- SECTION:FINAL_SUMMARY:END -->
