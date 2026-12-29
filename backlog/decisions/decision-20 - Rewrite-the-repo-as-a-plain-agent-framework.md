---
id: decision-20
title: Rewrite the repo as a plain agent framework
date: '2026-12-26T17:17:00Z'
status: accepted
---
## Context

The agent-state repository rendered one owner's rig into hardcoded pi and Mistral Vibe homes. Includes, overlays, generated profiles, manager scripts, saved workflows, and a large test suite made the framework depend on that renderer. The owner directed a complete redesign on `rewrite/universal-framework`: the repository becomes a plain-Markdown book about the owner's personal AI coding workflow, with no renderer, host-specific hardcoding, or required test suite. Root `AGENTS.md` remains the maintenance contract. The book must explain subagent design, universal replication, context handoff, the owner's preferred early-compaction concept, and numerical starting points from experience. The owner will review the complete branch diff before any commit or push.

## Decision

- **The canonical source is plain Markdown.** Root `AGENTS.md` owns repository maintenance. Root `README.md` owns orientation. `framework/README.md` owns the concept and topic map. Each focused document in `framework/` owns one topic. Backlog and observations are optional history, not canonical rule sources.
- **The product is a framework book, not an installer.** Readers learn the computation-graph workflow, role charters, context handoffs, early compaction, verification, and security. `framework/replication.md` tells each reader to research its own host's official documentation, fill a mapping worksheet, obtain approval, write host-native files itself, verify, upgrade, and roll back. No automated sync script is supplied or required.
- **Safety rules and heuristics are different kinds of rule.** Secrets, approval boundaries, guard preservation, and recovery remain constraints. Numerical budgets, review batches, and compaction thresholds live in `framework/heuristics.md` as owner-experience starting points with tuning records. They are not universal constants or machine-enforced caps.
- **The hardcoded product surface is removed from this branch.** The tracked pi and Vibe trees, old playbooks and docs, extensions, manager tools, package manifests, CI, IDE metadata, and tests are removed. `LICENSE`, Backlog, observations, and untracked owner state remain.
- **Decision-19 is superseded as a whole.** Earlier decisions remain historical records. Any earlier clause that requires the removed renderer, host trees, manager, saved workflows, or mandatory test suite is superseded by this decision. Personal practices worth keeping are rewritten as framework guidance rather than host enforcement.
- **Verification changes shape with the product.** Read-back, link and ownership checks, real tasks, clean-room replication exercises, and independent spec and security reviews replace the removed suite for this documentation rewrite. The owner explicitly directed post-rewrite review; no pre-implementation plan review is claimed.
- **Superseded in part by `decision-25`:** "No automated sync script is supplied or required" and "Rendered homes are not edited or synced" remain true for reader replication and framework Markdown, but are superseded for this owner's `skills/` and `agents/`, which are tracked in the repository and synced to `~/.pi/agent/` by `host-manifest.json` and `tools/sync-host.mjs`.

## Alternatives

- **Keep the renderer and sync flow.** Rejected by the owner's complete-redesign direction. It keeps the framework hardcoded to specific harnesses.
- **Compose core and adapter fragments during installation.** Rejected during planning. Fixed concatenation still ships a host-install mechanism instead of teaching readers to design their own mapping.
- **Track generated host payload bundles.** Rejected during planning. They add a permanent generation dependency and a second derived review surface.
- **Hand-maintain one tree per harness.** Rejected. Independent trees dual-own role and policy text and drift.
- **Require a new documentation test framework.** Rejected by the owner's documentation-only direction. Observable read-back, real tasks, and independent review carry the verification evidence.

## Consequences

- **Migration:** Existing renderer users can remain on the previous revision. A reader migrating to the book backs up its host home, maps the framework through official host documentation, obtains approval for writes, and verifies one real task. No real-home or rendered-home migration is performed by TASK-84.
- **Rollback:** The former tracked tree remains recoverable at base commit `0ec400be08e5480a70fa403cbd47a40b3d0cbac5` and on `main` while this branch is uncommitted. Host rollback uses the owner-named backup and the installer-created file record in `framework/replication.md`. Any Git restoration or deletion needs separate owner approval.
- **Sensitive boundaries:** The owner authorized the complete tracked rewrite on the new branch. Commits still wait for the owner's read of the exact diff, including root `AGENTS.md`, security and replication guides, decision records, and sensitive-path deletions. Credentials, private sessions, and host-only credential state are not read or changed for this rewrite. Rendered homes are not edited or synced.
- **Reference exercises:** Claude Code, Pi, Mistral Vibe, and OpenCode are candidates for future clean-room replication exercises. Their inclusion does not claim compatibility. Every host and version remains `UNVERIFIED` until a reader records official-document mapping and observed results.
- **Maintenance:** Main agents edit one canonical rule home, record material choices in decision records, and record numerical changes in tuning records. Material changes receive independent review. Sensitive documents receive the owner's read before commit.
- **Limits:** Cross-harness compatibility, live speedup, and compaction gains remain `UNVERIFIED`. Remote or repository renaming, external wiki publication, real-home sync, commit before owner review, and push are outside this decision's executed scope.
