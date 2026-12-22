---
id: TASK-54
title: Fix the HARNESS.md decisions path and check named clone paths
status: Done
assignee: []
created_date: '2026-12-22T01:23:49Z'
updated_date: '2026-12-22T01:31:40Z'
labels: []
dependencies: []
priority: low
ordinal: 53000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
HARNESS.md's settled note puts the decisions directory at {{AGENT_STATE}}/decisions/, but the repository keeps decisions in backlog/decisions/. Fix the path and add a regression test that every clone path HARNESS.md names exists, then resolve and archive the observation that reported the gap.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 HARNESS.md and docs/rendering.md name {{AGENT_STATE}}/backlog/decisions/ for the decisions directory
- [x] #2 tests/rig-routing.test.mjs asserts every {{AGENT_STATE}}/<path> HARNESS.md and docs/rendering.md name exists in the tracked tree; the test fails before the doc edits and passes after
- [x] #3 CHANGELOG.md carries the TASK-54 entry under [Unreleased]; npm run check exits 0; state.py sync and state.py check exit 0
- [x] #4 observations/local/20261221T150031Z-shared-harness-md-points-decisions-at-the-clone-instead-of-b.md is resolved done with the landing commit, archived, and tools/observe.py check reports 0 problems
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-54 plan

Goal: fix the stale decisions path in `HARNESS.md` and `docs/rendering.md` and add a regression check that every clone path they name exists in the tracked tree.

## Routes used

`docs.md` (recorded settled choice), `testing.md` (failing-first regression check), `writing.md` (prose edits). No product, architecture, or UI sketch; no security trigger (doc and test only).

## Plan-review outcomes (spec-reviewer, 7 of 12 turns, changes needed)

- Fixed must-fix: TASK-54 priority set to Low through Backlog.
- Fixed minor: the test regex uses `[^`\s]+` and strips trailing punctuation, so dot-leading paths match and a sentence period does not become part of the path.
- Fixed minor: the test checks the tracked tree with `git ls-files` instead of `existsSync`, so an ignored local `decisions/` directory cannot make it pass before the fix.
- Fixed minor: the plan notes that `observations/local/` is gitignored, so the observation file and its archive move are untracked and no resolution commit is made; `tools/observe.py check` still runs.
- Fixed minor: the plan carries its `Slices:` line.
- Applied user-decision default (A): `docs/rendering.md:45` carries the same stale claim, so its line is fixed in the same commit and covered by the test. The user could say "leave docs/rendering.md" to revert to option B.

## Files

- `tests/rig-routing.test.mjs`: one new test and a `spawnSync` import.
- `HARNESS.md`: change the settled `{{AGENT_STATE}}/decisions/` path to `{{AGENT_STATE}}/backlog/decisions/`.
- `docs/rendering.md`: change the `{{AGENT_STATE}}/decisions/` path to `{{AGENT_STATE}}/backlog/decisions/`.
- `CHANGELOG.md`: TASK-54 entry under `[Unreleased]`.
- `backlog/tasks/task-54 ...`: work item created through Backlog.
- `observations/local/20261221T150031Z-shared-harness-md-points-decisions-at-the-clone-instead-of-b.md`: resolved via `tools/observe.py resolve` and archived; the directory is gitignored, so the move is untracked and makes no commit.

## Steps

1. `tests/rig-routing.test.mjs`: add the test and watch it fail on the current `{{AGENT_STATE}}/decisions/` in `HARNESS.md`.
2. `HARNESS.md`: fix the path; watch the test then fail on `docs/rendering.md`.
3. `docs/rendering.md`: fix the path and watch the test pass.
4. `CHANGELOG.md`: add the TASK-54 entry.
5. Run `npm run check`.
6. Review round: baseline `spec-reviewer` + `taste-reviewer`; `test-reviewer` (tests changed); `docs-reviewer` (documented rule changed).
7. Run `python3 -I tools/state.py sync` and `python3 -I tools/state.py check` (HARNESS.md is rendered to the pi home; docs/rendering.md stays in the clone).
8. Land one commit; resolve the observation with that commit sha and archive it; run `tools/observe.py check`.

Slices: A only, because one small HARNESS.md and docs/rendering.md edit with its test, changelog, and observation resolution.

## Literal text

Imports in `tests/rig-routing.test.mjs`: add `import { spawnSync } from "node:child_process";` after the `node:assert/strict` import.

Test inserted before the `workflow and reviewing use only token paths, and bare short names follow a read line` test in `tests/rig-routing.test.mjs`:

```js
test("every clone path HARNESS.md and docs/rendering.md name exists in the tracked tree", () => {
	for (const file of ["HARNESS.md", "docs/rendering.md"]) {
		const paths = [...read(file).matchAll(/\{\{AGENT_STATE\}\}\/([^`\s]+)/g)].map((match) =>
			match[1].replace(/[.,;:]+$/, ""),
		);
		assert.ok(paths.length > 0, `${file} names no clone path`);
		for (const path of paths) {
			const listed = spawnSync("git", ["-C", repoRoot, "ls-files", "--", path], { encoding: "utf8" });
			assert.equal(listed.status, 0, `git ls-files failed for ${file} path ${path}: ${listed.stderr}`);
			assert.ok(listed.stdout.trim() !== "", `${file} names a missing tracked path: ${path}`);
		}
	}
});
```

`HARNESS.md` line 23 change:
- before: `` `decisions/` lives in the clone, at `{{AGENT_STATE}}/decisions/`. ``
- after: `` `decisions/` lives in the clone, at `{{AGENT_STATE}}/backlog/decisions/`. ``

`docs/rendering.md` line 45 change:
- before: `` `decisions/` lives in the clone at `{{AGENT_STATE}}/decisions/`. ``
- after: `` `decisions/` lives in the clone at `{{AGENT_STATE}}/backlog/decisions/`. ``

`CHANGELOG.md` entry:

```markdown
### TASK-54 Fix the HARNESS.md decisions path and check named clone paths

- `HARNESS.md` and `docs/rendering.md` point the decisions directory at `{{AGENT_STATE}}/backlog/decisions/`, and `tests/rig-routing.test.mjs` asserts every `{{AGENT_STATE}}/<path>` path they name exists in the tracked tree.
```

## Assumptions and defaults

- One small doc edit plus one focused regression check, as the observation proposes; no other HARNESS.md item touched.
- Task code TASK-54 from Backlog; CHANGELOG entry follows the repo convention for docs tasks.
- The observation is resolved `done` with the landing commit and archived; its local file and archive move stay untracked.
- Priority is Low.

## Out of scope

- Other HARNESS.md open items (pi drift coverage, `npm pack` shipping `shared/`).
- Changes to `docs.md` or the decisions folder.

## Done when

`npm run check`, `python3 -I tools/state.py sync`, `python3 -I tools/state.py check`, and `tools/observe.py check` exit 0; the test fails before the doc edits and passes after; the observation is resolved done and archived with the commit sha.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Automatic upgrade pass for open observation observations/local/20261221T150031Z-shared-harness-md-points-decisions-at-the-clone-instead-of-b.md (target playbook:docs, kind gap) after the TASK-53 commit cddd388. Gates: evidence is the docs-reviewer report plus failing ls of decisions/ while backlog/decisions/ exists and docs.md:11 names backlog/decisions/; one small doc edit plus one focused check; HARNESS.md and tests/rig-routing.test.mjs are outside the sensitive-path list; a regression test fails before and passes after; one lesson. Plan written to /tmp/task-54-plan.md and attached.

Plan review (spec-reviewer, 7 of 12 turns, changes needed): fixed must-fix (priority set to Low through Backlog); fixed minors (regex trimmed and dot-leading paths matched; test checks the tracked tree with git ls-files so an ignored local decisions/ cannot pass; observations/local is gitignored so no resolution commit; Slices line added). User decision docs/rendering.md:45 carries the same stale claim; applied recommended default (A), fix that line in the same commit and cover both files in the test; user could say leave docs/rendering.md to pick option B.

Verification evidence: failing-first — new test failed 'HARNESS.md names a missing tracked path: decisions/' before the HARNESS.md edit, then 'docs/rendering.md names a missing tracked path: decisions/' before the rendering.md edit; after both edits node --test tests/rig-routing.test.mjs passes 9/9. npm run check exits 0 (214 tests pass, 0 fail; tsc --noEmit clean; tools/observe.py check: 2 files, 0 problems). state.py sync rendered 20 files, exit 0; state.py check exit 0.

Review report:
- Plan review (spec-reviewer, 7 of 12 turns, 2.1 min): changes needed; fixed priority Low, safer regex, tracked-tree check via git ls-files, untracked observations/local noted, Slices line, and the docs/rendering.md default A fix. Correction check (3 of 8 turns, 0.3 min): clean.
- Diff round: spec-reviewer 8/20 turns, 0.8 min, clean; taste-reviewer 5/20 turns, 0.6 min, clean; test-reviewer 5/20 turns, 1.1 min, clean with 1 minor fixed (literal {{AGENT_STATE}}/backlog/decisions/ assertion added); docs-reviewer 7/20 turns, 0.8 min, clean. No timed-out commands.
- Fresh reads after the minor fix (8-turn budget): spec-reviewer 2/8, 0.1 min, clean; taste-reviewer 2/8, 0.2 min, clean; test-reviewer 2/8, 0.2 min, clean; docs-reviewer 2/8, 0.1 min, clean.
- User decision docs/rendering.md:45: applied default A (fix the line in the same commit, covered by the test); user could say leave docs/rendering.md to pick option B.

Landed in commit dcf6ca0. Observation resolved done with --commit dcf6ca0 and archived; observations/local/ is gitignored so the archive move is untracked. tools/observe.py check: 2 file(s), 0 problem(s).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Fixed the stale decisions clone path in HARNESS.md and docs/rendering.md (both now name {{AGENT_STATE}}/backlog/decisions/) and added a regression test in tests/rig-routing.test.mjs asserting both files name the tracked backlog/decisions path and every {{AGENT_STATE}}/<path> they name exists in the tracked tree. npm run check passes (214 tests); state.py sync and state.py check exit 0; the observation is resolved done with landing commit dcf6ca0 and archived.
<!-- SECTION:FINAL_SUMMARY:END -->
