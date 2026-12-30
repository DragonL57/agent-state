---
id: TASK-101
title: Revise documentation and concepts from the full five-job course
status: Done
assignee: []
created_date: '2026-12-30T18:00:00Z'
updated_date: '2026-12-30T18:00:00Z'
labels: []
dependencies: []
ordinal: 101000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Revise the canonical documentation and concepts to reflect the full owner-supplied course on the five agent jobs (planning, execution, reflection, memory, control). TASK-99 established the five-job model; this task closes the remaining gaps: named designs and second-hand benchmark results marked UNVERIFIED, architecture archetypes, production deployment concerns, build order, A2A vs MCP, output truncation recipe, container vs microVM isolation, explicit stall-to-wait progression, and stale seven-layer references. Keep one canonical home per rule, do not change extension behavior, and keep the five control-guard security blockers found in TASK-100 as a separate task.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 `framework/architecture.md` owns "Course methods and second-hand results" (the sole home for second-hand course/benchmark figures, all marked UNVERIFIED), "Architecture archetypes" (course nomenclature and "which job carries the weight" only, linking `framework/design.md` for selection rules), a pure build-order pointer to `framework/harness-engineering.md`, and A2A vs MCP with a pure pointer to `framework/security.md` for external-input treatment.
- [x] #2 Canonical homes gain missing course details without duplicating rules: `framework/design.md` names ReAct, LLMCompiler/ReWOO, and Tree of Thoughts in "Plan as a graph" and links `architecture.md` for numbers; `framework/security.md` names vault+proxy and container vs microVM, linking `harness.md` for truncation; `framework/harness.md` states the summary + first failure + file-path recipe as an UNVERIFIED course target against live `hooks.ts` behavior while preserving error status and exit code as a `change_output` requirement; `framework/verification.md` frames Huang et al. vs Self-Refine and Cognition fresh-context review without repeating numbers, and amends "Verify documentation" to distinguish `heuristics.md` starting points from `architecture.md` second-hand figures; `framework/context.md` names Lost in the Middle, MemGPT, and Voyager and links the memory on/off experiment; `framework/workflow.md` and `framework/heuristics.md` state the two-stall to Wait progression and `MAX_REPLANS = 2` as a stall signal/gate bound, not a workload cap.
- [x] #3 `framework/harness-engineering.md` owns "Production deployment" as an index of pointers plus deployment-specific rules (versioning model+prompt+tools+rules, canary, cost per finished job as a measurement, and explicit logged bad-day degradation), and "Build order" (control, one real check, planning, memory, more agents last); gateway, per-part evaluation, prompt-prefix caching, and model tiering link to their existing homes; no guard is copied or weakened and no workload cap is introduced.
- [x] #4 `README.md`, `framework/README.md`, and `CHANGELOG.md` align with the revised concept map; the orphan `framework/diagrams/rig-layers.svg` is retired with dated notes in the historical TASK-95 and TASK-88 changelog entries and the TASK-95 task record; tracked `skills/` and `agents/` stay untouched to avoid an unapproved real-home write (stale path cleanup is deferred to an owner-approved host-sync task).
- [x] #5 Checks on the current revision map to every AC: relative link and section-anchor resolution (`#1`–`#4`), one-home and UNVERIFIED-label audit (`#1`–`#3`), fail-closed/no-workload-cap audit and `MAX_REPLANS` consistency (`#2`, `#3`), `node tools/sync-host.mjs --check` still 153/0/0/0 (`#4`), `git diff --check` clean, read-back of concept-map and retirement notes (`#4`), and one review round with `docs-reviewer`, `spec-reviewer`, and `security-reviewer` over the whole diff plus the interface cone, recording a decision for every finding (`#5`); task-101 AC ticked, final summary written, `status: Done`, and one local commit under `TASK-101`.

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Loaded playbooks: `plan.md`. Independent plan review: Plan reviewer returned 7 must-fix, 6 high/should-fix, and 2 minor findings; all adopted in the revised AC and notes below. Research: Explore audit of five-job concept coverage across canonical docs, skills, backlog records, and CHANGELOG.

Revised plan:
- `framework/architecture.md`: "Course methods and second-hand results" table (sole home for second-hand figures, all UNVERIFIED), "Architecture archetypes" (course names and "which job carries the weight" only), build-order pointer, A2A vs MCP + pointer to `security.md`.
- `framework/design.md`: name ReAct, LLMCompiler/ReWOO, Tree of Thoughts in "Plan as a graph"; link `architecture.md` for numbers.
- `framework/security.md`: vault+proxy and container vs microVM; link `harness.md` for truncation.
- `framework/harness.md`: summary + first failure + full-log path recipe preserving error status and exit code.
- `framework/verification.md`: Huang et al. vs Self-Refine framing, Cognition fresh-context reviewer without numbers; amend "Verify documentation" for numeric-claim homes.
- `framework/context.md`: Lost in the Middle, MemGPT, Voyager names; memory on/off A/B pointer.
- `framework/workflow.md` + `framework/heuristics.md`: two-stall -> Wait progression, `MAX_REPLANS = 2` as stall signal/gate bound; describe `ownerAnswer()` as releasing on any user turn in the same process, not a verified fail-closed answer gate.
- `framework/harness-engineering.md`: "Production deployment" index of pointers plus versioning, cost per finished job, and explicit logged bad-day degradation; "Build order". No numbers, no copied guard rules.
- `README.md`, `framework/README.md`, `CHANGELOG.md`; retire `framework/diagrams/rig-layers.svg` with dated notes in historical TASK-95 and TASK-88 entries and task-95 record; leave tracked `skills/` and `agents/` untouched.

Defaults: one canonical home per rule; second-hand course numbers live only in `architecture.md` marked UNVERIFIED; fail-closed owner gates outrank course convenience recommendations (memory down is an explicit logged degradation with missing facts UNVERIFIED, never a silent fallback); no workload cap; no extension code changed; no real-home write without separate owner approval.

Stop conditions: conflict between a course recommendation and a fail-closed gate (keep the gate, record the gap); unresolved link or one-home violation; failed `sync-host --check` or `git diff --check`; unexpected local edits.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Scope: revised canonical documentation and concepts from the full owner-supplied five-job course, closing the gaps left by TASK-99 without changing extension code or host files.

Documents and files read: routed playbooks (`plan.md`, `review.md`), all `framework/*.md`, root `README.md`, `CHANGELOG.md`, `skills/agent-state/SKILL.md`, `skills/agentic-system-design/SKILL.md`, `host-manifest.json`, `extensions/agent-rig/{control,hooks,guard}.ts`, `backlog/tasks/task-95...`, `task-99...`, `task-100...`, and the full course transcript.

Checks run and actual results: `python3 /tmp/task101-audit.py` over 14 edited docs -> 0 broken relative links or section anchors, no second-hand course numbers outside `framework/architecture.md`, no live link to the retired `rig-layers.svg`; `git diff --check` -> clean; `node tools/sync-host.mjs --check` -> 153 managed, 153 match, 0 missing, 0 stale, 0 unknown; `cd extensions/agent-rig && node --experimental-strip-types check.mjs` -> 38 groups passed; `tsc -p tsconfig.json` -> clean.

Real task and observable result: second-hand figures sole-homed and labeled UNVERIFIED in `framework/architecture.md` → "Course methods and second-hand results"; archetypes, production deployment, build order, named planning/memory/reflection methods, vault+proxy and container vs microVM, two-stall to Wait progression, and honest live-gap notes for `ownerAnswer()` and `offload()` landed in their canonical homes; orphan seven-layer SVG retired with dated historical notes.

Independent reviews and verdicts: plan review (Plan reviewer, 7 must-fix adopted in the revised AC); one whole-diff review round with `docs-reviewer`, `spec-reviewer`, and `security-reviewer` plus the interface cone and historical CHANGELOG/TASK-95 entries. Every must-fix was applied in one fix pass: duplicated reflection rung removed, sweeping numeric claims qualified, production pointers and tiering links corrected, truncated-output recipe marked an UNVERIFIED course target against live `hooks.ts`, A2A/MCP and security pointers made pure, README link paths fixed, and Markdown spacing repaired. `security-reviewer` found no must-fix blockers to acceptance.

Criteria met: #1, #2, #3, #4, #5.

Criteria unmet or UNVERIFIED: all quoted course and benchmark figures remain second-hand and UNVERIFIED in this rig; live gains, process-exit on `Wait`, and the full truncation recipe are not implemented or measured here. Tracked `skills/` and `agents/` keep stale `/home/thelong/Projects/agent-state` paths and are deferred to an owner-approved host-sync task. The five security blockers found in pulled TASK-100 `control.ts` remain a separate task.

Next action: obtain owner approval for a separate host-sync task to fix stale absolute paths across tracked skills/role cards, and resolve the separate `control.ts` security blockers before treating the live control loop as fail closed.

TASK-102 dated note (2026-12-30): the stale-path sentence in "Criteria unmet or UNVERIFIED" above and the first clause of "Next action" are superseded — TASK-102 fixed the stale absolute paths in all 15 active files and installed the synced copies into local Pi. The five `control.ts` blockers remain open as a separate task.
<!-- SECTION:FINAL_SUMMARY:END -->
