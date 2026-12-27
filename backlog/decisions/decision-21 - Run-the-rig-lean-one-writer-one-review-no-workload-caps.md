---
id: decision-21
title: 'Run the rig lean: one writer, one review, no workload caps'
date: '2026-12-27T06:06:06Z'
status: accepted
---
## Context

<!-- SECTION:CONTEXT:BEGIN -->
The owner reported that features take far too long because the rig spends many turns on small steps: plan swarms, a role matrix, per-unit bookkeeping, 400-line review batches, and fixed turn and assignment caps. Earlier plain-playbook runs finished faster. The owner asked to remove every cap and adopt a workflow that completes a task in fewer turns or model calls while keeping the same code quality.
<!-- SECTION:CONTEXT:END -->

## Decision

<!-- SECTION:DECISION:BEGIN -->
The framework flow becomes one main-session writer, one short plan, one review round on the whole diff at any size, one fix pass, one verify, and one hand off. Plan review runs only for a trust boundary, a public contract change, or an owner request. The scout, planner, plan critic, and review coordinator roles are removed; specialist reviewers run only when the change touches what their role protects. Heuristics keep experience-based compaction and observation values but no workload cap: no 400-line review batch, no turn, minute, assignment, correction, or round limit. Test-first checks, independent whole-diff review, security and owner gates, and recorded evidence stay.
<!-- SECTION:DECISION:END -->

## Consequences

<!-- SECTION:CONSEQUENCES:BEGIN -->
The workflow, roles, heuristics, design, verification, context, and README documents change. Framework maps and links stay valid. Live turn savings and quality parity are UNVERIFIED until a reader records a real task.
<!-- SECTION:CONSEQUENCES:END -->

## Alternatives

<!-- SECTION:ALTERNATIVES:BEGIN -->
Keeping the caps was rejected because the owner named them as the source of slow completion. Splitting large diffs was rejected because diff size is not a quality signal. Removing the review gate or specialist triggers was rejected because code quality must stay.
<!-- SECTION:ALTERNATIVES:END -->

