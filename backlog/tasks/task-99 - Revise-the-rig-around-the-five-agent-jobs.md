---
id: TASK-99
title: Revise the rig around the five agent jobs
status: In Progress
assignee: []
created_date: '2026-12-29T17:00:00Z'
updated_date: '2026-12-29T17:00:00Z'
labels: []
dependencies: []
ordinal: 99000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Revise the rig system around the five jobs from the owner-supplied architecture course: planning, execution, reflection, memory, and control. Keep one canonical home per rule, no workload caps, fail-closed trust boundaries, and the existing six-node run graph. Add a code-enforced control loop (allowed state transitions, state-scoped tool permissions, progress/stuck detection, append-only event log, and job lease) in `extensions/agent-rig/`, and prove it with a behavioral check group. Cite the underlying published sources and mark unmeasured live gains UNVERIFIED.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] #1 `framework/architecture.md` organizes the rig around the five jobs (planning, execution, reflection, memory, control) with one canonical home and live component per job, the walk-backwards debugging rule, and an evidence boundary that cites the underlying papers and marks the owner-supplied simulation and live rig gains UNVERIFIED.
- [x] #2 Canonical homes carry the five-job rules without duplication: `framework/design.md` (step goal/input/tool/done condition mapped onto the existing Input/Output/Check/Failure branch fields, dependency graph, pre-run plan validation, two-level plan, loop vs graph vs search), `framework/security.md` (read/reversible/irreversible tool tiers overlaid on the existing five action classes, downgrade that keeps owner approval for the eventual irreversible step, partial-failure choice, transient-only retries, untrusted-content tightening, shared helper budget), `framework/verification.md` (reflection ladder, reviewer calibration, concrete findings, stop when no new findings, five-part evaluation), and `framework/context.md` with `framework/compaction.md` (in-run placement and compaction pointer, working file, cross-run source/date/scope, permission filter, storage by query, load rules/search rest, hint-not-proof, maintenance, external content never a rule, memory on/off test).
- [x] #3 `framework/workflow.md` is the sole policy home for the state machine transition table (with `Wait` as a parked control state, not a 7th workflow node), state-scoped tool subsets, replan triggers and stuck→replan→wait progression, approval as a row, append-only event log, job lease, and nested step/job/team loops solved at the smallest loop; `framework/harness.md` maps events/capabilities and links to it. No numeric workload cap is introduced.
- [x] #4 `extensions/agent-rig/control.ts` implements the state transition table, state-scoped tool permission check, check-signature stall detector, append-only redacted JSONL event log, and job lease; `hooks.ts` and `index.ts` wire them into `tool_call`, `tool_result`, `agent_before_settle`, `RIG_MODE` fail-closed activation, and `/rig-status`.
- [x] #5 `extensions/agent-rig/check.mjs` adds group 37 proving allowed/refused transitions, state-scoped tool permissions, stall→replan→wait notes, append-only event log with redaction, and lease conflict handling; `node --experimental-strip-types check.mjs`, `cd extensions/agent-rig && ../../node_modules/.bin/tsc -p tsconfig.json`, `node tools/sync-host.mjs --check`, and `git diff --check` pass on the current revision.
- [x] #6 Root `README.md`, `framework/README.md`, `framework/heuristics.md`, `framework/playbooks/plan.md`, `framework/roles.md`, `framework/harness-engineering.md`, `skills/agent-state/SKILL.md`, `extensions/agent-rig/README.md`, and `CHANGELOG.md` under `[Unreleased]` align with the revised five-job model, and `CHANGELOG.md` under `[Unreleased]` carries `TASK-99`, including the 37-group count and a documentation audit (link targets, one home per rule, UNVERIFIED labels) with no false links.
<!-- SECTION:AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Loaded playbooks: `research.md`, `plan.md`, `review.md`. Verified sources: LLMCompiler (ICML 2024, PMLR v235), ReWOO (arXiv:2305.18323), CodeAct (ICML 2024, PMLR v235), ReAct (arXiv:2210.03629), Tree of Thoughts (NeurIPS 2023, arXiv:2305.10601), Huang et al. "Large Language Models Cannot Self-Correct Reasoning Yet" (ICLR 2024, arXiv:2310.01798), Self-Refine (arXiv:2303.17651), Reflexion (NeurIPS 2023, arXiv:2303.11366), Liu et al. "Lost in the Middle" (TACL 2024, arXiv:2307.03172), MemGPT (arXiv:2310.08560), Voyager (arXiv:2305.16291), Generative Agents (UIST 2023, arXiv:2304.03442), Cognition "Multi-Agents: What's Actually Working" (2026-04-22, vendor blog post). Independent plan review decisions: `workflow.md` is sole policy home for the control state machine and `harness.md` links; `Wait` is a parked control state, not a 7th workflow node; all five existing security action classes stay with tool tiers as an overlay and owner approval preserved; four-field step mapping augments rather than replaces Input/Output/Check/Failure branch; state-scoped permissions enforce in `tool_call`; `RIG_MODE=observe`/`silent` inject zero bytes and hold no finish; new numbers live in `heuristics.md` with evidence labels; documentation audit covers links, one-home, UNVERIFIED labels, and the 37-group count.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Scope: revise the rig around the five jobs (planning, execution, reflection, memory, control) with one canonical home per rule, plus a code-enforced control loop in the tracked Pi extension.
Documents and files read: routed playbooks (`research.md`, `plan.md`, `review.md`), `framework/*.md`, `extensions/agent-rig/{index,hooks,guard,cone,backlog,redact,check.mjs,README.md}`, `README.md`, `CHANGELOG.md`, `skills/agent-state/SKILL.md`, `skills/agentic-system-design/SKILL.md`, `~/.pi/agent/HARNESS.md`, `host-manifest.json`, and the cited papers.
Checks run and actual results: `node --experimental-strip-types check.mjs` -> `agent-rig: 37 groups passed`; `cd extensions/agent-rig && ../../node_modules/.bin/tsc -p tsconfig.json` -> clean; `node tools/sync-host.mjs --check` -> 153 managed, 153 match, 0 missing, 0 stale, 0 unknown; `git diff --check` -> clean; relative link and section-anchor audits over all 19 edited Markdown files -> 0 broken links, 0 section mismatches.
Real task and observable result: `control.ts` enforces the state table in `workflow.md`, state-scoped tool permissions (no editing during verify, no publishing before a check from build/review, no writes in wait), check-signature stall detection (`control-replan` then `control-wait`), an append-only redacted `events.jsonl` with `RIG_RESUME=1` state restoration, and a lock-protected `lease.json` with expiry; group 37 proves these through the hook stack, including check-keyword laundering probes and same-session owner-answer release.
Independent reviews and verdicts: plan review (harness-designer, 12 findings adopted with revisions to AC #3 and the task notes); whole-diff spec, security, test, and docs reviews in one round; accepted must-fixes applied in one fix pass and confirmed by a second security review plus a final fix for verify-state write pipelines; all blocking findings closed.
Criteria met: #1, #2, #3, #4, #5, #6.
Criteria unmet or UNVERIFIED: live turn savings, quality parity, latency, and token cost of the five-job rig remain UNVERIFIED; cross-process lease atomicity beyond the `lease.lock` directory mutex, arbitrary-secret redaction, Pi `user_bash` and command handlers, and `codemode`/deferred tool hiding remain outside the stubbed check or host capability.
Next action: run `/reload` in the active Pi session, then screen the control rules with `RIG_MODE=observe` and record a paired comparison in `framework/heuristics.md` -> "Tuning record" before treating live gains as proven.
<!-- SECTION:FINAL_SUMMARY:END -->
