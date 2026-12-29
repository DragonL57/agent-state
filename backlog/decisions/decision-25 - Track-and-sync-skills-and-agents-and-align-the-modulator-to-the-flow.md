---
title: Track and sync skills and role cards, and align the Modulator to the flow
status: Accepted
date: 2026-12-28
---

## Context

`decision-20` made the plain-Markdown framework canonical and removed the renderer, host trees, and sync script. Skills and role cards were then written directly under `~/.pi/agent/skills/` and `~/.pi/agent/agents/`, outside Git. They had no tracked home, no install delta, and no sync path. The owner rejected that split: the repository must track every part of the harness and keep the live host in sync with it.

In the same session, the framework gained trigger-loaded playbooks, a holistic harness-engineering guide, thin host skills, and a four-part fit check, while `extensions/agent-rig/` was untouched. The Modulator runtime did not yet enforce the Plan node or reflect the playbook flow.

## Decision

1. Repo `skills/` and `agents/` are the canonical homes for all 8 Pi skills and 9 role cards, including bundled `references/`. `~/.pi/agent/skills/` and `~/.pi/agent/agents/` are synced copies.
2. `host-manifest.json` lists every owned file (153 entries). `tools/sync-host.mjs --check` compares bytes and reports missing, stale, and unknown files. `--apply --backup <dir>` requires an owner-named backup directory outside `~/.pi/agent`, backs up existing targets, and copies only owned files. Unknown files, `settings.json`, credentials, sessions, and caches are never touched.
3. `extensions/agent-rig/hooks.ts` adds `plan-before-edit` (`tool_result`, `tell`): fires once per session on the first edit tool result, including bash source writes, when no `todo` call has occurred, reminding to write a short plan and create or update the tracker. `appendNote` and `replaceText` now chain multiple `tell` notes on one result instead of returning early. The `before_agent_start` banner names routed playbooks and the plan and tracker step. `check.mjs` gains groups 24 and 25; 25 groups pass and `tsc -p tsconfig.json` is clean.
4. `framework/replication.md`, `framework/harness.md`, `framework/harness-engineering.md`, `README.md`, and `~/.pi/agent/HARNESS.md` record the new ownership and enforcement.

## Alternatives

- Keep skills host-only with a manual install record per `decision-20`: rejected because it leaves live harness parts untracked and cannot detect drift.
- Symlink `~/.pi/agent/skills/` to the repo: rejected because Pi writes and host-only files would mix with canonical content, and rollback would be less explicit.
- Enforce plan compliance with a blocking hook: rejected for now because a zero-token `tell` is proportionate to a model judgment failure; a blocking rule would require reliable plan detection.

## Consequences

- Every skill and role card edit starts in the repo and ends with `node tools/sync-host.mjs --apply --backup <dir>` followed by `--check`.
- Pre-edit backups of the host state live in `/home/thelong/Projects/pi-setup-backups/2026-12-28-track-and-sync/`.
- `decision-20` retains its no-renderer, plain-Markdown choice. Its "No automated sync script is supplied or required" clause and "Rendered homes are not edited or synced" are superseded for this owner's `skills/` and `agents/` only.
