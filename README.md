# agent-state

This is my personal production coding setup. It is one Git repository that defines how the AI coding agents I use for real work behave: [pi](https://pi.dev), [Claude Code](https://claude.com/claude-code), [Mistral Vibe](https://docs.mistral.ai/vibe/code/overview), and [oh-my-pi](https://omp.sh) (`omp`). The contract, agents, prompts, skills, and review flow live here once, versioned and tested, and each machine renders them into the hosts it runs.

I keep one clone per machine. `tools/state.py` renders the clone into each host's own format under `~/.pi/agent`, `~/.claude`, `~/.vibe`, and `~/.omp/agent`: the contract (`AGENTS.md` or `CLAUDE.md`), `HARNESS.md`, agents, prompts, skills, and the few settings each host owns. Change a rule once, run `sync`, and every host on that machine reads it. `check` reports drift, and `pull` and `push` move changes between machines through git.

Changes follow the same path as production code: a Backlog task, a reviewed change, `npm run check`, a tagged release. A host home is output: `check` reports drift in rendered files, and `sync` replaces them. [Quick start](#quick-start) clones the repository and renders the homes; the rest of this page covers each host.

## Quick start

One clone per machine serves every host on it. Clone it beside the homes, never inside one:

```bash
git clone https://github.com/DragonL57/agent-state.git ~/agent-state
```

The clone is the state; the homes (`~/.pi/agent`, `~/.claude`, `~/.vibe`, `~/.omp/agent`) are rendered *from* it. Point the hosts at the clone with `AGENT_STATE_DIR`, then render:

```bash
export AGENT_STATE_DIR=~/agent-state    # add to your shell profile
python3 -I ~/agent-state/tools/state.py sync
```

`sync` writes the configured homes from the clone. Everything below is the per-host install; there is no separate project installer.

> The clone the script lives in is the default when `AGENT_STATE_DIR` is unset, so the export is optional for `state.py`. The observation skill snippets call `$AGENT_STATE_DIR`; each says what to do when it is unset.

### Which hosts a machine renders

`sync`, `pull` and `check` touch only the hosts this machine is configured for. The tracked `config.json` names them:

```json
{ "hosts": ["pi", "claude", "vibe", "omp"] }
```

A machine that runs one host writes its own list, for example `{ "hosts": ["pi"] }`.

`AGENT_STATE_HOSTS` (comma-separated, for example `AGENT_STATE_HOSTS=claude,vibe`) overrides the file, so set it in the machine's shell profile when a pull rewrites `config.json` with the wrong list. With neither set, all four homes render. `hosts` prints the list the manager is using.

## Install (Claude Code)

```text
/plugin install agent-state --marketplace DragonL57/agent-state
```

The plugin adds `/pull`, `/status`, `/snapshot`, `/push` and `/sync` (unprefixed, because a command named `status` would collide with Claude Code's own built-in), and a hook that tells a session, once, when this host is behind origin.

## Install (Vibe)

Vibe has no plugin to install: the clone is the install. Run the quick start's `sync` with `vibe` in the host list:

```bash
AGENT_STATE_HOSTS=vibe python3 -I ~/agent-state/tools/state.py sync
```

Then start Vibe. `/reload` picks up the contract and the skills. A new or changed agent TOML needs a Vibe restart.

`sync` writes `~/.vibe/AGENTS.md` and `~/.vibe/HARNESS.md`, links every shared skill except the pi-only ones into `~/.vibe/skills/`, and renders each shared agent as a TOML subagent in `~/.vibe/agents/`. Vibe's own `config.toml`, `hooks.toml`, `.env`, sessions and caches stay host-only and are never tracked.

The verbs are the `agent-state` skill: type `/agent-state` in Vibe, then ask for `pull`, `status`, `snapshot`, `push`, `sync`, `check` or `hosts`. The skill runs `~/agent-state/tools/state.py`; it does not re-implement the git steps.

Vibe has no custom slash commands, so `shared/prompts/` is not rendered there. Ask for the same work in words.

## Install (pi)

```bash
pi install git:github.com/DragonL57/agent-state
```

Restart pi, then connect the clone from the quick start:

```text
/agent-state configure
```

`configure` connects `origin` if the clone has none, then renders the configured homes. A clone made with `git clone` already has `origin`, so it reports "already configured" and stops; in that case the quick start's `sync` is the step that renders. If the clone does not exist it errors with the `git clone` line rather than creating state inside the pi home. Pass a URL to use a fork: `/agent-state configure https://github.com/you/agent-state.git`.

### Migrating off the old `pi-state` layout

Earlier versions kept the checkout *inside* the pi home, so `~/.pi/agent` was the repository itself. That no longer works: the clone renders the pi home, and the manager refuses a clone nested inside a home it writes, because rendering would overwrite the clone's own sources.

Move it out in one step:

```bash
git clone https://github.com/DragonL57/agent-state.git ~/agent-state
export AGENT_STATE_DIR=~/agent-state
python3 -I ~/agent-state/tools/state.py sync
```

The old layout tracked about 200 files that the current tree derives instead. Do **not** delete `~/.pi/agent` to clean this up: it also holds host-only state that never belonged in the repository — `auth.json`, sessions, package caches — and it may hold uncommitted edits. Only the rendered leftovers are safe to remove, and only after `~/agent-state` renders:

```bash
# Old rendered playbooks; the kit's sources are now .rig/playbooks/.
rm -rf ~/.pi/agent/rig/playbooks

# The old checkout's own git metadata, once ~/agent-state is rendering.
# This does not touch auth.json, sessions/, npm/ or any untracked file.
rm -rf ~/.pi/agent/.git
```

Before removing `.git`, check for uncommitted work you care about:

```bash
git -C ~/.pi/agent status --short
```

Anything listed there is not in the repository; either move it into `~/agent-state` and `snapshot` it, or keep the file where it is. Remove `.git` only when that list is empty or accounted for.

## Install (omp)

omp has no plugin for this tree: the clone is the install, as on Vibe. Put `omp` in the host list and render:

```bash
AGENT_STATE_HOSTS=omp python3 -I ~/agent-state/tools/state.py sync
```

Then start omp. `/skill:agent-state` loads the manager skill. Agent files are re-read before each delegation; a new or edited prompt template needs a new session.

`sync` writes `~/.omp/agent/AGENTS.md` and `HARNESS.md`, renders each shared agent to `~/.omp/agent/agents/<name>.md` with omp's tool names and `thinking-level:`, copies `shared/prompts/` to `~/.omp/agent/prompts/` (the file name becomes the slash command), and links every shared skill except the pi-only ones into `~/.omp/agent/skills/`.

`~/.omp/agent/config.yml` stays host-only: it is YAML, it holds providers, models and approvals, and no renderer writes it.

## The verbs

The same verbs run on every host and are implemented once, in `tools/state.py`.

| Verb | What it does |
| --- | --- |
| `pull` | Refuses a dirty tree, fast-forwards, re-renders the configured homes |
| `status` | Tree changes, commits behind/ahead of origin, host copies that drifted |
| `snapshot [message]` | Stages, refuses host-only files and literal secrets, commits **locally** |
| `push` | Uploads existing commits; never commits |
| `sync` | Re-renders the configured homes from the clone; never touches Git |
| `check` | The hook payload: nothing when in sync, one line per finding otherwise |
| `hosts` | The configured hosts, where the state, each home, and origin live |

No verb both records and publishes, and nothing runs Git from a lifecycle hook.

## Repository layout

```text
shared/              the source of truth for every host
  AGENTS.md          the full contract; every host gets all of it, only paths differ
  agents/            pi-frontmatter agent definitions, translated per host
  prompts/           slash commands (/duo exists on pi and Claude Code)
  skills/            SKILL.md trees
  statusline/        the Claude Code status line, rendered to ~/.claude/statusline.sh
hosts/pi/            pi-only: AGENTS.append.md, the portable settings.json subset
hosts/claude/        Claude-only: output styles, the portable settings.json subset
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

`extensions/promptimize/` is loaded by omp from the clone through the host-only
`~/.omp/agent/config.yml`; nothing is copied into `~/.omp/agent/extensions/`.
The pi extension stays in `extensions/pi-state/` and is installed by hand.

`docs/subagents.md` compares the ways Claude Code runs work at once and maps them onto this setup.

`{{AGENT_STATE}}` is the only path a shared file may use. Every renderer resolves it to the clone, where playbooks, prompts and `tools/state.py` live; a shared file that hard-codes a home path is a bug.

## Translation rules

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

## Daily workflow

The verbs are automated, and identical on every host:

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

The message starts with the code of the Backlog task the change serves.

`snapshot` refuses a change whose message's first word is no task id, when the change touches a file that is not prose (`.md`, `.mdx`, `.txt`, `.rst`). A repo without a `backlog/` directory, and a repo before its first commit, have no such rule.

`pull` is the one to run first on any machine: it fast-forwards the clone and re-renders the configured homes, so it is also how a host picks up a change made on another. Without a plugin command, call the manager directly and get the same result:

```bash
python3 -I ~/agent-state/tools/state.py pull     # fetch + fast-forward + re-render
python3 -I ~/agent-state/tools/state.py status   # what changed, and what drifted
```

`pull` refuses a dirty tree rather than merging over it. `snapshot` records locally, `push` publishes; no single verb does both, so a change is reviewed before it leaves the machine.

Never edit a rendered file (`~/.claude/CLAUDE.md`, the pi `AGENTS.md`, `~/.vibe/AGENTS.md`, `~/.vibe/agents/*.toml`): the next render overwrites it. Edit the shared tree and `sync`.

## Secrets

Host-local credentials stay out of the tree: `auth.json`, `.env.keys`, sessions, and caches are refused at snapshot time. Provider keys in a tracked JSON file must be references (`$VAR`, `!command`), never literals; the manager refuses a literal. Encrypt a committed `.env` with [dotenvx](https://dotenvx.com/docs/quickstart/encryption) and keep `.env.keys` outside Git.

## Who this repository is for

It is public because the owner chose to keep it public. Read `shared/AGENTS.md` before relying on anything here: it is written for one person's machines, and it states operating rules, git hygiene, and environment facts that describe a private setup. It is not a general-purpose template.

## Development

Node 24 LTS is the development runtime (`.node-version`), and Python 3.11 or newer runs the observation store (`tomllib`). Use the official binary or a version manager: the Ubuntu `nodejs` package is compiled without TypeScript support, so the `.ts` imports in the tests fail with `ERR_UNKNOWN_FILE_EXTENSION`.

```bash
npm test                    # node --test: manager, observation store, translation, extension
npm run typecheck
npm run check:observations  # the observation store
npm run check               # all three
```

The suite renders into temporary homes only. With `AGENT_STATE_TEST=1` set, the manager refuses to run unless every configured host's home variable is given (`AGENT_PI_HOME`, `AGENT_CLAUDE_HOME`, `AGENT_VIBE_HOME`, `AGENT_OMP_HOME`). The guard only covers the calls that set it, so every test that spawns the manager hands over all four homes, and the suite clears an inherited `AGENT_STATE_HOSTS` before it starts.

## History

A fork of [moejay/pi-state-sync](https://github.com/moejay/pi-state-sync) (MIT), renamed and extended to serve pi, Claude Code, Vibe and omp from one tree.

## License

MIT
