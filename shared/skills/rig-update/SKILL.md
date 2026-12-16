---
name: rig-update
description: Checks whether agent-state is current with origin and refreshes the configured hosts when it is behind. Use when the user asks to update, upgrade, or check agent-state.
---

# Update agent-state

1. Run `agent-state status`. It prints the tree's changes, the upstream counts, and any host copy that drifted.
2. When the checkout is behind origin, run `agent-state pull`. When the tree is dirty, commit with `agent-state snapshot` on the user's go-ahead or let the user discard the changes; do not `git stash` them silently.
3. When `status` reports a drifted host copy and the tree is clean, run `agent-state sync` to re-render it. When the drift follows a deliberate hand edit, the edit belongs in the shared tree, not the rendered file; move it there on the user's request.
4. Inspect the diff of what arrived yourself. Verify that each rendered agent directory holds all seven agents, the pi agents carry the specialist model pins with none on `fallback-runner`, no agent pins `max_turns`, and the repository's checks (`npm run check`) pass.
5. Do not mix an update with feature work. Launch `implementer` or any reviewer only on the user's explicit request. When a change affects product behavior, security, or team workflow, bring it to the user for approval.
6. Report what was added, updated, preserved, or left unresolved. Push only on the user's explicit go-ahead, as the contract's Git hygiene requires.

Host commands for each verb are in the `agent-state` skill.
