# Security

This document owns host-only paths, literal-secret checks, and the task-code check; command boundaries are in `docs/design.md`.

## Goals

agent-state reduces accidental publication of credentials and runtime data while making configuration commits reviewable.

The manager:

- stages the tracked tree only, so a host-only file has to be in the index or `HEAD` to matter; it refuses any host-only path there at the repository root, including case variants and a bare directory path;
- scans every tracked JSON file for invalid JSON and literal secrets, and accepts only references (`$VAR`, `!command`), known local placeholders, or version-like strings;
- executes Git with argument arrays rather than shell-built commands;
- requires an explicit verb for every commit, pull, and push;
- requires a Backlog task code in the commit message for code changes when the repository has a `backlog/` directory;
- never force-pushes, stashes, or auto-resolves conflicts.

## This repository is public

The owner chose a public repository. Read `shared/AGENTS.md` as published text: it describes operating rules and environment facts for a private setup. Nothing in the tree is a secret by the manager's definition, but the *content* is personal.

## Out of scope

This is not a general secret scanner. Secrets can still appear in an agent, playbook, prompt, skill, non-JSON file, or commit message that the JSON check does not read, and in Git history. Review `git diff --cached` before publishing.

A public repository is indexed and mirrored. Deleting a file later does not un-publish it; rotate anything that leaks.

## Host-local files

Never commit these root names (`HOST_ONLY` in `tools/state.py`):

- `.env`, `.env.keys`: environment credentials and dotenvx private keys
- `auth.json`, `trust.json`, `models-store.json`: OAuth tokens, trust state, and model caches
- `settings.json`, `subagents.json`, `pi-permissions.jsonc`: pi's own home settings and permission policy. The tracked portable subsets live at `hosts/pi/settings.json` and `hosts/pi/subagents.json`, and the policy at `hosts/pi/pi-permissions.jsonc`.
- `sessions/`: pi session transcripts
- `npm/`, `git/`, `bin/`, `node_modules/`, `install/`: runtime state and installed packages
- `mcp-cache.json`, `mcp-npx-cache.json`, `cache/`, `downloads/`, `.last-cleanup`: caches, downloads, and cleanup state
- `observations/local/`: private observation bodies

The match is case-insensitive at the repository root. A directory entry also matches its bare path and its prefix, so a symlink at `observations/local` is refused. A file entry also matches copies beside it such as `settings.json.bak` and `settings.json.bak.20261119144853`. A template suffix `.example`, `.sample`, or `.template` stays trackable, so `.env.example` and `settings.json.example` can be committed.

`hosts/pi/settings.json`, `hosts/pi/subagents.json`, `hosts/pi/pi-permissions.jsonc`, and `hosts/pi/bin/pi` are tracked portable sources, not host-local copies. `.gitignore` anchors `/bin/` to the clone root so `hosts/pi/bin/pi` stays trackable while the clone's root `bin/` remains host-only, and ignores `/settings.json` and `/pi-permissions.jsonc` at the root.

`snapshot` refuses tracked host-only paths in the index or `HEAD`, unstages any host-only path that enters the staged set, and leaves the index unchanged on a refusal before staging. A tracked-path refusal reports the offending paths as `Tracked host-only files: ...`. When the staged diff is empty, `snapshot` prints `Nothing to commit.`; otherwise it commits locally with the given message, or `chore: update agent state` when the message is empty. `push` repeats the tracked host-only check against the index and `HEAD` before uploading. `observe.py check` reports an `observations/local/` path that Git tracks or `HEAD` carries; `npm run check` and CI run it. A plain `git push` that skips the check still publishes before CI sees it.

## Literal secret check

`snapshot` parses every tracked `*.json` file and refuses invalid JSON. In each JSON object it inspects string values whose key matches `api[-_]?key`, `token`, `secret`, `password`, or `authorization` (case-insensitive). A value is accepted when it is a reference or placeholder:

- starts with `$` (environment variable) or `!` (command)
- is `dummy`, `local`, `none`, or `ollama` in any case
- is a version-like string matching `N.N.N` at the start, as lockfiles carry

Any other literal refuses the snapshot with the file and JSON path. The scan covers tracked JSON files in the index; a secret in Markdown, a non-JSON file, or a commit message passes.

## Task-code check

When the repository has a `backlog/` directory and a `HEAD`, `snapshot` requires a task code for non-prose changes. Before staging it collects modified and untracked paths. If any lies outside `backlog/` and does not end in `.md`, `.mdx`, `.txt`, or `.rst`, the first word of the commit message (any case) must match a task id from `backlog/tasks/task-*` (the file name up to ` - `). A first commit, a `backlog/`-only change, and a prose-only change are exempt. The refusal leaves the index as it found it.
