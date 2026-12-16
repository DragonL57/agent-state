# Pi host facts

This host runs the pi harness. Everything in the contract applies as written.

- **Disabled built-in tools:** the contract's Environment facts rule applies;
  pi's settings file is `~/.pi/agent/settings.json`.
- **The manager is the command.** Every `/agent-state` verb (`status`,
  `snapshot`, `pull`, `push`, `sync`, `check`, `hosts`) shells out to
  `{{AGENT_STATE}}/tools/state.py`.
