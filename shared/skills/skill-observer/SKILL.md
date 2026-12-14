---
name: skill-observer
description: Log a correction, a repeated workflow, or a failed rule as one evidence-backed observation in the agent-state repository. Use when the user corrects how you work, the same workflow runs a second time, a rule fails and the fix is outside this task, or the user asks to log an observation.
---

# Skill observer

A correction is a free lesson. One file keeps it past the session.

## When to log

Log when one of these happens and the fix is not this task's deliverable:

- The user corrects how you work: a rule you should have followed, or one that was not written down.
- The same workflow runs a second time: a candidate skill, or a rule for an existing one.
- A rule fails and the cause is outside this change: a stale skill, a missing check, a prompt that misleads.

Fix what you can fix now. The contract's metaprompting ladder comes first: the check, the skill rule, the line. That fix is its own record, and no observation is needed.

Log the residual: the part that would otherwise be remembered and lost, or that changes a shared file outside this task's scope.

Test before writing: **would the rule help the next session on a different task?** Mostly no means it belongs in this task's context, not the library.

Do not log a one-off preference, a tool bug unrelated to how we work, or a rule a skill already states.

## One finding per file

The store is `observations/`, one Markdown file per finding. The file name is the id. The full format is in `observations/README.md`.

Check the open queue before writing:

```bash
python3 -I "$AGENT_STATE_DIR/tools/observe.py" list --open --target skill:instruction-craft
```

Read the bodies that match. The same rule with a second example is one observation: add an `## Instance` subsection under Evidence and widen the title if the rule is broader. A different rule gets a new file.

Both commands assume `AGENT_STATE_DIR` is exported. With it unset, call `<clone>/tools/observe.py`, using the clone path the contract names.

## Create it

```bash
python3 -I "$AGENT_STATE_DIR/tools/observe.py" new \
  --target skill:instruction-craft \
  --kind correction \
  --title "Reviewer line omitted on docs-only changes" \
  --task TASK-20 <<'EOF'
## What happened

...

## The generalizable rule

...

## Proposed change

...

## Evidence

User: "<exact words>", 2026-12-14, TASK-20.
EOF
```

`--target` repeats; the first is primary. `observations/README.md` lists the target forms and the field table. The tool refuses a target that does not resolve.

Add `--session` when the host exposes an id, and `--commit` for what the session produced.

## Write the evidence

- Quote the correction exactly; a paraphrase loses the rule.
- Name the task, session, or commit.
- Quote one command and what it returned when the failure is mechanical.
- Say why the finding generalizes beyond this task.

A claim a reader cannot check is an opinion, and opinions do not become rules.

## Privacy

Every tracked file is public. Write the rule, not the client or the repository. A raw quote or a project-specific detail goes to `--local`, which writes `observations/local/` and is untracked.

## After

Print the created path. Leave `status = "open"`.

Do not edit the target skill in the same turn just to close the entry. The fix belongs with the other observations against that target. If the fix is this task's deliverable, make it and skip the file.

The review procedure is `$AGENT_STATE_DIR/.rig/playbooks/observations.md`; when it is unset, use the clone path the contract names. `observe.py brief` says when the review is due.
