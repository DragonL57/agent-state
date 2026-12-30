# 2026-12-30: backlog-guard checks working-tree status, not staged status

Target: `extensions/agent-rig/backlog.ts` → `evaluateBacklogCommit`, `validateTaskFile`.

During TASK-100, `git add -A` staged `status: Completed` in the task file, then the file was edited to `status: Done` in the working tree before committing. `backlog-guard` passed because it read the working tree, while the commit recorded `status: Completed`, which its own validator rejects (`To Do`, `In Progress`, `Done`). A follow-up commit corrected the recorded status.

Next decision: whether `evaluateBacklogCommit` should validate staged file contents (`git show :<path>`) when a task file is staged, so the gate and the commit cannot disagree.
