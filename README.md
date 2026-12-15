# The rig

The rig is my personal coding setup for AI agents on [pi](https://pi.dev), [Claude Code](https://claude.com/claude-code), [Mistral Vibe](https://docs.mistral.ai/vibe/code/overview), and [oh-my-pi](https://omp.sh) (`omp`). `agent-state` only backs up this setup in Git and restores it to each machine and host.

## How the rig is put together

The rig is a set of small parts that one agent session reads in order. The contract sets the rules, playbooks carry the procedures, agents give each role its scope, skills load for a matching task, and Backlog plus the observation store keep work and lessons between sessions.

| Part | Where | What it does |
| --- | --- | --- |
| Contract | `shared/AGENTS.md`, plus `hosts/<host>/AGENTS.append.md` where a host adds its own facts | Rules every session reads: workflow, delegation, code quality, writing style, Git safety, and host facts. |
| Playbooks | `.rig/playbooks/` | Step-by-step procedures the rig uses: workflow, review and reviewing, parallel work, testing, writing, design, docs, UI, debugging, and observation review. |
| Agents | `shared/agents/` | Role definitions: `implementer`, `spec-reviewer`, `taste-reviewer`, `docs-reviewer`, `test-reviewer`, `uiux-reviewer`, and `fallback-runner`. |
| Skills | `shared/skills/` | Instructions an agent loads when a task matches, including `rig-pickup`, `rig-handoff`, `rig-update`, `skill-observer`, and `agent-state`. |
| Prompts | `shared/prompts/` | Explicit slash commands, such as `/duo` on pi, Claude Code, and omp. |
| Harness notes | `HARNESS.md` | Pending harness work and settled decisions, rendered beside the contract. |
| Work tracking | `backlog/` | Backlog tasks that hold the plan, acceptance criteria, notes, and final summary for a change. |
| Observation store | `observations/`, `tools/observe.py`, `.rig/playbooks/observations.md` | One file per correction, repeated workflow, or failed rule. `observe.py brief` reports the open queue and when a review is due. |

```text
rig source (one clone)
  shared/ + hosts/      contract, agents, skills, prompts, settings
  .rig/playbooks/       procedures
  backlog/              task plans and outcomes
  observations/         lessons and review queue
          |
          | tools/state.py render (sync or pull)
          v
host homes  ~/.pi/agent  ~/.claude  ~/.vibe  ~/.omp/agent
          |
          v
agent session reads the rendered contract and agents, then opens playbooks and tools from the clone through `{{AGENT_STATE}}`
```

The contract is the entry point for every session. The contract and agent definitions point at `.rig/playbooks/` for the procedures a role needs. Agents read the contract and the playbooks their role names. Skills open when a task matches their trigger, and prompts are explicit slash commands.

Backlog owns the work item. The `rig-pickup` and `rig-handoff` skills carry session state between agents by replacing one Backlog task per operator named `Session pickup — <name>`. The observation store holds lessons that outlive one session; `brief` reports a review due at 10 open entries or when the oldest entry is 14 days old, and `.rig/playbooks/observations.md` gives the review procedure.

Playbooks stay in the clone. Rendered contracts and agents reach them through `{{AGENT_STATE}}`, which resolves to the clone root on every host. Only the host-facing files are written into the host homes.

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

`agent-state` is the Git repository and small manager that keep the rig portable. One clone per machine holds the source, and the host homes hold rendered output. Keep the clone beside the tool homes, never inside one.

### Quick start

```bash
git clone https://github.com/DragonL57/agent-state.git ~/agent-state
export AGENT_STATE_DIR=~/agent-state    # add to your shell profile
python3 -I ~/agent-state/tools/state.py sync
```

The clone the script lives in is the default when `AGENT_STATE_DIR` is unset. The observation snippets read `$AGENT_STATE_DIR`; each snippet says what to do when it is unset.

`config.json` lists which hosts this machine renders:

```json
{ "hosts": ["pi", "claude", "vibe", "omp"] }
```

`sync`, `pull`, and `check` touch only the listed hosts. A machine that runs one host can write a shorter list, for example `{ "hosts": ["pi"] }`. `AGENT_STATE_HOSTS` overrides the file for one command, for example `AGENT_STATE_HOSTS=claude,vibe`. With neither set, all four homes render. `hosts` prints the list the manager uses, the clone path, each home, and origin.

### Hosts and rendered homes

| Host | Home folder | How to call the manager |
| --- | --- | --- |
| pi | `~/.pi/agent` | `/agent-state <verb>` |
| Claude Code | `~/.claude` | `/pull`, `/status`, `/snapshot`, `/push`, `/sync` |
| Vibe | `~/.vibe` | `/agent-state`, then ask for a verb |
| omp | `~/.omp/agent` | `/skill:agent-state <verb>` |

The same verbs run on every host. They are implemented once, in `tools/state.py`.

| Verb | What it does |
| --- | --- |
| `pull` | Refuses a dirty tree, fast-forwards, and re-renders the configured homes. |
| `status` | Shows tree changes, commits behind or ahead of origin, and drifted host copies. |
| `snapshot [message]` | Stages files, refuses host-only files and literal secrets, and commits locally. |
| `push` | Uploads existing commits. It never commits. |
| `sync` | Re-renders the configured homes from the clone. It never touches Git. |
| `check` | Prints nothing when in sync, or one line per finding. Used by the hook. |
| `hosts` | Prints the configured hosts, the state path, each home, and origin. |

No verb both records and publishes. Run `pull` before work on a machine that may be behind; it fast-forwards the clone and re-renders the configured homes. `snapshot` records locally and `push` publishes, so a change can be reviewed before it leaves the machine. `snapshot` refuses host-only files and literal secrets. It also requires a Backlog task code when a change touches a non-prose file outside `backlog/`, in a repository that has `backlog/` and at least one commit. The commit message starts with the code of the Backlog task the change serves.

Never edit a rendered file (`~/.claude/CLAUDE.md`, `~/.claude/agents/*`, `~/.pi/agent/AGENTS.md`, `~/.vibe/AGENTS.md`, `~/.vibe/agents/*.toml`, `~/.omp/agent/AGENTS.md`, `~/.omp/agent/agents/*.md`, and the other files `sync` writes). The next render overwrites it. The settings exceptions are keys the tracked subset does not name, plus entries already present in the additive `packages` and `extensions` lists: `sync` merges each tracked `settings.json` subset into its home file, leaves other keys in place, and keeps the home's existing `packages` and `extensions` entries beside the tracked ones. Edit `shared/`, `hosts/`, or `HARNESS.md` in the clone, then run `sync` after those changes. `.rig/playbooks/` and `tools/` stay in the clone.

The `agent-state` skill documents the manager on each host. The `rig-update` skill wraps `status`, `pull`, and `sync` for updates. Every host gets the contract, agents, and skills in its own format; pi, Claude Code, and omp also get the shared prompts. The translation details live in `shared/skills/agent-state/SKILL.md` and `docs/design.md`.

## Host setup

The clone renders every configured host. These steps expose the agent-state verbs inside each tool.

### Claude Code

```text
/plugin install agent-state --marketplace DragonL57/agent-state
```

The plugin adds `/pull`, `/status`, `/snapshot`, `/push`, and `/sync`. The commands have no prefix because a command named `status` would collide with Claude Code's own built-in command. The plugin also adds a hook that fetches origin and runs `state.py check`, then reports drift or a host behind origin at most once every 300 seconds per session.

### Vibe

Vibe has no plugin to install. The clone is the install. Run:

```bash
AGENT_STATE_HOSTS=vibe python3 -I ~/agent-state/tools/state.py sync
```

Then start Vibe. `/reload` picks up the contract and the skills. A new or changed agent TOML needs a Vibe restart.

`sync` writes `~/.vibe/AGENTS.md` and `~/.vibe/HARNESS.md`, links every shared skill except the pi-only ones into `~/.vibe/skills/`, and renders each shared agent as a TOML subagent in `~/.vibe/agents/`. Vibe's own `config.toml`, `hooks.toml`, `.env`, sessions, and caches stay host-only and are never tracked. Use the verbs through the `agent-state` skill: type `/agent-state`, then ask for `pull`, `status`, `snapshot`, `push`, `sync`, `check`, or `hosts`. Vibe has no custom slash commands, so `shared/prompts/` is not rendered there.

### pi

```bash
pi install git:github.com/DragonL57/agent-state
```

Restart pi, then connect the clone from the quick start:

```text
/agent-state configure
```

`configure` connects `origin` if the clone has none, then renders the configured homes. A clone made with `git clone` already has `origin`, so `configure` reports that origin is already set and stops; run the quick start's `sync` to render. If the clone does not exist, `configure` errors with the `git clone` line instead of creating state inside the pi home. Pass a URL to use a fork: `/agent-state configure https://github.com/you/agent-state.git`.

#### Moving off the old `pi-state` layout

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

### omp

omp has no plugin for this tree. The clone is the install, as on Vibe. Put `omp` in the host list and render:

```bash
AGENT_STATE_HOSTS=omp python3 -I ~/agent-state/tools/state.py sync
```

Then start omp. `/skill:agent-state` loads the manager skill. Agent files are re-read before each delegation. A new or edited prompt template needs a new session.

`sync` writes `~/.omp/agent/AGENTS.md` and `HARNESS.md`, renders each shared agent to `~/.omp/agent/agents/<name>.md` with omp's tool names and `thinking-level:`, copies `shared/prompts/` to `~/.omp/agent/prompts/` (the file name becomes the slash command), and links every shared skill except the pi-only ones into `~/.omp/agent/skills/`.

`~/.omp/agent/config.yml` stays host-only. It is YAML, it holds providers, models, and approvals, and no renderer writes it.

## Repository layout

```text
shared/              the rig source rendered to every host
  AGENTS.md          the full contract; every host gets all of it, only paths differ
  agents/            agent definitions, translated per host
  prompts/           slash commands (/duo exists on pi, Claude Code, and omp)
  skills/            SKILL.md trees
  statusline/        the Claude Code status line, rendered to ~/.claude/statusline.sh
hosts/pi/            pi-only: AGENTS.append.md, the portable settings.json subset
                     (merged into the home's file; packages and extensions additive)
hosts/claude/        Claude-only: the portable settings.json subset
                     (the tracked statusLine key, merged into the home's file)
hosts/vibe/          Vibe-only: AGENTS.append.md
hosts/omp/           omp-only: AGENTS.append.md
.rig/playbooks/      the playbooks the contract reads
backlog/             Backlog tasks and their plans, notes, and summaries
agents/              legacy installer-era agent copies (live source: shared/agents/)
skills/              legacy installer-era skill copies (live source: shared/skills/)
observations/        one file per correction or repeated workflow; local/ is untracked
plugin/              the Claude Code plugin (commands, hooks)
extensions/pi-state/ the pi extension: an /agent-state command over the manager
extensions/promptimize/ the omp extension: the /promptimize popup and its prompt core
tools/state.py       the manager every host calls
tools/observe.py     the observation store: new, list, check, brief, resolve
tests/               tests for the manager, observation store, translation, statusline, and extensions
docs/                design, rendering, subagents, and security notes
```

`extensions/promptimize/` is loaded by omp from the clone through the host-only `~/.omp/agent/config.yml`. Nothing is copied into `~/.omp/agent/extensions/`. The pi extension stays in `extensions/pi-state/` and is installed by hand.

`docs/subagents.md` compares how Claude Code runs work at once and maps it onto this setup.

`{{AGENT_STATE}}` is the only path a shared file may use. Every renderer resolves it to the clone, where playbooks, prompts, and `tools/state.py` live. A shared file that hard-codes a home path is a bug.

## Secrets

Host-local credentials stay out of the tree. `auth.json`, `.env.keys`, sessions, and caches are refused at snapshot time. A tracked JSON file must use references (`$VAR`, `!command`) for provider keys, never literals; the manager refuses a literal. Keep `.env` host-only. Track a template such as `.env.example` instead, with no real values in it.

## Who this repository is for

The rig is written for one person's machines and states operating rules, Git hygiene, and environment facts that describe a private setup. `agent-state` is public because the owner chose to keep it public. Read `shared/AGENTS.md` before relying on anything here. It is not a general-purpose template.

## Development

Node 24 LTS is the development runtime (`.node-version`). Python 3.11 or newer runs the observation store (`tomllib`). Use the official Node binary or a version manager. The Ubuntu `nodejs` package is compiled without TypeScript support, so the `.ts` imports in the tests fail with `ERR_UNKNOWN_FILE_EXTENSION`.

```bash
npm test                    # node --test: manager, observation store, translation, extension
npm run typecheck
npm run check:observations  # the observation store
npm run check               # all three
```

The suite renders into temporary homes only. With `AGENT_STATE_TEST=1` set, the manager refuses to run unless every configured host's home variable is given (`AGENT_PI_HOME`, `AGENT_CLAUDE_HOME`, `AGENT_VIBE_HOME`, `AGENT_OMP_HOME`). The guard only covers the calls that set it, so every test that spawns the manager hands over all four homes, and the suite clears an inherited `AGENT_STATE_HOSTS` before it starts.

## History

A fork of [moejay/pi-state-sync](https://github.com/moejay/pi-state-sync) (MIT), renamed and extended to serve pi, Claude Code, Vibe, and omp from one tree.

## License

MIT
