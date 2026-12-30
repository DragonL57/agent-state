# Research playbook

Use when 2 or more distinct areas need investigation before planning.

## Decide whether to fan out

1. Name the facts needed before reading anything. See [context.md](../context.md) → "Sweep for information".
2. When one area or one file set holds the answer, sweep directly in the main session. Do not spawn agents for a single-area task.
3. When areas are distinct and independent, launch read-only agents in one message. Each lane owns one question and one source class. Use the smallest lane count that covers the areas, following [heuristics.md](../heuristics.md) → "Workflow effort" ("Research lanes" row), and fan out only when the slowest lane is expected to finish before a single sequential sweep; a lane that waits on another stays sequential.

## Typical lanes

| Lane | Owns | Check |
| --- | --- | --- |
| Current external context | Public docs, standards, and library versions from current public sources | Versioned sources and exact URLs |
| Frontend code | UI files, components, routes, tests | Exact paths and current behavior |
| Backend code | Server files, schema, API handlers, tests | Exact paths and current behavior |

Pick only the lanes the task needs.

## Brief each lane

- Use the brief template in [roles.md](../roles.md) → "Fresh-agent brief template": scope, files, settled facts, rejected approaches, evidence, check.
- State the exact question the lane must answer and the paths or source types it may read.
- Give each lane disjoint files or disjoint source classes. Do not send the whole task to every lane.
- Require read-only work. No lane edits files, runs a commit, or makes an approval decision.

## Consolidate

1. When all lanes return, write one settled-facts brief in the main session: goal, settled facts with sources, rejected approaches with reasons, open questions, and evidence. See [design.md](../design.md) → "Hand off state, not transcripts".
2. Drop lane transcripts and retain only facts that change the next action.
3. The orchestrator writes the plan from the consolidated brief.

## Failure and stop conditions

- When a lane errors, times out, or returns an empty result, name the missing facts as `UNVERIFIED` and decide whether to rerun that lane or continue with the gap recorded. Do not treat a failed lane as an empty result. See [security.md](../security.md) → "Handle failure explicitly" and [design.md](../design.md) → "Design review checklist" ("No silent fallback turns a failure into a default").
- When two lanes report conflicting facts, re-read the disputed file or source in the main session before planning.
- Stop fan-out after one consolidation. Do not nest agents inside lanes.
