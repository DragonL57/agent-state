---
id: TASK-70
title: Add a project AGENTS.md at the repository root
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-24T13:20:00Z'
updated_date: '2026-12-24T13:48:00Z'
labels: []
dependencies: []
priority: medium
type: docs
ordinal: 66000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pi context-file discovery loads AGENTS.md from the agent dir, cwd, and ancestors, but this repository tracks only pi/AGENTS.md, which renders to the global ~/.pi/agent/AGENTS.md. Add a short root AGENTS.md with the repo-specific commands, render boundary, and sensitive-path gate, plus its CHANGELOG entry under TASK-70, after the plan review. The stale /home/thelong/AGENTS.md and the two empty AGENTS.override.md files that shadow it stay untouched.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Repository root AGENTS.md exists, is at most 30 lines, and names the global contract, the render boundary, npm run check, python3 -I tools/state.py check, and the sensitive-path list in pi/HARNESS.md.
- [x] #2 The root file copies no workflow or Git rule text from pi/AGENTS.md; it names Backlog under backlog/tasks/ with task code TASK-<n> and points at the contract for the rule.
- [x] #3 CHANGELOG.md [Unreleased] records the change under TASK-70.
- [x] #4 npm run check and python3 -I tools/state.py check exit 0.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-70 plan: add a project AGENTS.md at the repository root

## Context and interpretation

Pi loads context files from the agent directory, then from the working directory and each ancestor; in each directory the first of `AGENTS.override.md`, `AGENTS.md`, `AGENTS.MD`, `CLAUDE.md`, `CLAUDE.MD` wins, and all found files are concatenated root-down. Reason: pi 1.11.0 `docs/configuration.md` "Context files" and `loadContextFileFromDir` in the installed package. This repository has no root `AGENTS.md`; its only contract is `pi/AGENTS.md`, rendered to `~/.pi/agent/AGENTS.md` as the global contract for every project. A session started in `agent-state` gets the global contract but no repo-specific facts.

The owner approved adding a short root `AGENTS.md`. The research turn also found `/home/thelong/AGENTS.md` is a stale Hermes session protocol (it names `SOUL.md`, `USER.md`, `~/.hermes`, `self-observer`, and an `llm-wiki` CLI), and both `/home/thelong/AGENTS.override.md` and `/home/thelong/Projects/AGENTS.override.md` are empty files that shadow it. Deleting the overrides would revive stale rules in every session under `/home/thelong`, so the plan leaves that file and both overrides untouched and reports it.

## In scope

- A new `AGENTS.md` at the repository root of at most 30 lines.
- The `CHANGELOG.md` `[Unreleased]` entry under TASK-70.
- The Backlog task and the riglog marks.

Out of scope: `/home/thelong/AGENTS.md`, `/home/thelong/AGENTS.override.md`, `/home/thelong/Projects/AGENTS.override.md`, the symlink `/home/thelong/Projects/AGENTS.md`, `pi/AGENTS.md`, playbooks, agents, skills, tests, `tools/state.py`, `README.md`, `pi/HARNESS.md`, `backlog/decisions/`, and every rendered file in `~/.pi/agent`.

## Routed playbooks and skills

- `instruction-craft`: the root file stays a short map: checkable negative constraints, exact commands, no theory, no README-style overview, no rule copied from `pi/AGENTS.md`.
- `writing.md`: plain wording for the changelog line.
- `docs.md`: the new root file is documentation; no recorded decision changes.
- `testing.md`: no shipping code and no test change; the check is the existing suite plus a read-back of the file.
- `parallel.md`: two files, one unit; the instruction file and its changelog line are one deliverable.
- `security.md`: not routed; the file states the existing sensitive-path gate and adds no secret, network, or code behavior.

Defaults recorded:

- Keep workflow, delegation, code-quality, and Git rules in `pi/AGENTS.md`. The root file states repo-specific facts only: the root file's own paths are clone-relative (`.rig/playbooks/`, `docs/`, `backlog/tasks/`, `pi/HARNESS.md`) because a root context file is read raw and not rendered; `{{AGENT_STATE}}` appears only as the rule for `pi/` source files. For the tracker it names Backlog under `backlog/tasks/` and the task code `TASK-<n>` in the commit subject, pointing at `~/.pi/agent/AGENTS.md` for the rule. For the gate it names the sensitive-path list in `pi/HARNESS.md` and points at the contract for the wording.
- Leave `/home/thelong/AGENTS.md` and the two empty overrides untouched and report the stale shadowed file after the commit; deleting or editing host files outside the clone needs the owner's explicit target.
- Record the rationale (root file read in place and not rendered; workflow and Git rules stay in `pi/AGENTS.md`; the host file stays shadowed) in TASK-70 notes only: no new decision file and no `pi/HARNESS.md` edit.
- Add one hermetic-home line: when spawning `tools/state.py` in tests, set `AGENT_STATE_TEST=1` and point `AGENT_PI_HOME` at a temp dir; never run it against the real `~/.pi/agent`.
- No new test: the file is documentation with no logic; the existing suite covers regressions in the files it reads.
- Include a changelog entry because sessions in this repository gain a new always-loaded context file.

## Files

- `AGENTS.md` (new, at most 30 lines): the repository map with checkable one-line constraints: the global contract authority (`~/.pi/agent/AGENTS.md`, rendered from `pi/AGENTS.md`), the `pi/` to `~/.pi/agent` render boundary and `python3 -I tools/state.py sync`, the clone-relative pointers, the `{{AGENT_STATE}}` rule for `pi/` source files, the sensitive-path list in `pi/HARNESS.md`, Backlog under `backlog/tasks/` with task code `TASK-<n>`, the exact commands `npm run check` and `python3 -I tools/state.py check`, the hermetic-home line, the credential-free tracked subsets (`pi/settings.json`, `pi/subagents.json`, `pi/mcp-adapter.json`, `pi/pi-permissions.jsonc`, `pi/bin/pi`), the clone-first package rule (no `files`, `pi` manifest, `peerDependencies`, or `pi-package`/`pi-extension` keywords), and pointers to `docs/design.md`, `docs/rendering.md`, `docs/security.md`, and `.rig/playbooks/`.
- `CHANGELOG.md`: add `### TASK-70 Add a project AGENTS.md at the repository root` under `## [Unreleased]` with one bullet naming the new root file and what it carries.

## Unit graph

### Graph

```rig-graph
U | files=AGENTS.md,CHANGELOG.md | waits=none | check=npm run check | isolation=shared | turns=20
```

Fan-out: one unit, because the new root AGENTS.md and its changelog line are one deliverable.

## Steps

1. Review this plan with `spec-reviewer` at a 12-turn budget before any edit; a second-round must-fix is applied here and recorded as `plan-review --status ok`.
2. Write `AGENTS.md` at the repository root: at most 30 lines, one fact or constraint per line, clone-relative pointers, no rule copied from `pi/AGENTS.md`'s Workflow or Git hygiene sections.
3. Edit `CHANGELOG.md`: add the `### TASK-70` entry under `## [Unreleased]`.
4. Record the ledger marks along the run: `plan`, `plan-review`, `proceed`, then `review` with `--skip invariants,dispatch` and a note that no code ships and the main session writes the two files, then `verify`, `handoff`, and `commit`.
5. Review the landed diff with `spec-reviewer` and `taste-reviewer` in one round at a 20-turn budget each, since the change is two files and above the single-file exemption.
6. Run `npm run check`, `python3 -I tools/state.py check`, and `git add -N AGENTS.md && git diff --check`; read `AGENTS.md` back and confirm the line count is at most 30 and every path and command matches `README.md` and `docs/`.
7. Append the handoff notes, check each acceptance criterion, mark TASK-70 Done, and land one local commit with the `TASK-70` code.

Done when: `AGENTS.md` exists at the repository root with at most 30 lines and the project map, `npm run check` exits 0, `python3 -I tools/state.py check` exits 0, and `git add -N AGENTS.md && git diff --check` exits 0.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Plan review round 1 (spec-reviewer, plan only): changes needed; 560.1s, 32 tool uses, 179.5k tokens, Turns: 8 of 12, timed-out commands: none. Must-fix: AC #1 'short' had no falsifiable bound; Files entry wording let a rule be copied from pi/AGENTS.md (AC #2 conflict); {{AGENT_STATE}} token rule was listed for a root file that is not rendered. Minors: untracked AGENTS.md invisible to git diff --check; Steps omitted the riglog mark sequence and skip cases; exact check commands unnamed; AC #3 bundled changelog and checks. User decisions applied with defaults: rationale stays in TASK-70 notes only (no decision record or HARNESS edit); add one hermetic-home line (AGENT_STATE_TEST=1 plus a temp AGENT_PI_HOME); keep repo-specific facts as one-line checkable constraints. All fixed in the revised plan.

Plan review: round 1 spec-reviewer changes needed (560.1s, 32 tool uses, 179.5k tokens, Turns 8 of 12; 3 must-fix and 4 minors, all fixed in the revised plan); round 2 correction check clean (152.8s, 22 tool uses, 64.0k tokens, Turns 5 of 8).

Implementation review (spec, taste; budgets 20): spec-reviewer changes needed (522.3s, 35 tool uses, 186.7k tokens, Turns 10 of 20; must-fix: the root edit ban was broader than rendered files and named only pi/ and .rig/playbooks/ as rig sources - fixed; minors: the host-only clause was overbroad, the clone-relative path rule was unqualified for sessions started below the root - fixed). taste-reviewer clean, provisional (251.3s, 16 tool uses, 87.5k tokens, Turns 6 of 20; minors: one rule per bullet, condition-first gate and check lines, drop the hand-synced five-path list and the "read in place" contract restatement, split the changelog bullet - all fixed). Spec correction check clean (158.6s, 20 tool uses, 59.7k tokens, Turns 6 of 8). All reviewers were launched in one round; no model substitutions.

Verification: npm run check exit 0 (441 tests, 441 pass, 0 fail; tsc --noEmit clean; observations 3 file(s) 0 problem(s)); python3 -I tools/state.py check exit 0; python3 -I tools/riglog.py check-plan TASK-70 exit 0; git diff --check exit 0 with AGENTS.md intent-added; wc -l AGENTS.md = 16 lines, inside the 30-line bound. Root AGENTS.md read back: 12 bullets covering the render boundary, the sync trigger, the {{AGENT_STATE}} rule for pi/ sources, clone-root paths, the sensitive-path gate pointer, Backlog tracking, the TASK-<n> commit subject, both check commands, the hermetic-home test env, credential and tracked-subset pointers, the clone-first package rule, and doc pointers. Not covered: no live pi session was started to observe the root file in the injected context; /home/thelong/AGENTS.md (a stale Hermes session protocol) and the empty /home/thelong/AGENTS.override.md and /home/thelong/Projects/AGENTS.override.md that shadow it stay untouched and are reported; no rendered file in ~/.pi/agent changed.

Phases: plan -> plan-review -> plan -> plan-review -> proceed -> review -> verify -> handoff
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added a 16-line root `AGENTS.md` so sessions started in `agent-state` get repo-specific facts after the global contract: the render boundary (edit `pi/` sources in the clone, never a rendered file under `~/.pi/agent`, then `python3 -I tools/state.py sync`), the `{{AGENT_STATE}}` rule for `pi/` sources, clone-root paths, the sensitive-path list in `pi/HARNESS.md` with the owner-read gate in the contract, Backlog tracking with task code `TASK-<n>`, the `npm run check` and `python3 -I tools/state.py check` commands, the hermetic-home test env, credential/subset doc pointers, the clone-first package rule, and detail pointers. Added the TASK-70 `CHANGELOG.md` `[Unreleased]` entry.

Plan review: round 1 spec-reviewer changes needed (3 must-fix, 4 minors; all fixed in the revised plan); round 2 correction check clean. Implementation review: spec-reviewer must-fix (edit ban scoped to rendered files, clone source trees named) fixed with correction check clean; taste-reviewer clean provisional with five minors fixed. Verification: `npm run check` exit 0 (441 tests pass, tsc clean, observations 3 files 0 problems); `python3 -I tools/state.py check` exit 0; `python3 -I tools/riglog.py check-plan TASK-70` exit 0; `git diff --check` exit 0; `wc -l AGENTS.md` 16. The stale `/home/thelong/AGENTS.md` and the two empty `AGENTS.override.md` files that shadow it were left untouched and reported. Not covered: no live pi session to observe the injected context; no rendered file changed.
<!-- SECTION:FINAL_SUMMARY:END -->
