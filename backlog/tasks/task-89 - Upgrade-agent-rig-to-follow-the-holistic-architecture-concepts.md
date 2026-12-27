---
id: TASK-89
title: Upgrade agent-rig to follow the holistic architecture concepts
status: Done
assignee: []
created_date: '2026-12-27T08:01:25Z'
updated_date: '2026-12-27T08:10:16Z'
labels: []
dependencies: []
ordinal: 84000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Add runtime support for the architecture's missing layers: /bin/bash interface-cone review brief (whole diff + 1-hop callers/wrappers/signature headers, abstention, checkable findings) and silent observation mode for the measurement loop; keep contract, reflexes, context economy, bounded gates, and fail-closed trust intact.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Cone brief command produces whole diff + 1-hop interface cone with bounded size
- [x] #2 Observe mode injects zero bytes, holds no finish, and logs rule opportunities
- [x] #3 All existing 14 check groups plus new cone/observe checks pass
- [x] #4 Docs (README, HARNESS, architecture alignment, changelog) match behavior
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Four reviewers ran on the whole diff (security, spec, docs, taste; taste retried after a provider error). Fixed all must-fix findings: secret redaction in cone brief, bounded openSync/readSync reads, import resolution from importing file dir, reverse caller/wrapper discovery, whole diff (tracked+untracked, no staged duplication), obs observe mkdirSync and surfaced write failure, shared firingRules table, observe log retention. Verified tsc clean, 16 check groups, real Pi 1.12.0 load, links/ASCII/git diff --check clean.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
agent-rig now implements the architecture's interface-cone and measurement-loop concepts; 16 check groups, tsc, and real Pi load pass.
<!-- SECTION:FINAL_SUMMARY:END -->
