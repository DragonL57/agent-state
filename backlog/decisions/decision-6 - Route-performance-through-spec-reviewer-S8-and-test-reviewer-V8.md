---
updated_date: '2026-12-22T05:29:41Z'
id: decision-6
title: Route performance through spec-reviewer S8 and test-reviewer V8
date: '2026-12-22T05:21:00Z'
status: accepted
---
## Context

<!-- SECTION:CONTEXT:BEGIN -->
The rig enforced clean design, tests, and security but had no route or evidence standard for performance, so an agent could ship a cache, query, loop, or benchmark claim without a baseline, profile, or confidence interval. Fast Anything's verification gate supplied the evidence pattern: an isolated copy, output and write parity, interleaved original/candidate/original timing, 7 runs per side extended once to 21, a 95% interval above the observed noise and minimum gain, a memory ratio, and an inconclusive result that cannot be applied.
<!-- SECTION:CONTEXT:END -->

## Decision

<!-- SECTION:DECISION:BEGIN -->
No performance agent. `spec-reviewer` runs S8 on any change workflow step 1 routes to `.rig/playbooks/performance.md`; `test-reviewer` runs V8 on the same route; the implementer reads the playbook when routed. The playbook owns the trigger, sketch, red flags, and default benchmark thresholds (7/21 runs, 3% minimum gain, 15% maximum memory growth) and the plan overrides each with a reason. `pi/AGENTS.md` stays unchanged because it is a sensitive path; a one-file change under the exemption therefore gets no performance review unless another route applies.
<!-- SECTION:DECISION:END -->

## Consequences

<!-- SECTION:CONSEQUENCES:BEGIN -->
Routed work owes a measured baseline, a sketch, and benchmark evidence; no new agent or dependency is installed; fast-anything stays an optional external tool, not a requirement; the playbook text and route are pinned by `tests/rig-performance-rules.test.mjs`.
<!-- SECTION:CONSEQUENCES:END -->

## Alternatives

<!-- SECTION:ALTERNATIVES:BEGIN -->
A performance-reviewer agent (cost: an extra launch per review round, overlap with S8 and V8, reverses the extra-reviewer removal); hired per-task thresholds with no defaults (cost: every task reinvents the run count, gain, and memory budget); adding fast-anything as a tracked dependency or MCP server (cost: Node 24.14+ requirement against Node 22, plus a maintainer dependency for a verification gate the playbook can state directly); editing `pi/AGENTS.md` now (cost: waits on the owner's sensitive-path read).
<!-- SECTION:ALTERNATIVES:END -->
