---
id: TASK-84
title: Rewrite the repo as a plain agent framework
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-26T16:23:00Z'
updated_date: '2026-12-26T17:40:00Z'
labels: []
dependencies: []
ordinal: 79000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner-directed complete repository rewrite on `rewrite/universal-framework`. Replace the hardcoded pi/Vibe renderer, host trees, extensions, package tooling, and test suite with a plain-Markdown book documenting the owner's personal AI coding framework. Root `AGENTS.md` remains the maintenance contract. The book explains how to design subagent systems, replicate the workflow on any harness through reader-led official-document mapping, hand off context, compact early, verify results, upgrade, and roll back. Numbers are experience-based starting points, not enforced universal constants. No automated sync, rendering, or test suite is required. Backlog and observations remain optional project history. The owner reviews the complete branch diff before any commit or push.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The root AGENTS.md, README.md, and framework map name the plain-Markdown canonical source and conceptual model without a hardcoded harness renderer or a universal-compatibility claim
- [x] #2 Reader-agent replication instructions cover clean-environment design/install, verification, upgrade, and rollback through official host documentation and manual approved writes, without automated sync scripts
- [x] #3 decision-20 compares the documentation-led framework with the former renderer/sync flow, including migration, rollback, sensitive-file boundaries, and removal of hardcoded code and tests
- [x] #4 The documents cover subagent design, context handoff, compaction, experience-labeled heuristics, and main-agent maintenance; branch read-back plus final spec/security reviews are recorded and the owner reviews before commit
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
```text
Goal: Rewrite this repository as a plain-Markdown book for designing and replicating the owner's personal AI coding framework on any harness.
Scope: complete documentation redesign on rewrite/universal-framework; remove the renderer, host-specific trees, extensions, package tooling, and tests; keep Backlog and observations only as optional project history.
Requirements: AC1-AC4: a canonical AGENTS.md and framework map; universal reader-led replication, verification, upgrade, and rollback; decision-20 with migration and sensitive boundaries; subagent design, context handoff, compaction, and experience-labeled heuristics.
Files: AGENTS.md, README.md, CONTRIBUTING.md, CHANGELOG.md, .gitignore, framework/**, decision-20, and TASK-84; remove pi/, vibe/, .rig/, docs/, extensions/, tools/, tests/, .github/, .openidea/, and Node/TypeScript manifests.
Units and waits: A writes design/workflow/roles; B writes context/compaction/heuristics/writing; A and B run in parallel. C is the main session and waits for A,B before root documents and tracked removals. Fan-out: A, B, C.
Routed playbooks: the existing agentic-system-design and instruction-craft sources are canonical input, now rewritten as plain framework documents rather than host-loaded skills.
Defaults: no renderer, sync script, generated host profile, required test suite, or hardcoded harness mapping. Numbers are owner-experience starting points, not universal constants. Claude Code, Pi, Mistral Vibe, and OpenCode are reference exercise candidates only; compatibility is UNVERIFIED. The owner explicitly authorized decision-20 direct Markdown editing and post-rewrite review.
Out of scope: real-home sync, rendered-home edits, remote/repository rename, commit before owner review, push, external wiki publication, and new dependencies.
Risks: a documentation-only rewrite can lose operational detail or imply unverified portability. Independent readers must check completeness and guard preservation. The first review used six assignments. The owner then approved two delta-only re-reviews, for eight total. No further assignment is approved.
Checks: read every new document, git diff --check, stale-token/path scans, link and ownership read-back, full-diff spec and security reviews, and owner review on the branch. No npm, renderer, or test command remains.
```

Execution status: the rewrite and first final reviews were performed on `rewrite/universal-framework`. This plan records history. Current fixes, review verdicts, and owner decisions are in Implementation Notes; do not rerun removed commands.

# TASK-84 complete rewrite plan

## Product and architecture

The reader is any agent that wants to reproduce the owner's personal coding workflow in its own harness. The product is a progressive-disclosure book, not an installer. `AGENTS.md` is the maintenance contract for this repository. `README.md` orients a new reader. `framework/README.md` maps the canonical documents. Topic documents own design, workflow, roles, context, compaction, heuristics, writing, replication, verification, and security. Backlog and observations are optional history, never a second canonical rule source.

The conceptual model keeps the useful parts of the old rig: an orchestrator, scoped workers, independent reviewers, explicit artifacts and handoffs, a computation-graph workflow, context budgets, early compaction, observable verification, and gated self-improvement. It removes host rendering, include expansion, overlays, generated profiles, manager commands, saved host workflows, and machine-enforced budgets. Safety rules remain constraints. Numerical budgets and compaction thresholds are documented as the owner's current experience and starting points, with tuning evidence and no claim of a universal optimum.

## Replication contract

`framework/replication.md` tells the reader to identify its host and version from official documentation, inventory existing instruction and config surfaces without reading secrets, and map each framework concept to a native surface in a worksheet. Every mapping is `ready`, `changed`, or `not portable`; a mapping that weakens a guard is `not portable`. The reader presents the mapping for owner approval, backs up existing files, writes only approved host-native files itself, and verifies by read-back, host-native loading where available, and one real task. Upgrade re-reads the framework delta and repeats inventory, backup, approval, and verification. Rollback restores the owner-named backup and removes only files the reader recorded as installer-created. No automated sync script is required or supplied.

## Steps

1. Historical step, executed before renderer removal: replaced TASK-84's description, acceptance criteria, and plan through the Backlog CLI; ran `python3 -I tools/riglog.py check-plan TASK-84`; marked `plan`, then marked `build --skip plan-review` with a note naming the owner's explicit post-rewrite-review direction. These commands and marks are history; do not rerun them after `tools/riglog.py` removal. No plan review or scope lock was claimed.
2. Spawn implementer A for `framework/design.md`, `framework/workflow.md`, and `framework/roles.md`. Spawn implementer B for `framework/context.md`, `framework/compaction.md`, `framework/heuristics.md`, and `framework/writing.md`. Both may read the old canonical sources but own only their new files, run no Git commands, and delete nothing.
3. After A and B return, the main session writes `AGENTS.md`, `README.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, `.gitignore`, `framework/README.md`, `framework/replication.md`, `framework/verification.md`, and `framework/security.md`. Create decision-20 through the Backlog CLI and write its body under the owner's explicit direct-edit permission. Record the former renderer comparison, rejected fragment/generated-bundle approaches, migration, rollback, sensitive-file boundaries, reference exercise candidates, and UNVERIFIED portability.
4. Remove the tracked renderer and host-specific surface: `pi/`, `vibe/`, `.rig/`, old `docs/`, `extensions/`, `tools/`, `tests/`, `.github/`, `.openidea/`, `package.json`, `package-lock.json`, `tsconfig.json`, and `.node-version`. Preserve `LICENSE`, Backlog, observations, and untracked owner state. Do not touch rendered homes or run any manager command after removal.
5. Read every new document and the complete diff. Check canonical ownership, working relative links, absence of `{{AGENT_STATE}}`, `{{include:`, old host paths, renderer commands, and test requirements. Run `git diff --check` and inspect the tracked-file list. These are read-back checks, not a new test suite.
6. Use the remaining two approved assignments for one final whole-diff `spec-reviewer` and one `security-reviewer` in parallel. Record their findings and verdicts. The six-assignment cap is reached; any must-fix returns to the owner for direction rather than spawning a correction assignment.
7. Update TASK-84 notes through the Backlog CLI with the branch, document map, review evidence, and UNVERIFIED claims. Leave the rewrite uncommitted on `rewrite/universal-framework` for the owner's review. No real-home sync, commit, push, remote rename, or external publication.

### Graph

```rig-graph
A | files=framework/design.md,framework/workflow.md,framework/roles.md | waits=none | check=grep -n '^#' framework/design.md framework/workflow.md framework/roles.md | isolation=shared | turns=60
B | files=framework/context.md,framework/compaction.md,framework/heuristics.md,framework/writing.md | waits=none | check=grep -n '^#' framework/context.md framework/compaction.md framework/heuristics.md framework/writing.md | isolation=shared | turns=60
C | files=AGENTS.md,README.md,CONTRIBUTING.md,CHANGELOG.md,.gitignore,framework/README.md,framework/replication.md,framework/verification.md,framework/security.md,backlog/decisions/decision-20 - Rewrite-the-repo-as-a-plain-agent-framework.md,pi/**,vibe/**,.rig/**,docs/**,extensions/**,tools/**,tests/**,.github/**,.openidea/**,package.json,package-lock.json,tsconfig.json,.node-version | waits=A,B | check=git diff --check | isolation=shared | turns=90
```

Fan-out: A, B, C | A and B have disjoint new files and run in parallel; C waits for both before shared root edits and tracked removals.

Done when: the branch contains a coherent plain-Markdown framework with a root maintenance AGENTS.md, universal replication and rollback instructions, compaction and heuristic guidance, and decision-20; hardcoded renderer/host/test tooling is removed; read-back and diff checks pass; final spec and security reviews are recorded; and the owner can review the complete uncommitted diff before any commit.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
## Rewrite read-back evidence

- Branch: `rewrite/universal-framework`, based on `0ec400be08e5480a70fa403cbd47a40b3d0cbac5`. All intended changes are staged; no commit or push exists.
- Staged packet at final review: 277 files, 1,183 insertions, 56,235 deletions. Status counts: 12 added, 249 deleted, 8 modified, 8 renamed.
- New canonical documents were read in full: root `AGENTS.md`, `README.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, `.gitignore`, all 11 `framework/*.md` files, `observations/README.md`, and decision-20.
- `/tmp/task84_check_links.py` reported `files=17 links=102 anchors=3 external_skipped=0`; every relative target and checked anchor resolved.
- `git diff --check` and `git diff --cached --check` passed, including after staging. Canonical-document scans found no renderer tokens, old renderer paths, required npm commands, or non-ASCII text.
- The complete 277-entry staged name-status was read. Numstat independently totaled 1,183 insertions and 56,235 deletions.
- Obsolete TASK-74/75/76/77/78/81 and doc-1 were archived through the Backlog CLI, not marked complete. Only TASK-84 remains In Progress. No To Do tasks or active docs remain. Decision-19 is superseded and decision-20 is accepted.
- The open over-400-line observation was resolved into `framework/verification.md` large-diff guidance and archived. The observation queue root has no open entries.
- No real-home sync, rendered-home edit, remote rename, external publication, commit, or push occurred.

## Final review records

The first final-review launch failed with a TypeScript brief-formatting SyntaxError before any child started. Fresh names `task84-final-spec-v2` and `task84-final-security-v2` were substituted. This launch defect is recorded here as required. Six child assignments have been used: planner, plan-critic, two documentation implementers, final spec reviewer, and final security reviewer. No correction assignment remains.

### Spec reviewer

- Verdict: **changes needed**, not provisional. All assigned batches were read in full. Reported effort: 9 of 18 turns, about 10 of 20 minutes.
- MF-1: TASK-84 had no notes containing read-back evidence and review verdicts. This note supplies that record. AC4 remains unchecked because other must-fix findings and the owner review are still open.
- MF-2: root `AGENTS.md` and `framework/README.md` assign overlapping safety ownership, and guard, verification, stop, and backup rules are duplicated across root and framework documents. The ownership boundary needs a decision and de-duplication or a recorded exception.
- Minor m1: the replication worksheet omits design, heuristics, and security rows.
- Minor m2: `framework/roles.md` says "in any harness" without an evidence qualifier.
- Minor m3: `framework/workflow.md` has ambiguous commas in the must-fix outcome rule.
- Minor m4: `.gitignore` drops host-state patterns while the security guide still requires them; the security reviewer confirmed a stronger must-fix below.
- Minor m5: active plan step 1 names `tools/riglog.py`, which was executed before removal but is now deleted. The step needs a historical-executed annotation.
- AC1, AC2 as written instructions, and AC3 were judged substantially present, subject to the open findings. No live fresh-reader replication exercise was run.

### Security reviewer

- Verdict: **changes needed**, not provisional. All assigned batches were read in full. Reported effort: 12 of 18 turns, about 15 of 20 minutes.
- Must-fix: the `.gitignore` rewrite weakened credential and host-state protection. Its old-versus-new probe protected 10/10 paths before and 2/10 after. Tree-wide credential patterns were narrowed to root-only, and several host-state entries were dropped while the former manager enforcement layer was removed. This must be fixed or explicitly accepted by the owner.
- No secrets or personal data were found in newly added lines. Historical Backlog records retain owner handles, home paths, and session paths. That creates a user decision before any public push: keep the history private, scrub it before publication, or publish it as-is. No push is approved in this task.
- Guard-preservation, approval, backup, drift-refusal, rollback, and sensitive-deletion documentation otherwise passed review.

## Owner decision and recommended resolutions

The six-assignment cap is reached. Recommended next path: approve main-session fixes plus two delta-only re-reviews, for eight total assignments. The original spec and security reviewers would each check only the changed delta.

Recommended fix package:

1. Restore tree-wide credential patterns and the dropped host-state ignore entries while keeping the new useful ignores.
2. Make root `AGENTS.md` own this repository's maintenance contract and links; make `framework/security.md` own the framework's secrets and guards topic. Remove duplicate rule text rather than adding an exception.
3. Add design, heuristics, and security rows to the replication worksheet.
4. Qualify the fresh-agent portability wording in `framework/roles.md`.
5. Fix the must-fix outcome punctuation in `framework/workflow.md`.
6. Annotate TASK-84 plan step 1 as executed before `tools/riglog.py` was removed.
7. Re-run affected read-back checks and restage the delta.

Alternatives are main-session fixes without independent re-review, leaving the original verdicts as changes needed for the owner to inspect, or owner review of the current packet as-is. All acceptance criteria remain unchecked and TASK-84 remains In Progress pending that decision and the owner's review. Cross-harness compatibility, live speedup, and compaction gains remain UNVERIFIED.

Owner decision on 2026-12-26: selected "Fix + two re-reviews". The main-session fix package is approved, including the root-maintenance/framework-security ownership boundary and restored ignore protection. Two delta-only re-reviews are approved, for eight total assignments. The original six-assignment cap is superseded only for these two delta reviews.

## Delta fix and re-review closure

- Owner approved the main-session fix package and two delta-only re-reviews. Eight total child assignments are used; no further assignment is approved.
- Reviewed fix delta: 10 files, 100 insertions, 108 deletions, saved at `/tmp/task84-fix-delta.patch` and read in full by both reviewers and the main session.
- Post-fix packet before these closure notes: 277 files, 1,225 insertions, 56,230 deletions. Worktree and index agree.
- Final staged packet: 277 files, 1,272 insertions, 56,224 deletions.

### Fixes verified

- `.gitignore` again protects credential and host-state names at any depth and restores the dropped entries. The main-session probe passed 23/23 positive paths and 7/7 negative documentation/example controls. The security reviewer independently confirmed the original 10/10 paths now pass. The spec reviewer reported 41/41 positive and 15/15 negative controls, with zero currently tracked files matched.
- Root `AGENTS.md` now owns repository maintenance and owner gates. `framework/README.md` separates guard policy, run-flow stops, evidence checks, host-lifecycle procedures, and writing edits. Duplicate root sections and the duplicate writing table were removed without losing a guard.
- The replication worksheet now includes System design, Numerical heuristics, and Security and recovery. Fresh-agent wording is qualified by host support. The must-fix punctuation is fixed. TASK-84 plan step 1 is marked historical and executed before `tools/riglog.py` removal.
- The spec reviewer's non-blocking n1 wording issue was fixed after its clean verdict under the reviewer's stated safe default: `framework/writing.md` now says to search the framework map's topic homes. Links, ignore probes, and diff checks were rerun after that one-line edit. No further review assignment is approved.

### Delta verdicts

- Spec reviewer, assignment 7: **clean**. Reported 4 of 8 turns, about 6 of 10 minutes. Both previous must-fix items and all previous minor findings were resolved or correctly re-scoped. Its only new minor was n1, closed as described above.
- Security reviewer, assignment 8: **clean**. Reported 4 of 8 turns, about 6 of 10 minutes. The original `.gitignore` must-fix is closed and no guard was lost in de-duplication. Its minor request for post-fix packet totals is addressed by this note and the final-total line above.
- Main-session checks after the fixes: 120 relative links and 3 anchors resolve; canonical stale-path and ASCII scans pass; `git diff --cached --check` passes; the ignore probe passes 23/23 positive and 7/7 negative controls.

## Landing approval and final status

- On 2026-12-26 the owner confirmed review of the complete branch, `AGENTS.md`, `framework/security.md`, `framework/replication.md`, decision-20, and the current `README.md` Mermaid delta. AC4 is checked and TASK-84 is Done.
- The owner explicitly selected **publish as-is**, including retained historical Backlog handles and host/session paths, and approved one local commit, pushing `rewrite/universal-framework`, a direct fast-forward merge to `main`, and pushing `origin/main`.
- `README.md` now uses Mermaid for the workflow and replication lifecycle. The diagram delta is 21 insertions and 5 deletions (26 changed lines), written by the orchestrator under the single-file exemption; spec-reviewer was not run. Syntax was checked against official Mermaid flowchart documentation; visual rendering remains UNVERIFIED because no local renderer is installed.
- Final read-back checks: 17 files, 120 relative links, and 3 anchors resolve; `git diff --check` and `git diff --cached --check` pass; the ignore probe passes 23/23 positive and 7/7 negative controls.
- No live fresh-reader replication exercise has run. Cross-harness compatibility, live speedup, compaction gains, visual Mermaid rendering, and cross-model refutation remain UNVERIFIED.
- Historical Backlog handles and paths remain by the owner's publish-as-is decision. The earlier review-launch SyntaxError defect and fresh-name substitution remain recorded above.
- Closure read-back caught two script defects: a joined landing heading and a totals-script anchor that omitted the list marker. Both were repaired through the Backlog CLI before final verification.
- No real-home sync, rendered-home edit, or remote/repository rename occurred.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Owner reviewed the complete branch and owner-gated files on 2026-12-26; AC1-AC4 are checked. Owner approved publish-as-is and direct landing to main. README now has Mermaid workflow and replication-lifecycle diagrams. Relative links and anchors, diff checks, and the 23/23 positive plus 7/7 negative ignore controls pass. Cross-harness compatibility, live speedup, compaction gains, visual Mermaid rendering, and cross-model refutation remain UNVERIFIED.
<!-- SECTION:FINAL_SUMMARY:END -->
