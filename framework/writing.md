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

Follow [blader/humanizer](https://github.com/blader/humanizer) (MIT, `SKILL.md` v5.0.2) for the full list of watched AI-writing patterns. The colon reveal below comes from [issue #399](https://github.com/blader/humanizer/issues/399), which is not yet in v5.0.2.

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

### Watch the staging patterns

- Cut a staged run-up before the point: "Here's what you need to know", "the part worth sharing", "The part nobody tells you about?". Name the thing a vague "the part" points to. Keep a real comparison, a literal part of a whole, and a warning the reader needs.
- Cut a noun phrase and colon that set up a dramatic reveal. "The detail that makes it work: a separate agent grades it. The best part: it learns." becomes "A separate agent does the grading, which is what makes it work. It also learns as it goes." Keep ordinary labels such as "Deadline: Friday."
- Cut "not X but Y" when the denial invents a position nobody took. Keep a real correction where both halves tell the reader something.
- Cut a one-line verdict that repeats the paragraph, such as "That's the real win".
- Cut forced triads and dashes used as a universal connector. Preserve a writer's established rhythm when the context or a writing sample calls for it.
- Merge repeated sentence openings unless the repetition carries a deliberate rhythm.
- Do not re-explain what the reader already knows in a reply.
- Write about the subject, not about the document.

### Protect the writer's meaning

- Copy direct quotations exactly, including punctuation and quote marks. No style rule applies inside a quotation.
- Keep claims, attributions, citations, names, dates, numbers, comparisons, limits, exceptions, and the writer's conclusion and its strength. Do not turn a cause into a correlation or a plan into a promise.
- Match register to the piece. A release note can stop at the time saved; a personal note can keep the reaction behind it. Leave writing that already works alone.
- Do not add facts the draft does not contain. Require a source for every claim; do not invent details to make prose sound concrete.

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
