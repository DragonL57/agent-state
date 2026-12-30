---
name: agent-state
description: "The owner's personal agent framework: canonical Markdown docs, the single tracked agent-rig Pi extension, and how to pull, install, verify, and roll back this Pi setup. Use when a task touches the agent-state repository, the Pi contract, skills, role cards, settings, or harness setup."
---

# Agent state

`/home/thelong/coding/agent-state` is the canonical source for the owner's personal workflow. TASK-84 replaced the renderer-based project with a plain-Markdown framework and one tracked Pi extension. Pi loads the extension directly from the checkout. `host-manifest.json` and `tools/sync-host.mjs` sync tracked skills and role cards to `~/.pi/agent/`.

## Layout

- `AGENTS.md`: maintenance contract for this documentation repository.
- `README.md` and `framework/README.md`: orientation and topic ownership.
- `framework/`: canonical documents for design, workflow, roles, context, compaction, heuristics, writing, replication, verification, security, harness, harness-engineering, architecture, and trigger-loaded `playbooks/`.
- `skills/` and `agents/`: canonical Pi skills and role cards, synced to `~/.pi/agent/skills/` and `~/.pi/agent/agents/`.
- `extensions/agent-rig/index.ts`: single tracked Pi extension, composing runtime hooks, early compaction, Bash guard, `/rig-workflow`, `/rig-compact`, `/rig-status`, `/rig-review-brief`, and `/rig-task-code`.
- `host-manifest.json` and `tools/sync-host.mjs`: owned host file list and `--check|--apply` sync with mandatory backup.
- `backlog/`: task and decision authority under [framework/workflow.md](/home/thelong/coding/agent-state/framework/workflow.md) → "Backlog owns the work"; `observations/`: optional lesson history, not a canonical rule source.
- `CHANGELOG.md`: current rewrite record under `[Unreleased]`.

## Install and update

1. Fetch and fast-forward pull `origin/main` in `/home/thelong/coding/agent-state` (remote actions follow Git hygiene).
2. `~/.pi/agent/settings.json` `extensions` holds `/home/thelong/coding/agent-state/extensions/agent-rig/index.ts` plus `-builtin:mcp`, `-builtin:codemode`, `-builtin:tool-search`. Third-party npm packages stay in `packages`.
3. Run `node tools/sync-host.mjs --apply --backup <owner-named-dir>` after changing `skills/` or `agents/`, then `node tools/sync-host.mjs --check`.
4. Reload or restart Pi. Flags: `RIG_MODE=active|silent|off|observe`, `RIG_RULES`, `RIG_SHELLCHECK`, `RIG_STATE_DIR`. State dir `~/.local/state/rig`. Extension-owned config `~/.pi/agent/rig-compact.json` and `rig-compact-native.json`.

## Verify and roll back

- `node --experimental-strip-types check.mjs` in `extensions/agent-rig` (38 groups), `tsc -p tsconfig.json` against Pi 1.12.0 types, and `pi --verbose --list-models` from any working directory.
- Backups of prior host config live under `/home/thelong/coding/pi-setup-backups/`. Restore a backup without deleting unknown host files, then reload Pi and repeat the verification.

See `framework/replication.md` for the host-mapping and upgrade/rollback procedure, and `framework/security.md` for approval and trust boundaries.
