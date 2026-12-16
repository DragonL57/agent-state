---
name: skill-observer
description: Logs a correction, a repeated workflow, or a failed rule as one evidence-backed observation in the agent-state repository. Use when the user corrects how you work, the same workflow runs a second time, a rule fails and the fix is outside this task, or the user asks to log an observation.
---

# Skill observer

## When to log

Log when one of these happens and the fix is not this task's deliverable:

- The user corrects how you work: a rule you should have followed, or one that was not written down.
- The same workflow runs a second time: a candidate skill, or a rule for an existing one.
- A rule fails and the cause is outside this change: a stale skill, a missing check, a prompt that misleads.

Fix what you can fix now. The contract's metaprompting ladder comes first, and that fix is its own record, so no observation is needed.

Log the residual: the part that would otherwise be remembered and lost, or that changes a shared file outside this task's scope.

Before writing, test whether the rule would help the next session on a different task. If mainly no, keep it in this task's context, not the library.

Do not log a one-off preference, a tool bug unrelated to how we work, or a rule a skill already states.

## One finding per file

The store is `observations/`: one Markdown file per finding, named by its id. The full format is in `observations/README.md`.

Before writing, check the open queue:

```bash
python3 -I "$AGENT_STATE_DIR/tools/observe.py" list --open --target skill:instruction-craft
```

Read the bodies that match. The same rule with a second example stays one observation: widen its title when the rule is broader. A different rule gets a new file.

Commands and paths assume `AGENT_STATE_DIR` is exported. With it unset, use the clone path the contract names in its place.

## Create it

```bash
python3 -I "$AGENT_STATE_DIR/tools/observe.py" new \
  --target skill:instruction-craft \
  --kind correction \
  --title "Reviewer line omitted on docs-only changes" \
  --task TASK-20 <<'EOF'
## What happened

A docs-only change report ended without the reviewer line.

## The generalizable rule

End every change report with the reviewer line, even for a docs-only change.

## Proposed change

Add the docs-only case to the report rule in shared/AGENTS.md.

## Evidence

User: "the report is missing the reviewer line", 2026-12-14, TASK-20.
EOF
```

`--target` repeats; the first is primary. `observations/README.md` lists the target forms and the field table. The tool refuses a target that does not resolve.

Add `--session` when the host exposes an id, and `--commit` for what the session produced.

## Write the evidence

- Quote the correction exactly; a paraphrase loses the rule.
- Name the task, session, or commit.
- Quote one command and what it returned when the failure is mechanical.
- Say why the finding generalizes beyond this task.

## Privacy

Every tracked file is public. Put a raw quote or a project-specific detail in `--local` (`observations/local/`, untracked); the `observations/README.md` Privacy section has the rest.

## After

Print the created path. Leave `status = "open"`.

Do not edit the target skill in the same turn just to close the observation; the fix belongs with the other observations against that target. When the fix is this task's deliverable, make it and skip the observation.

The review procedure is `$AGENT_STATE_DIR/.rig/playbooks/observations.md`; `observe.py brief` says when the review is due.
