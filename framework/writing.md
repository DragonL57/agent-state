# Writing instructions

Write rules a reader can act on and check. Keep each rule in one home.

## Write checkable constraints

- State a constraint the reader can verify.
- Use imperative mood.
- Give one action per rule.
- Replace "Write clean code" with "Do not refactor files unrelated to the task."
- Replace "Be careful with the database" with "Before a production write, run a dry run."
- When a rule needs an exact command, path, value, or evidence, name it.
- When order matters, number the steps.
- When order does not matter, use bullets.
- Remove placeholders that leave required values to guess.

## Place the condition and moment

- Put the condition before the action.
- Name the moment when the rule fires.
- Attach the rule to the step that needs it.
- When a trailing condition would be easy to skim past, move it to the start of the sentence.

## Disclose progressively

- Keep the entry document short.
- When a topic needs detail, link to a focused reference.
- Split references by task domain.
- When a reference grows long, add a contents list at the top.
- Name each link for its content.
- Do not copy instructions already supplied by the runtime.
- When theory or repository overview does not change an action, cut it.

## Describe and route skills

- Write the description in third person.
- State what the skill does and when to open it.
- Use triggers in the user's words and the topic's technical terms.
- Promise only what the body delivers.
- Give each trigger one owning skill.
- When an existing skill owns a trigger, extend that skill.
- When no skill owns a trigger, create a focused skill.
- Keep the body focused.
- Move detail into linked references.
- When a skill opens on the wrong task, revise its description.
- When the right skill stays closed, revise its trigger wording.
- Check routing with a real task in a fresh session.

## Choose one document mode

Give one document one mode. Move side topics into linked documents.

| Mode | Document | Include |
| --- | --- | --- |
| Reference | Specification | Current promises, options, limits, and errors. |
| How-to | Runbook | Numbered steps toward one goal. |
| Explanation | Decision | Context, choice, alternatives, and consequences. |
| Agent how-to | Playbook or agent definition | Imperative steps with their triggers. |
| Orientation | README | Purpose, first steps, and links to authoritative documents. |

## Keep sessions lean

Use [Context](context.md) for sweeps, batched reads, external state, and handoffs. Apply these cuts to instruction text:

- Cap output at the source with a limited read or focused check.
- Do not paste back content that is already in context.
- Point to the task notes for the plan instead of embedding it in every instruction.
- When a compaction instruction is needed, link to [Early compaction](compaction.md).

## Use plain human writing

- Name the reader.
- Put the bottom line first.
- Use short sentences in active voice.
- Give one idea per sentence.
- At first use, define each technical term.
- Use sentence case for headings.
- Cut hype, filler, stock transitions, decorative em dashes, and emoji.
- Keep facts, numbers, paths, and commands exact.
- Say each fact once.
- For content that is not a list, use prose.
- Beside each claim, mark judgment calls and unverified evidence.

## Maintain one rule home

Use [the framework map](README.md) for topic ownership and ownership boundaries.

- Before adding a rule, search the framework map's topic homes for existing wording.
- When a rule already has a home, edit that home.
- When a rule applies to every request, edit root AGENTS.md.
- When an existing focused guide owns the topic, edit that guide.
- When a rule needs a new trigger, create a focused document.
- Link a new document from the entry point that routes to it.
- When moving a rule, delete the old copy in the same edit.
- Link to the owning document instead of copying its rule.
- When a check already enforces a rule, leave it out of Markdown.
- After editing, read each affected document.
- When read-back finds a duplicate, merge the copies.
