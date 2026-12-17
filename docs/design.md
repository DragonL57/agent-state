# Design

## One tree, one host

The repository is the source for one pi setup. `shared/` holds the portable pieces: the contract (`shared/AGENTS.md`), rig agents (`shared/agents/`), prompts (`shared/prompts/`), and skills (`shared/skills/`). `HARNESS.md` at the clone root records pending harness work. `hosts/pi/` holds the pi-only additions: `AGENTS.append.md` and the tracked portable `settings.json` subset. `.rig/playbooks/` and `tools/state.py` stay in the clone.

`tools/state.py` renders one pi home from that tree. The pi extension in `extensions/pi-state/` is a thin command router: `/agent-state <verb>` runs `python3 -I <clone>/tools/state.py <verb> ...` and shows the result. All manager behavior lives in `tools/state.py`.

`extensions/pi-compact-at/` is the other pi extension. It decides when to compact from context usage against a threshold that is a percent of the active model window used (default 20%) or a fixed token count, floored at 50,000 tokens. Its `native.ts` writer sets `compaction.modelOverrides["<provider>/<id>"].reserveTokens` in the host-local `~/.pi/agent/settings.json` so pi's native compaction fires mid-run at the threshold and continues the run. A sidecar `~/.pi/agent/pi-compact-at-native.json` records previous and applied reserve values so `off` restores them, protects external edits with a warning, and refuses malformed settings or state. A settled `ctx.compact` fallback remains for runs without an active model or an unreloaded threshold, and the extension stops after two futile threshold compactions. It resets when the threshold or active model changes, or usage drops below the threshold. `@lll9p/pi-better-compaction` remains the summarizer. The global default lives in `~/.pi/agent/pi-compact-at.json` with a single `default` key, and session choices persist as `pi-compact-at:choice` custom entries on the current branch. Project `.pi/settings.json` compaction settings win over the host-local override. The rules are in Backlog decision `decision-1`.

## The clone is not a home

The repository is larger than the pi home: it carries tooling, tests, playbooks, and the source tree. It lives beside the home, never inside it.

- **Clone for the manager.** `AGENT_STATE_DIR` when set; otherwise the parent of the `tools/` directory that holds `state.py`. The root must be a Git worktree with `tools/state.py` or `shared/`, or the manager asks for `AGENT_STATE_DIR` or a clone from the default remote.
- **Clone for the pi extension.** `AGENT_STATE_DIR`, then `PI_STATE_DIR`, then `PI_CODING_AGENT_DIR`, then `~/agent-state`. `/agent-state configure <clone-url>` requires an existing Git checkout at that root, adds `origin` when it is missing, and then runs `sync`; a clone that already has `origin` reports it and stops without rendering.
- **Pi home.** `AGENT_PI_HOME` when set; otherwise `~/.pi/agent`. With `AGENT_STATE_TEST=1` and no `AGENT_PI_HOME`, `pi_home()` refuses with `AGENT_PI_HOME must be set when AGENT_STATE_TEST=1`, so a test cannot write the real home.
- **Resolved paths.** Both the clone path and the pi home are resolved, so a symlinked home or a `..` in an override is seen for what it is.
- **Clone inside the home.** `check_homes()` refuses when the clone root equals the resolved pi home or sits under it: `The clone at <root> sits inside the home it renders (<home>). Clone beside the home (for example ~/agent-state) and point AGENT_STATE_DIR there.` `sync` and `pull` exit 1 with that error (`pull` runs its Git fast-forward before rendering); `status` prints `cannot render: <error>` beside the Git summary; `check` prints `agent-state: <error>` and exits 1. Rendering would otherwise overwrite the clone's own sources.

Rendering writes into the home and never reads it back. A rendered file is derived: hand edits are lost on the next `sync`, and `check` reports them as drift before that. Rendered text may name the clone, because the clone holds the playbooks, prompts, skills, and manager, and the token resolves to its actual path.

## `{{AGENT_STATE}}`

Shared files use `{{AGENT_STATE}}` in place of a hardcoded home path. It resolves to the clone root wherever the renderer writes text: the contract, `hosts/pi/AGENTS.append.md`, `HARNESS.md`, agents, prompts, `.md`, `.sh`, and `.py` files inside copied skills, and the tracked settings subset before it is parsed. Relative paths resolve in the home for files rendered there (`HARNESS.md`, `skills/<name>/`). `decisions/` lives in the clone at `{{AGENT_STATE}}/decisions/`.

## The tracked settings subset

A machine's own `settings.json` holds credentials and runtime state, so a root `settings.json` stays host-only and `snapshot` refuses it. The tracked `hosts/pi/settings.json` is the portable subset, and `sync` merges it into `~/.pi/agent/settings.json`.

`packages` and `extensions` are additive. The home's existing entries stay, and tracked entries the home lacks are appended. Every other key the subset names replaces its value in the home file. Keys the subset omits stay host-local, including pi's provider and model selection (`defaultProvider`, `defaultModel`, `defaultThinkingLevel`) and pi's changelog state.

A missing home file starts from `{}`. A missing tracked subset is skipped without writing. `sync` refuses a home file or tracked subset that cannot be read, is not valid JSON, or is not a JSON object, and refuses an additive key that is not a JSON array on either side. A refusal is one error line and leaves the home file unchanged.

## Command boundaries

- `status` is read-only. It prints the tree summary (`clean` or `git status --short`), the upstream count when a tracking branch exists, and one `drifted (pi): <path>` line per drifted rendered file.
- `pull` requires a clean tree, runs `git pull --ff-only`, and renders the pi home.
- `sync` renders the pi home without touching Git.
- `check` prints findings and exits 1. It exits 0 and prints nothing when clean and outside a checkout, so a session hook can never block. Findings cover a checkout behind origin, stale rendered files, and render errors such as a clone inside the home or malformed JSON.
- `snapshot` validates, stages, and commits locally. It refuses tracked host-only files, invalid JSON or literal secrets in tracked JSON, and a code change with no Backlog task code in the commit message. Details are in `docs/security.md`.
- `push` checks tracked host-only files against the index and `HEAD`, then uploads existing commits. It never creates or changes a commit.
- `hosts` prints the clone path, `hosts:  pi`, the pi home, and the clone's `origin` URL (or `not set`).

No command both commits and pushes. No lifecycle hook writes to Git or fetches into the user's checkout.

## Rendering guarantees

`sync` renders the resolved pi home from the clone:

- `AGENTS.md`: `shared/AGENTS.md` with the token resolved, followed by `hosts/pi/AGENTS.append.md` with the token resolved when that file exists.
- `HARNESS.md`: the clone's `HARNESS.md` with the token resolved. When the clone has none, an existing home copy is deleted as an orphan.
- `agents/<name>.md`: each `shared/agents/*.md` file with the token resolved.
- `prompts/<name>.md`: each `shared/prompts/*.md` file with the token resolved.
- `skills/<name>/`: each directory under `shared/skills/` copied recursively into `skills/<name>/`. Every `.md`, `.sh`, and `.py` file under the rendered `skills/` tree then has the token resolved.
- `settings.json`: the tracked subset merged as described above.

A missing source is skipped and not counted. `sync` prints `Rendered N files into: pi.`

## Drift and check behavior

`drift()` is read-only and Git-free. It yields a path for each rendered file that differs from its render:

- `AGENTS.md` when it is missing, unreadable, or different from the contract render.
- `HARNESS.md` when it is missing, unreadable, or different, and also an orphan copy in the home when the clone has no `HARNESS.md`.
- `settings.json` when the tracked subset would change the home file, probed with the same merge and no write.

The rendered `agents/`, `prompts/`, and `skills/` trees are outside drift coverage: a hand edit or removed source there passes `check` and `status`. `HARNESS.md` under Open records that gap. Rendering copies and overwrites those trees, so a stale file whose source was removed stays in the home; `HARNESS.md` is the one rendered file `sync` deletes when its source is gone.

`status` appends `drifted (pi): <path>` lines below its Git summary. If drift cannot run because the clone is inside the home or a file is malformed, it appends `cannot render: <error>` and still prints the Git summary. `check` prefixes each finding with `agent-state:` and exits 1 when it prints any line: it reports `the pi copy at <path> is stale` with a `sync` hint, a behind-origin line with a `pull` hint, or the error itself.

## Snapshot and push rules

`snapshot` validates before it stages:

- Every tracked path in the index or `HEAD` is checked against the root host-only list. A match refuses with `Tracked host-only files: ...`. Matching is case-insensitive; a directory entry matches its bare path and its prefix; a file entry matches its name and backups such as `settings.json.bak`, while template suffixes `.example`, `.sample`, and `.template` stay trackable.
- Every tracked `*.json` file is parsed. Invalid JSON and literal secret values refuse the snapshot.
- When the repo has a `backlog/` directory and a `HEAD`, paths outside `backlog/` among the modified and untracked files need a task code unless every such path is prose (`.md`, `.mdx`, `.txt`, `.rst`). The first word of the commit message must match a Backlog task id, any case. The id is the task file name up to ` - `.
- After staging, any host-only path that entered the staged set is unstaged and refused. A refusal before staging leaves the index as it found it.

`snapshot` commits locally with the message or `chore: update agent state` when the message is empty, and prints `Nothing to commit.` when the staged diff is empty. `push` repeats the tracked host-only check against the index and `HEAD`, then runs `git push`.

## Why agent and playbook bodies stay together

Each rig agent body is shared verbatim in `shared/agents/` and rendered to pi with the token resolved. The bodies here do not repeat the project-scoped "read `.rig/playbooks/...`" preamble, because the contract rendered globally into the home names it.

## Why sessions are excluded

Pi session transcripts routinely embed source snippets, shell output, model responses, tool metadata, and images. Configuration sync and transcript archival have different privacy and retention requirements, so this repository handles configuration only.
