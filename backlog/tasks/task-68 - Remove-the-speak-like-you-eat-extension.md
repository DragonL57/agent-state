---
id: TASK-68
title: Remove the speak-like-you-eat extension
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-24T12:03:02Z'
updated_date: '2026-12-24T12:39:25Z'
labels: []
dependencies: []
priority: medium
type: chore
ordinal: 63000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The owner asked to remove the speak-like-you-eat extension from the pi setup. Remove the tracked package entry from pi/settings.json, uninstall it from the host npm tree and host settings through pi remove, sync the tracked subset, and record the change in CHANGELOG.md.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 pi/settings.json no longer lists npm:speak-like-you-eat.
- [x] #2 The host ~/.pi/agent/settings.json, ~/.pi/agent/npm/package.json, ~/.pi/agent/npm/package-lock.json, and ~/.pi/agent/npm/node_modules/.package-lock.json no longer name speak-like-you-eat, the ~/.pi/agent/npm/node_modules/speak-like-you-eat directory is absent, and pi list omits it.
- [x] #3 CHANGELOG.md records the change under [Unreleased] with TASK-68.
- [x] #4 python3 -I tools/state.py check and npm run check pass.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-68 plan: remove the speak-like-you-eat extension

## Context and interpretation

The owner asked to remove the speak-like-you-eat extension from this pi setup. The tracked `pi/settings.json` lists `"npm:speak-like-you-eat"` in `packages`; `tools/state.py sync` merges that additive list into `~/.pi/agent/settings.json` without ever removing host entries. The package is installed under `~/.pi/agent/npm`, and the extension reads global config from `~/.pi/agent/slye.json`.

Removal therefore has two sides: delete the entry from the tracked `pi/settings.json` so sync never re-adds it, and run `~/.pi/agent/bin/pi remove npm:speak-like-you-eat`, which removes the host settings entry and runs npm uninstall in the host npm tree. A plain sync after only the tracked edit leaves the host entry and installed package in place, so the host command is required.

The change touches `pi/settings.json`, a path on the sensitive-path list in `pi/HARNESS.md`; `sync` and the commit wait for the owner's own read of the diff.

In scope: `pi/settings.json`, `CHANGELOG.md`, Backlog TASK-68, the host `pi remove` command, the post-approval sync, and owner-gated origin integration.

Out of scope: changing `tools/state.py` or the additive merge; deleting `~/.pi/agent/slye.json` (left in place and reported, unless the owner asks); removing any other package; code, test, or instruction-file changes.

## Routed playbooks and skills

- `docs.md`: record the removed package in the `[Unreleased]` changelog entry; no documented rule names the package, so no README or decision record changes.
- `writing.md`: plain wording for the changelog line.
- `testing.md`: no shipping code changes; verification is `npm run check`, `state.py check`, and read-back commands.
- `parallel.md`: two files, one unit; the work does not split into parallel units.
- `security.md`: not routed; no authentication, secrets, untrusted input, network exposure, crypto, personal data, or new dependency is touched.

Defaults recorded:

- Include a `CHANGELOG.md` entry because removing a tracked package changes harness behavior; the entry carries `TASK-68`.
- Do not add a regression test; the tracked package list is configuration and existing tests assert only required lean-surface packages.
- Leave `~/.pi/agent/slye.json` untouched by default and report it after removal; the owner can ask for its deletion.
- Run the host `pi remove` only after the owner's read, together with `sync`, so the sensitive-path gate holds before sync and commit.
- The checkout is 1 commit behind `origin/main` (TASK-66 touches `CHANGELOG.md` at the same `[Unreleased]` spot); origin integration needs the owner's gated go-ahead. Without it, `state.py check` exits 1 for behind-origin only and AC #4 stays unmet.

## Files

- `pi/settings.json`: remove the `"npm:speak-like-you-eat"` line from `packages` and the trailing comma on the preceding entry.
- `CHANGELOG.md`: add a `### TASK-68 Remove the speak-like-you-eat extension` entry under `## [Unreleased]`.

## Unit graph

### Graph

```rig-graph
U | files=pi/settings.json,CHANGELOG.md | waits=none | check=npm run check | isolation=shared | turns=20
```

Fan-out: one unit, because the change is one settings removal with its changelog line.

## Steps

1. Edit `pi/settings.json`: drop `"npm:speak-like-you-eat"` from `packages`, leaving the preceding entry without a trailing comma.
2. Edit `CHANGELOG.md`: add the `### TASK-68` entry under `## [Unreleased]` with one bullet naming the tracked entry removal, the host uninstall, and the sync merge behavior.
3. Verify the clone without syncing: run `npm run check` and `git diff --check`; read `pi/settings.json` and `CHANGELOG.md` back and confirm the package entry is absent and the changelog entry is present.
4. Stop for the owner's read of the diff, as the sensitive-path gate requires before sync or commit; ask for the gated origin integration go-ahead.
5. After the owner's read approves: if the owner gives the gated go-ahead, stash the session changes, run `git pull --ff-only`, pop, and resolve the `CHANGELOG.md` `[Unreleased]` overlap with TASK-66 so the checkout reaches `origin/main`. Then run `~/.pi/agent/bin/pi remove npm:speak-like-you-eat`, `python3 -I tools/state.py sync`, and `python3 -I tools/state.py check`; confirm `pi list` omits `speak-like-you-eat`, `~/.pi/agent/settings.json` does not name it, `~/.pi/agent/npm/package.json`, `~/.pi/agent/npm/package-lock.json`, and `~/.pi/agent/npm/node_modules/.package-lock.json` do not name it, no `~/.pi/agent/npm/node_modules/speak-like-you-eat` directory exists, and rerun `npm run check` on the final state. The host runtime log under `~/.pi/agent/npm/node_modules/pi-permission-system/logs/` keeps historical mentions; it is not npm package state. Without the origin go-ahead, record `state.py check` exit 1 from behind-origin as an unmet criterion and stop.
6. Record evidence in the task, mark the task Done when criteria are verified, and land one local commit with the `TASK-68` code.

Done when: `~/.pi/agent/bin/pi list` omits `speak-like-you-eat`, `~/.pi/agent/settings.json` contains no `speak-like-you-eat`, `~/.pi/agent/npm/package.json`, `~/.pi/agent/npm/package-lock.json`, and `~/.pi/agent/npm/node_modules/.package-lock.json` contain no `speak-like-you-eat`, no `~/.pi/agent/npm/node_modules/speak-like-you-eat` directory exists, `pi/settings.json` no longer lists `npm:speak-like-you-eat`, `CHANGELOG.md` has the `TASK-68` entry under `## [Unreleased]`, and both `python3 -I tools/state.py check` and `npm run check` exit 0 after sync and any owner-authorized origin integration.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Plan review round 1 (spec-reviewer, plan only): changes needed; 260.4s, 37 tool uses, 166.5k tokens, Turns: 12 of 12, timed-out commands: none. Must-fix: whole npm tree/lockfile verification missing from step 5 and Done when - fixed in the revised plan. Minors: Done when now covers AC #1 and #3; npm run check reruns after sync - both fixed. User decision: leave ~/.pi/agent/slye.json and report by default - kept.

Plan review round 2 (spec-reviewer, correction check of the revised plan): changes needed; 85.4s, 11 tool uses, 36.3k tokens, Turns: 5 of 8, timed-out commands: none. Must-fix: the revised whole-tree check `grep -R speak-like-you-eat ~/.pi/agent/npm` is unsatisfiable because `~/.pi/agent/npm/node_modules/pi-permission-system/logs/pi-permission-system-debug.jsonl` contains historical matches; keep the named npm state checks (`package.json`, `package-lock.json`, `node_modules/.package-lock.json`, absent `node_modules/speak-like-you-eat` directory) and drop the literal grep clause. All round-1 findings otherwise settled.

Stopped: plan-review must-fix cap reached (two plan-review fail rounds). Options: (1) owner waives a third plan review, applies the reviewer's exact one-line plan correction, and proceeds to implementation; (2) owner revisits the plan/route. Next: owner go-ahead to apply the plan correction and proceed; no repo edits have been made yet.

Owner go-ahead: proceed with option 1; waived a third plan review and the plan applies the round-2 reviewer correction (drop the whole-tree grep, keep the named npm state checks).

Implementation review round 1: spec-reviewer changes needed (210.5s, Turns 7 of 20; must-fix: post-approval procedure cannot reach state.py check exit 0 while the checkout is 1 commit behind origin; minor: AC #2 literal npm tree conflicts with the runtime debug log, CHANGELOG wording implied sync removes host entries - fixed). taste-reviewer clean (55.4s, Turns 5 of 20; minor: CHANGELOG wording vague - fixed). test-reviewer changes needed (293.8s, Turns 9 of 20; must-fix: same behind-origin state.py check unreachable; minor: AC #2 wording - fixed). Fixes: CHANGELOG wording now names the concrete command, host file, and additive-merge behavior; AC #2 now names the npm state files and absent package directory; plan step 5/6 add owner-gated origin integration before the final check, with AC #4 left unmet if the owner withholds the go-ahead.

Implementation review correction checks (budget 8 each): spec-reviewer clean (206.5s, 21 tool uses, 37.8k tokens, Turns 6 of 8); test-reviewer clean (130.0s, 16 tool uses, 44.2k tokens, Turns 8 of 8); taste-reviewer clean (32.9s, 9 tool uses, 27.2k tokens, Turns 4 of 8). All round-1 findings settled; no new findings. Current evidence: npm run check exit 0, git diff --check exit 0, check-plan exit 0; state.py check exits 1 with only the behind-origin line. Sensitive-path read gate reached; host removal, sync, and commit are pending the owner's read.

Verification (2026-12-24): owner approved the sensitive-path diff and the gated pull. `git pull --ff-only` fast-forwarded 6a77f72..e96020a (TASK-66); the CHANGELOG conflict was resolved keeping TASK-68 above TASK-66 under [Unreleased]. `~/.pi/agent/bin/pi remove npm:speak-like-you-eat` exit 0: "removed 1 package in 570ms", "Removed npm:speak-like-you-eat". `python3 -I tools/state.py sync` exit 0: "Rendered 0 files into: pi." `python3 -I tools/state.py check` exit 0. `~/.pi/agent/bin/pi list` exit 0 and omits speak-like-you-eat. Read-backs: ~/.pi/agent/settings.json, ~/.pi/agent/npm/package.json, ~/.pi/agent/npm/package-lock.json, and ~/.pi/agent/npm/node_modules/.package-lock.json contain no speak-like-you-eat; ~/.pi/agent/npm/node_modules/speak-like-you-eat is absent. `npm test` exit 0: 441 tests, 441 pass, 0 fail. `npm run check` exit 0: 441 tests pass, typecheck clean, observations check 10 file(s) 0 problem(s). `git diff --check` exit 0. Leftover ~/.pi/agent/slye.json kept by default and reported. All Done when clauses met after the owner-authorized origin integration.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Removed the speak-like-you-eat extension from the pi setup: dropped `npm:speak-like-you-eat` from the tracked `pi/settings.json` `packages` list and added the `TASK-68` entry under `CHANGELOG.md` `[Unreleased]`. After the owner approved the sensitive-path diff and a gated pull (fast-forward to `origin/main` `e96020a`, resolving the `CHANGELOG.md` overlap with `TASK-66`), ran `~/.pi/agent/bin/pi remove npm:speak-like-you-eat` and `python3 -I tools/state.py sync`.

Verification: `pi remove` exit 0 (1 package removed), `sync` exit 0 (0 files rendered), `state.py check` exit 0, `pi list` omits `speak-like-you-eat`, the host settings and npm state files (`settings.json`, `package.json`, `package-lock.json`, `node_modules/.package-lock.json`) name it nowhere, the `node_modules/speak-like-you-eat` directory is absent, `npm run check` exit 0 (441 tests pass, typecheck clean, observations 0 problems), `git diff --check` exit 0. `~/.pi/agent/slye.json` remains on disk by the recorded default and was reported. No regression test was added because this is configuration removal; the existing tracked-settings tests still pass.
<!-- SECTION:FINAL_SUMMARY:END -->
