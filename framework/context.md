# Context

Treat context as a finite, curated resource. Keep facts that change the next action. Spend attention on current work instead of repeated output.

## Sweep for information

- Name the facts needed before reading.
- Sweep project notes, the task record, relevant files, current version-control state, and open observations.
- When the task needs public sources, include them in the sweep.
- Batch independent reads in one step.
- When one read depends on another, wait for the earlier result.
- When you know the location, limit each read to the needed range.
- Before asking the owner, resolve every answer available from these sources.
- Record any answer that remains unknown.

## Load progressively

- Start with root AGENTS.md and the task brief.
- When a guide's trigger matches the current step, open the guide.
- Keep entry documents short.
- When a topic needs detail, link to a focused reference.
- Split references by task domain.
- When a reference grows long, add a contents list at the top.
- Name each link for its content.
- Do not copy instructions already supplied by the runtime.

## Externalize state in Markdown

- Store durable state in task notes, plans, decisions, and observation records.
- Give each stored fact one owning document.
- Record the goal, scope, settled facts, rejected approaches, evidence, next action, and check in the task notes.
- When status changes, update the task record.
- Mark judgment calls and unverified evidence plainly.
- Do not treat a transcript as durable state.

## Hand off to a fresh agent

In the handoff, include these items:

- Goal and acceptance criteria.
- Owned files and explicit exclusions.
- Current state and next action.
- Settled facts and open questions.
- Rejected approaches with reasons.
- Evidence, latest check result, and unresolved risks.
- Stop conditions and owner decisions.

When resuming an existing agent, send only the delta. Point to the owning document for each rule instead of copying the rule.

- After a failed fix attempt, hand the next attempt the diffs tried and the exact failure output. Drop the model's prior diagnosis so it re-reads the requirement instead of anchoring on its first framing. See [harness.md](harness.md).

## Compact and tune

- When older tool output no longer affects the next action, compact with a focus.
- When repeated reads crowd out active instructions, compact before adding more context.
- When usage reaches the chosen threshold, follow [Early compaction](compaction.md).
- Use [Owner-experience starting points](heuristics.md) for threshold, tail, and reserve values.
- When you change a starting point, record the result in the [Tuning record](heuristics.md#tuning-record).
