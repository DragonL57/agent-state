---
id: TASK-24
title: Rewrite README and agent prompts in human writing style
status: Done
assignee:
  - '@omp'
created_date: '2026-12-15T02:31:14Z'
updated_date: '2026-12-15T03:15:16Z'
labels: []
dependencies: []
priority: high
type: docs
ordinal: 24000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Make the README explain the workflow, stack, and mechanics at a high level in plain language. Blend the human writing framework into the existing contract and writing playbook, and rewrite the agent prompts in that style without adding a new skill.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 README explains the workflow, stack, and how rendering works in plain language
- [x] #2 The contract and writing playbook carry the human writing framework without a new skill
- [x] #3 Both agents/ and shared/agents/ prompts follow the human writing style
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Blend the human writing framework into shared/AGENTS.md and .rig/playbooks/writing.md without adding a skill.
2. Rewrite README.md around the high-level workflow, stack, and rendering model.
3. Rewrite the agent prompts in shared/agents/, agents/, and shared/prompts/duo.md in the same plain style.
4. Run npm run check and verify the test-constrained prompt lines.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Blended the five-step human writing framework into shared/AGENTS.md and .rig/playbooks/writing.md. Rewrote README.md around one source clone, rendered homes, the stack, and the daily workflow. Rewrote all shared/agents/ and agents/ prompts plus shared/prompts/duo.md in the same plain style. No new skill added. Verified with npm run check (107 tests pass, typecheck clean, observations clean) and git diff --check.

Review round 2026-12-15: SpecPrompts 5m47s 16/20 findings 2 must-fix (dangling F1/F3 in prompt copies, stale rendered homes) fixed; SpecCorrection 3m1s 5/8 clean. DocsDrift 6m9s 10/20 findings 3 must-fix (README hook/Git claim, prompt hosts, .env/dotenvx) fixed, 2 minor (hook interval, hosts/claude output-styles) fixed; DocsCorrection 4m9s 6/8 clean. TastePrompts failed on provider, retried as TastePrompts2 3m54s 11/20 clean, 3 minor fixed (duo goal, spec-reviewer contrasts, implementer antecedent). SpecDocs failed on provider, retried as SpecDocs2 10m54s 10/20 changes needed, 1 must-fix (SLYE authority line) fixed, README configure minor fixed, task criterion wording waived; language policy kept because the user's pasted framework asked for it; SpecDocsCorrection 2m24s 5/8 clean, one locator minor fixed. TasteDocs failed on provider, retried as TasteDocs2 2m26s 4/20 clean, 5 minor duplication/order findings left open for a follow-up. No model substitution.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
The README now opens with what the repo is and how the source-to-homes render flow works, then explains the stack, hosts, commands, and daily workflow in plain language. The human writing framework is blended into the contract and writing playbook, and both agent prompt copies use the same style. npm run check passes: 107 tests, typecheck clean, observations clean.
<!-- SECTION:FINAL_SUMMARY:END -->
