# Security

This document owns host-only paths, literal-secret checks, and the task-code check; command boundaries are in `docs/design.md`.

## Goals

agent-state reduces accidental publication of credentials and runtime data while making configuration commits reviewable.

The manager:

- stages the tracked tree only, so a host-only file has to be in the index or `HEAD` to matter; it refuses any host-only path there at the repository root, including case variants and a bare directory path;
- scans every tracked, modified, and new-untracked JSON and TOML candidate for invalid JSON/TOML and literal secrets before staging, and accepts only references (`$VAR`, `!command`), known local placeholders, or version-like strings;
- executes Git with argument arrays rather than shell-built commands;
- requires an explicit verb for every commit, pull, and push;
- requires a Backlog task code in the commit message for code changes when the repository has a `backlog/` directory;
- never force-pushes, stashes, or auto-resolves conflicts.

## This repository is public

The owner chose a public repository. Read `pi/AGENTS.md` as published text: it describes operating rules and environment facts for a private setup. Nothing in the tree is a secret by the manager's definition, but the *content* is personal.

## Out of scope

This is not a general secret scanner. Secrets can still appear in an agent, playbook, prompt, skill, non-JSON file, or commit message that the JSON check does not read, and in Git history. Review `git diff --cached` before publishing.

A public repository is indexed and mirrored. Deleting a file later does not un-publish it; rotate anything that leaks.

## Host-local files

Never commit these root names (`HOST_ONLY` in `tools/state.py`):

- `.env`, `.env.keys`: environment credentials and dotenvx private keys
- `auth.json`, `trust.json`, `models-store.json`: OAuth tokens, trust state, and model caches
- `settings.json`, `subagents.json`, `pi-permissions.jsonc`: pi's own home settings and permission policy. The tracked settings and subagents subsets live at `pi/settings.json` and `pi/subagents.json`, the tracked adapter subset at `pi/mcp-adapter.json`, and the policy at `pi/pi-permissions.jsonc`.
- `sessions/`: pi session transcripts
- `npm/`, `git/`, `bin/`, `node_modules/`, `install/`: runtime state and installed packages
- `mcp-cache.json`, `mcp-npx-cache.json`, `cache/`, `downloads/`, `.last-cleanup`: caches, downloads, and cleanup state
- `observations/local/`: private observation bodies
- Vibe home names (root-anchored, case-insensitive `HOST_ONLY` entries): `config.toml`, `hooks.toml`, `trusted_folders.toml`, `.trusted_folders.toml.lock`, `vibehistory`, `cache.toml`, `logs/`, `locks/`, `shell-tool/`, `worktrees/`, `plugin-data/`, `skills-registry-cache/`, `connector_bootstrap_cache.json`, `.connector_bootstrap_cache.json.lock`, `whoami_cache.json`, `model_catalog_cache.json`, `managed_config_cache.json`, `ui_startup_config.json`, `utility_model_cache.json`, `experiment_eval_cache.json`, `experiment_held_eval_cache.json`, `scheduled-loops.json`, `goal.json`: Vibe configuration, credentials, sessions, caches, and runtime state. Matching is root-anchored and case-insensitive: a file entry refuses the exact root name and dot-suffixed backups beside it (`config.toml.bak` and dated `config.toml.bak.20261119144853`), and a directory entry refuses the bare root directory and its contents; template suffixes `.example`, `.sample`, `.template` stay trackable. This is not a ban on TOML or on the canonical `vibe/overlay.json` and generated agent profiles.

The match is case-insensitive at the repository root. A directory entry also matches its bare path and its prefix, so a symlink at `observations/local` is refused. A file entry also matches copies beside it such as `settings.json.bak` and `settings.json.bak.20261119144853`. A template suffix `.example`, `.sample`, or `.template` stays trackable, so `.env.example` and `settings.json.example` can be committed.

Ordinary Git backup coverage is a separate layer from `HOST_ONLY` refusal. `.gitignore` carries a root-anchored `/*.bak` rule that ignores plain root backups such as `config.toml.bak`, `hooks.toml.bak`, `trusted_folders.toml.bak`, `vibehistory.bak`, `whoami_cache.json.bak`, and lock-file `.bak` names, alongside the pre-existing `*.bak.*` rule, which is not root-anchored and ignores dated backups such as `hooks.toml.bak.20261119144853` at any depth, including nested ones such as `nested/config.toml.bak.20261119144853`. Nested plain backups such as `nested/config.toml.bak` and `pi/agents/worker.md.bak` are neither Git-ignored nor `HOST_ONLY` refusals and remain trackable, and canonical sources such as `vibe/overlay.json`, `vibe/HARNESS.md`, `agents/worker.toml`, and `pi/agents/worker.md` remain trackable. The two layers are distinct: the Git rules only keep ordinary Git from listing backups, while `HOST_ONLY`/`is_forbidden` refusal — root-anchored, case-insensitive, exact-file plus dot-suffixed-backup matching — is what `snapshot` and `push` refuse.

`pi/settings.json`, `pi/subagents.json`, `pi/mcp-adapter.json`, `pi/pi-permissions.jsonc`, and `pi/bin/pi` are tracked sources, not host-local copies; `sync` merges `pi/mcp-adapter.json` into `~/.pi/agent/mcp-adapter.json` while `~/.pi/agent/mcp.json` stays host-local and manual. `.gitignore` anchors `/bin/` to the clone root so `pi/bin/pi` stays trackable while the clone's root `bin/` remains host-only, and ignores `/settings.json` and `/pi-permissions.jsonc` at the root.

`snapshot` refuses tracked host-only paths in the index or `HEAD`, unstages any host-only path that enters the staged set, and leaves the index unchanged on a refusal before staging. A tracked-path refusal reports the offending paths as `Tracked host-only files: ...`. When the staged diff is empty, `snapshot` prints `Nothing to commit.`; otherwise it commits locally with the given message, or `chore: update agent state` when the message is empty. `push` repeats the tracked host-only check against the index and `HEAD` before uploading. `observe.py check` reports an `observations/local/` path that Git tracks or `HEAD` carries; `npm run check` and CI run it. A plain `git push` that skips the check still publishes before CI sees it.

## Credential source, reader, and rotation

Credentials originate in the host-local `.env`/`.env.keys`, `auth.json`/`trust.json`/`models-store.json`, Vibe `config.toml`, and related host-only runtime state named in this document. The respective host runtime and owner read and rotate them through host-only procedures. The renderer never reads or rotates them, and rotation never authorizes copying, rendering, or sync. Unmapped host files stay preserved; tracked host-only candidates are refused before any file is read; errors and logs may name paths but never values.

Negative tests use fake temporary sentinels for the credential-bearing classes named in this document, including dotenv keys, pi auth/trust/model state, Vibe config/auth runtime state, and session/log/cache classes. They assert preservation where mapped, no live reads or copies, and no fake canary value in output. Prune/replay handoffs copy only derived non-secret outputs into separate temporary runtime homes and assert that neither `auth.json` nor `models-store.json` appears there. This accepted boundary does not expand `HOST_ONLY` or claim coverage beyond this document.

## Literal secret check

`snapshot` parses every tracked, modified, and new-untracked `*.json` and `*.toml` candidate and refuses invalid JSON or TOML. In each parsed object it inspects string values whose key matches `api[-_]?key`, `token`, `secret`, `password`, or `authorization` (case-insensitive). A value is accepted when it is a reference or placeholder:

- starts with `$` (environment variable) or `!` (command)
- is `dummy`, `local`, `none`, or `ollama` in any case
- is a version-like string matching `N.N.N` at the start, as lockfiles carry

Any other literal refuses the snapshot with the file and JSON path. The scan covers the tracked, modified, and new-untracked candidates collected before staging (`git ls-files`, `git ls-files -m`, and `git ls-files -o --exclude-standard`); direct JSON/TOML candidate paths are confined to canonical root-relative paths (absolute, traversing, or non-canonical spellings are refused), host-only paths are refused before any file is read, symlink ancestors and leaves are refused before reading, and any refusal leaves the index byte-identical and never echoes the value. A secret in Markdown, a non-JSON/TOML file, or a commit message passes. The candidacy test is suffix-based: a nested plain `config.toml.bak` or `settings.json.bak` is not parsed as JSON/TOML and remains outside this literal-secret scan even though it is trackable. This accepted boundary is not complete secret detection; review backups before publishing.

## Task-code check

When the repository has a `backlog/` directory and a `HEAD`, `snapshot` requires a task code for non-prose changes. Before staging it collects modified and untracked paths. If any lies outside `backlog/` and does not end in `.md`, `.mdx`, `.txt`, or `.rst`, the first word of the commit message (any case) must match a task id from `backlog/tasks/task-*` (the file name up to ` - `). A first commit, a `backlog/`-only change, and a prose-only change are exempt. The refusal leaves the index as it found it.

## Vibe host boundary

The derived Vibe host adds two sensitive paths and extends the pre-staging scan; every pi rule above stays in force.

- **Owner-read routing.** The sensitive-path list keeps every pi entry (`pi/AGENTS.md`, `pi/settings.json`, `pi/subagents.json`, `pi/pi-permissions.jsonc`, `pi/bin/pi`, `tools/state.py`, as listed in `pi/HARNESS.md`) and adds `vibe/overlay.json` (derived contract, role, skill, and tool-mapping policy) and `vibe/HARNESS.md` (the Vibe procedure and standing sensitive-path route). A change touching any of these waits for the owner's own read before sync or commit. A temporary-home test render with `AGENT_STATE_TEST=1` is allowed only when the current brief explicitly requests it; this exception never applies to real-home sync or commit. Every real-home cutover and every commit requires separate explicit owner approval of the current exact manifest, including the generated derived contract/profile manifest.
- **Derived approval, transport, and replay boundaries.** Every commit requires the owner's fresh explicit approval of the current exact owner-read manifest in the current turn; any later edit or manifest change requires fresh approval. No task, grant, playbook, skill, earlier approval, request to land work, or action-level approval substitutes for it. Cross-model refutation is UNVERIFIED when model selection is unavailable, and no same-model substitute is mandatory. Prune edits follow canonical, included-playbook, host-HARNESS, or exact contract/role/skill overlay provenance, never rendered output. Replay uses isolated distinct homes, derived-only `cmp`-checked handoffs, and render-hash A/B canaries; live credentials stay unread and live authenticated replay is UNVERIFIED.
- **Pre-staging JSON/TOML scan.** Before `git add`, `snapshot` collects tracked, modified, and new-untracked candidates, refuses host-only paths before reading them, and dispatches every JSON/TOML candidate through the JSON/`tomllib` parsers into the same `literal_secrets` check. This covers a new untracked `vibe/overlay.json` and new TOML fixtures. Malformed input, a symlinked candidate ancestor or leaf, or a literal secret leaves the index byte-identical and never echoes the value; no index change occurs on refusal.
- **Vibe host-only files and no credential reads.** The Vibe home's `config.toml`, `hooks.toml`, `trusted_folders.toml`, `.env`, `vibehistory`, logs, sessions, locks, caches, `shell-tool/`, `worktrees/`, plugin data, and unmapped files outside owned trees are preserved by the renderer and never read for rendering or echoed in errors. Owned-tree orphans under `agents/` and `skills/agent-state/` are pruned; unknown root files and symlink targets are not touched. No credential reads occur; credentials stay host-only. The `HOST_ONLY` entries the manager refuses are exactly the list above, including the Vibe names, matched root-anchored and case-insensitively with the dot-suffixed-backup rule above; no other coverage is claimed.
- **Combined validation.** Every selected plan validates before either home is written, so a refusal in a pi or Vibe render plan leaves both homes unchanged; render does not write the Git index. The common apply boundary also revalidates sealed context freshness, every configured home relationship, exact action and dynamic-prune targets, current tree shapes, and JSON merge-base fingerprints before writing. Index refusal evidence belongs to `snapshot` alone: it scans tracked, modified, and new-untracked JSON/TOML candidates before staging and leaves the index byte-identical on refusal. The apply phase remains non-transactional for mid-apply I/O errors and races, and that limit is reported. TASK-76/TASK-77 performed no real-home manager sync. TASK-82’s standing scope excludes real-home cutover; one separate owner-approved Vibe-only exception remains recorded as TASK-78 history at revision `3843b3dd98a0363910b2cbb9290f50062e3b72b85f853e3e6302f0ee4bfb8309` with pi untouched and no commit or push. Any further real-home cutover requires fresh explicit owner approval and a current manifest. `AGENT_STATE_TEST=1` test/renderer processes always use temporary homes; host-managed Vibe session logging may independently write real `~/.vibe` logs, which are not inspected.
