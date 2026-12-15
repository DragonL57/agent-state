# Design

## One tree, four hosts

Pi, Claude Code, Vibe and omp read the same ideas in different files. Pi wants `~/.pi/agent/AGENTS.md`, lowercase tool names and `thinking`; Claude Code wants `~/.claude/CLAUDE.md`, capitalised tool names, `name:` in agent frontmatter, and commands under `commands/`; Vibe wants `~/.vibe/AGENTS.md`, TOML agent profiles with `agent_type = "subagent"`, and skills under `~/.vibe/skills/`; omp wants `~/.omp/agent/AGENTS.md`, its own tool names (`find` is semantic search, so the pi `find` becomes `glob`), `thinking-level:`, agents in `agents/`, and prompt templates in `prompts/`.

agent-state does not keep a copy per host. It keeps one source (`shared/`) and renders each host's home from it, with the translation rules in `extensions/pi-state/translate.ts` (tested) mirrored in `tools/state.py` (the implementation every host calls). Vibe's and omp's rules live in `tools/state.py` alone: `translate.ts` covers pi and Claude, and `tests/state.test.mjs` covers Vibe and omp.

## The clone is not a home

The repository is larger than any host home: it carries the tooling, tests, two source halves, and the rig kit. It therefore lives beside the homes, not inside one:

1. `AGENT_STATE_DIR`, when set (every host, first);
2. `PI_STATE_DIR`, then `PI_CODING_AGENT_DIR`, for the pi extension;
3. `~/agent-state`, the shared fallback: the pi extension's last resort and the Claude plugin's commands and hook.

Rendering writes *into* the host homes and never reads them back. A rendered file is derived: hand edits to `~/.claude/CLAUDE.md` or the pi `AGENTS.md` are lost on the next `sync`, and `check` reports exactly that drift so the hook can name it. Rendered text may name the clone, because the clone is the one place every machine has the content, and it is the same path on a machine that runs any one of them.

## Which hosts a machine renders

A machine may run any of the four hosts. `sync` and `pull` render the hosts named in `config.json`'s `hosts` key, or in `AGENT_STATE_HOSTS` (comma-separated), which wins over the file. With neither, they render all four. A host outside that list is skipped, and `check` stays silent about it, so a Claude-only machine never grows a `~/.pi/agent` or a `~/.vibe`, and the reverse.

## `{{AGENT_STATE}}`

One token, one resolution. Shared files may not name a host path: `{{AGENT_STATE}}` becomes the clone root on every host, so `{{AGENT_STATE}}/.rig/playbooks/workflow.md` is a file the clone holds. The clone is the right target because it is where playbooks, prompts, skills and `tools/state.py` live, and it is the same path on every machine. A host home holds only rendered output, and only the files this machine's `hosts` config asks for. Both renderers resolve the token the same way: `tools/state.py`'s `rewrite_paths` (the renderer's, and the one `host_settings_sync` applies to each tracked settings subset) and `extensions/pi-state/translate.ts`'s `claudePaths`. The Claude renderer passes shared agent bodies through that substitution, so an agent's "read the playbook" line points at a file that exists on every host.

## The tracked settings subset

A host's own `settings.json` holds credentials and runtime state, so it stays out of Git and `snapshot` refuses it at the root of a render. The tracked `hosts/<host>/settings.json` is the portable subset, and each host merges it into its home's file: Pi and Claude both merge the keys the subset names. Vibe has no tracked subset: its `config.toml` holds the owner's models, MCP servers and permissions, and the renderer never writes it.

Claude merges only the keys the tracked subset names. `hosts/claude/settings.json` carries the `statusLine` key and nothing else, so a render puts that key into `~/.claude/settings.json` and leaves every other key where the owner put it. The render owns that key whole: a hand-set `statusLine` in the home is replaced on the next `sync`, and `check` names the difference before that.

Pi merges the keys the subset names too. `packages` and `extensions` are additive: the home's existing entries stay, and tracked entries the home lacks are appended. Everything else in the subset replaces its key in the home file. Keys the subset omits stay host-local, including the provider and model selection Pi writes (`defaultProvider`, `defaultModel`, `defaultThinkingLevel`) and Pi's changelog state, so `sync` does not reset the owner's choices or a `pi install` addition.

Pi and Claude both refuse a home file that is not a JSON object. Replacing it would lose the owner's configuration.

The status line lives in the clone and renders to the home. `shared/statusline/claude.sh` copies to `~/.claude/statusline.sh` with the exec bit set. The render sets the home's command to `{clone}/shared/statusline/claude.sh`, so the source is what runs, and a clone that moved shows up as drift.

## Command boundaries

- `status` is read-only.
- `snapshot` validates, stages, and commits locally. It refuses root host-only names and literal secrets in any tracked JSON file.
- `pull` requires a clean tree and accepts fast-forward updates only, then renders.
- `push` uploads existing commits without creating or changing one.
- `sync` renders the configured hosts without touching Git.
- `check` prints findings and exits 1, but exits 0 outside a checkout so a session hook can never block. It reports the configured hosts only, including a Pi or Claude `settings.json` that lost or changed a key the subset names, a missing or non-executable `statusline.sh`, and a Vibe contract or agent TOML that differs from its render.

No command performs both commit and push. No lifecycle hook writes to Git or fetches into the user's checkout.

## Why the plugin is separate from the extension

Claude Code loads plugins (`.claude-plugin/plugin.json` with commands and hooks); pi loads TypeScript extensions (`pi.extensions` in `package.json`). Both are thin: they resolve their verb and call `tools/state.py`. Vibe has neither surface: its `agent-state` skill is the command, and it calls the same manager. Keeping the work in the manager is what makes "the same command on every host" true rather than aspirational.

## Why agent and playbook bodies stay together

Each rig agent's body is shared verbatim and only its wrapper differs. agent-state translates the bodies for its four hosts in `translate.ts` and `state.py`. The bodies here no longer repeat the project-scoped "read `.rig/playbooks/...`" preamble, because the contract they read is rendered globally into each home.

## Why sessions are excluded

Pi and Claude session transcripts routinely embed source snippets, shell output, model responses, tool metadata, and images. Configuration sync and transcript archival have different privacy and retention requirements, so this repository handles configuration only.
