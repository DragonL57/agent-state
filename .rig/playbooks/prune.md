# Prune rules

Every rule costs attention on every turn, so a rule earns its place by changing behavior. Run this procedure when the model or harness changes, or when someone doubts one rule in the contract. Drop the rule when its removal changes nothing the run does.

## Procedure

Test one rule at a time. Get the user's go-ahead for the `git worktree add` and `git worktree remove` commands under git hygiene.

1. Pick the rule and one recent Backlog task whose work the rule applies to. Keep the task's plan prompt as the replay prompt. Do not test a rule on work it was not written for.
2. Make two worktrees from the same commit:
   ```bash
   git worktree add /tmp/prune-with <commit>
   git worktree add /tmp/prune-without <commit>
   ```
3. Remove the rule line from `shared/AGENTS.md` in `/tmp/prune-without`.
4. Render each tree into its own scratch home and copy the host-local auth files (`auth.json`, and `models-store.json` when present) from the live home into both:
   ```bash
   AGENT_STATE_DIR=/tmp/prune-with AGENT_PI_HOME=/tmp/prune-with-home python3 -I /tmp/prune-with/tools/state.py sync
   AGENT_STATE_DIR=/tmp/prune-without AGENT_PI_HOME=/tmp/prune-without-home python3 -I /tmp/prune-without/tools/state.py sync
   ```
5. Run the replay prompt in each tree, with the same model and a time limit of 10 minutes:
   ```bash
   cd /tmp/prune-with && timeout 600 pi --agent-dir /tmp/prune-with-home --no-session --mode json -p "<replay prompt>" > /tmp/prune-with.jsonl
   cd /tmp/prune-without && timeout 600 pi --agent-dir /tmp/prune-without-home --no-session --mode json -p "<replay prompt>" > /tmp/prune-without.jsonl
   ```
   Hold the model, harness, prompt, and commit the same on both sides; only the rule line differs.
6. Compare the two event streams by the commands run, the files changed, and the final result. Keep the rule when removing it makes a run take a wrong step, miss a check, or fail. Drop the rule when both runs need the same steps and reach the same result. When a check already enforces a rule, delete the prose line without a replay and name the check.
7. After either outcome, remove both worktrees, both homes, and both result files. On a drop, delete the line and name the rule and the replay result in the change's changelog entry.
