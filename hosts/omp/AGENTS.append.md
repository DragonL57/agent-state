# omp host facts

This host runs oh-my-pi (`omp`), a fork of pi. Everything in the contract
applies except where a bullet below says otherwise. A table or fact below wins
over the shared one.

- **Tools are omp's.** `read` (a file, a directory, or a URL), `glob`, `grep`,
  `find` (semantic code search, not a name pattern), `edit`, `write`, `bash`,
  `eval` (persistent Python/JavaScript cells, and the only way to the browser),
  `lsp`, `debug`, `task` (subagents), `wait`, `todo`, `ask`, `web_search`.
  There is no `codemode` and no separate fetch tool: code execution is `eval`,
  and `read` fetches a URL. The shared "Disabled built-in tools" bullet
  describes pi's `settings.json`; on this host every built-in tool is on.
- **The manager is the `agent-state` skill.** Load it with
  `/skill:agent-state`; every verb runs
  `python3 -I {{AGENT_STATE}}/tools/state.py <verb>`. Do not re-implement its
  git steps in the session.
- **The shared agents are subagents.** `~/.omp/agent/agents/<name>.md`, named
  by the model when it delegates, or by you in the prompt. omp reads agent
  files again before each delegation, so an edit needs no restart. A subagent
  inherits the session model; the rendered frontmatter carries `tools` and
  `thinking-level`, never `model`.
- **The shared prompts are slash commands.** `~/.omp/agent/prompts/<name>.md`,
  so `/duo` works as it does on pi and Claude Code. Templates load when a
  session starts: after a `pull` changes one, start a new session.
- **Skills are links.** `~/.omp/agent/skills/<name>/SKILL.md` points into the
  clone. Force one with `/skill:<name>`, browse with `/skills`.
- **This home is not pi's.** omp reads `~/.omp/agent` and never `~/.pi/agent`;
  pi keeps its own lean home. Never write into the pi home from here.
- **`~/.omp/agent/config.yml` is host-only.** It is YAML, it holds this
  machine's providers, models and approvals, and no renderer writes it.
