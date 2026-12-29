# Review playbook

Use at the Review node on every diff.

## Build the review cone

1. Take the whole diff plus the affected callers, wrappers, and signature headers outside the diff. On Pi, `/rig-review-brief` builds that bounded cone with zero model calls. See [architecture.md](../architecture.md) and [harness.md](../harness.md).
2. Follow the whole-diff review rule in [verification.md](../verification.md) → "Review the whole diff".

## Choose reviewers by trigger

- Launch only the roles whose trigger fires, in one message. See [roles.md](../roles.md) → "Reviewers".
- Each reviewer reads its role card plus at most one routed domain playbook from [README.md](README.md). See [heuristics.md](../heuristics.md). Do not require several domain playbooks per reviewer; that recreates the child read ramp recorded in [decision-18](../../backlog/decisions/decision-18 - Compile-role-contexts-script-plan-and-build-review-workflows-and-cut-the-run-graph-to-six-stages.md).
- Check the diff against the written plan as well as against the code. See [roles.md](../roles.md) → "Spec reviewer" and "Test reviewer".

## Judge and close

1. Record a decision on every finding, apply accepted must-fixes in one fix pass, and verify on the current revision. See [workflow.md](../workflow.md) → Review and Verify.
2. Record evidence per [verification.md](../verification.md) → "Record the evidence" before Hand off.

## Failure branch

A build defect returns to Build. A plan defect returns to Plan. Name the plateau and stop at the condition in [workflow.md](../workflow.md) → "Stop conditions".
