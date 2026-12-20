---
id: TASK-44
title: >-
  Ban AI-slop patterns across UI, UX, product, architecture, copy, and code
  rules
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-20T08:59:05Z'
updated_date: '2026-12-20T10:27:58Z'
labels: []
dependencies: []
references:
  - https://github.com/topics/ai-slop
  - https://github.com/miqdadbadjuber/anti-slop
  - https://github.com/FeedHive/ai-slop-detector
  - https://github.com/seyedehsanhadi/sloptrim
  - https://github.com/felipebasurto/unslop-ui
  - https://github.com/scanaislop/aislop
  - https://github.com/claudiusararu/unslop-ui-skill
  - https://arxiv.org/abs/2605.02741
  - https://doi.org/10.1145/3759425.3763392
  - https://arxiv.org/abs/2512.18020
  - https://www.gitclear.com/ai_assistant_code_quality_2025_research
  - https://lessloc.org/patterns/
  - https://scanaislop.com/patterns/
  - https://github.com/imMamdouhaboammar/anti-slop-engineering
  - https://kireev.us/blog/designing-for-the-ai-bust
  - https://elma.sh/blog/ai-app-design-mistakes
  - https://kesai.dev/design/tells
  - https://layr.design/reference/layr-001-intentionality/interaction-slop
  - https://foundey.com/blog/ai-slop-in-ux-design
  - https://www.nngroup.com/articles/ai-prototyping/
  - https://antiwebslop.com/en/slop-patterns
priority: medium
type: docs
ordinal: 44000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Revise the rig to stop AI-slop defaults across UI and UX design, product design, architecture design, code design, interface copy, and prose. Research the GitHub ai-slop topic plus code, architecture, product, and UX sources; add new product.md and architecture.md playbooks and extend ui.md, design.md, shared/AGENTS.md, and the reviewer and implementer agents. Keep the recorded-choice severity model. shared/AGENTS.md is a sensitive path: the user reads its diff before landing. Commit and push wait for the user go-ahead.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 .rig/playbooks/ui.md covers every net-new UI/UX default from the supplied list and researched catalogues while keeping the recorded-choice exception model and the 13 section headings in order; shared/agents/uiux-reviewer.md adds first-run, destructive/long-running, permission, and generated-content flow checks.
- [x] #2 New copy additions do not restate the em dash, pivot, or filler bans already in shared/AGENTS.md, and the new prose buzzwords stay out of ui.md.
- [x] #3 shared/AGENTS.md bans the researched AI writing tells and code slop; .rig/playbooks/design.md, shared/agents/taste-reviewer.md, and shared/agents/implementer.md name the matching code patterns; T6 defers to the AGENTS.md comment rule without repeating it, T7 names hidden fallbacks under AGENTS and placeholder stubs under design.md, and T9 names architecture and remaining code red flags.
- [x] #4 .rig/playbooks/product.md and .rig/playbooks/architecture.md gate product scope, system shape, and LLM features; .rig/playbooks/workflow.md, shared/agents/spec-reviewer.md, shared/agents/taste-reviewer.md, and shared/agents/implementer.md route them; tests rig-ui-rules.test.mjs, rig-anti-slop.test.mjs, rig-product-rules.test.mjs, and rig-architecture-rules.test.mjs assert the rules.
- [x] #5 CHANGELOG.md has a ### TASK-44 entry under [Unreleased], README.md lists the new playbooks, npm run check passes, and after the user reads the shared/AGENTS.md diff, tools/state.py sync and env -u AGENT_STATE_DIR python3 -I tools/state.py check pass.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-44 plan: Ban AI-slop patterns across UI, UX, product, architecture, copy, and code rules

## Interpretation
The supplied UI list, the GitHub `ai-slop` catalogues, and the four-area research below are bias correctors, not absolute bans. Apply the recorded-choice model to every rule here: an unchosen default that breaks a rule is a `must-fix`; a deliberate recorded project choice that differs is a `user decision` with its options and costs. Keep the recorded-choice model and severity sentences in `.rig/playbooks/ui.md`, and state the same model in the two new playbooks. Each rule has one home: UI and UX in `ui.md`, module-level code red flags in `design.md`, universal writing and code rules in `shared/AGENTS.md`, product scope in `product.md`, and system shape plus LLM features in `architecture.md`. The three copy rules already owned by `shared/AGENTS.md` (em dash overuse, the "not just X, it's Y" pivot, and the filler bans) stay there and are not copied into `ui.md`.

## Sources
- Supplied anti-slop UI list in the conversation: colour, typography, hero, layout, components, icons, imagery, motion, copy, and the co-occurrence principle.
- GitHub topic `https://github.com/topics/ai-slop`, with patterns cross-checked in: `miqdadbadjuber/anti-slop` core and UI, copywriting, and code-comment skills; `FeedHive/ai-slop-detector` 120-pattern catalogue; `seyedehsanhadi/sloptrim` 71-pattern catalogue; `felipebasurto/unslop-ui`; `scanaislop/aislop` rules reference; and `claudiusararu/unslop-ui-skill` TELLS catalogue.
- Code and architecture research: "AI-Generated Smells" (Zhu, Tsantalis, Rigby; arXiv:2605.02741) for Modular Mirage, the Reasoning-Complexity Trade-off, and the Volume-Quality Inverse Law; "The Modular Imperative" (Kravchuk-Kirilyuk, Graciolli, Nada Amin; DOI 10.1145/3759425.3763392); "Specification and Detection of LLM Code Smells" (Agrawal et al., 2025; arXiv:2512.18020) for UMM, NMVP, NSM, NSO, and TNES; GitClear's 2025 AI code quality research on clone growth and falling refactor share; `https://lessloc.org/patterns/`; `https://scanaislop.com/patterns/`; `anti-slop-engineering` ARC-01 to ARC-10; and `tea-stack`'s restraint and scope discipline.
- Product research: `https://kireev.us/blog/designing-for-the-ai-bust` for subsumption and the wrapper test; `https://mvp.cafe/blog/chatgpt-wrapper-trap/`; and `https://elma.sh/blog/ai-app-design-mistakes` for onboarding and value-first flows.
- UX and UI research: `https://kesai.dev/design/tells`; `https://antiwebslop.com/en/slop-patterns`; `https://layr.design/reference/layr-001-intentionality/interaction-slop`; `https://foundey.com/blog/ai-slop-in-ux-design`; and NN/g's 2025 heuristic evaluation of AI prototyping tools.

## Coverage map
- Core principle and one rule: median default, one deliberate departure, and co-occurrence threshold become three gate bullets.
- Colour: indigo/purple gradient, emerald/cream fallback, neon on near-black with the dark developer exception, one dominant colour with no four muted colours at equal weight, and gradient headings/numbers already covered by the gradient-text ban.
- Typography: named default fonts, editorial-only oversized italic serif, clear type steps, no crushed display tracking, and no monospace body copy.
- Layout: named default hero, three-card and bento-grid reflexes, fixed landing waterfall, invented trust content extension, and existing spacing-rhythm rule.
- Components: single large radius, untouched library theme, hairline plus wide shadow, semantic-left-strip exception, glass only with a real layering problem, navigation naming, and interruption/undo.
- Icons and imagery: stock icon metaphors and no-icon option, emoji as feature/section icons, fake terminal and macOS dots with real-tool-output exception, generated-image giveaways, and real photography or commissioned art preference.
- Motion: fade-up on every block, bounce/elastic easing, coherent transitions.
- Copy: weightless headline example, named buzzword delta in `shared/AGENTS.md`, manufactured-contrast aphorism, and Title Case reflex. Em dash, pivot, existing filler words, and the existing UI hype bullet stay as they are; the new prose buzzwords live only in `shared/AGENTS.md`, not in `ui.md`.
- UX interaction: the existing `ui.md` state line ("Design and ship every state...") and "No resting state alone" already cover the state checklist. Add role visibility and permission-denied recovery, form validation that keeps input and moves focus, real progress and cancel for long-running work, undo for reversible actions, confirmation only for irreversible or high-impact actions, generated-content labelling and correction, and `uiux-reviewer.md` flow checks for first run, destructive/long-running actions, permissions, and generated content.
- Product: new `product.md` gates product scope before code and bans wrapper products, feature theater, feature bloat, AI on autopilot, onboarding as data collection, unmeasured success, and roleless sharing. Existing `AGENTS.md` "Add no fact that was not said" and `ui.md` invented-trust copy rules stay where they are and are not restated.
- Architecture: new `architecture.md` bans premature distribution, shared-database splits, cycles and layer inversion, reaching past an owner, dual service ownership, orphan state, unversioned contracts, UI-only permissions, and unrecorded architecture; its LLM section bans unbounded calls, no contract around the model, unversioned prompts, trusted model output, and no failure path. The existing `design.md` red flags own module-level pass-through, shallow modules, single-use abstractions, split ownership, hand-synced lists, and hidden side effects; architecture stays at system shape and does not repeat them.
- Code design: `design.md` adds stub or placeholder implementation, placeholder names, and duplicate declaration, and extends the existing speculative generality rule to name extension points. `shared/AGENTS.md` adds the dependency rule plus the planned type coercion, error-handling, dead-code, environment configuration, and comment rules. Pass-through, speculative generality, hidden fallbacks, and copy-paste siblings already have rules in `design.md` and `AGENTS.md`; taste reviewer T8 enforces the shared-helper search, and `testing.md` already owns test quality.
- One rule co-occurrence: gate plus delivery-gate default audit.

## Files and exact rule text

### `.rig/playbooks/ui.md`
Keep every existing heading and their order. Keep `A rule comes from` steps 1-3 and the `must-fix` versus `user decision` paragraph unchanged. Apply these edits:

`## The gates`, add after the convergence test:
- Default test: a choice a model would make from the prompt with no product direction is the median default; replace it or record the product reason that keeps it.
- One deliberate departure: name the choice on the screen that comes from this product's brand, content, or audience and not from the median default.
- Co-occurrence test: three or more defaults from these rules on one screen without a recorded project decision read as generated; remove them or record the decision.

`## Colour and surfaces`, add:
- One colour dominates with one accent at the key moment; no four muted colours at equal visual weight.
- No emerald or cream fallback palette when purple is avoided; no terracotta-and-cream editorial pairing without a recorded brand choice.
- No neon colour on near-black unless a recorded dark developer-tool identity calls for it; the coloured glow and neon border ban stays.
- No dark-only theme without a recorded brand reason; otherwise both appearances are part of the deliverable.
- No background grid, dot grid, graph paper, or blueprint lines without a recorded product reason.
- No frosted glass without a real layering problem; backdrop blur appears on at most two surfaces, never the nav, cards, modal, and sidebar at once.

Replace the gradient bullet with:
- No indigo, purple-to-blue, blue-to-cyan, violet-to-pink, or rainbow gradient on a background, card, button, or active nav item.

Keep the existing colour, depth, glow, glass-card, text-role, raw-hex, and highlight bullets unchanged.

`## Typography`:
- Replace the type-scale bullet with: A type scale with a role for each size and clear steps, never eight near-identical sizes.
- Replace the sentence-case bullet with: Sentence case for headings, buttons, and labels; no Title Case reflex.
- Delete the old `No uppercase with wide letter spacing on labels` bullet as redundant with the sentence-case rule. `shared/AGENTS.md` line 303 keeps sentence case for prose headers; this `ui.md` rule owns interface headings, buttons, and labels.
- Add: No Inter, Geist, Space Grotesk, or Instrument Serif without a recorded brand reason; the default roster is not a choice.
- Add: No oversized italic serif hero headline or lone italic serif accent word outside a recorded editorial brief.
- Add: No crushed letter spacing on display type; keep tracking inside the typeface's designed range.
- Add: No monospace body copy or large monospace headings as a technical costume; monospace is for code, data, and terminal output.
- Add: No forced line breaks or balanced wrapping on body copy; set the measure and let text wrap.
- Add: No single leading on every role; body has room to read, headings sit tighter.
- Add: No text shadow or glow on headings.

Keep the existing family, tabular-number, 16px/contrast/measure, muted, default-sans, heavy-weight, small-text tracking, and italic bullets unchanged.

`## Spacing and layout`:
- Replace the three-card bullet with: No three identical cards in a row, no symmetry as the only move.
- Add: No default hero: a centred eyebrow pill, oversized centred headline, gradient primary "Get Started" plus ghost secondary pair, and gradient orb behind it. A centred hero takes a different shape.
- Add: No template landing waterfall in fixed order: hero, logo wall, three feature cards, testimonial carousel, stats row, pricing, FAQ, footer CTA. Cut or reorder sections to fit the product's story.
- Add: No bento grid as the escape from three cards; use it only when the content genuinely has different sizes.
- Add: No three-tier pricing with a middle "Most popular" badge by reflex; show the real tiers and highlight a tier only when the product calls for it.
- Add: No three-step "How it works" with numbered round icons unless the process really has three steps; show the real process shape.
- Add: No default dashboard shell of sidebar, top bar, four stat cards, chart, and table before naming the screen's job; lead with the decision the user comes to make.
- Add: No alternating coloured section bands or full-width background stripes to separate every block; group with spacing and type.
- Add: No single page-width container on every section when a narrower measure or full bleed serves the content.
- Add: No generic four-column footer; link only the groups the product has.

Keep the spacing scale, density, primary action, arbitrary values, uneven rows, section gap, equal-weight action, and card-in-card foundation in place, with the card-in-card bullet moved into the next section.

`## Components, radius, elevation`, add:
- Override the component library's default theme tokens; untouched shadcn or library defaults are a tell.
- No hairline border paired with a wide diffuse shadow on the same card; commit to one edge treatment.
- No decorative left-edge colour strip on an ordinary card; a left-edge strip belongs to semantic alerts only.
- Every nav item and control performs its real action; no dead destination and no placebo control that only flashes a toast. Label an unfinished control "Coming soon" or remove it.
- Use one name for one destination across navigation, heading, URL, and empty state; no second path to the same screen without a distinct job.
- Match the interruption to the consequence: inline for a recoverable error, confirmation only for an irreversible or high-impact action, and undo in place for a reversible one.
- No decorative eyebrow pill, capsule badge, or status dot above a heading unless it marks a real state; drop a label the headline already says.

Replace the oversized-corner bullet with:
- No oversized default corner on every box, and no single large radius on every card, input, button, and image; radius varies by element.

Replace the card-in-card bullet carried over from `Spacing and layout` with:
- No card inside a card, and no stack of section border, group border, shadowed card, and tinted icon tile around one item; one container layer per group.

Keep the component-library, radius-system, button, primary, second-library, pill, modal, and variant bullets unchanged.

`## States`:
- Append to the loading bullet: Loading names what it is loading. Keep its existing skeleton and spinner sentence in place.
- Add: No "No data available" with a decorative illustration or bare spinner; first-run, no-results, and permission-denied states read differently, and a permission-denied state names who can grant access.
- Show only the actions the current role can use.
- Keep the typed value when validation fails and move focus to the first invalid field; no error before the user types or leaves a field.
- A long-running action shows real stage or progress and stays cancellable or navigable; no fake progress bar and no blocking spinner for a multi-step job.
- Label generated content, show the input or source it came from, and let the user edit or reject it.

Keep the other state bullets unchanged.

`## Copy`:
- Replace the button bullet with: A specific verb on each button: "Send invoice", "Create project"; no "Click here", "Learn more", or decorative arrow on every action.
- Replace the error bullet with: An error message names what failed and the fix; no "Oops", blame, or apology.
- Keep the existing hype bullet `No hype words: supercharge, seamless, unlock, magic, revolutionize, game-changing, AI-powered.` unchanged; the new buzzwords belong in `shared/AGENTS.md` so `ui.md` does not duplicate them.
- Replace the unverifiable-claim bullet with: No unverifiable claim (10,000+ teams, 10x faster) and no invented trust content: logo walls, testimonials, client names, avatars, ratings, stats, or activity feeds from people who do not exist. Leave the section out until real named evidence exists.
- Replace the filler bullet with: No filler that passes the any-product test unchanged (for example, "Build faster. Ship smarter.").
- Add: A page or section ends on its last concrete fact; no closing aphorism.
- Add: No decorative 01/02/03 numbering or subtitle that repeats the heading.
- Add: No botsplaining or leaked design notes; do not explain what the user can see or leave layout instructions in interface copy.
- Add: No repeated label, placeholder, and helper text saying the same thing; one label per field.
- Add: A chart title states the question the chart answers; label series directly instead of a legend where possible and cut reading instructions.
- Add: A success message names what changed without cheer.

Keep the headline, product nouns, change reference, placeholder-data, helper-text, and existing hype-word bullets unchanged. Do not add `em dash`, `not just X`, `streamline`, `robust`, or the new prose buzzwords to `ui.md`.

`## Icons and imagery`:
- Replace the sparkle bullet with: No stock icon metaphors: sparkle or glow for AI, zap for fast, shield for secure, or the same five Lucide icons across unrelated concepts; pick the icon that names the specific meaning or use none.
- Replace the emoji bullet with: No emoji as a feature icon, section icon, nav icon, label, status, or decoration.
- Add: No fake terminal window or macOS traffic-light dots as hero art unless a developer tool shows its real output.
- Add: No stock illustration with no connection to the product; prefer real photography or commissioned art when the image matters.
- Add: Generated imagery is not a default; reject warm yellow cast, waxy or poreless skin, garbled background text, and malformed hands.

Keep the one-icon-set, labelled-icon, real-screenshot, stock AI-motif (robot, brain, circuit, blob, orb, nebula), baked-content, and decorative-visual bullets unchanged.

`## Motion`:
- Replace the transition-timing bullet with: Transitions at 150-400ms with one ease-out curve and a small set of durations; controls do not each animate on their own schedule.
- Replace the bouncy-spring bullet with: No `transition-all`, hover scale jump on a card, bounce or elastic easing (including bouncy springs on simple UI), or elements flying in on load.
- Add: No same fade-up-on-scroll on every block; motion appears where it explains a change.
- Add: No count-up on every stat, infinite logo marquee, scroll-jacking, parallax stacks, cursor follower, auto-rotating carousel, or tilt on hover as decoration.

Keep the remaining motion bullets unchanged.

`## Accessibility`, add:
- Use native elements and landmarks before ARIA; no clickable div or span.
- Moving focus into a dialog, returning it to the trigger on close, and trapping focus inside an open modal are part of every dialog.
- Every informative image has alt text that states its point; decorative images have empty alt.
- No horizontal page scroll at 390px or 200% zoom; content reflows without clipping.

Keep the existing contrast, keyboard/focus, label, heading, live-region, tap-target, focus-ring, colour-status, and icon-label bullets unchanged.

`## Design-system discipline`:
- Replace the first bullet with: The project's decisions (brief, tokens, type scale, components, states, bans, and each recorded exception) live in one file the agent reads every session.

Keep the remaining discipline bullets unchanged.

`## Delivery gate`, add:
- Default audit: name the median defaults left on the screen and the recorded product decision behind each; name the one deliberate departure.
- Every control and nav destination in scope performs its real action or is labelled "Coming soon".
- A prototype or placeholder screen labels its placeholder data where the user can see it.

### `shared/agents/uiux-reviewer.md`
Under `Reuse and flow`, add:
- First run: what the user gets before setup, and how much they enter before the first useful result.
- Destructive and long-running actions: what confirms, what undoes, what shows progress, and what can be cancelled.
- Permissions: what each role sees, and whether the same action is enforced on the server.
- Generated content: whether output is labelled, sourced, and editable or rejectable.

### `tests/rig-ui-rules.test.mjs`
Add one test, `the interface rules ban the common AI defaults`. It asserts:
- the three gate bullets (median default, one deliberate departure, co-occurrence);
- the `must-fix` and `user decision` severity sentences are present;
- every new or replaced UI bullet above by its distinctive fragment, in one loop over the flattened `ui.md`;
- the four new flow lines in `shared/agents/uiux-reviewer.md`;
- `ui.md` does not contain `em dash`, `not just X`, `streamline`, `robust`, `empower`, `world-class`, `enterprise-grade`, `manufactured-contrast`, or `uppercase with wide letter spacing`, proving the new copy and typography additions did not restate the `shared/AGENTS.md` bans or leave the conflicting label case rule;
- the existing three tests still pass untouched.

### `.rig/playbooks/product.md` (new)
Add:
```
# Product

Use this playbook when a task changes product scope, a user flow, or adds or changes an AI feature. An unchosen default that breaks a rule here is a `must-fix`; a deliberate project choice that differs is a `user decision` with its options and costs, recorded in the project knowledge file.

## Sketch before code

Before code for a product feature, write in the plan:
- the user and the job they already do;
- what they do now instead;
- the smallest end-to-end outcome this change delivers;
- the non-goals;
- the success signal: what the user does differently and how it is observed;
- the failure path: what the user sees or does when the feature cannot deliver.

## Red flags

- **Wrapper product**: a chat box over a general model with no domain data, workflow, or durable state. Name what users still get when the model provider ships the feature natively.
- **Feature theater**: a live-looking surface, dashboard, or claim over a capability that does not exist yet. Label it unfinished or remove it until the capability works.
- **Feature bloat**: an adjacent feature added because it is cheap, with no named user, job, or success signal. Leave it out.
- **AI on autopilot**: an AI step where a form, rule, or computed answer does the job faster, or a chat box as the default interface. Add AI only when it beats the simpler alternative on a named job, and name its model, failure mode, cost, and what the user does when it is wrong.
- **Onboarding as data collection**: a tour, profile, preferences, or integration gate before the first useful result. Ask only for the input that result needs and defer the rest.
- **Unmeasured success**: a KPI tile or dashboard with no decision it supports. Cut it until a user makes a decision from it.
- **Roleless sharing**: a team, sharing, or account feature with no roles, ownership, removal path, or data export. Define who sees and does what, who owns the data, how access ends, and how the user takes their data with them.
```

### `.rig/playbooks/workflow.md`
In step 1, extend the plan contents sentence:
```
the sketch from `.rig/playbooks/design.md`; the product sketch from `.rig/playbooks/product.md` when the task changes product scope, a user flow, or adds or changes an AI feature; the architecture sketch from `.rig/playbooks/architecture.md` when it adds or changes a module, service, dependency, persistent store, cross-module contract, or LLM feature; and what is out of scope.
```

In step 2, replace ``and to `taste-reviewer` when the shape is a product choice the user will see`` with ``and to `taste-reviewer` when the shape is a product choice the user will see or the plan carries an architecture sketch``.

### `shared/agents/spec-reviewer.md`
- Extend the read line to name `{{AGENT_STATE}}/.rig/playbooks/product.md`.
- Change `Then judge the diff on five checks` to `six checks`.
- Add:
`- **S6** When a task changes product scope, a user flow, or adds or changes an AI feature, report a missing product gate from product.md: the named user and job, current workaround, smallest end-to-end outcome, non-goals, success signal, and failure path. Report a wrapper product, feature theater, feature bloat, AI on autopilot, onboarding as data collection, unmeasured success, or roleless sharing as a finding with the product.md rule quoted. Follow product.md's severity model.`

### `shared/agents/implementer.md`
- Extend the playbook list in item 1 with `{{AGENT_STATE}}/.rig/playbooks/architecture.md` and `{{AGENT_STATE}}/.rig/playbooks/product.md`.
- Replace the last sentence `In comments, docs, commit messages, and identifiers, say what each thing is and does.` with:
  - In comments, state the reason the code and tests cannot carry, as `AGENTS.md` says; in docs, commit messages, and identifiers, say what each thing is and does.

### `.rig/playbooks/architecture.md` (new)
Add:
```
# Architecture

Use this playbook when a task adds or changes a module, service, dependency, persistent store, cross-module contract, or LLM feature. An unchosen default that breaks a rule here is a `must-fix`; a deliberate project choice that differs is a `user decision` with its options and costs, recorded in the project knowledge file.

## Sketch before code

Before code, draw in the plan:
- each new component, its owner, and its public surface;
- the dependency direction and what must not cross each boundary;
- the data flow from input to output, and each stored fact's owner;
- for a new store, service, dependency, or LLM call, the rejected simpler option and its cost.

## Red flags

- **Premature distribution**: a queue, cache, search cluster, microservice, or second datastore before a measured limit calls for it. Start with one deployable process and one database; record the constraint that forces a split.
- **Shared database split**: two services that read or write the same tables or share one transaction are one service. Split only when data ownership is separable.
- **Dependency cycle or layer inversion**: domain rules import a framework, transport, or UI type, or two modules import each other. Move the fact to one owner or merge the modules; do not hide the cycle behind a local import or callback.
- **Reaching past the owner**: one service reads another service's database or files, or a client reaches into another module's storage. Export a public contract and call that.
- **Dual service ownership**: two services keep copies of one persisted fact in separate stores or define one permission rule twice. Give each persisted fact and permission rule one owning service; other services call its contract.
- **Orphan state**: a new table, bucket, queue, cache, or file collection with no owner, retention rule, backup or rebuild path, or deletion path.
- **Unversioned contract change**: a schema, API, or event change with no version, migration, backfill, or rollback path. Ship the reversible migration with the change.
- **UI-only permission**: a permission checked in the interface but not where the data is read or written. Enforce it at the owning boundary on the server.
- **Unrecorded architecture**: a new framework, datastore, service, dependency, or cross-module contract with no recorded decision naming the constraint, the chosen shape, the simpler option rejected, and the cost.

## LLM features

- **Unbounded model call**: a call with no model, output limit, timeout, retry limit, and spend or iteration cap set in one configuration; set temperature where the model supports it.
- **No contract around the model**: a call with no system instruction or task context, or parsed prose with no schema validation. Require structured output the code validates before use.
- **Unversioned prompt**: a prompt or model configuration edited in place with no version and no check covering a representative success and failure.
- **Trusted model output**: model output passed to a query, shell, file path, HTML, or tool action without validation. Treat it as untrusted input, and limit tool permissions to the task.
- **No failure path**: a timeout, refusal, empty output, malformed output, or unavailable provider with no defined fallback or clear error.
```

### `.rig/playbooks/design.md`
Under `## Red flags in any code`, add three red flags and extend the existing speculative generality bullet:
- **Stub or placeholder implementation**: an empty body, dummy return, or "not implemented" throw left in shipping code. Finish it or remove it; a tracked task code goes in a TODO only when the task exists.
- **Placeholder names**: helper_1, data2, temp1 name the placeholder, not the role. Name the thing.
- **Duplicate declaration**: one module imported more than once or one type declared twice. Keep one declaration.
- Extend **Speculative generality** to: **Speculative generality**: parameters nothing passes, hooks nothing uses, configuration nobody asked for, extension points with no caller. Delete them.

### `shared/agents/taste-reviewer.md`
- Extend the read line to name `{{AGENT_STATE}}/.rig/playbooks/architecture.md`.
- Change `Then judge the code on eight checks` to `nine checks`.
- Replace T6 with: `Report a comment outside the AGENTS.md comment rule; report a comment that justifies a workaround or a lint or type-check suppression as a finding against the code it excuses.`
- Extend T7's AGENTS list with `hidden fallbacks`. Add a separate sentence: `Report the design.md red flag for a stub or placeholder implementation.`
- Add T9: `Report a design.md red flag the earlier checks do not cover (placeholder names, duplicate declaration) and an architecture.md red flag or LLM rule, quoting the code, boundary, dependency, writer, or call it rests on. A new framework, datastore, service, dependency, or cross-module contract with no recorded decision is one instance. Follow architecture.md's severity model.`
- Update the Role field sentence to name the `design.md` or `architecture.md` red flag.

### `tests/rig-architecture-rules.test.mjs` (new)
Add tests:
- `the architecture playbook bans system-shape slop`: checks the severity sentence, `Sketch before code` bullets, all nine red flags, and all five LLM feature rules by distinctive fragments.
- `the design and taste reviewer name code slop`: checks the three new `design.md` red flags and the extended Speculative generality bullet; checks the taste reviewer reads `architecture.md`, has nine checks, names hidden fallbacks in T7, has the separate stub or placeholder sentence, and has T9 for architecture and the new design red flags; checks T6 names the `AGENTS.md` comment rule and workaround/suppression check without repeating comment-rule fragments.

### `shared/AGENTS.md`
This is a sensitive path; report its diff for the user's read before landing.

In `Response style: human writing`:
- Step 3: replace `Do not use "not just X, it's Y".` with `Do not use negative parallelism or tailing negations ("not just X, it's Y", "not only X but also Y", "no guessing", "no wasted motion").`
- Step 3: after the filler sentence add: `Cut hype and inflated significance ("empower", "unleash", "next-level", "revolutionary", "transformative", "world-class", "industry-leading", "best-in-class", "enterprise-grade", "cutting-edge", "testament", "journey", "landscape", "tapestry", "vibrant", "meticulous", "myriad", "plethora", "unprecedented", "effortless", "in today's fast-paced world", "a new era", "the future of X").` This list omits every term already in the same file's filler list and the existing `ui.md` hype list, including `pivotal`.
- Step 5: extend the throat-clearing clause with `and chatbot artifacts ("Certainly!", "Absolutely!", "I hope this helps.", "Let me know if...", "Here is a polished version:", "[Your Name]" placeholders, and knowledge-cutoff disclaimers)`.
- In `More output rules`, add:
  - Cut fake-candid pauses and signposting: "it's worth noting", "here's the thing", "at its core", "the truth is", "let's dive in", "let's unpack", "without further ado", "when it comes to", "at the end of the day", "you might be wondering".
  - Cut rhetorical filler: self-answered questions ("Why does it matter? Because..."), teaser reveals ("The result? ..."), anaphora or fragment drumbeats ("It's faster. It's cheaper. It's simpler."), trailing -ing verdicts ("..., highlighting the value"), outcome tails ("raising questions about"), false ranges ("from startups to enterprises"), and synonym cycling for one thing.
  - Name the actor; avoid actorless passive and human verbs on inanimate systems ("the data decides").
  - Replace `Add no fact that was not said.` with: Add no fact that was not said. Never invent a number, name, quote, date, source, or example; name the real source or omit the claim, and cut vague attribution ("experts agree", "studies show").
  - Take a position; no reflexive both-sides concession ("while X has merits") with no named exception.
  - No mic-drop line ("X is the language of Y"), generic positive send-off ("the future looks bright", "despite challenges..."), or step-free advice as an ending.
  - When prose carries one or two facts, use prose: no colon-label chains ("Speed: fast. Price: low."), no table for two facts, and no one-line paragraph stacks for drama.
  - Keep typography plain: no all-caps emphasis, no decorative quotation marks, no mixed curly and straight quotes, and no Unicode bold or script fonts.
  - No social-template filler: "I'm thrilled to announce", "Read that again", "Agree?", "That's it. That's the post", hashtag walls, or engagement-bait closers.
  - Prefer the plain verb over a weak verb plus nominalization ("conduct an analysis of", "provide assistance with").
Plan constraint only, not a line written into `AGENTS.md`: no new prose rule is duplicated in `ui.md`.

In `Security`, add:
- Read environment-specific URLs and IDs from configuration or the environment; do not hard-code them in production code.

In `Errors and edge cases`:
- Replace `Do not turn a failure into an empty or default value that the next step treats as success.` with `Do not turn a failure or missing input into an empty or default value that the next step treats as success; a fallback runs only where the contract defines it.`
- Add: Do not catch an error only to rethrow it unchanged; add context, clean up, or recover.
- Replace the swallow bullet with: Do not swallow errors: no broad try/catch, no silent early return, and no log-and-continue that drops the original error; surface or propagate per repo patterns.

In `Scope and code quality`:
- Add after `Do not build what the task does not need (YAGNI).`: `Do not add a dependency for a problem the standard library or an existing dependency solves.` The existing `Dependencies and APIs` section already requires a named reason for a new dependency.
- Replace `Do not leave dead code, unused imports, or debug output behind.` with `Do not leave dead code, unused files, exports, imports, dependencies, styles, or debug output behind.`
- Add after the `as any` bullet: Do not wrap a typed value in `String()`, `Number()`, or `Boolean()` to dodge a type error; fix the type.
- Replace the comment allowlist bullet with two bullets:
  - Write a comment only for the reason the code and tests cannot carry: an outside constraint (dependency, platform, protocol), linked when possible; an ordering or invariant; an accepted scale limit; a deliberate design choice; or a license.
  - State the reason about the code as it is now in one or two lines, present tense; write no comment that restates a line or signature, narrates steps, labels a section, draws a banner, uses caps or emoji, or leaves a vague TODO or a TODO with no tracked task code. Delete a comment the change makes false.

Keep the `note:` simplification convention, docstring rule, workaround/suppression red flag, and remaining code-quality bullets unchanged.

### `tests/rig-anti-slop.test.mjs` (new)
Add tests:
- `the contract bans AI writing tells and code slop`: checks the new writing bullets; extracts the step 3 filler list and new hype list and asserts the hype list contains no filler term (including `pivotal`); checks the environment-config rule, catch-and-rethrow rule, expanded dead-code rule, dependency rule, hidden-fallback rule, swallowed-error wording, placeholder/cast/comment rule including the no-task TODO wording, and that the old comment allowlist sentence is gone.
- `the contract owns the comment rule wording`: asserts `AGENTS.md` contains `restates`, `narrates steps`, `banner`, `vague TODO`, and `Delete a comment the change makes false`.

### `tests/rig-product-rules.test.mjs` (new)
Add tests:
- `the product rules gate scope and AI features`: checks `product.md` severity sentence, `Sketch before code` fields, and all seven red flags by distinctive fragment; checks `workflow.md` step 1 names `product.md` and `architecture.md` and step 2 sends a plan carrying an architecture sketch to `taste-reviewer`; checks `spec-reviewer.md` reads `product.md` and has S6; checks `implementer.md` item 1 names `product.md` and `architecture.md`.
- `the implementer defers comment wording to the contract`: checks the new implementer sentence names `AGENTS.md` for comments.

### `CHANGELOG.md`
Add under `[Unreleased]`, above TASK-43:
`### TASK-44 Ban AI-slop patterns across UI, UX, product, architecture, copy, and code rules`
Bullets covering `ui.md`, `uiux-reviewer.md`, `product.md`, `architecture.md`, `workflow.md`, `spec-reviewer.md`, `design.md`, `taste-reviewer.md`, `shared/AGENTS.md`, `implementer.md`, `README.md`, and all four test files.

### `README.md`
Add `architecture` and `product` to the playbook list in the rig-parts table. In the workflow table's step 2 row, replace ``Review the plan with `spec-reviewer` and, when the shape is a product choice, `taste-reviewer` or `uiux-reviewer`.`` with ``Review the plan with `spec-reviewer`; send a product choice to `taste-reviewer` or `uiux-reviewer`, and a plan carrying an architecture sketch to `taste-reviewer`.``
### Backlog TASK-44
Update title, description, acceptance criteria, plan, notes, references, and final summary; check each AC only against a command or read-back shown in the session.

## Steps and checks
1. UI slice U: apply the `ui.md`, `uiux-reviewer.md`, and `tests/rig-ui-rules.test.mjs` edits. Check: `node --test tests/rig-ui-rules.test.mjs`.
2. Product slice P: add `product.md`, edit `workflow.md`, `spec-reviewer.md`, `implementer.md`, and add `tests/rig-product-rules.test.mjs`. Check: `node --test tests/rig-product-rules.test.mjs`.
3. Contract slice C: edit `shared/AGENTS.md` and add `tests/rig-anti-slop.test.mjs`. Check: `node --test tests/rig-anti-slop.test.mjs`.
4. Architecture slice A, after C: add `architecture.md`, edit `design.md` and `taste-reviewer.md`, and add `tests/rig-architecture-rules.test.mjs`. Check: `node --test tests/rig-architecture-rules.test.mjs`.
5. Docs slice D, after U, P, A, and C: edit `CHANGELOG.md` and `README.md`. Check: `git grep -q '^### TASK-44 ' -- CHANGELOG.md`.
6. Run `npm run check` and read back every changed file. Review wave: `spec-reviewer`, `taste-reviewer`, `docs-reviewer`, `test-reviewer`; fix findings. Style rules are not a product screen, so `uiux-reviewer` does not run. Do not run `state.py sync` or `state.py check` before step 7.
7. Present the `shared/AGENTS.md` diff for the user's read. After the user confirms the read, run `python3 -I tools/state.py sync`, then `env -u AGENT_STATE_DIR python3 -I tools/state.py check`, then finalize Backlog. Commit and push only on the user's go-ahead.

## Slices
Slices: U, P, C in parallel; A after C; D after U, P, A, and C.
- U: `.rig/playbooks/ui.md`, `shared/agents/uiux-reviewer.md`, `tests/rig-ui-rules.test.mjs`.
- P: `.rig/playbooks/product.md`, `.rig/playbooks/workflow.md`, `shared/agents/spec-reviewer.md`, `shared/agents/implementer.md`, `tests/rig-product-rules.test.mjs`.
- A: `.rig/playbooks/architecture.md`, `.rig/playbooks/design.md`, `shared/agents/taste-reviewer.md`, `tests/rig-architecture-rules.test.mjs`.
- C: `shared/AGENTS.md`, `tests/rig-anti-slop.test.mjs`.
- D: `CHANGELOG.md`, `README.md`.

## Sketch
No new module or interface. This is a rules and test change. UI and UX rules stay woven into existing `ui.md` headings under the current severity model; product and architecture get one new short playbook each; prose and universal code rules stay in `AGENTS.md`; module red flags stay in `design.md`. Each new test file mirrors the reading helper in `rig-ui-rules.test.mjs`; no dependency or runtime code changes. `product.md` and `architecture.md` are read by the plan step and the named implementer and reviewers, not rendered into the pi home, so `state.py sync` after the read renders only the edited agent and contract files.

## Done when
After the user reads the `shared/AGENTS.md` diff: npm run check && git grep -q '^test("the interface rules ban the common AI defaults"' -- tests/rig-ui-rules.test.mjs && git grep -q '^test("the contract bans AI writing tells and code slop"' -- tests/rig-anti-slop.test.mjs && git grep -q '^test("the product rules gate scope and AI features"' -- tests/rig-product-rules.test.mjs && git grep -q '^test("the architecture playbook bans system-shape slop"' -- tests/rig-architecture-rules.test.mjs && git grep -q '^### TASK-44 ' -- CHANGELOG.md && python3 -I tools/state.py sync && env -u AGENT_STATE_DIR python3 -I tools/state.py check

## Out of scope
- Actual product UI, tokens, screens, components, product code, or architecture implementation.
- Rewriting unrelated existing rules in `ui.md`, `shared/AGENTS.md`, `design.md`, or agent definitions.
- Copying em dash, pivot, or filler-word rules from `shared/AGENTS.md` into `ui.md`.
- Adding a static scanner, lint plugin, CI hook, or new dependency; the rig rules are instructions the agents read.
- `shared/skills/*` wording, source URL recovery, commit, or push.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
### Implementation and reviews

Implemented slices U, P, C, A, and D across 16 files:
- UI: `.rig/playbooks/ui.md`, `shared/agents/uiux-reviewer.md`, `tests/rig-ui-rules.test.mjs`
- Product: `.rig/playbooks/product.md`, `.rig/playbooks/workflow.md`, `shared/agents/spec-reviewer.md`, `shared/agents/implementer.md`, `tests/rig-product-rules.test.mjs`
- Contract: `shared/AGENTS.md`, `tests/rig-anti-slop.test.mjs`
- Architecture/code: `.rig/playbooks/architecture.md`, `.rig/playbooks/design.md`, `shared/agents/taste-reviewer.md`, `tests/rig-architecture-rules.test.mjs`
- Docs: `CHANGELOG.md`, `README.md`

Review wave on the working tree against `7d5492c`:
- spec-reviewer: clean. Turns: 18 of 20; 4.0 minutes; timed-out commands: none.
- taste-reviewer: clean; 5 minor findings fixed (negative-parallelism duplicate moved to its single home in AGENTS.md, fade-up duplicate tail removed, subtitle-repeats-heading duplicate merged, unbounded model call wording clarified, accent dominance wording aligned). Turns: 11 of 20; 2.1 minutes; timed-out commands: none.
- docs-reviewer: clean; 2 minor findings fixed (README step 2 routing matches workflow.md, architecture red flags gained remedies). Turns: 9 of 20; 2.2 minutes; timed-out commands: none.
- test-reviewer: clean; 5 minor findings fixed (full hype and filler lists asserted, S6 fields and red flags asserted, Role/T6/T9 fragments asserted, workflow triggers and README routing asserted, full red-flag bullets and remedies asserted). Turns: 17 of 20; 3.3 minutes; timed-out commands: none.
- All review findings: fixed; none waived or rejected.
- Plan review: clean after two correction rounds.

Checks:
- `npm run check`: exit 0; 146 tests pass, 0 fail; `tsc --noEmit` clean; `observations: 1 file(s), 0 problem(s)`.
- Direct test-name greps and CHANGELOG heading grep passed; the plan's `git grep` commands need the untracked new files staged, so they will pass once the change is staged for commit.
- User read the `shared/AGENTS.md` diff and approved. `python3 -I tools/state.py sync` rendered 17 files into pi; `env -u AGENT_STATE_DIR python3 -I tools/state.py check` exited 0.
- `git diff --check` clean.

The review-driven wording fixes above are the only deviations from the recorded plan; no scope change. Commit and push are pending the user's go-ahead.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
TASK-44 bans AI-slop defaults across UI/UX, product, architecture, copy, and code rules. Added `.rig/playbooks/product.md` and `.rig/playbooks/architecture.md`; expanded `.rig/playbooks/ui.md`, `.rig/playbooks/design.md`, `shared/AGENTS.md`, `workflow.md`, the reviewer and implementer agent definitions, `README.md`, and `CHANGELOG.md`; added or extended four rig rule tests. Verification: `npm run check` exited 0 with 146 tests passing, typecheck clean, and observations clean; state sync rendered 17 files and `state.py check` passed after the user read the `shared/AGENTS.md` diff. Review wave: spec-reviewer clean, taste-reviewer clean, docs-reviewer clean, test-reviewer clean after all minor findings were fixed. Remaining: stage, commit, and push only on the user's go-ahead.
<!-- SECTION:FINAL_SUMMARY:END -->
