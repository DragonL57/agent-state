---
id: TASK-10
title: Enforce general interface design rules in the rig
status: Done
assignee:
  - '@omp'
created_date: '2026-12-13T06:34:51Z'
updated_date: '2026-12-13T07:26:03Z'
labels: []
dependencies: []
priority: medium
ordinal: 10000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The rig's build and review flow follows a project's own tokens and components, and the uiux reviewer treats the Apple HIG as the design authority. Neither carries general, product-agnostic interface rules, so a screen with no project convention can ship slop that no reviewer names. The owner supplied DESIGN.md as the general rulebook: slop is an unchosen default, the wording and bans apply to every product and style, and the project's token file holds the specific values.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The kit ships .rig/playbooks/ui.md with the general interface rules and the resolution order between project decisions, the HIG, and these rules
- [x] #2 The implementer reads .rig/playbooks/ui.md before writing a screen, component, page, or copy
- [x] #3 The uiux reviewer reports against the project first, then the HIG, then .rig/playbooks/ui.md, and names the rule each finding rests on
- [x] #4 shared/agents/uiux-reviewer.md and shared/agents/implementer.md carry the same body changes as rig/agents
- [x] #5 tests/rig-ui-rules.test.mjs passes and asserts the kit ships the playbook and both copies of the reviewer and implementer name it
- [x] #6 CHANGELOG.md records the change under [Unreleased] with the task id
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
## Files

- `rig/.rig/playbooks/ui.md` (new): the general interface rulebook, adapted from the owner's DESIGN.md. Sections: where a rule comes from; the gates (purpose, convergence, any-product copy test, polish is not a decision); colour and surfaces; typography; spacing and layout; components, radius, elevation; states; copy; icons and imagery; motion; accessibility; design-system discipline; the delivery gate. The project's token file, component library, and style guide hold the specific values.
- `rig/agents/uiux-reviewer.md`: the description names the project's tokens and components, the HIG on an Apple-platform surface, and the general rules as the floor everywhere; the read line adds `.rig/playbooks/ui.md`; "The HIG is the authority" and "State a design rule only when you can open the HIG page" are replaced by the playbook's order; the severity rule and the delivery gate are cited from `ui.md`; the role field names the project rule, HIG page, or `ui.md` rule.
- `rig/agents/implementer.md`: lists `.rig/playbooks/ui.md` with `design.md` and `testing.md`; the playbook carries its own before-writing trigger.
- `shared/agents/uiux-reviewer.md`, `shared/agents/implementer.md`: the same body edits with `{{AGENT_STATE}}/rig/.rig/playbooks/ui.md`.
- `shared/AGENTS.md`: the `apple-design` routing row names the order (project decisions, HIG on an Apple-platform surface, `{{AGENT_STATE}}/rig/.rig/playbooks/ui.md` as the floor everywhere) and drops "Apple HIG is the single design authority". Sensitive path: final-reviewer and the user's own read.
- `rig/.rig/playbooks/workflow.md`: step 2 routes a plan to `uiux-reviewer` through `review.md` step 1 instead of restating the surface list.
- `tests/rig-ui-rules.test.mjs` (new): the runnable check the kit's own installer test cannot be. Asserts the playbook ships with its resolution steps, sections and constants; each agent copy carries the correct path token in its read line; the description and the operative order sentence put the HIG on an Apple-platform surface before the general rules as the floor everywhere; the old sole-authority sentence is gone.
- `CHANGELOG.md`: `[Unreleased]` entry under TASK-10.
- `docs/rendering.md`: the two line citations into `shared/agents/uiux-reviewer.md` become section names, because this change moved the lines.

## Decisions and defaults

- Playbook name `ui.md`.
- Order: the project's recorded decisions, the HIG on an Apple-platform surface, then `ui.md` as the floor everywhere. DESIGN.md's own distinction decides the severity: an unchosen default that breaks a rule is a must-fix; a deliberate recorded project choice that differs is a user decision, because the owner can waive it and nobody else can.
- The reviewer cites `ui.md`'s severity rule and delivery gate instead of copying them; the implementer lists `ui.md` with the other playbooks and `ui.md` carries the trigger. One owner per rule.
- The contract row is rewritten, not duplicated.
- No lint rule: banning raw hex and arbitrary values is a target project's build rule, and the playbook states it.
- `rig/tests/test_install.sh` aborts at baseline (it expects `rig/.agents/skills/verify-app` and `rig/AGENTS.md`; the kit has `rig/skills/verify-app` and no `rig/AGENTS.md`). `npm run typecheck` cannot run because `tsc` is not installed. Both are pre-existing and out of scope; the new node test is the runnable check.

## Steps

1. Write `rig/.rig/playbooks/ui.md`; check: read it back, and confirm every DESIGN.md section is represented.
2. Edit `rig/agents/uiux-reviewer.md` and `rig/agents/implementer.md`; check: read the changed paragraphs back.
3. Mirror the edits into `shared/agents/`, token paths only; check: the new sentences are identical after `{{AGENT_STATE}}/rig/` is stripped.
4. Edit the `shared/AGENTS.md` row, `workflow.md` step 2, and `docs/rendering.md`; check: read them back.
5. Add `tests/rig-ui-rules.test.mjs`; check: `node --test tests/rig-ui-rules.test.mjs` passes.
6. Add the changelog entry; check: read it back.

## Scope

Out of scope: the broken `rig/tests/test_install.sh` fixture, the missing `tsc`, the `apple-design` and `modern-web-guidance` skill content, and any target project's tokens or component library.

Done when: `node --test tests/rig-ui-rules.test.mjs` exits 0, and a read-back shows the playbook, both agent copies, the contract row, the rendering doc, and the changelog carrying the rules.

Slices: A only; the playbook's wording sets every other file.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Plan review (spec-reviewer, 10 of 12 turns): 4 must-fix, 4 minor, 1 user decision. Accepted: the contract row and both authority sentences in uiux-reviewer.md; the shared-copy check replaced by a per-line text check; the exit condition no longer uses the baseline-red commands; the workflow.md phrase; the task priority; a guard on the implementer. Resolved the user decision from DESIGN.md's own distinction: an unchosen default is a must-fix, a deliberate recorded project choice is a user decision.

Review round 1 finished: spec-reviewer 15/20 turns (2 must-fix), taste-reviewer 10/20 (1 must-fix, 4 minor), docs-reviewer 14/20 (1 must-fix, 2 minor). Landed: the delivery bullet now says trading a made decision for a default is the defect; the reviewer body and descriptions carry the playbook's order (HIG before the general rules) and drop the second-source wording; the contract row names ui.md as the floor everywhere, Apple included; the implementer reads before writing or editing; workflow.md step 2 derives its trigger from review.md; the changelog drops the baseline narrative; the test checks the token on the shared copy and the order instead of whole sentences. Baseline, out of scope: rig/tests/test_install.sh aborts (stale kit layout: rig/.agents/skills/verify-app and rig/AGENTS.md absent), npm run typecheck has no tsc, npm test has 2 pre-existing .ts import failures (51/53 after the new test).

Correction round 2: spec, taste, docs and test reviewers each found a residual. The description said 'the floor everywhere else' (excluded Apple) and is now 'as the floor everywhere'; the Two modes line runs the HIG before the general rules; the reviewer body points at ui.md's severity rule and delivery gate instead of copying them; the implementer lists ui.md with the other playbooks and ui.md carries the trigger; the test now guards the resolution steps, the section headings, the read lines, the description, and the operative order paragraph. node --test tests/rig-ui-rules.test.mjs 3/3; npm test 51/53, same 2 pre-existing failures. The plan's contract-row line and implementer bullet were corrected to match the landed files.

Correction round 3: docs-reviewer found the task plan still carried the old 'everywhere else' wording and the rendering doc's line citations moved; test-reviewer found the order guard accepted a deleted HIG clause and the step-3 floor tail was unguarded. Landed: plan rewritten to the shipped text; ui.md step 3 reads 'These rules as the floor everywhere, including an Apple-platform surface'; the contract row and changelog use 'Apple-platform surface'; docs/rendering.md cites the section names; the test requires both order indices, the step-3 floor tail, the description's HIG clause, and a real frontmatter block, and tolerates reflow.

Final review: 2 must-fix, both in ui.md. Landed: the first resolution step no longer treats a raw value that matches a token as compliant (a raw value belongs in the token file); Typography gains the muted-text 4.5:1 rule from DESIGN.md; tests/rig-ui-rules.test.mjs pins both.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
The rig kit ships rig/.rig/playbooks/ui.md (154 lines): the owner's DESIGN.md rules in the kit's voice, with the order project decisions, HIG on an Apple-platform surface, general rules as the floor everywhere. An unchosen default that breaks a rule is a must-fix; a deliberate recorded project choice is a user decision. implementer reads the playbook with design.md and testing.md; uiux-reviewer names the rule each finding rests on, applies the order, and points at the playbook's severity rule and delivery gate; its description states the floor. shared/agents copies mirror the bodies; shared/AGENTS.md's apple-design row carries the order; workflow.md step 2 derives the plan trigger from review.md; docs/rendering.md cites section names instead of moved lines; tests/rig-ui-rules.test.mjs guards the steps, section headings, path tokens, description, order paragraph and three ban rules. Verified: node --test tests/rig-ui-rules.test.mjs 3/3; npm test 51/53 (the 2 failures are pre-existing .ts imports); git diff --check clean. Uncommitted; the user's own read of the shared/AGENTS.md row is pending. Out of scope and still red at baseline: rig/tests/test_install.sh (stale kit layout) and npm run typecheck (no tsc).
<!-- SECTION:FINAL_SUMMARY:END -->
