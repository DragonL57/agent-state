# Contributing

## Setup

```bash
npm install
npm run check
```

Node 24 LTS from the official binary and Python 3.11+; see [README Development](README.md#development).

Try the extension without installing it:

```bash
AGENT_STATE_DIR=/path/to/disposable/agent-state pi -e ./extensions/pi-state/index.ts
```

Use a disposable Git repository. `agent-state snapshot`, `pull`, and `push` intentionally mutate Git state.

## Pull requests

A pull request is one self-contained change: one thing, its tests, and the documentation it makes false. Split it at the 400 changed lines `.rig/playbooks/reviewing.md` E1 caps, and keep a refactor in its own pull request. The review procedure is `.rig/playbooks/review.md`.

- Keep Git mutations explicit and fail closed on uncertain state.
- Do not add session synchronization or credential storage to this repository.
- Add tests for path allowlist, credential rejection, and command behavior.
- Update README and changelog for user-visible behavior.
- The package is private and clone-first: do not add `files`, a `pi` manifest, `peerDependencies`, or `pi-package`/`pi-extension` keywords; installation is a clone plus `sync`.

## Change descriptions

The pull request description and the commit message are the public record, and future readers search them.

- First line: a short, imperative summary of what the change does, in the commit form `TASK-42 fix: reject a literal key in a tracked JSON file`.
- Body: why the change exists, what it does not do, and the context a reviewer cannot recover from the code.

Re-read the description after review; a change that drifted during review gets its subject and body corrected before merge.

## Review comments

- Fix the code, not the comment. If a reviewer could not understand a change, the next reader will not either, so clarify the code or add the comment that records a reason the code cannot carry.
- Disagree with the tradeoff, not the person. Explain the tradeoff you chose and ask which one the reviewer wants weighed differently.
- A review is about the code. Do not take a finding personally, and do not reply in anger.
- "I will clean it up later" is not a settlement. The cleanup lands here, or it becomes a Backlog task assigned to you.

## Emergencies

There is no expedited review path. The definition and the process are in `.rig/playbooks/review.md`; a release date, a finished feature, or a Friday is not an emergency.

## Security changes

Describe threat-model impact in the pull request. Never include real Pi state, session transcripts, credentials, dotenvx private keys, or private repository URLs in fixtures.
