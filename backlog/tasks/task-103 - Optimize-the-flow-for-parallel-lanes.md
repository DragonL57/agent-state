---
id: TASK-103
title: Optimize the flow for parallel lanes
status: Done
assignee: []
created_date: '2026-12-30T19:00:00Z'
updated_date: '2026-12-30T19:00:00Z'
labels: []
dependencies: []
ordinal: 103000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Revise the canonical flow and concepts so wait-free work runs in parallel and wall time is the longest lane rather than the sum of sequential rounds. Cover parallel research, parallel plan review, parallel implementers on disjoint files, parallel reviewers, and batched independent checks. Keep decision-21 (one main-session writer, one review round, no workload caps) and decision-24 (conditional narrow fan-out, orchestrator sole plan author and finding judge), keep all fail-closed guards, and document the live runtime ceilings that limit over-parallelism in one checkout.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 `framework/workflow.md` owns the wall-clock/critical-path filter: batch wait-free work in one message only when it shortens the critical path without a new sequential round, while preserving decision-21 (fewest agents and model calls, one short plan, one build, one review round, one fix pass, one verify, one hand off, no workload caps) and decision-24 (multi-area-only 2-3 read-only research lanes, single-area swept directly, no nested agents, one consolidation, revert clause); Plan keeps the single plan-review trigger and links to `playbooks/plan.md` for parallel lenses; Verify batches independent checks in one message while keeping "a check counts only when it ran on the current revision", state-scoped permissions, and no duplicate expensive checks.
- [x] #2 Single-home parallel lane rules consistent with `decision-21` and `decision-24`: `framework/playbooks/README.md` → "Fan-out bounds" is a link index only (moments to owning homes); `framework/playbooks/research.md` adds the critical-path test to its fan-out decision without changing read-only, single-consolidation, or no-nesting rules; `framework/playbooks/plan.md` solely owns "Parallel plan review" (same decision-21 trigger, one round of read-only triggered lenses in one message inside the Plan node, no new control state, orchestrator sole plan author and finding judge, no plan-critic role); `framework/roles.md` → "Give a delegate its own files" owns parallel implementer launch with disjoint files, separate checks, and a link to `security.md` for up-front partial-failure policy; `framework/playbooks/review.md` stays unchanged (all triggered reviewers in one message, at most one routed domain playbook each).
- [x] #3 `framework/heuristics.md` adds a "Parallel lanes" starting point framed as critical-path wall time with no workload cap, keeps the existing decision-24 UNVERIFIED line intact, and adds a distinct UNVERIFIED line for broader-lane gains against the decision-24 baseline pointing to "Tuning record" and the revert clause; `framework/harness-engineering.md` owns "Parallelism and latency ceiling" as code-verified structural implications and a future/unimplemented upgrade path, linking to `harness.md` for guard mechanics and naming `isolated_review: false`, whole-tree `diff-hygiene`, non-retry `lease.lock` plus PID-based foreign-lease check and full event-log reread, and shared static start ramp; no speedup numbers.
- [x] #4 `framework/architecture.md` adds one link from the five-job coupling to `workflow.md` → "Keep the default lean" without duplicating lane policy or figures; `CHANGELOG.md` `[Unreleased]` carries `TASK-103`; no extension code, owner gate, workload cap, or host file changes (`hooks.ts` `before_agent_start` banner untouched).
- [x] #5 Checks on the current revision: `git diff --check` before commit and `git diff --check HEAD~1 HEAD` after commit, relative link and section-anchor read-back over every edited file, one-home and decision-21/24 consistency audit, `cd extensions/agent-rig && ../../node_modules/.bin/tsc -p tsconfig.json`, `node --experimental-strip-types check.mjs` (38 groups), `node tools/sync-host.mjs --check` (153/0/0/0), and one whole-diff review round with `docs-reviewer`, `spec-reviewer`, and `security-reviewer` plus the interface cone recording a decision for every finding.
<!-- SECTION:AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Loaded playbooks: `plan.md`, `review.md`. Research: audit of `framework/{workflow,playbooks,roles,heuristics,harness-engineering,architecture}.md`, `extensions/agent-rig/{hooks,control,guard,index}.ts`, `decision-21`, and `decision-24`.

Plan:
Revised plan (independent Plan reviewer returned 5 must-fix and 2 should-fix; all adopted):
- `framework/workflow.md`: "Keep the default lean" gains the critical-path filter (preserving decision-21 and decision-24 narrowness); Plan keeps the single plan-review trigger plus one link to `playbooks/plan.md`; Verify allows batched independent checks without weakening current-revision check or state-scoped permissions.
- `framework/playbooks/README.md` → "Fan-out bounds": link index only (moments to owning homes).
- `framework/playbooks/research.md`: add the critical-path test to its fan-out decision; keep read-only, one consolidation, no nesting.
- `framework/playbooks/plan.md`: sole home for "Parallel plan review" — same decision-21 trigger, one round of triggered read-only lenses in one message inside the Plan node, no new control state, orchestrator sole plan author and finding judge, no plan-critic role.
- `framework/roles.md` → "Give a delegate its own files": explicit parallel implementer launch (disjoint files, separate checks, link to `security.md` for up-front partial-failure policy).
- `framework/playbooks/review.md`: unchanged.
- `framework/heuristics.md`: "Parallel lanes" starting point, existing UNVERIFIED line preserved, distinct UNVERIFIED line for broader-lane gains against the decision-24 baseline.
- `framework/harness-engineering.md`: "Parallelism and latency ceiling" — code-verified implications and future/unimplemented upgrade path, linking to `harness.md` for guard mechanics.
- `framework/architecture.md`: one link from five-job coupling to `workflow.md` → "Keep the default lean".
- `CHANGELOG.md` `[Unreleased]` and this task record; check `git diff --check` before commit and `git diff --check HEAD~1 HEAD` after commit.

Defaults: documentation-only; no workload caps; no removed guards; no restored scout/planner/plan-critic/review-coordinator roles; no runtime code changes; live speed remains UNVERIFIED until measured.

Stop conditions: any conflict with decision-21 or decision-24; any guard weakened or cap introduced; unresolved link or one-home violation; failed check; unexpected local edits.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Scope: optimize the flow and concepts for parallel work — parallel research, parallel plan review, parallel implementers on disjoint files, parallel reviewers, and batched independent checks — without changing runtime code, weakening guards, or adding workload caps.

Documents and files read: routed playbooks (`plan.md`, `review.md`), `framework/{workflow,playbooks/README,playbooks/research,playbooks/plan,roles,heuristics,harness-engineering,harness,architecture,writing,verification,security}.md`, `backlog/decisions/decision-21...` and `decision-24...`, `extensions/agent-rig/{hooks,control,guard,index}.ts`, `extensions/agent-rig/check.mjs`, `CHANGELOG.md`, and `host-manifest.json`.

Checks run and actual results: `python3 /tmp/task103-audit.py` over 10 changed docs -> 0 broken links/anchors, 0 runtime/config files changed, decision-21/24 invariants OK; `git diff --check` clean before commit and `git diff --check HEAD~1 HEAD` clean after commit; `cd extensions/agent-rig && ../../node_modules/.bin/tsc -p tsconfig.json` -> clean; `node --experimental-strip-types check.mjs` -> 38 groups passed (two intermediate runs hit `[rig] control-event-log: lease lock busy` under concurrent tool activity — the exact non-retry `lease.lock` ceiling documented in `harness-engineering.md` — and passed on a clean rerun); `node tools/sync-host.mjs --check` -> 153 managed, 153 match, 0 missing, 0 stale, 0 unknown.

Real task and observable result: `workflow.md` owns the critical-path filter, single plan-review trigger with link, and batched independent checks with a no-duplicate-expensive-check rule; `playbooks/README.md` is a link index of parallel moments; `playbooks/research.md` adds the critical-path test; `playbooks/plan.md` solely owns parallel plan review in one message; `roles.md` owns critical-path-qualified parallel implementer launch; `heuristics.md` adds a parallel-lane starting point and a distinct UNVERIFIED evidence line; `harness-engineering.md` documents code-verified runtime ceilings and the future upgrade path; `architecture.md` links five-job coupling to the filter; `playbooks/review.md` and all runtime code untouched.

Independent reviews and verdicts: independent plan review (Plan reviewer, 5 must-fix and 2 should-fix adopted); one whole-diff review round with `docs-reviewer`, `spec-reviewer`, and `security-reviewer` plus the interface cone. Must-fixes resolved in one pass: added the full `events.jsonl` reread and PID-based foreign-lease check to `harness-engineering.md`, and stated the no-duplicate-expensive-check rule in `workflow.md` → Verify while clarifying external-world idempotency. Minor findings also fixed: plan.md blank line and docs lens trigger, roles.md critical-path qualifier and reduced duplication, harness-engineering.md per-`ExtensionAPI` start ramp and trimmed guard enumeration, CHANGELOG UNVERIFIED marker, and the router's role-restoration-ban index line. `security-reviewer` found no must-fix security blockers.

Criteria met: #1, #2, #3, #4, #5.

Criteria unmet or UNVERIFIED: live wall-clock gain from broader parallel lanes remains UNVERIFIED against the decision-24 baseline; no paired measurement recorded; real concurrent-lane lock contention, event-write errors, and cross-lane `diff-hygiene` finish holds remain structurally documented but not measured. The five TASK-100 `control.ts` security blockers remain a separate task.

Next action: measure one representative multi-area task against the decision-24 baseline and record in `framework/heuristics.md` → "Tuning record" before treating broader parallel-lane gains as proven; resolve the separate `control.ts` blockers.
<!-- SECTION:FINAL_SUMMARY:END -->
