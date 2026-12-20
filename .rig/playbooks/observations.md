# Observations review

When `observe.py brief` reports `review due: yes`, or the user asks, drain the open observation queue.

The commands use `$AGENT_STATE_DIR`; when it is unset, use the clone path the contract names.

## Read

1. Run `python3 -I "$AGENT_STATE_DIR/tools/observe.py" brief` and `python3 -I "$AGENT_STATE_DIR/tools/observe.py" list --open`.
2. Read every open body.
3. Cluster by target. Put a second example of the same rule as an `## Instance` under Evidence, not as another entry.
4. For each cluster choose the cheapest fix, in this order: a check that fails on the mistake; a rule line in an existing skill; a line in an existing playbook, agent, prompt, or contract; a new skill. A new skill or a contract change becomes a Backlog task.
5. When a parked entry's condition is met, run `python3 -I "$AGENT_STATE_DIR/tools/observe.py" resolve <file> --status open`, then treat it in this review.

## Work in a worktree

```bash
branch="observe/$(date +%Y%m%d-%H%M%S)"
git -C "$AGENT_STATE_DIR" worktree add "$AGENT_STATE_DIR/../agent-state-observe" -b "$branch"
```

Edit in that worktree. Follow `{{AGENT_STATE}}/.rig/playbooks/review.md`; choose the reviewers as its step 1 says.

## Land

1. Show the owner the diff and one line per observation: what changes, or why it is declined.
2. Commit the review change on the branch.
3. On approval, merge the branch to main and run `python3 -I "$AGENT_STATE_DIR/tools/state.py" sync`.
4. Resolve each entry:
   - **done**: `python3 -I "$AGENT_STATE_DIR/tools/observe.py" resolve <file> --status done --note "<what landed>" --commit <sha> --archive`
   - **declined**: `python3 -I "$AGENT_STATE_DIR/tools/observe.py" resolve <file> --status declined --note "<why>" --archive`
   - **superseded**: `python3 -I "$AGENT_STATE_DIR/tools/observe.py" resolve <file> --status superseded --note "replaced by <file>" --archive`
   - **parked**: `python3 -I "$AGENT_STATE_DIR/tools/observe.py" resolve <file> --status parked --until "<a condition answerable yes or no>"`
5. Run `python3 -I "$AGENT_STATE_DIR/tools/observe.py" check`.
6. Commit the archive and resolution moves on main.
7. Remove the worktree and delete the branch.
