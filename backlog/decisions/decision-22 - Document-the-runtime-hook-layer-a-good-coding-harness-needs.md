---
id: decision-22
title: Document the runtime hook layer a good coding harness needs
date: '2026-12-27T06:15:53Z'
status: accepted
---
## Context

<!-- SECTION:CONTEXT:BEGIN -->
TASK-85 made the workflow lean but left the framework describing static instructions only. The owner asked how to build a good coding harness, including what needs hooks or installations to work. PathGuided/modulator (Apache-2.0, commit 434cb8b, read 2026-12-27) publishes a runtime layer of four events, seven host capabilities, four responses, 23 universal rules, 30 stack packs, and 225 research interventions with 364 logged trials. Its own research shows static instruction wording has no consistent effect across 86 rules on 4,012 scored responses.
<!-- SECTION:CONTEXT:END -->

## Decision

<!-- SECTION:DECISION:BEGIN -->
Add framework/harness.md as the canonical home for the runtime hook layer: the four event points (start, tool_call, tool_result, finish), the seven capabilities (tell, change_input, change_output, refuse_call, refuse_finish, isolated_review, cancel_observation), the four responses (tell, change, refuse, review) with refuse > change > review > tell precedence, activation fail-closed, repository trust, bounded gate refusals, the hook-backed behaviors with their evidence, and the host-install fields a new hook needs. The workflow, context, roles, heuristics, and README link the new rules. Gate refusals are bounded; task effort remains uncapped.
<!-- SECTION:DECISION:END -->

## Consequences

<!-- SECTION:CONSEQUENCES:BEGIN -->
framework/harness.md is canonical for runtime hooks; workflow.md and context.md own where the hook-backed rule fires; heuristics.md owns the gate-refusal starting point; replication.md owns the host mapping. Every citation is to PathGuided/modulator paths at commit 434cb8b. Live harness gains and the 18.5-point Workhorses average remain UNVERIFIED here.
<!-- SECTION:CONSEQUENCES:END -->

## Alternatives

<!-- SECTION:ALTERNATIVES:BEGIN -->
Leaving the hook layer undocumented was rejected because a static contract cannot detect a blocked check, an untouched caller, or a polluted fix thread. Copying the Modulator pack schema was rejected because this repository is a plain documentation book. Documenting only prose rules was rejected because the cited research shows wording alone has no consistent effect.
<!-- SECTION:ALTERNATIVES:END -->

