---
id: TASK-89
title: Upgrade agent-rig to follow the holistic architecture concepts
status: To Do
assignee: []
created_date: '2026-12-27T08:01:25Z'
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
- [ ] #1 Cone brief command produces whole diff + 1-hop interface cone with bounded size
- [ ] #2 Observe mode injects zero bytes, holds no finish, and logs rule opportunities
- [ ] #3 All existing 14 check groups plus new cone/observe checks pass
- [ ] #4 Docs (README, HARNESS, architecture alignment, changelog) match behavior
<!-- AC:END -->
