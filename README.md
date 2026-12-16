# The rig

The rig is my personal coding setup for AI agents on [pi](https://pi.dev). `agent-state` backs up this setup in Git and restores it to each machine's pi home.

## How the rig is put together

The rig is a set of small parts that one agent session reads in order. The contract sets the rules, playbooks carry the procedures, agents give each role its scope, skills load for a matching task, and Backlog plus the observation store keep work and lessons between sessions.

| Part | Where | What it does |
| --- | --- | --- |
| Contract | `shared/AGENTS.md`, plus `hosts/pi/AGENTS.append.md` | Rules every session reads: workflow, delegation, code quality, writing style, Git safety, and the pi host facts. |
| Playbooks | `.rig/playbooks/` | Step-by-step procedures the rig uses: workflow, review and reviewing, parallel work, testing, writing, design, docs, UI, debugging, and observation review. |
| Agents | `shared/agents/` | Role definitions: `implementer`, `spec-reviewer`, `taste-reviewer`, `docs-reviewer`, `test-reviewer`, `uiux-reviewer`, and `fallback-runner`. |
| Skills | `shared/skills/` | Instructions an agent loads when a task matches, including `rig-pickup`, `rig-handoff`, `rig-update`, `skill-observer`, and `agent-state`. |
| Prompts | `shared/prompts/` | Explicit slash commands, such as `/duo`. |
| Harness notes | `HARNESS.md` | Pending harness work and settled decisions, rendered beside the contract. |
| Work tracking | `backlog/` | Backlog tasks that hold the plan, acceptance criteria, notes, and final summary for a change. |
| Observation store | `observations/`, `tools/observe.py`, `.rig/playbooks/observations.md` | One file per correction, repeated workflow, or failed rule. `observe.py brief` reports the open queue and when a review is due. |

```text
rig source (one clone, beside the pi home)
  shared/ + hosts/pi/   contract, agents, skills, prompts, pi settings subset
  .rig/playbooks/       procedures
  backlog/              task plans and outcomes
  observations/         lessons and review queue
          |
          | python3 -I tools/state.py sync  (pull renders too)
          v
pi home  ~/.pi/agent
          |
          v
agent session reads the rendered contract and agents, then opens playbooks and tools from the clone through `{{AGENT_STATE}}`
```

The contract is the entry point for every session. The contract and agent definitions point at `.rig/playbooks/` for the procedures a role needs. Agents read the contract and the playbooks their role names. Skills open when a task matches their trigger, and prompts are explicit slash commands.

Backlog owns the work item. The `rig-pickup` and `rig-handoff` skills carry session state between agents by replacing one Backlog task per operator named `Session pickup — <name>`. The observation store holds lessons that outlive one session; `brief` reports a review due at 10 open entries or when the oldest entry is 14 days old, and `.rig/playbooks/observations.md` gives the review procedure.

Playbooks stay in the clone. Rendered contracts, agents, prompts, and skills reach them through `{{AGENT_STATE}}`, which resolves to the clone root. Only the pi-facing files are written into `~/.pi/agent`.

## The rig workflow

The full procedure lives in `.rig/playbooks/workflow.md`. The pickup and handoff skills wrap it at session boundaries.

| Step | What you do | What it produces |
| --- | --- | --- |
| 1. Resume | Run `backlog instructions overview`, load `rig-pickup`, read the operator's `Session pickup — <name>` task, and run `python3 -I "$AGENT_STATE_DIR/tools/observe.py" brief`. Verify the snapshot with `git status -sb`, `git log --oneline -5`, the referenced Backlog tasks, and the checks it names. | Current state, gates to watch, a review-due flag, and the first action under `WHAT'S NEXT`. |
| 2. Plan | Reuse or create a Backlog task. Write the plan before editing: files, slices, checks, exit condition, defaults, and out of scope; add acceptance criteria. Review the plan with `spec-reviewer` and, when the shape is a product choice, `taste-reviewer` or `uiux-reviewer`. Get the user's approval. | A Backlog task with a plan and acceptance criteria, plus reviewed slices and checks. |
| 3. Build | For shipping code, write the invariants as failing tests and watch them fail. The main session writes changes with no parallel slice; delegate disjoint file slices to `implementer`. | Failing tests first, then the change and its tests per slice. |
| 4. Review | After each code wave lands, run one round of the baseline `spec-reviewer` and `taste-reviewer` for a change above the single-file exemption, plus the roles `review.md` step 1 adds for the diff. At most five subagents run at once, and each review brief states its turn budget and asks for efficient work. Fix valid findings; send a correction check only when a must-fix lands. | Review reports and verdicts, with each finding fixed, waived, or decided. |
| 5. Verify | Read the diff and run the repository's checks. Report the real output, including any failure. | Check results that settle the change. |
| 6. Record | Run `observe.py brief`; write one observation when the session produced a correction or repeated workflow that the change does not fix; commit once with the Backlog task code, or use `agent-state snapshot`, on the user's go-ahead. Update the task notes and final summary. | A commit, a task record, and either one observation or `observations: none`. |
| 7. Hand off | Use `rig-handoff` to replace the operator's `Session pickup — <name>` task. | A four-part snapshot: `WHERE WE LEFT OFF`, `WHAT'S NEXT`, `WAITING ON / GATED BY`, and `VERIFY`. |

## Backing up and restoring with agent-state

`agent-state` is the Git repository and small manager that keep the rig portable. One clone per machine holds the source, and `~/.pi/agent` holds rendered output. Keep the clone beside the pi home; the manager refuses a clone nested inside the home it renders.

### Quick start

```bash
git clone https://github.com/DragonL57/agent-state.git ~/agent-state
export AGENT_STATE_DIR=~/agent-state    # add to your shell profile
python3 -I ~/agent-state/tools/state.py sync
```

The clone the script lives in is the default when `AGENT_STATE_DIR` is unset. The observation snippets read `$AGENT_STATE_DIR`; each snippet says what to do when it is unset.

pi's home is `~/.pi/agent`. `AGENT_PI_HOME` overrides the home the manager renders, which is how the tests render into temporary directories. `hosts` prints the state path, `hosts: pi`, the pi home, and origin.

### What sync renders

`sync` writes these files into the pi home:

- `AGENTS.md`: `shared/AGENTS.md` with `hosts/pi/AGENTS.append.md` appended.
- `HARNESS.md`: copied from the clone beside the contract. A copy left in the home is removed when the clone no longer has `HARNESS.md`.
- `agents/*.md`: `shared/agents/*.md` copied with the clone path resolved.
- `prompts/*.md`: `shared/prompts/*.md` copied with the clone path resolved.
- `skills/*`: each directory under `shared/skills/` copied recursively; `.md`, `.sh`, and `.py` files inside get the clone path resolved.
- `settings.json`: the tracked subset in `hosts/pi/settings.json` merged into `~/.pi/agent/settings.json`. The render owns the keys the subset names; `packages` and `extensions` are additive, so existing home entries stay and missing tracked entries are appended. Keys the subset omits stay host-local, including the provider and model choices pi writes. A malformed or non-object settings file is refused with one line.

Every `{{AGENT_STATE}}` token in a rendered file becomes the clone root. No shared file may hard-code a home path.

Never edit a rendered file (`~/.pi/agent/AGENTS.md`, `HARNESS.md`, `agents/*`, `prompts/*`, `skills/*`) or a key the tracked settings subset owns; the next render overwrites it. Edit `shared/`, `hosts/pi/`, or `HARNESS.md` in the clone, then run `sync`. `.rig/playbooks/` and `tools/` stay in the clone.

### Commands

pi exposes the manager as `/agent-state <verb>` through the `extensions/pi-state/` extension. The extension runs `tools/state.py`; a shell runs the same script with `python3 -I <clone>/tools/state.py <verb>`.

`/agent-state configure [clone-url]` is the extension's setup verb: it connects `origin` when the clone has none, then renders the pi home and reloads pi; a clone that already has `origin` reports that and stops without rendering. A fork URL replaces the default remote.

| Verb | What it does |
| --- | --- |
| `pull` | Refuses a dirty tree, fast-forwards, and re-renders the pi home. |
| `status` | Shows tree changes, commits behind or ahead of origin, and drifted pi files. |
| `snapshot [message]` | Stages files, refuses host-only files and literal secrets, and commits locally. |
| `push` | Uploads existing commits. It never commits. |
| `sync` | Re-renders the pi home from the clone. It never touches Git. |
| `check` | Prints nothing when clean, or one line per finding. It exits 1 on drift or a checkout behind origin, and exits 0 outside a checkout so it never blocks a session. |
| `hosts` | Prints the state path, `hosts: pi`, the pi home, and origin. |

`status` and `check` compare `AGENTS.md`, `HARNESS.md`, and the tracked `settings.json` keys. The Open section of `HARNESS.md` records that `agents/`, `prompts/`, and `skills/` are not compared yet.

No verb both records and publishes. Run `pull` before work on a machine that may be behind; it fast-forwards the clone and re-renders the pi home. `snapshot` records locally and `push` publishes, so a change can be reviewed before it leaves the machine. `snapshot` refuses host-only files and literal secrets. It also requires a Backlog task code when a change touches a non-prose file outside `backlog/`, in a repository that has `backlog/` and at least one commit. The commit message starts with the code of the Backlog task the change serves.

The `agent-state` skill documents the manager. `shared/skills/agent-state/SKILL.md`, `docs/design.md`, and `docs/rendering.md` hold the details. The `rig-update` skill wraps `status`, `pull`, and `sync` for updates.

## pi setup

```bash
pi install git:github.com/DragonL57/agent-state
```

Restart pi, then connect the clone from the quick start:

```text
/agent-state configure
```

`configure` connects `origin` if the clone has none, then renders the pi home. A clone made with `git clone` already has `origin`, so `configure` reports that origin is already set and stops; run the quick start's `sync` to render. If the clone does not exist, `configure` errors with the `git clone` line instead of creating state inside the pi home. Pass a URL to use a fork: `/agent-state configure https://github.com/you/agent-state.git`.

The extension lives in `extensions/pi-state/`. `package.json` declares it under the `pi` key as `./extensions/pi-state/index.ts`, and `hosts/pi/settings.json` lists `{{AGENT_STATE}}/extensions/pi-state/index.ts` in `extensions`, so `sync` wires the clone copy into pi's settings. The extension finds the clone through `AGENT_STATE_DIR`, then `PI_STATE_DIR`, then `PI_CODING_AGENT_DIR`, then `~/agent-state`.

### Moving off the old `pi-state` layout

Earlier versions kept the checkout inside the pi home, so `~/.pi/agent` was the repository itself. That no longer works. The clone renders the pi home, and the manager refuses a clone nested inside a home it writes because rendering would overwrite the clone's own sources.

Move the checkout out in one step:

```bash
git clone https://github.com/DragonL57/agent-state.git ~/agent-state
export AGENT_STATE_DIR=~/agent-state
python3 -I ~/agent-state/tools/state.py sync
```

Do not delete `~/.pi/agent` to clean this up. It also holds host-only state that never belonged in the repository, such as `auth.json`, sessions, and package caches, and it may hold uncommitted edits. Remove only the rendered leftovers, and only after `~/agent-state` renders:

```bash
# Old rendered playbooks; the rig's sources are now .rig/playbooks/.
rm -rf ~/.pi/agent/rig/playbooks

# The old checkout's own git metadata, once ~/agent-state is rendering.
# This does not touch auth.json, sessions/, npm/ or any untracked file.
rm -rf ~/.pi/agent/.git
```

Before removing `.git`, check for uncommitted work:

```bash
git -C ~/.pi/agent status --short
```

Anything listed there is not in the repository. Move it into `~/agent-state` and `snapshot` it, or keep the file where it is. Remove `.git` only when that list is empty or accounted for.

## Repository layout

```text
shared/              the rig source rendered to the pi home
  AGENTS.md          the full contract; hosts/pi/AGENTS.append.md appends the pi facts
  agents/            agent definitions, copied to ~/.pi/agent/agents/
  prompts/           slash commands such as /duo
  skills/            SKILL.md trees, copied to ~/.pi/agent/skills/
hosts/pi/            pi-only: AGENTS.append.md and the portable settings.json subset
                     (merged into ~/.pi/agent/settings.json; packages and extensions additive)
.rig/playbooks/      the playbooks the contract reads
backlog/             Backlog tasks and their plans, notes, and summaries
agents/              legacy installer-era agent copies (live source: shared/agents/)
skills/              legacy installer-era skill copies (live source: shared/skills/)
observations/        one file per correction or repeated workflow; local/ is untracked
extensions/pi-state/ the pi extension: core.ts and index.ts, an /agent-state command over the manager
tools/state.py       the manager
tools/observe.py     the observation store: new, list, check, brief, resolve
tests/               tests for the manager, observation store, rig rules, and extension
docs/                design, rendering, and security notes
```

The npm package is `agent-state` (MIT), and its `pi` manifest points at `./extensions/pi-state/index.ts`.

`{{AGENT_STATE}}` is the only path a shared file may use. The renderer resolves it to the clone, where playbooks, prompts, and `tools/state.py` live. A shared file that hard-codes a home path is a bug.

## Secrets

Host-local credentials stay out of the tree. `auth.json`, `trust.json`, `models-store.json`, `.env.keys`, sessions, and caches are refused at snapshot time. A tracked JSON file must use references (`$VAR`, `!command`) for provider keys, never literals; the manager refuses a literal. The tracked `hosts/pi/settings.json` is the portable subset, so keep credentials out of it. Keep `.env` host-only. Track a template such as `.env.example` instead, with no real values in it.

## Who this repository is for

The rig is written for one person's machines and states operating rules, Git hygiene, and environment facts that describe a private setup. `agent-state` is public because the owner chose to keep it public. Read `shared/AGENTS.md` before relying on anything here. It is not a general-purpose template.

## Development

Node 24 LTS is the development runtime (`.node-version`). Python 3.11 or newer runs the observation store (`tomllib`). Use the official Node binary or a version manager. The Ubuntu `nodejs` package is compiled without TypeScript support, so the `.ts` imports in the tests fail with `ERR_UNKNOWN_FILE_EXTENSION`.

```bash
npm test                    # node --test: manager, observation store, rig rules, extension
npm run typecheck           # tsc --noEmit
npm run check:observations  # the observation store
npm run check               # all three
python3 -I tools/state.py check   # drift and currency for the rendered pi home
```

The suite renders into temporary homes only. With `AGENT_STATE_TEST=1` set, `sync`, `pull`, `status`, `check`, and `hosts` refuse to render or report a home unless `AGENT_PI_HOME` is given; `snapshot` and `push` do not read a home and still run. Every test that spawns the manager hands over a pi home. CI runs `npm ci`, `npm run check`, and `npm pack --dry-run --ignore-scripts` on the Node version in `.node-version`.

## History

A fork of [moejay/pi-state-sync](https://github.com/moejay/pi-state-sync) (MIT), renamed and extended into the rig's Git-backed configuration for pi: the contract, playbooks, agents, skills, prompts, observation store, and the manager that renders `~/.pi/agent`.

## License

MIT
