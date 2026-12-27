# Changelog

## [Unreleased]

### TASK-85 Revise the rig model for fewer turns without workload caps

- Replaced the workflow, plan-swarm, planner, critic, coordinator, and unit model with one main-session writer, one short plan, one review round on the whole diff, and one fix pass.
- Kept plan review for trust boundaries, public contract changes, and owner requests; kept specialist reviewers only on their trigger.
- Removed every workload cap: the 400-line review batch, turn, minute, assignment, correction, and round limits in `framework/heuristics.md` and the documents that cited them.
- Kept test-first checks, independent whole-diff review, security and owner gates, and recorded evidence. Live turn savings and quality parity remain UNVERIFIED.

### TASK-84 Rewrite the repository as a plain agent framework

- Replaced the renderer-based agent-state project with a canonical plain-Markdown book for designing and replicating the owner's personal AI coding workflow.
- Added host-neutral guides for system design, workflow, roles, context, early compaction, instruction writing, replication, verification, and security.
- Kept numerical budgets and compaction values as owner-experience starting points with tuning records, not universal enforced caps.
- Removed the tracked host trees, renderer, extensions, package tooling, CI, and test suite from this rewrite branch. Backlog and observations remain optional history.
- Cross-harness compatibility, live speedup, and compaction gains remain UNVERIFIED. Earlier entries remain in Git history and the optional Backlog records.
