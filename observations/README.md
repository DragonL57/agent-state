# Observations

One file per finding from a session: a correction, a workflow that repeated, or a rule that failed. Each file is evidence for a later change to a skill, agent, prompt, playbook, or the contract. The file name is the id; the body is the argument.

The store is for what a session learned but did not fix. A correction already fixed by a check or a rule edit needs no file; the commit is the record.

## Creating one

`tools/observe.py` writes the header, the file name, and the timestamp:

```bash
python3 -I "$AGENT_STATE_DIR/tools/observe.py" new \
  --target skill:<name> \
  --kind <correction|gap|blindspot> \
  --title "<one-line finding>" \
  --task <TASK-id> <<'EOF'
## What happened
...
EOF
```

`--body-file PATH` reads the body from a file; `-` reads stdin. `--local` writes under `observations/local/`, which is untracked. A target is `skill:<name>`, `agent:<name>`, `prompt:<name>`, `playbook:<name>`, `tool:<file>` (one file name under `tools/`), or `contract:<heading-slug>` (for example `contract:metaprompting-and-self-repair`). The tool refuses a target that does not resolve.

The commands assume `AGENT_STATE_DIR` is exported. With it unset, call `<clone>/tools/observe.py`, using the clone path the contract names.

## Frontmatter

TOML between `+++` lines, parsed with the Python standard library.

| Field | Required | Meaning |
|---|---|---|
| `title` | yes | One line, at most 200 characters. Names the finding. |
| `date` | yes | `YYYY-MM-DD`, matching the file name day. |
| `targets` | yes | Non-empty list. The first entry is primary. |
| `kind` | yes | `correction`, `gap`, or `blindspot`. |
| `status` | yes | `open`, `done`, `declined`, `superseded`, or `parked`. |
| `task` | no | Backlog task code the session worked on. |
| `session` | no | Session id, when the host exposes one. |
| `commit` | no | Commit the session produced. |
| `resolution` | when closed | What was done, or why declined. Names the file and section, the commit, or the task. |
| `resolved` | when closed | `YYYY-MM-DD` the entry closed. |
| `parked_until` | when parked | The condition that reopens the entry, answerable yes or no. |

The header is the only machine-read part. Unknown fields, a status/field mismatch, and an empty body fail `check`.

## Status

- `open`: waiting for a review or a session that acts on it.
- `done`: a change landed. `resolution` names where.
- `declined`: considered and rejected. `resolution` says why.
- `superseded`: a later observation replaced it. `resolution` names the replacement.
- `parked`: sound, blocked on an external condition. `parked_until` names it.

Closing writes the status, `resolution`, and `resolved`, and `--archive` moves the file under `archive/`. Parking writes `parked_until` and leaves the file in place; a parked entry reopens with `resolve <file> --status open`. The file name, the id, does not change.

## Review

Run the loop at workflow step 6 and at session startup in Resume. It handles one clear, safe fix without waiting for a threshold; a full review is due at 10 open entries or when the oldest is 14 days old. `.rig/playbooks/observations.md` owns capture, the automatic upgrade gate, and resolution.

## Body

The four headings are a writing convention; `check` reads the header and requires a non-empty body. The same rule with a second example adds an `## Instance` subsection under Evidence.

```markdown
## What happened
## The generalizable rule
## Proposed change
## Evidence
```

The evidence is concrete: the user's words, a command and its output, a task code, a commit, or a session id. A claim without a line a reader can check is an opinion.

## Privacy

Every tracked file is public. Write the rule, not the client. Keep names, repository paths, proprietary code, and raw quotes out of the tracked store; put them in `observations/local/`, which `.gitignore` keeps untracked. A local entry stays on its machine: `snapshot` and `push` refuse a tracked local entry in the index or HEAD; rewrite the commit to remove an unpushed one. A plain `git push` that skips both still publishes it.

## Validation

```bash
python3 -I "$AGENT_STATE_DIR/tools/observe.py" check
```

`check` reads `observations/`, `observations/local/`, `observations/local/archive/`, and `observations/archive/`. It also reads the git index and HEAD for tracked local entries; outside a work tree that scan is skipped. It prints one line per problem and exits 1. `brief` reports the queue and whether a review is due; `list --open` prints it; `list --target skill:instruction-craft` narrows it. `npm run check` runs this check after the tests and typecheck.

Close one entry:

```bash
python3 -I "$AGENT_STATE_DIR/tools/observe.py" resolve <file> \
  --status done --note "<what landed>" --commit <sha> --archive
```

Park one: `resolve <file> --status parked --until "<a condition answerable yes or no>"`. Declined and superseded take `--note`; add `--archive` to file them under `archive/`. A local entry archives under `observations/local/archive/`.

## Attribution

The observation loop is adapted from [one-skill-to-rule-them-all](https://github.com/rebelytics/one-skill-to-rule-them-all) by Eoghan Henn, CC BY 4.0. The storage and review design here is agent-state's own.
