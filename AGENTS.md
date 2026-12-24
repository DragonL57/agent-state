# agent-state

Project context for sessions started in this repository. The contract at `~/.pi/agent/AGENTS.md` (source `pi/AGENTS.md`) owns workflow, delegation, code-quality, and Git rules; this file adds repo-specific facts.

- Never edit a rendered file under `~/.pi/agent`; edit the rig sources in the clone (`pi/`, `.rig/playbooks/`, `extensions/`, `tools/`, `tests/`).
- After changing a rendered source, run `python3 -I tools/state.py sync`.
- In `pi/` source files, write clone paths with the `{{AGENT_STATE}}` token.
- Run the commands in this file from the clone root; every path here is clone-relative unless it starts with `~/.pi/agent`.
- When a change touches a path on the sensitive-path list in `pi/HARNESS.md`, follow the owner-read gate in `~/.pi/agent/AGENTS.md` before sync or commit.
- Track work in Backlog under `backlog/tasks/`.
- Put the task code `TASK-<n>` in the commit subject, as `~/.pi/agent/AGENTS.md` requires.
- Before calling a change done, run `npm run check` and `python3 -I tools/state.py check`.
- When a test spawns `tools/state.py`, set `AGENT_STATE_TEST=1` and point `AGENT_PI_HOME` at a temp directory; never run it against the real `~/.pi/agent`.
- Keep credentials out of the tracked tree; `docs/security.md` owns the host-only paths and `docs/rendering.md` lists the tracked subsets.
- The package is private and clone-first: do not add `files`, a `pi` manifest, `peerDependencies`, or `pi-package`/`pi-extension` keywords to `package.json`.
- Authoritative details: `docs/design.md` (layout and decisions), `docs/rendering.md` (rendering and tracked subsets), `docs/security.md` (host-only paths and secret checks), `.rig/playbooks/` (procedures).
