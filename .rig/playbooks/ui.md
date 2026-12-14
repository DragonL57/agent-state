# UI

The general interface rules. They apply to every product and every style; the project's token file, component library, and style guide hold its actual colours, fonts, spacing, and components. Read this before writing or editing a screen, component, page, or interface copy.

Slop is an interface nobody chose. A gradient, a card grid, or a default sans is fine when a decision chose it; it is slop when it is a default that arrived on its own and repeats across unrelated screens. The fix is subtraction plus one deliberate decision.

## Where a rule comes from

1. The project's recorded decisions: a token, a component, a style guide entry, or a choice its owner recorded. Report against them first. A raw value belongs in the token file that defines it; in a component it is still a finding.
2. The HIG, on an Apple-platform surface, cited by page and heading.
3. These rules as the floor everywhere, including an Apple-platform surface.

An unchosen default that breaks a rule here is a `must-fix`. A deliberate recorded project choice that differs is a `user decision` with its options and costs: the owner chose it, and only the owner can waive it.

## The gates

- Purpose test: before keeping a technique, say in one sentence what it does for this product and this user. A technique with no sentence goes.
- Convergence test: when the same technique appears on unrelated screens for no reason, it is a default, not a decision.
- Any-product test on copy: a headline or button that could sit in another product unchanged is rewritten.
- Polish is not a decision. A polished screen can still be the average.

## Colour and surfaces

- A neutral base, one brand accent, and fixed status colours: success, warning, danger.
- A token is named by its job, not its hue: action-primary, surface, surface-muted, text, text-muted, border, danger, success.
- Colour carries meaning. The accent appears once or twice per screen.
- Depth comes from surface steps and hairlines.
- No purple-to-blue or violet-to-pink gradient on a background, card, button, or active nav item.
- No gradient text in a heading, number, or logo.
- No coloured glow, neon border, radial wash, or blurred blob behind content.
- No glass card with a white inner highlight and a coloured shadow.
- Three text roles from one neutral ramp, not five near-identical grey tints.
- No raw hex value in a component; use a token.
- Nothing highlighted everywhere. If everything is accented, nothing is.

## Typography

- One or two families and two or three weights: a display face with character against a workhorse body face.
- A type scale with a role for each size: title, heading, body, small, label.
- Sentence case for labels and headings.
- One number format everywhere, with tabular figures for aligned numbers.
- Body text at 16px or larger, contrast at 4.5:1 or better, line length under about 75 characters.
- Muted or grey text stays at 4.5:1 or better, on a phone in daylight too.
- No default sans on both headings and body, with headings that are only bigger and bolder body text.
- No weight 800 or 900 headings. Hierarchy comes from size and colour.
- No uppercase with wide letter spacing on labels.
- No negative letter spacing on small text.
- No italic for emphasis; use weight or colour.

## Spacing and layout

- One spacing scale (4, 8, 12, 16, 24, 32, 48, 64). Every gap comes from it.
- Smaller gaps inside a group, larger gaps between groups, so grouping reads from space alone.
- Density matches the surface: tight for a tool or dashboard, generous for a landing page.
- One primary action per screen, obvious, with a clear first thing to read.
- No arbitrary values such as `mt-[13px]` or `h-[31px]`.
- No uneven row heights, gaps, or sibling-card padding in one list.
- No identical airy gap on every section, and no large gap above a section with cramped space below it.
- No three identical cards in a row, no centred hero by reflex, no symmetry as the only move.
- No equal weight on every action, and no centring everything with no place to look first.
- No card inside a card.

## Components, radius, elevation

- Every screen comes from one component library. Reuse before creating anything.
- Radius follows component size, from one radius system.
- A button reads as a button, distinct from a card.
- One filled primary button per task.
- No second component library in one product.
- No oversized default corner on every box.
- No soft drop-shadow on everything to fake depth.
- No full pill on every element.
- No modal inside a modal; decide the flow.
- No new button, input, card, or badge variant when one exists.

## States

Design and ship every state of every list, form, and data view: empty, loading, error, success, no permission, too much data, too little data, stale data, partial data.

- An empty state says what to do next, not just that there is nothing.
- Loading uses a skeleton for a predictable layout, a spinner only for a short action.
- An error state says what happened, why, and what the user can do, scoped to the field where it can be.
- Exercise a 200-character name, zero items, a 10,000-row table, and a 50-item list.
- No resting state alone: hover, focus, disabled, loading, empty, and error all exist.
- No list or table with rows only and no empty state, sort, or filter.
- Long and short content do not break the layout.
- No empty spinner where a skeleton belongs.

## Copy

- A specific verb on each button: "Send invoice", "Create project".
- A headline that says what the product does and for whom.
- An error message that names the fix.
- The product's own nouns, the words its users use.
- No hype words: supercharge, seamless, unlock, magic, revolutionize, game-changing, AI-powered.
- No greeting headline, exclamation mark, or "!!".
- No change without a reference: "+12%" becomes "+12% vs last month".
- No filler that passes the any-product test unchanged.
- No placeholder data in production: Lorem ipsum, User Name, john@example.com, $123,456.
- No unverifiable claim (10,000+ teams, 10x faster) without a real source.
- No helper text under every field whether it needs one or not.

## Icons and imagery

- One icon set, one stroke weight, one size per role.
- An icon explains something, and carries a text label or an aria-label.
- Show the real product: real screenshots of the real UI.
- No emoji as a nav icon, label, status, or decoration.
- No sparkle or glow to mean "AI".
- No stock robot, glowing brain, circuit line, glossy 3D blob, orb, or nebula for anything AI.
- No text, fake button, or fake logo baked into an image.
- No decorative visual on every section.

## Motion

- Transitions at 150-400ms with an ease-out curve.
- Animate transform and opacity only.
- Motion explains a change; it does not perform.
- No `transition-all`, no hover scale jump on a card, no bouncy spring on simple UI, nothing flying in on load.
- No animation of width, height, top, or left.
- No pulse, ping, or breathe on something that is not live.
- Honour `prefers-reduced-motion`.

## Accessibility

- 4.5:1 for body text, 3:1 for a UI component and for large text.
- Every interactive element is keyboard-reachable and operable, with a visible `:focus-visible` ring.
- Every field has a real label; a placeholder is not a label.
- Headings run h1 to h2 to h3, with no skip.
- A toast, modal, or error that appears on its own is announced with an ARIA live region.
- Tap targets are 44px or larger, the main action within reach.
- No focus ring removed without a replacement.
- No status by colour alone; add a word or an icon.
- No icon button without a label.
- Accessibility is part of the build, not a final pass.

## Design-system discipline

- The project's decisions (brief, tokens, type scale, components, states, bans) live in one file the agent reads every session.
- A raw hex value and an arbitrary value fail the build: a lint rule, not a prose request.
- The real components are the easiest thing to reach: a component registry, or the design tool's structured export.
- One human owner decides whether a new pattern joins the system.
- No three versions of the same rules for three tools.
- No new component or token without the owner's decision.
- No session starts from the internet's average; point it at the system first.

## Delivery gate

Before calling a screen done, check it at 390px and 1440px, in light and dark, with real data, empty data, and an error.

- Squint test: does the hierarchy survive a blur?
- Five-second test: can a user tell what this is and what to do?
- A screen that looks fine at one width with perfect data is not done.
- Trading a made decision for a default to move faster is the defect.
