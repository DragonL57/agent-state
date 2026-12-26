# Observations

This directory is an optional Markdown log of corrections, failed checks, repeated workflows, and rules that stopped paying. It preserves learning between sessions. No observation script or external service is required.

Existing entries are project history. Their targets can name removed files. New entries target the canonical document that owns the rule.

## Capture a finding

Create one Markdown file when a finding needs a later decision. A correction already fixed and verified in the same change needs only the task record.

Use a timestamped file name and this starting shape:

```markdown
+++
title = "One-line finding"
date = YYYY-MM-DD
targets = ["framework/document.md"]
kind = "correction|gap|blindspot"
status = "open"
task = "TASK-<n>"
+++

## What happened
## The generalizable rule
## Proposed change
## Evidence
```

The frontmatter is a reading convention, not a required parser input. Keep the body concrete. Name the user correction, command output, task record, or observed result that supports the finding.

## Close or park a finding

- `done`: the change landed. Add `resolution = "..."` and `resolved = YYYY-MM-DD` to the frontmatter.
- `declined`: the finding was considered and rejected. Record why in `resolution`.
- `superseded`: a later record replaced it. Name the replacement in `resolution`.
- `parked`: record `parked_until = "..."` as a condition that can be answered yes or no.

Move a closed entry into `archive/` when the project wants the open queue to stay short. Keep the file name unchanged.

## Review the queue

Review a clear, safe finding when it appears. Use the queue size and age values in [framework/heuristics.md](../framework/heuristics.md) as starting points, not automatic triggers.

For each finding:

1. Check that the evidence is still reproducible.
2. Edit the highest canonical document that can hold the fix.
3. Merge or delete overlapping rules.
4. Verify the result through [framework/verification.md](../framework/verification.md).
5. Record the resolution and any remaining `UNVERIFIED` claim.

## Privacy

Tracked entries are public. Write the general rule, not the client. Keep credentials, private paths, proprietary code, raw quotes, and session data in `observations/local/`, which Git ignores. Review a public diff before publishing it.
