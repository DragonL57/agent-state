# Early compaction

Compact before the context window becomes full. Preserve active work. Keep enough recent detail for the next step. This is an owner preference, not a universal optimum.

Native compaction means the runtime's ordinary compaction path. Use [Owner-experience starting points](heuristics.md) for all numeric values.

## Choose the threshold, tail, and reserve

- Choose an early threshold from experience for each model.
- Express the threshold as a used share of the window or a token count.
- Keep a recent tail of verbatim messages after compaction.
- Set the reserve so the runtime reaches its apply boundary at the chosen threshold.
- Keep enough post-compaction room for active instructions, the recent tail, the summary, and the next tool result.
- When the tail and summary leave too little older context to summarize, raise the threshold.
- Record the model, threshold, tail, reserve, and result in the [Tuning record](heuristics.md#tuning-record).

## Write a focused summary

Before compacting, state what the summary must preserve. Include:

- Goal and acceptance criteria.
- Owned files and scope limits.
- Settled facts and decisions.
- Current state and next action.
- Rejected approaches with reasons.
- Evidence, check results, and unresolved failures.
- Open questions and owner decisions.
- Owning documents for rules needed next.

Keep the recent tail outside the summary. Exclude full tool output, repeated file contents, and settled digressions. Mark unknowns and unverified claims plainly.
Keep the full record outside the prompt and leave a pointer in the summary to any detail a later step may need; put the goal and rules at the top and repeat the current step at the bottom. See [context.md](context.md) → "Remember inside a run and across runs".

## Apply at safe boundaries

- Between tool batches or before the next assistant response, apply early compaction.
- At a completed-turn boundary, apply a held summary only after every freshness and fit check passes.
- After a successful apply, continue the same run.
- Never abort active work to force compaction.
- When no safe early boundary exists, use native compaction at its own boundary.
- When a turn fails or aborts, use native compaction instead of a held summary.
- Keep manual and overflow compaction on the native path.

## Prepare a summary in the background

Background precompute is optional.

- When the runtime supports background preparation and usage is below the threshold, prepare at most one summary.
- Below the chosen threshold, keep the prepared summary held.
- When active context changes during preparation, stop the job.
- After an aborted run, wait for the next valid observation before starting another job.
- When the runtime cannot apply a held summary safely, skip precompute.
- Include tokens spent on unused summaries in the tuning record.

## Check held-summary freshness

Before applying a held summary, check each item:

- The session branch and compaction lineage match preparation.
- The ordered active omissions and replacements match preparation.
- The summarized messages remain present.
- The first retained message remains present.
- The summary is nonempty.
- The projected post-compaction context fits below the chosen threshold with the tail and reserve preserved.

When any check fails, mark the summary stale or unfit. When a summary is stale, empty, failed, or unfit, fall back to native compaction. When preparation fails, use native compaction. Report the failure and the fallback.

## Stop repeated futility

- Measure usage after each early compaction.
- When usage remains at or above the threshold, count the result as futile.
- When consecutive futile results reach the chosen starting point, stop early attempts.
- Warn once when early attempts stop.
- While early attempts are stopped, use native compaction.
- When usage drops below the threshold or the model or threshold changes, clear the futility stop.

See [Owner-experience starting points](heuristics.md) for futility and retry starting points.

## Calibrate for each model

- Calibrate the threshold, tail, reserve, and summarizer choice for each model.
- Choose the summarizer model and thinking effort from host-local experience.
- Compare summary quality, token cost, latency, and continuity against the baseline.
- Change one value per [Tuning record](heuristics.md#tuning-record).
- When a configured summarizer fails, use default native summarization.
- When a configured summarizer fails, warn about the fallback.
- Until measured, mark live latency, quality gains, and token savings UNVERIFIED.
