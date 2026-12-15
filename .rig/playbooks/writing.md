# Writing

Use this playbook to write or edit documentation, specifications, decisions, README files, playbooks, or multi-line commit messages. The prose rules in `AGENTS.md` always apply.

The goal is a document a real person reads once and understands. Name the reader first. Then write for that person's level, not for "everyone".

## Five steps before you write

1. **Name the reader.** State who opens this document and what they already know. Write for that person.
2. **Put the bottom line first.** The first line says what the document is for or what action to take. Then give the detail.
3. **Use plain language.** Short sentences, one idea each, active voice. Pick the common word over jargon. Define a technical term in a few words the first time it appears. Delete filler ("it's important to note", "in order to", "delve", "leverage", "utilize", "robust", "seamless", "streamline", "unlock", "elevate", "holistic", "comprehensive", "synergy"). Skip false triads, stacked hedges, "not just X, it's Y", and decorative em dashes.
4. **Shape it for thinking load.** Chunk a multi-part document with headings. Order it as bottom line, what is already done, what to do next, key facts, and open decisions. Add one concrete example when the topic is abstract. Cut words, never content.
5. **Remove the AI habits and verify.** Remove stock transitions, throat clearing, and empty intensifiers ("truly", "genuinely", "incredibly", "really"). Keep every fact, number, name, path, command, and code snippet exact. Check clarity, structure, tone, and completeness by reading it as the named reader would.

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

- Make the first line say what the document is for, or the first action to take.
- Start with the content and end when it is done: the first sentence carries information, and the last one is the final step or fact.
- Number multi-step work. Each step is one action, and the list has the fewest steps that still work.
- Give quantities and times in concrete units ("about 15 minutes", "three files").
- Write a problem as its cause and its fix.
- Put a side topic in its own section or document and link it.
- Use headings that let a reader scan back to a point.

## Write the sentences

- Use the real name of the symbol, file, flag, or command, in code font, and one name per thing everywhere.
- Name the actor, in active voice.
- Say the mechanism or the number. "A column rename fails the build" says something; "types that follow your schema" names a feeling. Cut a sentence that could appear unchanged in another project.
- Use the plain word, one idea per sentence, and the condition before the instruction.
- Introduce a list with a full sentence, and keep its items parallel.
- Make every count, path, and command true at the commit that lands it.
- Write a commit message or pull request as a briefing read in under a minute: why the change exists and what changes for the user. Link logs instead of pasting them.

## Check before you finish

1. Would the named reader get the point from the first sentence alone?
2. Reread and rewrite:
   - em dashes, as a period or a comma;
   - colons in the middle of a sentence, as two sentences (a colon stays before a list or an example);
   - AI vocabulary (additionally, crucial, delve, enhance, foster, intricate, leverage, pivotal, robust, seamless, showcase, underscore, utilize), as the plain word;
   - "serves as" or "boasts", as "is" or "has";
   - "not just X, but Y", ideas forced into groups of three, and filler ("in order to", "it is important to note"), as the direct statement;
   - stacked hedges, as one hedge that carries real uncertainty;
   - abstract metaphors (substrate, north star, surface for an interface), as the concrete word;
   - bold on every other phrase, decorative emoji, and chatbot phrases, by deleting them;
   - uniform paragraph lengths, balanced sentences, stock transitions, and empty intensifiers ("truly", "genuinely", "incredibly", "really").
3. Is there one idea per sentence, in active voice?
4. Are all facts, numbers, paths, links, and code intact?
5. Read only the first and the last line. A reader should know what the document is for and what to do next.

## Sources

- US federal plain language guides: https://digital.gov/guides/plain-language
- Klein et al. 2025, readability formulas and LLMs as predictors: https://arxiv.org/abs/2502.11150v4
- Chakrabarty & Laban 2024, AI writing idiosyncrasies: https://arxiv.org/abs/2409.14509
- SLYE (speak like you eat): https://github.com/wtfzambo/speak-like-you-eat
