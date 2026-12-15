# agent-state

One Git repository holds the rules, agent prompts, slash commands, and skills I use with my AI coding tools. It works with [pi](https://pi.dev), [Claude Code](https://claude.com/claude-code), [Mistral Vibe](https://docs.mistral.ai/vibe/code/overview), and [oh-my-pi](https://omp.sh) (`omp`).

I edit the source files here once. Then `tools/state.py` renders them into each tool's own folder under `~/.pi/agent`, `~/.claude`, `~/.vibe`, and `~/.omp/agent`. Every tool reads the same contract, agents, and skills. pi, Claude Code, and omp also get the shared slash commands; Vibe does not.

The key rule is simple: the clone is the source. The tool folders are generated output.

## How it works

Each machine keeps one clone of this repository. Keep the clone beside the tool homes, never inside one.

```text
~/agent-state/          the source clone
  shared/               files I edit
  tools/state.py        renderer and manager
        |
        | sync or pull
        v
~/.pi/agent, ~/.claude, ~/.vibe, ~/.omp/agent    generated homes
```

The work cycle has five steps:

1. Edit a shared file or a playbook in the clone.
2. Run `sync` to render the configured tool homes.
3. Run the repo checks and review the change.
4. Run `snapshot` to commit it locally.
5. Run `push` to send commits to the remote. On another machine, run `pull` to fetch them and render its homes.

`check` reports drift between the clone and the rendered homes. `status` shows local changes, commits ahead or behind the remote, and drift. No command commits and pushes at the same time, so a change gets reviewed before it leaves the machine.

Changes follow the same path as production code: a Backlog task, a reviewed change, `npm run check`, and a tagged release.

## The stack

The repository has five main parts.

| Part | Where | What it does |
| --- | --- | --- |
| Contract | `shared/AGENTS.md` | The rules every agent reads: workflow, code style, writing style, and Git safety. |
| Agent prompts | `shared/agents/` | Roles such as `implementer`, `spec-reviewer`, and `taste-reviewer`, translated for each host. |
| Skills | `shared/skills/` | Instructions an agent loads when a task needs them, for example `apple-design` or `browser-sessions`. |
| Playbooks | `.rig/playbooks/` | Step-by-step guides for planning, reviewing, testing, writing, UI work, and observations. |
| Manager | `tools/state.py` | One script for rendering and for `pull`, `status`, `snapshot`, `push`, `sync`, `check`, and `hosts`. |

Supporting parts:

- `shared/prompts/`: slash commands such as `/duo`. They work on pi, Claude Code, and omp, and not on Vibe.
- `hosts/<host>/`: host-only additions, such as append files and portable settings.
- `plugin/`: the Claude Code plugin. It adds the `/pull`, `/status`, `/snapshot`, `/push`, and `/sync` commands and the behind-check hook.
- `extensions/pi-state/`: the pi extension that exposes `/agent-state`.
- `extensions/promptimize/`: the omp extension that adds the `/promptimize` popup.
- `tools/observe.py` and `observations/`: a small store for corrections and repeated workflows.
- `agents/`: the rig's agent prompt copies for tools that use the repository directly.
- `tests/`: tests for the manager, observation store, translation, status line, and extensions.

### Hosts and rendered homes

| Host | Home folder | How to call the manager |
| --- | --- | --- |
| pi | `~/.pi/agent` | `/agent-state <verb>` |
| Claude Code | `~/.claude` | `/pull`, `/status`, `/snapshot`, `/push`, `/sync` |
| Vibe | `~/.vibe` | `/agent-state`, then ask for a verb |
| omp | `~/.omp/agent` | `/skill:agent-state <verb>` |

`config.json` lists which hosts this machine renders:

```json
{ "hosts": ["pi", "claude", "vibe", "omp"] }
```

`sync`, `pull`, and `check` touch only the listed hosts. A machine that runs one host can write a shorter list, for example `{ "hosts": ["pi"] }`. `AGENT_STATE_HOSTS` overrides the file for one command, for example `AGENT_STATE_HOSTS=claude,vibe`. With neither set, all four homes render. `hosts` prints the list the manager is using.

## Quick start

One clone per machine serves every host on it. Clone it beside the homes, never inside one:

```bash
git clone https://github.com/DragonL57/agent-state.git ~/agent-state
export AGENT_STATE_DIR=~/agent-state    # add to your shell profile
python3 -I ~/agent-state/tools/state.py sync
```

The clone the script lives in is the default when `AGENT_STATE_DIR` is unset. The observation snippets read `$AGENT_STATE_DIR`; each snippet says what to do when it is unset.

## Install (Claude Code)

```text
/plugin install agent-state --marketplace DragonL57/agent-state
```

The plugin adds `/pull`, `/status`, `/snapshot`, `/push`, and `/sync`. The commands have no prefix because a command named `status` would collide with Claude Code's own built-in command. The plugin also adds a hook that fetches origin and runs `state.py check`, then reports drift or a host behind origin at most once every 300 seconds per session.

## Install (Vibe)

Vibe has no plugin to install. The clone is the install. Run the quick start's `sync` with `vibe` in the host list:

```bash
AGENT_STATE_HOSTS=vibe python3 -I ~/agent-state/tools/state.py sync
```

Then start Vibe. `/reload` picks up the contract and the skills. A new or changed agent TOML needs a Vibe restart.

`sync` writes `~/.vibe/AGENTS.md` and `~/.vibe/HARNESS.md`, links every shared skill except the pi-only ones into `~/.vibe/skills/`, and renders each shared agent as a TOML subagent in `~/.vibe/agents/`. Vibe's own `config.toml`, `hooks.toml`, `.env`, sessions, and caches stay host-only and are never tracked.

The verbs live in the `agent-state` skill. Type `/agent-state` in Vibe, then ask for `pull`, `status`, `snapshot`, `push`, `sync`, `check`, or `hosts`. The skill runs `~/agent-state/tools/state.py` and does not re-implement the Git steps.

Vibe has no custom slash commands, so `shared/prompts/` is not rendered there. Ask for the same work in words.

## Install (pi)

```bash
pi install git:github.com/DragonL57/agent-state
```

Restart pi, then connect the clone from the quick start:

```text
/agent-state configure
```

`configure` connects `origin` if the clone has none, then renders the configured homes. A clone made with `git clone` already has `origin`, so `configure` reports that origin is already set and stops. In that case, run the quick start's `sync` to render. If the clone does not exist, `configure` errors with the `git clone` line instead of creating state inside the pi home. Pass a URL to use a fork: `/agent-state configure https://github.com/you/agent-state.git`.

### Migrating off the old `pi-state` layout

Earlier versions kept the checkout inside the pi home, so `~/.pi/agent` was the repository itself. That no longer works. The clone renders the pi home, and the manager refuses a clone nested inside a home it writes because rendering would overwrite the clone's own sources.

Move the checkout out in one step:

```bash
git clone https://github.com/DragonL57/agent-state.git ~/agent-state
export AGENT_STATE_DIR=~/agent-state
python3 -I ~/agent-state/tools/state.py sync
```

The old layout tracked about 200 files that the current tree derives instead. Do not delete `~/.pi/agent` to clean this up. It also holds host-only state that never belonged in the repository, such as `auth.json`, sessions, and package caches, and it may hold uncommitted edits. Remove only the rendered leftovers, and only after `~/agent-state` renders:

```bash
# Old rendered playbooks; the kit's sources are now .rig/playbooks/.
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

## Install (omp)

omp has no plugin for this tree. The clone is the install, as on Vibe. Put `omp` in the host list and render:

```bash
AGENT_STATE_HOSTS=omp python3 -I ~/agent-state/tools/state.py sync
```

Then start omp. `/skill:agent-state` loads the manager skill. Agent files are re-read before each delegation. A new or edited prompt template needs a new session.

`sync` writes `~/.omp/agent/AGENTS.md` and `HARNESS.md`, renders each shared agent to `~/.omp/agent/agents/<name>.md` with omp's tool names and `thinking-level:`, copies `shared/prompts/` to `~/.omp/agent/prompts/` (the file name becomes the slash command), and links every shared skill except the pi-only ones into `~/.omp/agent/skills/`.

`~/.omp/agent/config.yml` stays host-only. It is YAML, it holds providers, models, and approvals, and no renderer writes it.

## The verbs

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

No verb both records and publishes. The Claude Code plugin hook does fetch origin and run `check` to report drift or a host behind origin.

## Daily workflow

Run the verbs from a host, or call the manager directly in a shell:

```text
# pi
/agent-state pull
/agent-state snapshot "TASK-3 chore: tighten review playbook"
/agent-state push

# Claude Code
/pull
/snapshot "TASK-3 chore: tighten review playbook"
/push

# Vibe
/agent-state
# then ask for: pull, snapshot "TASK-3 chore: tighten review playbook", push

# omp
/skill:agent-state pull
/skill:agent-state snapshot "TASK-3 chore: tighten review playbook"
/skill:agent-state push
```

The commit message starts with the code of the Backlog task the change serves.

`snapshot` refuses a change whose message's first word is not a task id when the change touches a file that is not prose (`.md`, `.mdx`, `.txt`, `.rst`). A repository without a `backlog/` directory, or before its first commit, has no such rule.

`pull` is the first command to run on any machine. It fast-forwards the clone and re-renders the configured homes, so it is also how a host picks up a change made elsewhere. Without a plugin command, call the manager directly:

```bash
python3 -I ~/agent-state/tools/state.py pull     # fetch, fast-forward, re-render
python3 -I ~/agent-state/tools/state.py status   # changes, drift, and upstream state
```

`pull` refuses a dirty tree rather than merging over it. `snapshot` records locally and `push` publishes, so a change is reviewed before it leaves the machine.

Never edit a rendered file, including `~/.claude/CLAUDE.md`, the pi `AGENTS.md`, `~/.vibe/AGENTS.md`, and `~/.vibe/agents/*.toml`. The next render overwrites it. Edit the shared tree and run `sync`.

## Repository layout

```text
shared/              the source of truth for every host
  AGENTS.md          the full contract; every host gets all of it, only paths differ
  agents/            pi-frontmatter agent definitions, translated per host
  prompts/           slash commands (/duo exists on pi, Claude Code, and omp)
  skills/            SKILL.md trees
  statusline/        the Claude Code status line, rendered to ~/.claude/statusline.sh
hosts/pi/            pi-only: AGENTS.append.md, the portable settings.json subset
hosts/claude/        Claude-only: the portable settings.json subset
                     (the tracked statusLine key, merged into the home's file)
hosts/vibe/          Vibe-only: AGENTS.append.md
hosts/omp/           omp-only: AGENTS.append.md
.rig/playbooks/      the playbooks the contract reads
agents/              the rig agents
skills/              the kit's skill copies (shared/skills/ feeds the hosts)
plugin/              the Claude Code plugin (commands, hooks)
extensions/pi-state/ the pi extension: an /agent-state command over the manager
extensions/promptimize/ the omp extension: the /promptimize popup and its prompt core
observations/        one file per correction or repeated workflow; local/ is untracked
tools/state.py       the manager every host calls
tools/observe.py     the observation store: new, list, check, brief, resolve
```

`extensions/promptimize/` is loaded by omp from the clone through the host-only `~/.omp/agent/config.yml`. Nothing is copied into `~/.omp/agent/extensions/`. The pi extension stays in `extensions/pi-state/` and is installed by hand.

`docs/subagents.md` compares how Claude Code runs work at once and maps it onto this setup.

`{{AGENT_STATE}}` is the only path a shared file may use. Every renderer resolves it to the clone, where playbooks, prompts, and `tools/state.py` live. A shared file that hard-codes a home path is a bug.

## Translation rules

Each host gets the same content in its own format.

| pi | Claude Code | Vibe | omp |
| --- | --- | --- | --- |
| `tools: read, bash, write` | `tools: Read, Bash, Write, Edit` (`codemode` dropped) | `enabled_tools = ["read_file", "bash", "write_file", "edit", "skill"]` (`find`/`ls` dropped: the shell covers them; `skill` is always added) | `tools: read, bash, write` (`find`/`ls` become `glob`, `codemode` becomes `eval`, `websearch` becomes `web_search`) |
| `thinking:`, `exclude_extensions:` | dropped | dropped | `thinking:` becomes `thinking-level:`; `exclude_extensions:` dropped |
| `model:` on a shared agent | kept for pi, dropped for Claude: Claude agents inherit the session model and effort | dropped: Vibe subagents inherit the session model and effort | dropped: omp subagents inherit the session model and effort |
| `description:`, folded | `name:` added, description folded to one line | `description` kept, folded to one line | `name:` added, description folded to one line |
| agent file | `agents/<name>.md` | `agents/<name>.toml`, `agent_type = "subagent"`, body as `instructions` | `agents/<name>.md`, same frontmatter shape |
| `prompts/*.md` | `commands/*.md` (description and `argument-hint` carry) | not rendered: Vibe has no custom slash commands | `prompts/*.md` (description carries; `argument-hint` is Claude's key) |
| skill directories | symlinked into `~/.claude/skills/`; every rendered skill is shared, so every host receives the same rendered set | symlinked into `~/.vibe/skills/` | symlinked into `~/.omp/agent/skills/` |
| `shared/statusline/claude.sh` | copied to `~/.claude/statusline.sh`, executable | not rendered | not rendered: omp owns its own status line |
| `hosts/claude/settings.json` | its keys merged into `~/.claude/settings.json`; every other key stays | not rendered: Vibe's `config.toml` stays host-only | not rendered: omp's `config.yml` stays host-only |

## Secrets

Host-local credentials stay out of the tree. `auth.json`, `.env.keys`, sessions, and caches are refused at snapshot time. A tracked JSON file must use references (`$VAR`, `!command`) for provider keys, never literals; the manager refuses a literal. Keep `.env` host-only. Track a template such as `.env.example` instead, with no real values in it.

## Who this repository is for

It is public because the owner chose to keep it public. Read `shared/AGENTS.md` before relying on anything here. It is written for one person's machines and states operating rules, Git hygiene, and environment facts that describe a private setup. It is not a general-purpose template.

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
