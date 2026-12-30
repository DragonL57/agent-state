# Changelog

## [Unreleased]
- TASK-103 optimized the flow for parallel lanes without changing runtime code or workload caps: `workflow.md` owns the critical-path filter, batched independent checks, and the single plan-review trigger; `playbooks/README.md` indexes parallel moments by owning home; `playbooks/research.md` adds the critical-path test; `playbooks/plan.md` owns parallel plan review in one message; `roles.md` owns parallel implementer launch on disjoint files; `heuristics.md` adds a parallel-lane starting point and keeps broader-lane gains UNVERIFIED; `harness-engineering.md` documents code-verified runtime latency ceilings and the future upgrade path; `architecture.md` links five-job coupling to the filter; live wall-clock gains remain UNVERIFIED.
- TASK-102 aligned tracked skills, role cards, and `extensions/agent-rig/README.md` with the current `/home/thelong/coding/agent-state` checkout, kept the live `/rig-workflow` command, aligned skill pointers with `harness-engineering.md`, and installed the synced managed files into `~/.pi/agent/` with a mandatory backup and 153/0/0/0 host check; historical decision and task records keep their original wording.
- TASK-101 revised the documentation and concepts from the full five-job course: `framework/architecture.md` owns the sole table of second-hand course/benchmark figures (all UNVERIFIED), architecture archetypes, A2A vs MCP, and a build-order pointer; canonical homes gained named planning methods, vault+proxy and container vs microVM isolation, the output truncation recipe, the Huang et al. vs Self-Refine framing, named memory designs, and the explicit two-stall to Wait progression; `framework/harness-engineering.md` owns production deployment and build order; retired the orphan `framework/diagrams/rig-layers.svg` (TASK-95/TASK-88 notes below). Live gains remain UNVERIFIED.
- TASK-100 extended the append-only control event log for five-part evaluation: `model_input` (fail-closed length/hash metadata only, no prompt text), `model_output` (bounded redacted asks, duration, token/cost usage), `tool_duration`, and `tool_result` usage; `events.jsonl` is 0600 and every append runs under the `lease.lock` mutex with monotonic `seq` resync; field and redaction rules live in [workflow.md](framework/workflow.md) → "Approval, event log, and lease" (including `owner_approval`); `check.mjs` extended to 38 groups. Full prompt replay, cross-process lease atomicity, and arbitrary-secret redaction remain UNVERIFIED.
- TASK-99 revised the rig around the five agent jobs (planning, execution, reflection, memory, control): `framework/architecture.md` owns the five-job concept model, canonical homes carry the step graph, execution tiers, reflection ladder, memory rules, and state machine, and `extensions/agent-rig/control.ts` enforces state transitions, state-scoped tool permissions, stall→replan→wait detection, an append-only redacted JSONL event log, and a job lease; `check.mjs` extended to 37 groups. Live gains remain UNVERIFIED.
- TASK-97 restored strict backlog-driven work: `framework/workflow.md` → "Backlog owns the work" is the single rule home, `~/.pi/agent/AGENTS.md` dropped the skip-commit fallback, and `extensions/agent-rig/backlog.ts` + `backlog-guard` derive and enforce task codes on commits (35 check groups).
- TASK-98 added the `bash-complex` safety verdict (under `bash-guard`) in `extensions/agent-rig/guard.ts`: refuses script-like inline bash before execution with a write-file-and-review remedy; extended `check.mjs` to 36 groups and aligned docs.
- TASK-97 / TASK-98 review fixes landed under the same tasks: linear nested-script extraction, mutation-only config owner gate with `cd` tracking, external-wrapper and process-substitution coverage, single-home link repair, and 36-group regression checks.
- Replaced `framework/context.md` → "Load progressively" with a link to `framework/writing.md` → "Disclose progressively".
- Converted `agentic-system-design` and `instruction-craft` to thin pointers.
- Retired their duplicated `references/` templates.
- Added the host surface inventory to `framework/harness-engineering.md`.
- Removed the standalone `grilling` skill and orphan `tools/__pycache__`.
- Tracked all 8 Pi skills and 9 role cards in `skills/` and `agents/`.
- Added `host-manifest.json` and `tools/sync-host.mjs` for checked host sync with mandatory backup.
- Recorded the ownership change in `decision-25`.
- Added `plan-before-edit` to `extensions/agent-rig/hooks.ts`.
- Aligned the `before_agent_start` banner with routed playbooks and the plan and tracker step.
- Extended `check.mjs` to 25 groups, including redaction checks on chained notes.
- Added `plan-continuous`, `plan-turn-nudge`, and `plan-finish-hold` to `extensions/agent-rig/hooks.ts`: evidence-derived `plan-step` marks advising exact `todo(update ...)` calls, drift warnings, `turn_end` escalation on persistent drift, and a finish hold on unmarked progress.
- Updated the `before_agent_start` banner to the research -> plan -> review -> execute sequence with plan revision on new context and an explicit local todo requirement.
- Fixed `extensions/agent-rig/guard.ts` `extractHeredocs` to index delimiter lines and track line numbers incrementally, removing two quadratic scans on the bash hot path.
- Capped `guard.ts` `policyReason` recursion depth at 8, indexed heredoc delimiter lines, and grep-indexed segments by line to remove quadratic and exponential stalls on the bash guard path; `boundedBashWrite` shares `SYNTAX_MAX_BYTES` from `guard.ts`.
- Declared `refuse_finish` for `plan-turn-nudge` and gated the check-based hold on `verify-after-edit` or `blocked-check-finish` so rule selection fails closed.
- Extended `check.mjs` to 34 groups and aligned `framework/harness.md`, `framework/harness-engineering.md`, `framework/heuristics.md`, `extensions/agent-rig/README.md`, `skills/agent-state/SKILL.md`, and `~/.pi/agent/HARNESS.md`.
- Added watched staging patterns and the colon reveal from humanizer issue #399 to `framework/writing.md` → "Use plain human writing".
- Cited [blader/humanizer](https://github.com/blader/humanizer) and installed `humanizer` as a thin skill.
- Added `framework/harness-engineering.md` with five harness subsystems, four context operations, skills hosting, agent coordination, and the Modulator enforcement ladder.
- Added `agents/harness-designer.md` and the `harness-designer` role charter in `framework/roles.md`.
- Added the fit-check pointer to `~/.pi/agent/AGENTS.md`.
- Added `framework/playbooks/` with a trigger router and seven sourced domain and workflow playbooks.
- Wired progressive playbook loading into `framework/README.md`, `workflow.md`, `roles.md`, `heuristics.md`, and root `README.md`; recorded the narrow conditional fan-out trial in `backlog/decisions/decision-24`.

### TASK-95 diagrams and explicit item lists

- Added three SVG diagrams (`framework/diagrams/rig-layers.svg`, `rig-events.svg`, `rig-bash-guard.svg`) embedded in `framework/architecture.md` and `framework/harness.md`.
- TASK-101 retirement note (2026-12-30): `rig-layers.svg` was orphaned when TASK-99 replaced the seven-layer model with five jobs and was removed from the tree; its historical addition remains recorded here.
- Spelled out every grouped rule and the seven-layer order as explicit numbered or bulleted items.

- Indexed `agent-rig` and all 15 needed upstream packages in `extensions/index.json`, with pinned versions, licenses, roles, and replication mode; recorded the index-only choice in `backlog/decisions/decision-23`.
- Removed `https://github.com/5omeOtherGuy/pi-mistral-subscription` from `settings.json` `packages` and `extensions/index.json` at the owner's request; 14 packages remain (9 install-by-source, 5 host-runtime).
### TASK-94 Add native web_search and remove upstream compaction package

- Added `extensions/agent-rig/web-search.ts`: native `web_search` tool calling the Exa Search API, with `EXA_API_KEY` / host `exa.apiKey` auth, bounded request timeout and output, and stubbed-fetch check coverage.
- Removed `npm:@lll9p/pi-better-compaction` from `settings.json` `packages`; `agent-rig` now owns `~/.pi/agent/rig-compact-summarizer.json` and uses Pi's native summarizer for fallback and background precompute.
- Aligned `extensions/agent-rig/README.md`, root `README.md`, `framework/architecture.md`, `~/.pi/agent/HARNESS.md`, and `check.mjs` (23 groups).

### TASK-93 Inherit the session model for compaction

- Set `compactionModel` to `null` in the tracked seed config and the live host config, so fallback compaction and background precompute inherit the active session model instead of pinning a fixed provider model.
- Added a check assertion that the seeded config keeps `compactionModel: null`, and aligned `extensions/agent-rig/README.md`.

### TASK-92 Consolidate rig naming and harness guidance

- Renamed the custom Pi surfaces to one rig scheme: `/rig-compact`, `/rig-workflow`, `/rig-status`, `/rig-review-brief`; `RIG_MODE`, `RIG_RULES`, `RIG_SHELLCHECK`, `RIG_STATE_DIR`; `rig:` / `[rig]` notices; state dir `~/.local/state/rig`; config files `rig-compact.json` and `rig-compact-native.json`.
- Revised the one-time start nudge so its code-work guidance is conditional and Q&A or research sessions are told to answer directly without looking for a project.
- Removed the state-directory checkout-confinement guard so the extension loads from any working directory, and aligned `check.mjs` and live docs.

### TASK-91 Clean up Bash guard parser and false positives

- Replaced split tokenizers with one zero-dependency shell parser in `guard.ts`; fixed `2>&1`, `python3 -c`, and `curl | python3` false positives while adding `eval` and `find -exec` literal checks.
- Added opt-in `LEAN_HARNESS_SHELLCHECK=1` error gate (fails closed), 22 check groups, and aligned docs.

### TASK-90 Guard and correct Bash calls before execution

- Enabled `refuse_call` and added `guard.ts`: fail-closed `bash -n` syntax check on stdin, destructive and root-traversal blocking, and a one-turn correction reason for cheap models; safety denials always block while style refusals are bounded at 5/session and 1 per unresolved state.
- Added `use-edit-tools` reminder on shell source writes, shared `redact.ts`, 21 check groups, and aligned docs.

### TASK-89 Upgrade agent-rig to follow the holistic architecture concepts

- Added `extensions/agent-rig/cone.ts` and `/rig-review-brief`: deterministic whole-diff plus 1-hop interface-cone brief with abstention and checkable-finding wording (zero model calls).
- Added `LEAN_HARNESS_MODE=observe` to `hooks.ts`: zero injected bytes, zero finish holds, JSONL opportunity logging for the measurement loop.
- Expanded `check.mjs` to 16 groups and aligned `extensions/agent-rig/README.md`, root `README.md`, `framework/architecture.md`, `framework/harness.md`, and `~/.pi/agent/HARNESS.md`.

### TASK-88 Map Modulator concepts into a holistic rig architecture

- Added `framework/architecture.md`: seven layers (contract, flow, context economy, runtime reflexes, independent judgment, trust, measurement), a concept-to-component coupling table, and an explicit portability and evidence boundary.
- TASK-101 retirement note (2026-12-30): the seven-layer model was superseded by the five-job model in TASK-99; see [architecture.md](framework/architecture.md).
- Adapted Modulator concepts at `434cb8b` (stable prefix, bounded gates, source-level context hygiene, fail-closed capabilities, cheap reflexes, checkable findings, measurement loop) without porting its exact packs or evaluation machinery. Live speedup and quality parity remain `UNVERIFIED`.

### TASK-87 Consolidate custom Pi extensions into one tracked agent-rig extension

- Added `extensions/agent-rig/` as the single tracked Pi extension: `hooks.ts` (runtime hooks), `compact/` (restored early compaction), `config/pi-better-compaction.json`, `/rig-status`, `check.mjs`, and `README.md`.
- Installed it as the sole custom extension path in `~/.pi/agent/settings.json`, replacing the separate home-local copies. Third-party npm packages remain in `settings.json` `packages`.
- Verified with strict `tsc`, 14-group stubbed-loader check, and real Pi 1.12.0 load.

### TASK-86 Document the runtime hook layer a good harness needs

- Added `framework/harness.md`: four event points, seven host capabilities, four responses, activation fail-closed, trust, gate retry bounds, and hook-backed rules.
- Cited PathGuided/modulator (`434cb8b`) for the event contract, capability manifest, rule pack schema, and the cited trials behind each behavior.
- Documented the host-specific install fields a new hook needs and mapped hook-only behaviors as `not portable` on hosts without the capability.
- Added hook-backed rules to workflow, context, roles, heuristics, and README without reintroducing numeric workload caps. Live harness gains remain UNVERIFIED.


### TASK-85 Revise the rig model for fewer turns without workload caps

- Replaced the workflow, plan-swarm, planner, critic, coordinator, and unit model with one main-session writer, one short plan, one review round on the whole diff, and one fix pass.
- Kept plan review for trust boundaries, public contract changes, and owner requests; kept specialist reviewers only on their trigger.
- Removed every workload cap: the 400-line review batch, turn, minute, assignment, correction, and round limits in `framework/heuristics.md` and the documents that cited them.
- Kept test-first checks, independent whole-diff review, security and owner gates, and recorded evidence. Live turn savings and quality parity remain UNVERIFIED.

### TASK-84 Rewrite the repository as a plain agent framework

- Replaced the renderer-based agent-state project with a canonical plain-Markdown book for designing and replicating the owner's personal AI coding workflow.
- Added host-neutral guides for system design, workflow, roles, context, early compaction, instruction writing, replication, verification, and security.
- Kept numerical budgets and compaction values as owner-experience starting points with tuning records, not universal enforced caps.
- Removed the tracked host trees, renderer, extensions, package tooling, CI, and test suite from this rewrite branch. Backlog and observations remain optional history.
- Cross-harness compatibility, live speedup, and compaction gains remain UNVERIFIED. Earlier entries remain in Git history and the optional Backlog records.
