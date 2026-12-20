---
id: TASK-47
title: Require missing project checks and tooling to be enabled
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-20T13:55:55Z'
updated_date: '2026-12-20T14:43:35Z'
labels: []
dependencies: []
priority: medium
type: docs
ordinal: 47000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The rig's contract and routed playbooks are the floor in every repository. Repository convention decides style, not whether a required check runs. When a project lacks or disables a required build, lint, typecheck, or test check, flag the gap and enable it before verification instead of skipping the check.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 shared/AGENTS.md states that repository convention decides only style and never waives a contract or routed-playbook rule or required check, and that a missing or disabled required build, check, compiler, linter, typechecker, or test runner is flagged and enabled before verification.
- [x] #2 testing.md owns the missing-check procedure: inspect repository tooling, flag and enable the gap in the plan and Done when command before implementation, and stop and report an unusable environment without recording a skipped check as passed.
- [x] #3 workflow.md step 7 routes a missing or disabled check to testing.md; test-reviewer.md adds V7 and says seven checks.
- [x] #4 tests/rig-verification-rules.test.mjs asserts the rule and routes; CHANGELOG.md has a TASK-47 entry; npm run check and git diff --check pass, and after the owner reads the shared/AGENTS.md diff, state.py sync and check pass.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-47 plan: require missing project checks and tooling to be enabled

## Interpretation

The rig's contract and routed playbooks are the floor in every repository. A repository's convention decides naming, file layout, error style, and imports; it does not waive a rule in the contract or a playbook and does not excuse a required build, lint, typecheck, or test check. When an older repository lacks a required check or has its tooling disabled, the run flags the gap, adds enabling or installing the tooling to the plan and its `Done when` command, and runs the check. When the environment cannot enable the tooling, the run stops and reports the missing check and the reason; it never records a skipped check as passed. "Turn it off properly" in the request is read as "turn it on properly" because the condition is a check not installed or not turned on.

The rule has one authoritative procedure in `testing.md`, one general constraint in `shared/AGENTS.md`, and one route at the workflow verification step. The test reviewer gets one check for a required check left missing or disabled.

## Baseline gate

Before this task starts, `git status --porcelain` shows no changed paths outside the TASK-47 Backlog task file, and TASK-45 and TASK-46 are Done. When either check fails, stop and report the uncommitted paths or open task. Both tasks touch files this task edits (`shared/AGENTS.md`, `.rig/playbooks/workflow.md`, `CHANGELOG.md`), so this task does not mix its changes with either working tree.

## Changes

### Slice A: rules and routing

Files: `shared/AGENTS.md`, `.rig/playbooks/testing.md`, `.rig/playbooks/workflow.md`, `shared/agents/test-reviewer.md`.

1. **`shared/AGENTS.md`**, under `# Scope and code quality`, keep the existing convention bullet ending `keep one way to do a task.` and add after it:

```markdown
- A repository's convention decides style; it does not waive a rule in this
  contract or a routed playbook.
- When a build, check, compiler, linter, typechecker, or test runner the
  repository documents or the change needs is missing or disabled, flag it in
  the plan and enable it before verification; do not skip the check.
```

2. **`.rig/playbooks/testing.md`**, insert after the opening paragraph and before `## Choose the evidence by purpose`:

```markdown
## Enable missing checks

1. **Inspect the repository's tooling.** Read the manifest, config, CI, and
   project scripts for the build, lint, typecheck, and test checks the change
   needs.
2. **Flag and enable a missing or disabled check.** When a check the repository
   documents or the change needs is missing or disabled, name the gap in the
   plan and add installing or enabling it to the plan's steps and the `Done when`
   command before implementation.
3. **Stop on an unusable environment.** When the environment cannot install or
   enable the check, report the missing check and the reason; never record a
   skipped or unavailable required check as passed.
```

3. **`.rig/playbooks/workflow.md`** step 7: replace the sentence `Run the build, lint, typecheck, and test command the repo defines, and report the real output, a failure included.` with:

```markdown
Run the build, lint, typecheck, and test checks the repository documents or the change needs. When one is missing or disabled, follow `{{AGENT_STATE}}/.rig/playbooks/testing.md`. Report the real output, a failure included.
```

Keep every other sentence in step 7 unchanged.

4. **`shared/agents/test-reviewer.md`**:
   - Change `Shipping code is judged by the six checks below.` and `Then judge the evidence on six checks.` to say `seven checks`.
   - Add after V6:

```markdown
- **V7** Report a required build, compile, lint, typecheck, or test check the change leaves missing or disabled. Follow `testing.md`'s missing-check rule.
```

### Slice B: tests and changelog

Files: `tests/rig-verification-rules.test.mjs` (new), `CHANGELOG.md`.

1. New `tests/rig-verification-rules.test.mjs` with one test that asserts:
   - the contract contains both new `# Scope and code quality` bullets from the block above as full sentences after whitespace normalization;
   - `testing.md` contains `## Enable missing checks` and all three procedure steps from the block above as full sentences after whitespace normalization;
   - `workflow.md` step 7 contains the three replacement sentences from the block above as full sentences after whitespace normalization, including the token path `{{AGENT_STATE}}/.rig/playbooks/testing.md`;
   - `test-reviewer.md` contains `Shipping code is judged by the seven checks below.`, `Then judge the evidence on seven checks.`, and the V7 sentence from the block above after whitespace normalization, with its `testing.md` reference.
2. Add at the top of `## [Unreleased]` in `CHANGELOG.md`:

```markdown
### TASK-47 Require missing project checks and tooling to be enabled

- `shared/AGENTS.md` limits repository convention to style and requires a missing or disabled build, check, compiler, linter, typechecker, or test runner to be flagged and enabled before verification; `.rig/playbooks/testing.md` adds the inspect, enable, and blocker procedure.
- `.rig/playbooks/workflow.md` step 7 routes a missing or disabled check to `testing.md`; `shared/agents/test-reviewer.md` adds V7; `tests/rig-verification-rules.test.mjs` asserts the rule.
```

## Slices

Slices: A, B in parallel.

The slices change disjoint files. Both are written from the exact wording in this plan, so B's test can be written beside A and run after both land.

## Review and checks

1. Run `npm run check` and `git diff --check` after both slices land; `npm run check` must exit 0 with every test passing, including the new test, typecheck clean, and observations check clean.
2. Send the whole landed diff to `spec-reviewer`, `taste-reviewer`, `docs-reviewer`, and `test-reviewer` in parallel with 20-turn budgets. `uiux-reviewer` is not triggered. Fix every must-fix and valid minor; run one correction check with an 8-turn budget only to reviewers that raised must-fixes.
3. Present the `shared/AGENTS.md` diff to the user for the sensitive-path read. Only after the user reads and approves, run `python3 -I tools/state.py sync` and `env -u AGENT_STATE_DIR python3 -I tools/state.py check`; both must exit 0.
4. Record TASK-47 notes with slice results, reviewer verdicts, commands, and any waiver; check acceptance criteria 1-4 only when each is proven; set TASK-47 Done through the Backlog CLI; commit locally on the user's go-ahead and report the commit and push state. Do not push without the user's go-ahead.

## Done when

`npm run check` exits 0 and `git diff --check` exits 0 after both slices, `python3 -I tools/state.py sync` exits 0, and `env -u AGENT_STATE_DIR python3 -I tools/state.py check` exits 0 after the owner reads the `shared/AGENTS.md` diff; TASK-47 acceptance criteria 1-4 are checked and the TASK-47 notes are updated.

## Out of scope

- Installing tooling in other repositories during this task; this changes the rig's rules and tests only.
- Changing the existing naming, layout, error-style, or import convention rule.
- Runtime code under `tools/` and `extensions/`.
- Committing or pushing before the owner's sensitive-path read and go-ahead.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
TASK-47 implementation notes

Slices landed:
- Slice A: shared/AGENTS.md (two Scope and code quality bullets: repository convention decides style alone and cannot waive a contract or routed-playbook rule; a missing or disabled required check is flagged and enabled before verification), .rig/playbooks/testing.md (new ## Enable missing checks procedure with inspect, flag/enable, and stop steps), .rig/playbooks/workflow.md step 7 (routes missing or disabled checks to the token path for testing.md), shared/agents/test-reviewer.md (seven-check wording and V7).
- Slice B: tests/rig-verification-rules.test.mjs (new) asserts the contract bullets, testing procedure, workflow step 7 sentences and token path, seven-check wording, and V7; CHANGELOG.md adds the TASK-47 entry under [Unreleased].
- Tests scope the contract to # Scope and code quality, testing steps to ## Enable missing checks, and reviewer checks to the check-list slice; they assert the existing convention bullet is retained and the old workflow step 7 sentence is absent.

Review wave:
- spec-reviewer: clean; 6 of 20 turns, ~1.0 min, no timed-out commands; no findings.
- taste-reviewer: clean; 5 of 20 turns, ~1.5 min, no timed-out commands; 4 minors fixed: imperative wording for the convention bullet, plan mechanics kept in testing.md only, V7 names the ## Enable missing checks heading, and V7 uses the workflow tool list.
- docs-reviewer: clean; 4 of 20 turns, ~0.7 min, no timed-out commands; no findings.
- test-reviewer: clean; 10 of 20 turns, ~1.9 min, no timed-out commands; 2 minors fixed: negative assertion against the old step 7 sentence, and section-scoped assertions plus retention of the existing convention bullet.
- No must-fix was raised, so no correction check was needed.

Verification:
- `npm run check` exit 0 after final fixes: 159 tests pass, 0 fail, tsc --noEmit clean, observations: 1 file(s), 0 problem(s).
- `git diff --check` exit 0.
- Owner read the shared/AGENTS.md diff and replied "yes push too".
- `python3 -I tools/state.py sync` exit 0: Rendered 18 files into pi.
- `env -u AGENT_STATE_DIR python3 -I tools/state.py check` exit 0: state-check-passed.
- TASK-47 task file and the six changed files staged; one local commit; push performed on the owner's explicit go-ahead.

Written by: implementer, 2 slices, 6 files. spec-reviewer: clean. taste-reviewer: clean. docs-reviewer: clean. test-reviewer: clean.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
TASK-47 is complete: shared/AGENTS.md limits repository convention to style and requires missing or disabled required checks to be flagged and enabled before verification; testing.md owns the inspect/enable/stop procedure; workflow step 7 routes to it; test-reviewer adds V7 and seven-check wording. The new rig-verification-rules test, CHANGELOG entry, 159 passing tests, diff check, sync, and state check all pass. Pushed on the owner's explicit "yes push too" go-ahead.
<!-- SECTION:FINAL_SUMMARY:END -->
