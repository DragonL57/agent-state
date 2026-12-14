# Observations review

Drain the open observation queue. Run it when `observe.py brief` reports `review due: yes`, or when the user asks.

The commands use `$AGENT_STATE_DIR`; when it is unset, use the clone path the contract names.

## Read

1. Run `python3 -I "$AGENT_STATE_DIR/tools/observe.py" brief` and `python3 -I "$AGENT_STATE_DIR/tools/observe.py" list --open`.
2. Read every open body. Cluster by target. A second example of the same rule is an `## Instance` under Evidence, not another entry.
3. For each cluster choose the cheapest fix, in this order: a check that fails on the mistake; a rule line in an existing skill; an agent, prompt, or contract line; a new skill. A new skill or a contract change becomes a Backlog task.
4. A parked entry whose condition is met: run `python3 -I "$AGENT_STATE_DIR/tools/observe.py" resolve <file> --status open`, then treat it in this review.

## Work in a worktree

The host skill symlinks point at this checkout, so an edit in `shared/skills/` is live before review.

```bash
branch="observe/$(date +%Y%m%d-%H%M%S)"
git -C "$AGENT_STATE_DIR" worktree add "$AGENT_STATE_DIR/../agent-state-observe" -b "$branch"
```

Edit there. Run `spec-reviewer` and `taste-reviewer`; add `test-reviewer` when a check or test changes, and `docs-reviewer` when a documented rule changes. The review rules are in `$AGENT_STATE_DIR/.rig/playbooks/review.md`.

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
