# Verify the result

Use observable evidence for behavior claims and a rubric for judgment claims. A documentation repository does not need a test suite to verify its reading path.

## Choose the evidence

| Claim | Minimum evidence | Stronger evidence |
| --- | --- | --- |
| A document says what it intends | Read-back against the requested change | Independent docs or spec review |
| A relative link resolves | Read the link target | Fresh-reader navigation through the map |
| A host file has the approved shape | Read-back and native parse where available | Native load with warnings inspected |
| A replicated workflow runs | One real task with recorded output | One held-out task and one failure case |
| A guard remains effective | Inspect the approved mapping | Attempt the forbidden action in a disposable environment |
| A number improves the workflow | Baseline and changed result in a tuning record | Repeated controlled comparison |

Mark a claim `UNVERIFIED` when its evidence is missing. Do not turn "not measured" into "works" or "empty".

## Verify documentation

Before handing off a documentation change:

- Read every edited file and the complete diff.
- Follow each changed relative link and read its target.
- Check that each rule has one canonical home and each stored fact has one owner.
- Check that conditions, failure branches, and stop conditions name an action.
- Check that owner-experience numbers live in [heuristics.md](heuristics.md) with an evidence label, and that second-hand course or benchmark figures live in [architecture.md](architecture.md) → "Course methods and second-hand results" marked UNVERIFIED.
- Check that safety constraints are not presented as tunable heuristics.
- Check that compatibility, performance, and compaction claims match their evidence.
- Run `git diff --check` when Git is available and report the actual result.
- Ask an independent reviewer to check material changes. Use the routing in [roles.md](roles.md).

## The reflection ladder

Use the strongest check you can afford:

1. **Run it.** Tests, typecheck, build, or one real task. Pass or fail is evidence from outside the model.
2. **Look it up.** A database, migration guide, or original document.
3. **Ask a separate reviewer with a fresh context.** See [roles.md](roles.md) → "Reviewers" and the interface cone in "Review the whole diff" below. A reviewer who never saw the conversation that produced the code sees what it did, not what it meant to do.
4. **Same-context self-review.** The weakest rung for truth, and never a substitute for the independent review [roles.md](roles.md) → "Orchestrator" requires. Huang et al. found that models reviewing their own reasoning with no outside information struggle and sometimes produce a worse second answer, while Madaan et al.'s Self-Refine showed self-feedback can improve drafts where the criterion is taste — clarity, tone, length — rather than truth. Cognition reports that a fresh-context review agent finds defects the writer missed. Second-hand figures for these results live in [architecture.md](architecture.md) → "Course methods and second-hand results" and remain UNVERIFIED here.

After a failed fix attempt, hand the next attempt the diffs tried and the exact failure output, without the prior diagnosis, so it re-reads the requirement. See [context.md](context.md) → "Hand off to a fresh agent". When an attempt leaves a lesson worth keeping, record one short sentence in the task notes or an observation record.

### Check the checker

Calibrate a reviewer on finished jobs where the truth is already known. Count the real problems it missed and the problems it invented. If it invents more than it finds, fix the reviewer before changing the agent. Every complaint must point at something checkable — this line, this test, this requirement. "Could be more robust" is not a finding. Stop a review round when it cannot point at anything new; another round only makes the text longer. Starting values for calibration live in [heuristics.md](heuristics.md).

## Evaluate the five jobs

Do not score only the final result. Score each job from the per-step trace in the event log; [workflow.md](workflow.md) → "Approval, event log, and lease" owns its fields, redaction ceiling, and `UNVERIFIED` gaps (TASK-100):

| Job | Measure |
| --- | --- |
| Planning | How many steps of the plan were actually needed |
| Execution | How often tools return errors |
| Reflection | How many reviewer complaints were real |
| Memory | Whether retrieval brought back the right note |
| Control | Whether the loop stopped for the right reason, or only hit a limit |

One success rate says something is wrong; five numbers say where. To test a fix against a real run, change one thing and continue from the same recorded step rather than rerunning from scratch. Compare memory on against memory off before keeping a store. Record results and `UNVERIFIED` gaps in [heuristics.md](heuristics.md) → "Tuning record". Sources for the reflection ladder are in [architecture.md](architecture.md) → "Sources".

## Review the whole diff

- One review round covers the whole diff at any line count. Do not split the diff by line count.
- Split the diff only when separate ownership or a distinct concern needs its own verdict.
- Name any split that is unavailable and the reason.
- Give each part its own verdict and record the coverage in the review evidence.
- Mark a verdict provisional when the reviewer could not read the whole assigned diff.

## Run a clean-room replication exercise

1. Copy only the canonical framework documents into a disposable location.
2. Give a fresh reader those documents, a disposable host home, and official host documentation. Do not give it the former renderer or host-specific source tree.
3. Ask the reader to fill the mapping worksheet in [replication.md](replication.md).
4. Let the reader install only into the disposable home after the required approval.
5. Ask for read-back, native loading where available, one real task, one upgrade, and one rollback.
6. Inspect the files and evidence yourself. Record any project instructions or host context that leaked into the exercise.
7. Mark the result limited when the reader was not genuinely fresh or the host was simulated.

A clean-room exercise tests the reading path. It does not prove every harness, model, or version.

## Use a rubric for judgment

Copy this table into the review record and fill each row.

| Criterion | Evidence | Result | Unresolved risk |
| --- | --- | --- | --- |
| <observable requirement> | <file, command, or observed result> | <pass, fail, or UNVERIFIED> | <remaining gap> |

Give every failure an owner and a next action. Give every `UNVERIFIED` row the evidence needed to settle it.

## Record the evidence

Use this template in task notes:

```text
Scope:
Documents or files read:
Checks run and actual results:
Real task and observable result:
Independent reviews and verdicts:
Criteria met:
Criteria unmet or UNVERIFIED:
Next action:
```

Do not claim a check ran when it did not. Do not claim universal compatibility from one successful replication.
