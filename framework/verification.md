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
- Check that numbers live in [heuristics.md](heuristics.md) and carry an evidence label.
- Check that safety constraints are not presented as tunable heuristics.
- Check that compatibility, performance, and compaction claims match their evidence.
- Run `git diff --check` when Git is available and report the actual result.
- Ask an independent reviewer to check material changes. Use the routing in [roles.md](roles.md).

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
