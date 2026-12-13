---
id: TASK-8
title: Revise the contract and rig flow against the general AGENTS.md
status: Done
assignee: []
created_date: '2026-12-13T05:26:37Z'
updated_date: '2026-12-13T06:18:48Z'
labels: []
dependencies:
  - TASK-7
priority: medium
ordinal: 8000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Revise shared/AGENTS.md and the rig playbooks from the general rulebook at /mnt/c/Users/vmthe/Downloads/AGENTS.md. Each rule lands once: the nine general areas are folded into the sections that own them, not appended as a block. Add Dependencies and APIs, Security, and Errors and edge cases. Keep Tier 0, Autonomy, Delegation, Phases, Output discipline, Git hygiene, Environment facts, Metaprompting, Tool routing, SLYE, and the Backlog block. Net growth of shared/AGENTS.md is at most 80 lines, and every duplicated rule is deleted where it moved. TASK-7 stays uncommitted, so the render check runs on this working tree and the commits land TASK-7 before TASK-8.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Every rule in the general AGENTS.md has exactly one home across shared/AGENTS.md and the playbooks it names, recorded as a mapping table in the task notes.
- [x] #2 shared/AGENTS.md carries the sections Dependencies and APIs, Security, and Errors and edge cases.
- [x] #3 The Backlog instructions tell a session to run command -v backlog and install backlog.md with npm i -g --prefix ~/.local backlog.md when it is missing, in a line before the generated block.
- [x] #4 rig/.rig/playbooks/workflow.md step 1 confirms the working directory and branch before the first edit, and step 7 runs the checks the repo defines and reports real output, a failure included.
- [x] #5 rig/.rig/playbooks/testing.md requires a failure-path test with the expected value from the requirement, names the boundary cases, requires the real database at SQL boundaries, and states that a passing suite proves the tests ran, not that the code is right.
- [x] #6 git diff --numstat -- shared/AGENTS.md shows at most 80 net added lines.
- [x] #7 python3 -I tools/state.py sync renders omp, python3 -I tools/state.py check exits 0, and node --test tests/state.test.mjs passes.
- [x] #8 shared/AGENTS.md delegates only a slice that can run beside another, names the main session as the writer of a change with no parallel slice, and requires spec-reviewer and taste-reviewer for every change above the single-file exemption.
- [x] #9 Review policy: one round after the change is built, a deep review past 400 changed lines, one 8-turn correction check per landed must-fix, and no reviewer on an in-progress change.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Slices: A, B in parallel; C after A and B. A and B share no file and no interface; C records both.

A. shared/AGENTS.md - delegated to implementer.
Edit in this order, keeping Tier 0, Autonomy, Delegation, Phases, Output discipline, Git hygiene, Environment facts, Metaprompting, Tool routing, and the Backlog block verbatim:
1. Rename # Research first to # Understanding and research first. Add: read imports, call sites and tests before editing; find the existing helper before writing one and delete the reuse chain from Scope; confirm the version from the manifest or lockfile; the code outranks a README; state the ambiguous interpretation and what is out of scope; a gap the code cannot settle goes into the plan, and plan approval is the checkpoint.
2. Add # Dependencies and APIs after Understanding: manifest-only packages and a named reason for a new one; check the symbol exists in the version you run through its types, source, or a call; use the current API, never a deprecated or removed one; never invent a package, function, parameter, or payload field, read the shape first; do not rebuild the framework's auth, state, routing, date handling, or validation.
3. Add # Security: parameterise queries and escape output to SQL, HTML, shell, and logs; approved crypto and a current password-hash cost; secrets from the environment or a vault; no hard-coded secret in tests or examples; no home-made crypto, randomness, or sanitizer; no disabled certificate checks, open CORS, or debug mode; validate every outside input. Delete the input-validation and security mentions from the not-lazy list.
4. Add # Errors and edge cases: decide failure, timeout, empty, and error for each external call; handle empty, zero, one, at the limit, too large, duplicate, malformed, and wrong type; cannot-determine is not empty; fail loudly with an actionable error; no try/catch that cannot fail, no null checks on typed input, no retries off the network; a failure never becomes an empty default. Move "Do not swallow errors" here and delete it from Scope.
5. Rename # Lazy senior dev mode to # Scope and code quality. Add: change only what the task requires; put an unrequested improvement in a note for a new task; a diff one person reviews in the time it took to make, split past roughly 400 lines; do not undo an earlier correct change; match the repo's conventions and keep one way to do a task; no dead code, unused imports, or debug output; do not copy a block a shared function covers. Merge the comment rule: a constraint we do not control, an accepted scale limit, a license, or a reason the code and tests cannot carry. Delete "Do not add a dependency" (Dependencies owns it) and the reuse chain (Understanding owns it).
6. In # Workflow, merge "Do not report work as done" with artifact over transcript, and add: run the repo's build, lint, typecheck and tests and report a failure with its output; confirm the working directory and branch before the first edit; a test's expected value comes from the requirement, and the failure path and boundaries are tested; a task ends complete or with the exact stop point. Point at rig/.rig/playbooks/testing.md for test design.
7. In # SLYE add: do not narrate the process, tools, or rules; do not describe what you will do next; say plainly when a plan is bad or a claim is wrong.
8. In # Git hygiene add: a destructive command names its exact target and whether it can be undone.
9. Add one line before the generated Backlog block: this project tracks work in Backlog; when command -v backlog fails, the main session installs it with npm i -g --prefix ~/.local backlog.md, confirms ~/.local/bin is on PATH, and runs backlog instructions overview.
Done when: git diff --numstat -- shared/AGENTS.md shows at most 80 net added lines, python3 -I tools/state.py check exits 0, and node --test tests/state.test.mjs passes.

B. rig/.rig/playbooks/workflow.md and rig/.rig/playbooks/testing.md - delegated to implementer.
1. workflow.md step 1: add "Confirm the working directory and the branch before the first edit."
2. workflow.md step 7: run the build, lint, typecheck, and test command the repo defines; report the real output, a failure included.
3. testing.md: add a failure-path test whose expected value comes from the requirement; name the boundary cases; use the real database for SQL and mock only at a true external boundary; state that a passing suite proves the tests ran, not that the code is right; a coverage assertion that runs lines without testing behavior is decoration.
Done when: the clauses are present and python3 -I tools/state.py check exits 0 after the render.

C. CHANGELOG.md - orchestrator, single-file exemption.
Add the TASK-8 entry under Unreleased.
Done when: the entry is present and the diff is read back.

Out of scope: other playbooks, agent definitions, tools/state.py, config.json (TASK-7's), README.
Defaults: section placement follows the ownership map; the Backlog install line sits before the generated block so a regeneration keeps it; TASK-7's uncommitted work is the prerequisite for the render check; commits land TASK-7 before TASK-8.

Correction to A and B Done when: editing the contract or playbooks leaves the rendered home stale, so check reports drift by design until sync. A and B finish on the numstat cap, the read-back, and the clause presence. The join runs state.py sync, then check, then node --test tests/state.test.mjs.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
## Ownership map

| General section | One home |
| --- | --- |
| 1 Understanding before acting | `# Understanding and research first`; the unsettled-gap rule routes to the one plan checkpoint |
| 2 Scope | `# Scope and code quality`; the unrequested improvement becomes a new-task note; the reviewable-size and 400-line split sit there |
| 3 Dependencies and APIs | `# Dependencies and APIs` |
| 4 Security | `# Security` |
| 5 Error handling and edge cases | `# Errors and edge cases` |
| 6 Tests | `rig/.rig/playbooks/testing.md` owns the design; the contract carries one pointer |
| 7 Execution and reporting | `rig/.rig/playbooks/workflow.md` steps 1 and 7 own the procedure; `# Workflow` carries the artifact and read-back policy; `# Git hygiene` owns destructive target naming |
| 8 Code quality | `# Scope and code quality`; the comment rule is the stricter allowlist, a non-obvious reason that is never a workaround |
| 9 Communication | `# SLYE`; disclaimers stay in `# Output discipline` |
| N/A | "in a team setting, approval": the harness is single-owner and the autonomy grant covers the install |

## Review corrections

The duplicated verification rules now live only in the playbooks, and the contract carries the artifact/read-back policy and the test-design pointer. The comment allowlist keeps a non-obvious reason the code and tests cannot carry, never a workaround. Security adds the secure default. SLYE drops disclaimers, which Output discipline owns.

Delegation revision, at the owner's instruction: the contract delegates only slices that run in parallel; the main session writes a change with no parallel slice; reviewers apply to every change above the single-file exemption, whoever wrote it.

Review-policy follow-up: the contract and review.md now gate review on a built change, default to one round of spec and taste, use a deep review (more than 400 changed lines, added+deleted in git diff --numstat) with final-reviewer, and run one 8-turn correction check per landed must-fix. The workflow and reviewing playbooks say 'a change above the single-file exemption' instead of 'a delegated change'. rig/tests/test_install.sh greps the new sentence. Evidence: sync 21 files, check exit 0, state tests 40/40, shared/AGENTS.md net 77.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Review policy revised: reviews run only after every slice has landed, one round of spec and taste for a change above the single-file exemption, final-reviewer on a large change (more than 400 changed lines, added+deleted in git diff --numstat), and one 8-turn correction check per landed must-fix, repeated only while a must-fix lands. The contract, review.md, workflow.md, reviewing.md and the install-test assertions carry the same trigger. Verification: sync 21 files, check exit 0, state tests 40/40, shared/AGENTS.md 114/35 net 79. Reviewers: spec clean after three correction checks, taste clean, docs clean. Residual: review.md:13 cites a sensitive-path list HARNESS.md does not contain, and rig/tests/test_install.sh:33 fails at HEAD too (vendored layout has rig/skills, not rig/.agents); neither is wired into npm run check. Nothing committed.
<!-- SECTION:FINAL_SUMMARY:END -->
