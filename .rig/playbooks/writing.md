# Writing

Use this playbook for documentation, specifications, decisions, README files, playbooks, or multi-line commit messages. The prose rules, five steps, and self-check in `AGENTS.md` always apply; this playbook adds the document procedure.

## Pick the document's mode

One document has one mode; move other content to its own document and link it.

| Document | Mode | Write |
|---|---|---|
| Specification | reference | Current promises only: behavior, options, limits, errors. Mirror the structure of the thing described. |
| Runbook | how-to | Steps toward one goal for a competent reader, named by the task. Forks as "If you want X, do Y". |
| Decision | explanation | Context, the choice, the alternatives, the consequences. Opinion belongs here. |
| Playbook, agent definition | how-to for an agent | Imperative steps with their trigger. Every sentence is an instruction. |
| README | orientation | What it is, how to start, links to the authoritative documents. |

## Shape it for a reader in a hurry

- Number multi-step procedures; the list has the fewest steps that still work.
- Give quantities and times in concrete units ("about 15 minutes", "three files").
- Write a problem as its cause and its fix.
- Put a side topic in its own section or document and link it.
- Use headings that let a reader scan back to a point.

## Write the sentences

- Use the real name of the symbol, file, flag, or command, in code font, and one name per thing everywhere.
- Say the mechanism or the number. "A column rename fails the build" says something; "types that follow your schema" names a feeling. Cut a sentence that could appear unchanged in another project.
- Put the condition before the instruction.
- Introduce a list with a full sentence, and keep its items parallel.
- Make every count, path, and command true at the commit that lands it.
- Write a commit message or pull request as a briefing read in under a minute: why the change exists and what changes for the user. Link logs instead of pasting them.

## Rewrite before you finish

- Split a mid-sentence colon into two sentences; keep a colon before a list or an example.
- Replace "serves as" or "boasts" with "is" or "has".
- Replace an abstract metaphor (substrate, north star, surface for an interface) with the concrete word.
