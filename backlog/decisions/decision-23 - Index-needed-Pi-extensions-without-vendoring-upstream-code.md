---
id: decision-23
title: Index needed Pi extensions without vendoring upstream code
date: '2026-12-27T20:10:00Z'
status: accepted
---
## Context

<!-- SECTION:CONTEXT:BEGIN -->
TASK-94 made `extensions/agent-rig/` the single tracked custom Pi extension and removed `@lll9p/pi-better-compaction`. Fifteen upstream packages remain in `~/.pi/agent/settings.json` `packages`: they supply model providers, hashline edit tools, permissions, MCP, background tasks, subagents, todo, state sync, promptimize, and PI WEB runtime features that this live session uses. Installed size is about 72 MB with dependencies; 12 packages are MIT or ISC, and 3 PI WEB bundles have no license field. Importing those packages from `agent-rig/index.ts` would register their tools twice because Pi already loads them from `packages`. The owner asked whether to bring them into `agent-state` for replication and chose to keep an index and install by source.
<!-- SECTION:CONTEXT:END -->

## Decision

<!-- SECTION:DECISION:BEGIN -->
Keep `extensions/index.json` as the tracked, self-maintained inventory of `agent-rig` plus every needed package, with source, pinned version, license, role, and replication mode (`install-by-source` for 9 npm/Git packages, `host-runtime` for 5 PI WEB locked-release packages). Do not copy upstream package code or dependencies into this repository. Live `settings.json` keeps the tested npm/Git and PI WEB paths; `framework/replication.md` and `extensions/agent-rig/README.md` point to the index.
<!-- SECTION:DECISION:END -->

## Consequences

<!-- SECTION:CONSEQUENCES:BEGIN -->
Replicating this Pi home requires running `pi install` for the `install-by-source` entries in `extensions/index.json` and having the matching PI WEB locked release for the `host-runtime` entries. The public MIT repository carries no third-party binaries or unlicensed code. The index must be updated when a package is added, pinned, or removed; the live `settings.json` remains host-only.
<!-- SECTION:CONSEQUENCES:END -->
The owner later removed `https://github.com/5omeOtherGuy/pi-mistral-subscription` from both `settings.json` and `extensions/index.json`, leaving 14 packages (9 install-by-source, 5 host-runtime).

## Alternatives

<!-- SECTION:ALTERNATIVES:BEGIN -->
Vendoring the 12 MIT/ISC packages (~72 MB with dependencies) was rejected to keep the plain-Markdown framework lean. Vendoring all 15 was rejected because 3 PI WEB bundles have no license field in a public MIT repository. Pointing `settings.json` at local vendored copies was not needed once vendoring was rejected. Importing upstream packages into `agent-rig/index.ts` was rejected because it would duplicate tool registration.
<!-- SECTION:ALTERNATIVES:END -->
