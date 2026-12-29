# Replicate the framework

Use this guide when a reader agent adapts the framework to its own harness. The reader performs the mapping and writes the approved files itself. No renderer is part of this path. For this owner's Pi home, [host-manifest.json](../host-manifest.json) and `tools/sync-host.mjs` track and sync skills and role cards.

## 1. Identify the host

- Record the harness name, version, and official documentation URLs in the task notes.
- Read the official pages for instructions, skills, subagents, prompts, permissions, hooks, configuration, and reload behavior.
- Mark facts that the official pages do not settle `UNVERIFIED`.
- For a clean-environment exercise, choose a disposable home and project. Use fake sentinel files, never real credentials.

## 2. Inventory the native surfaces

Record what the host actually supports:

- Instruction files and their precedence.
- Skill or guide discovery and routing.
- Subagents, role profiles, and tool restrictions.
- Prompt templates and explicit commands.
- Permissions, hooks, and approval policies.
- Configuration format and reload or restart behavior.
- Host-only files, secrets, logs, sessions, and caches.
- Native parsing, loading, and diagnostic commands.

Read existing configuration only when the owner has approved that read. Do not open credential files to complete the inventory.

When replicating this owner's Pi home, [extensions/index.json](../extensions/index.json) inventories the custom extension plus every needed package with its source, pinned version, license, and role. `install-by-source` entries install from npm or Git; `host-runtime` entries ride with the PI WEB locked release and are not vendored into this repository.
This repository's `skills/` and `agents/` are the canonical homes for the Pi skills and role cards listed in [host-manifest.json](../host-manifest.json).

## 3. Fill the mapping worksheet

Copy this table into the task notes and complete one row per framework concept.

| Concept | Canonical document | Host surface | Status | Change and guard | Evidence |
| --- | --- | --- | --- | --- | --- |
| Contract | Root `AGENTS.md` | <native instruction file> | <status> | <mapping and guard> | <official page or read-back> |
| System design | [design.md](design.md) | <native surface> | <status> | <mapping and guard> | <evidence> |
| Workflow | [workflow.md](workflow.md) | <native surface> | <status> | <mapping and guard> | <evidence> |
| Roles | [roles.md](roles.md) | <native surface> | <status> | <mapping and guard> | <evidence> |
| Guides and skills | [writing.md](writing.md) | <native surface> | <status> | <mapping and guard> | <evidence> |
| Durable state | [context.md](context.md) | <native surface> | <status> | <mapping and guard> | <evidence> |
| Compaction | [compaction.md](compaction.md) | <native surface> | <status> | <mapping and guard> | <evidence> |
| Numerical heuristics | [heuristics.md](heuristics.md) | <native surface> | <status> | <mapping and guard> | <evidence> |
| Verification | [verification.md](verification.md) | <native surface> | <status> | <mapping and guard> | <evidence> |
| Security and recovery | [security.md](security.md) | <native surface> | <status> | <mapping and guard> | <evidence> |
| Runtime hooks | [harness.md](harness.md) | <native surface> | <status> | <mapping and guard> | <evidence> |

Use three status values:

- `ready`: the native surface preserves the concept and its guards.
- `changed`: the native surface needs a documented wording, format, or flow change.
- `not portable`: the host has no safe equivalent or the mapping fails the guard check in [security.md](security.md).

Do not silently drop a `not portable` concept. Record the missing capability and the owner decision.

## 4. Present the plan

Give the owner the completed worksheet, exact target files, backup location, verification steps, and rollback steps. Classify each action as read-only, local reversible, irreversible, sensitive, or third-party. Wait for approval before writes to an existing home, sensitive files, or anything outside the approved clean environment.

## 5. Install manually

1. Choose an owner-named backup directory outside the harness home.
2. Back up every existing target before changing it. Record the backup path.
3. Record each new file that the installation creates in a Markdown install record.
4. Write only the approved host-native files with the reader's own file tools.
5. Preserve unknown files, host-only files, credentials, logs, sessions, and local settings.
6. Reload or restart using the host's official procedure.

A clean target needs no backup copy, but it still needs the install record and owner-approved target list.
For this owner's Pi home, when tracked `skills/` or `agents/` changed, run `node tools/sync-host.mjs --apply --backup <dir>`, then `node tools/sync-host.mjs --check` to confirm zero missing and zero stale entries.

## 6. Verify the installation

- Read every installed file back against the approved mapping.
- Run the host's native parser or loader when one exists. Record warnings as well as errors.
- Check instruction precedence, guide routing, role tool limits, and approval guards.
- Run one real task and one failure or held-out case. Record the observable result.
- Confirm that fake host-only sentinels remain unchanged.
- Mark any unchecked host behavior `UNVERIFIED`.

[verification.md](verification.md) owns the evidence rubric.

## 7. Upgrade

1. Identify the old and new framework revisions and read the changed canonical documents.
2. Inventory the current host mapping and report unexpected local edits.
3. Stop when current files no longer match the last install record.
4. Back up every target named in the upgrade delta.
5. Present the delta and rollback plan for owner approval.
6. Apply only approved additions, changes, and removals. Remove only files recorded as installer-owned and absent from the new mapping.
7. Reload and repeat the installation verification.

## 8. Roll back

1. Stop when verification fails or the owner requests rollback.
2. Restore the owner-named backup without deleting unknown files.
3. Remove only files recorded as installer-created and absent from the previous mapping.
4. Reload or restart through the official procedure.
5. Verify the previous mapping with read-back and one real task.
6. Record any target that could not be restored and the exact recovery still needed.

See [security.md](security.md) for approval and recovery boundaries.
