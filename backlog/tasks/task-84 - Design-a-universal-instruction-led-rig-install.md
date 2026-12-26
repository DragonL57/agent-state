---
id: TASK-84
title: Design a universal instruction-led rig install
status: To Do
assignee:
  - '@thelong'
created_date: '2026-12-26T16:23:00Z'
labels: []
dependencies: []
ordinal: 79000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner-requested follow-up to TASK-83, explicitly deferred from the Vibe-only throughput patch. Later merge and revise the repository design so one rig can be used across many harnesses through a harness-neutral core and adapter contract. The owner does not want installation to depend on automated sync scripts; reader agents should receive instructions for installing, verifying, and upgrading the rig themselves. Interpretation: automated rendering may remain as an optional migration aid, but the primary install path must be documentation-led. Define the supported harness boundary, migration and rollback, and sensitive-file handling before implementation.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The design names the harness-neutral canonical source, the adapter contract, and the initial reference harnesses without claiming unverified universal compatibility
- [ ] #2 Reader-agent instructions cover install, verification, and upgrade in a clean environment without requiring automated sync scripts
- [ ] #3 A decision record compares instruction-led installation with the current renderer and sync flow, including migration, rollback, and sensitive-file boundaries
- [ ] #4 The design and its verification remain separate from TASK-83 and receive the required owner read before sensitive-path changes
<!-- AC:END -->
