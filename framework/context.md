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

Load by trigger and disclose detail in focused references: [writing.md](writing.md) → "Disclose progressively".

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

## Remember inside a run and across runs

Memory solves two problems: keeping a long run usable, and carrying lessons into the next run.

**Inside one run, the enemy is length.** The "Lost in the Middle" finding says models use information best at the beginning and end of an input and much worse in the middle. Put the goal and the rules at the top, repeat the current step at the bottom, and shorten what sits between. Compaction replaces older turns with a short summary, but you cannot know today which detail step 50 will need. Keep the full record outside the prompt and leave a pointer in the summary — "test output from step 12, saved in this file" — so nothing is really lost. See [compaction.md](compaction.md) for threshold, tail, reserve, and fallback rules.

A **working file** makes this concrete: write the plan, what is done, and what was found into a normal file the agent can reread. It survives compaction and a restart, and the owner can open it to see what the agent believes. Task notes and `HARNESS.md` serve this role in this rig; the event log in [workflow.md](workflow.md) → "Approval, event log, and lease" keeps the full step record.

**From one run to the next, three things are worth keeping:** what happened, what is true, and how to do something. The last is the most valuable for repeated work, from a small script to a reusable skill — Voyager saved learned skills as small reusable pieces of code, and MemGPT treated the prompt as fast memory with a database as disk that the agent pages between. Save once, at the end of the job, as its own step; let the agent write to long-term memory whenever it feels like it and it will save far too much. Read the log and ask what would have saved time today. Usually that is one or two lines, sometimes nothing. Give every line a source, a date, and a scope — this repository, this customer, or everyone. Store notes only in an owner-approved location with a deletion path; see [security.md](security.md) and [replication.md](replication.md).

Choose storage by the question you will ask later: a vector index for "what is similar to this", a normal table for "what is this customer's plan", a graph for "who is connected to whom", and plain files for skills and project rules that people must read, correct, and version. Most systems need two of these, not four.

Retrieval needs more than similarity. Score candidates on relevance, recency, and importance, and put a permission filter in front: a note scoped to one repository or customer never enters another run, however similar it looks. Load the few rules that always matter before the first step, and give the agent a search tool for everything else so the prompt stays small. A memory is a hint with a source, not proof; check a retrieved note against the original document or guide before acting on it.

Maintain what you keep. When a fact changes, replace the old one and note the date, so two notes do not disagree and the agent picks one by luck. Consolidate repeated events into one rule now and then, and let unused notes expire. Content read from outside is stored only as "the agent read this", never as a rule — see [security.md](security.md) → "Protect secrets and private state". Run the memory on/off A/B experiment in [verification.md](verification.md) → "Evaluate the five jobs" before keeping a store. Sources are listed in [architecture.md](architecture.md) → "Sources"; second-hand results in "Course methods and second-hand results".

## Compact and tune

- When older tool output no longer affects the next action, compact with a focus.
- When repeated reads crowd out active instructions, compact before adding more context.
- When usage reaches the chosen threshold, follow [Early compaction](compaction.md).
- Use [Owner-experience starting points](heuristics.md) for threshold, tail, and reserve values.
- When you change a starting point, record the result in the [Tuning record](heuristics.md#tuning-record).
