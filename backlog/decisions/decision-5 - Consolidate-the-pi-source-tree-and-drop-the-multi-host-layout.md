---
id: decision-5
title: Consolidate the pi source tree and drop the multi-host layout
date: '2026-12-22T02:33:00Z'
status: superseded
---
## Context

<!-- SECTION:CONTEXT:BEGIN -->
The repository began as a multi-host sync rig. TASK-32 removed the non-pi hosts, leaving `shared/` and `hosts/pi/` with labels that no longer describe anything and a `hosts` verb that printed `hosts:  pi`. The split also hid problems: `package.json` shipped `hosts/` but not `shared/`, so a packed copy carried no contract to render against, and `check` compared only the contract, `HARNESS.md`, JSON merges, policy, and launcher, so a hand edit or leftover under `~/.pi/agent/agents/`, `prompts/`, or `skills/` passed silently. Only the pi harness is used.
<!-- SECTION:CONTEXT:END -->

## Decision

<!-- SECTION:DECISION:BEGIN -->
- **D1 one pi source tree.** `pi/` mirrors `~/.pi/agent`: the same relative path in `pi/` maps to the same path in the home, except the JSON merges for `settings.json` and `subagents.json` and mode 0755 for `bin/pi`. `PI = Path("pi")` is the only bound source root; `is_state_root` accepts `tools/state.py` or `pi/`.
- **D2 one contract file.** `hosts/pi/AGENTS.append.md` folds into `pi/AGENTS.md` under the existing `# Environment facts` heading, adding the `~/.pi/agent/settings.json` reference and the manager verbs with `info`. No second host-facts heading and no append file survive.
- **D3 `info` replaces `hosts`.** The command prints `state:  <root>`, `pi:     <home>`, and `origin: <url|not set>`. The `hosts:  pi` line is deleted, and calling `hosts` is a usage error.
- **D4 private clone-first manifest.** `package.json` adds `"private": true` and drops `files`, `pi`, `peerDependencies`, `peerDependenciesMeta`, and the `pi-package`/`pi-extension` keywords; `package-lock.json` root metadata is refreshed and `.github/workflows/ci.yml` drops the `npm pack --dry-run --ignore-scripts` step. README drops `pi install` and describes clone + `sync` + restart.
- **D5 renderer-owned trees and drift coverage.** One read-only `render_plan(root, home)` drives both `sync` and `drift` over `pi/`:
  - Required: `pi/AGENTS.md`; missing is an error before any write.
  - Removed when source is absent: `pi/HARNESS.md` and entries under `pi/agents/`, `pi/prompts/`, and `pi/skills/`; a home copy is drift and `sync` removes it.
  - Skipped when source is absent: `pi/settings.json`, `pi/subagents.json`, `pi/pi-permissions.jsonc`, and `pi/bin/pi`; an existing home copy stays untouched and is not drift.
  - `agents/` and `prompts/` map `*.md`; `skills/` copies every file and compares modes; the launcher expects mode 0755.
  - Drift compares expected content and modes, reports orphan files/symlinks, empty orphan directories, an empty owned-tree root with no source tree, and a missing expected home directory, and prints absolute home paths with trailing `/` for directories. `sync` prunes orphans and creates missing expected directories.
  - Symlinks are never followed: any source symlink or non-directory parent component under `pi/`, a symlinked owned home tree, or a symlinked mapped parent aborts validation before any home write; a symlink at a mapped leaf or inside an owned tree is drift, and `sync` unlinks the link itself and writes the expected regular entry or leaves nothing, never touching its target.
- **D6 live records stay current.** Live `decision-1` through `decision-4` path references are updated; this decision records the change.
- **D7 historical content stays untouched.** Historical Backlog tasks and past CHANGELOG entries keep their old paths; no live file is rewritten for them. `.rig/playbooks/workflow.md` drops the dead non-pi fallback sentence.
- **D8 sensitive-path mapping.** The sensitive-path list maps to `pi/AGENTS.md`, `pi/settings.json`, `pi/subagents.json`, `pi/pi-permissions.jsonc`, `pi/bin/pi`, and `tools/state.py`. `pi/HARNESS.md`, `pi/agents/**`, `pi/prompts/**`, and `pi/skills/**` stay non-sensitive. Cost accepted: the owner read gate still covers the six mapped paths through a rename that touches them, while routine skill, agent, prompt, and harness edits stay in the ordinary review flow.
<!-- SECTION:DECISION:END -->

## Alternatives

<!-- SECTION:ALTERNATIVES:BEGIN -->
- **Keep `shared/` and `hosts/pi/`.** Rejected: the portable/host labels are misleading with one host left.
- **Name the source `rig/`.** Rejected: it collides with the setup name.
- **Keep `AGENTS.append.md` or a separate `# Pi host facts` heading.** Rejected: duplicate truth for one contract.
- **Keep the `hosts` verb.** Rejected: it preserves multi-host vocabulary for a one-host setup; `hosts` becomes a usage error.
- **Add `pi/` to `package.json` `files` or keep the pack step.** Rejected: a packed copy still needs a clone, because the extension resolves the manager from the clone; the old pack ships tests, backlog, and `.rig` and checks nothing shippable. Chosen instead: private clone-first manifest.
- **Report orphans without deleting, or keep an ownership manifest.** Rejected: `check` would never clear and the home would need extra state. Accepted risk: a hand-placed file under `~/.pi/agent/agents/`, `prompts/`, or `skills/` is removed by `sync`, and docs state that the home holds rendered output only.
- **Widen the sensitive list to `pi/**`.** Rejected: every skill, agent, prompt, or harness edit would then need the owner's read; the narrow mapping preserves prior sensitivity and adds decision-5 as the record.
<!-- SECTION:ALTERNATIVES:END -->

## Consequences

<!-- SECTION:CONSEQUENCES:BEGIN -->
- One pi source tree and one contract; live docs, skills, playbooks, and live decisions name `pi/` and `info`, while historical tasks and past CHANGELOG entries keep their old paths.
- `agent-state check` and `status` report missing or stale mapped files, JSON merges, launcher mode, and orphan entries under the three owned trees; `agent-state sync` repairs or prunes them and still validates every source, merge, and symlink before the first home write. `info` reports state, pi home, and origin.
- The package is private and not publishable; installation is clone + `python3 -I tools/state.py sync` + restart/reload. Tracked settings, subagents, permissions policy, and launcher still merge or render from `pi/`.
- The owner's sensitive-path read applies to `pi/AGENTS.md`, `pi/settings.json`, `pi/subagents.json`, `pi/pi-permissions.jsonc`, `pi/bin/pi`, and `tools/state.py`; `pi/HARNESS.md`, `pi/agents/**`, `pi/prompts/**`, and `pi/skills/**` stay non-sensitive.
- `tests/state.test.mjs` pins owned-tree drift, mode checks, orphan pruning, symlink safety, removed and skipped sources, and `info`; the other test files update paths, fixtures, the package assertion, and doc pinning.
<!-- SECTION:CONSEQUENCES:END -->
