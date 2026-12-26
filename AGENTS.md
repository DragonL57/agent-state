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

## Mistral Vibe (opt-in derived host, TASK-76)

- `AGENT_STATE_HOSTS` selects render targets under the closed contract in `backlog/docs/specs/vibe-host.md`; see that specification for accepted values, order, whitespace trimming, and refusal cases.
- `AGENT_VIBE_HOME` overrides the Vibe render home (default `~/.vibe`); it never opts in Vibe by itself. `VIBE_HOME` is the Vibe runtime home, not the render override.
- Never edit a rendered file under `AGENT_VIBE_HOME`; edit the canonical sources (`pi/`, `.rig/playbooks/`), `vibe/overlay.json`, or `vibe/HARNESS.md` in the clone. For temporary homes, run `python3 -I tools/state.py sync` with the explicit selector, `AGENT_STATE_TEST=1`, and temporary home overrides. Any real-home sync/cutover requires fresh explicit owner approval of the current exact owner-read manifest before the command; this bullet alone never authorizes a real-home command.
- When a test spawns `tools/state.py`, set `AGENT_STATE_TEST=1` and point `AGENT_PI_HOME` and `AGENT_VIBE_HOME` at temp directories with temporary `HOME` and `VIBE_HOME`; never run it against the real `~/.pi/agent` or `~/.vibe`. Test/renderer processes use temporary homes only, but host-managed Vibe session logging may independently write real `~/.vibe` logs; those logs are not inspected.
- When a change touches a path on the sensitive-path list in `pi/HARNESS.md` or `vibe/HARNESS.md` (the Vibe list adds `vibe/overlay.json` and `vibe/HARNESS.md`), follow the owner-read gate in the rendered contract before sync or commit.
- `extensions/` and every pi extension capability (pi-state, pi-compact-at, websearch, and all others) are entirely excluded from the Vibe port: zero-diff, not ported, and never claimed as available on Vibe. Saved pi workflow JavaScript is not ported; Vibe uses direct `agents.spawn`/`agents.send_message` through `run_typescript`.
- Vibe 3.2.9 is the only runtime evidence target; other versions and effective shell permissions are UNVERIFIED. TASK-76 performs no real-home manager sync.
- Authoritative Vibe spec: `backlog/docs/specs/vibe-host.md`; rationale: `backlog/decisions/decision-19` (supersedes decision-5 as a whole).
