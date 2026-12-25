import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// The rig ships instructions, so the text is what an agent will do.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const flat = (text) => text.replace(/\s+/g, " ");
const lineStarting = (text, prefix) => text.split("\n").find((line) => line.startsWith(prefix));
const levelTwoSection = (text, heading) => {
	const marker = `\n${heading}\n`;
	const start = text.indexOf(marker);
	assert.ok(start !== -1, `the section heading is missing: ${heading}`);
	const bodyStart = start + marker.length;
	const end = text.indexOf("\n## ", bodyStart);
	return text.slice(bodyStart, end === -1 ? undefined : end);
};
const frontmatter = (text) => {
	const parts = text.split("---");
	assert.ok(parts.length >= 3, "the file has no frontmatter block");
	return parts[1];
};

test("the rig ships the general interface rules", () => {
	const rules = flat(read(".rig/playbooks/ui.md"));
	const steps = [
		"1. The project's recorded decisions",
		"2. The HIG, on an Apple-platform surface",
		"3. These rules as the floor everywhere, including an Apple-platform surface",
	];
	const positions = steps.map((step) => rules.indexOf(step));
	assert.ok(positions.every((at) => at !== -1), "a resolution step is missing");
	assert.deepEqual(positions, [...positions].sort((a, b) => a - b), "the resolution steps are out of order");
	for (const heading of [
		"Where a rule comes from",
		"The gates",
		"Colour and surfaces",
		"Typography",
		"Spacing and layout",
		"Components, radius, elevation",
		"States",
		"Copy",
		"Icons and imagery",
		"Motion",
		"Accessibility",
		"Design-system discipline",
		"Delivery gate",
	]) {
		assert.ok(rules.includes(`## ${heading}`), `the ${heading} section is missing`);
	}
	assert.match(rules, /prefers-reduced-motion/);
	assert.match(rules, /390px and 1440px/);
	assert.match(rules, /A raw value belongs in the token file that defines it; in a component it is still a finding/);
	assert.match(rules, /No raw hex value in a component; use a token/);
	assert.match(rules, /Muted or grey text stays at 4\.5:1 or better/);
});

test("the interface reviewer names the rulebook and orders it under the HIG", () => {
	const body = read("pi/agents/uiux-reviewer.md");
	for (const include of [
		"{{include: .rig/playbooks/core-rules.md}}",
		"{{include: .rig/playbooks/reviewing.md}}",
		"{{include: .rig/playbooks/ui.md}}",
	]) {
		assert.ok(body.includes(include), `the uiux reviewer does not compile ${include}`);
	}
	assert.ok(!/Read\s+`?\{\{AGENT_STATE\}\}\/\.rig\/playbooks/.test(body), "the uiux reviewer still reads a playbook at run time");
	assert.match(
		flat(frontmatter(body)),
		/the HIG on an Apple-platform surface, and the general interface rules as the floor everywhere/,
		"the description drops the floor",
	);
	const start = body.indexOf("The order after the repository");
	assert.ok(start !== -1, "the order sentence is missing");
	const order = flat(body.slice(start, body.indexOf("\n\n", start)));
	const hig = order.indexOf("the HIG on an Apple-platform surface");
	const general = order.indexOf("then the general rules");
	assert.ok(hig !== -1 && general !== -1 && hig < general, "the HIG is not stated before the general rules");
	assert.ok(order.includes("as the floor everywhere"), "the order sentence drops the floor");
	assert.doesNotMatch(body, /HIG is the authority for what good looks like/);
});

test("the implementer receives routed sketches in its brief because ui.md has no sketch section", () => {
	const body = read("pi/agents/implementer.md");
	assert.ok(body.includes("the reviewed plan, the routed sketches, and your owned files"), "the implementer brief does not carry routed sketches");
	assert.ok(!/Read\s+`?\{\{AGENT_STATE\}\}\/\.rig\/playbooks/.test(body), "the implementer still reads a playbook at run time");

	const workflow = read(".rig/playbooks/workflow.md");
	const section = (heading, nextHeading) => {
		const start = workflow.indexOf(heading);
		assert.ok(start !== -1, `workflow.md is missing ${heading}`);
		const end = workflow.indexOf(nextHeading, start + heading.length);
		assert.ok(end > start, `workflow.md is missing ${nextHeading}`);
		return flat(workflow.slice(start, end));
	};
	const plan = section("1. **Write the plan.**", "2. **Review the plan.**");
	assert.ok(
		plan.includes(
			"a screen, component, layout, style, interface copy, or flow: `{{AGENT_STATE}}/.rig/playbooks/ui.md`;",
		),
		"workflow step 1 does not route UI work to ui.md",
	);
	const build = section("3. **Build units with tests first.**", "4. **Review.**");
	assert.ok(
		build.includes(
			"Hand off to the implementer for a delegated change. Give it the reviewed plan; a map of the relevant files and what matters in each; the routed sketches; rejected approaches and why; the landed first edit and its verification; the remaining steps and their checks.",
		),
		"workflow step 3 does not hand off the routed sketches to the implementer",
	);
});

test("the interface rules ban the common AI defaults", () => {
	const rules = flat(read(".rig/playbooks/ui.md"));
	const reviewer = flat(read("pi/agents/uiux-reviewer.md"));
	const fragments = [
		// The gates
		"Default test: a choice a model would make from the prompt with no product direction is the median default",
		"One deliberate departure: name the choice on the screen that comes from this product's brand, content, or audience",
		"Co-occurrence test: three or more defaults from these rules on one screen without a recorded project decision read as generated",
		// Colour and surfaces
		"A neutral base dominates with the brand accent at the key moment; no four muted colours at equal visual weight",
		"No emerald or cream fallback palette when purple is avoided; no terracotta-and-cream editorial pairing without a recorded brand choice",
		"No neon colour on near-black unless a recorded dark developer-tool identity calls for it; the coloured glow and neon border ban stays",
		"No dark-only theme without a recorded brand reason; otherwise both appearances are part of the deliverable",
		"No background grid, dot grid, graph paper, or blueprint lines without a recorded product reason",
		"No frosted glass without a real layering problem; backdrop blur appears on at most two surfaces, never the nav, cards, modal, and sidebar at once",
		"No indigo, purple-to-blue, blue-to-cyan, violet-to-pink, or rainbow gradient on a background, card, button, or active nav item",
		// Typography
		"A type scale with a role for each size and clear steps, never eight near-identical sizes",
		"Sentence case for headings, buttons, and labels; no Title Case reflex",
		"No Inter, Geist, Space Grotesk, or Instrument Serif without a recorded brand reason; the default roster is not a choice",
		"No oversized italic serif hero headline or lone italic serif accent word outside a recorded editorial brief",
		"No crushed letter spacing on display type; keep tracking inside the typeface's designed range",
		"No monospace body copy or large monospace headings as a technical costume; monospace is for code, data, and terminal output",
		"No forced line breaks or balanced wrapping on body copy; set the measure and let text wrap",
		"No single leading on every role; body has room to read, headings sit tighter",
		"No text shadow or glow on headings",
		// Spacing and layout
		"No three identical cards in a row, no symmetry as the only move",
		'No default hero: a centred eyebrow pill, oversized centred headline, gradient primary "Get Started" plus ghost secondary pair, and gradient orb behind it. A centred hero takes a different shape.',
		"No template landing waterfall in fixed order: hero, logo wall, three feature cards, testimonial carousel, stats row, pricing, FAQ, footer CTA. Cut or reorder sections to fit the product's story",
		"No bento grid as the escape from three cards; use it only when the content genuinely has different sizes",
		'No three-tier pricing with a middle "Most popular" badge by reflex; show the real tiers and highlight a tier only when the product calls for it',
		'No three-step "How it works" with numbered round icons unless the process really has three steps; show the real process shape',
		"No default dashboard shell of sidebar, top bar, four stat cards, chart, and table before naming the screen's job; lead with the decision the user comes to make",
		"No alternating coloured section bands or full-width background stripes to separate every block; group with spacing and type",
		"No single page-width container on every section when a narrower measure or full bleed serves the content",
		"No generic four-column footer; link only the groups the product has",
		// Components, radius, elevation
		"No oversized default corner on every box, and no single large radius on every card, input, button, and image; radius varies by element",
		"No card inside a card, and no stack of section border, group border, shadowed card, and tinted icon tile around one item; one container layer per group",
		"Override the component library's default theme tokens; untouched shadcn or library defaults are a tell",
		"No hairline border paired with a wide diffuse shadow on the same card; commit to one edge treatment",
		"No decorative left-edge colour strip on an ordinary card; a left-edge strip belongs to semantic alerts only",
		'Every nav item and control performs its real action; no dead destination and no placebo control that only flashes a toast. Label an unfinished control "Coming soon" or remove it',
		"Use one name for one destination across navigation, heading, URL, and empty state; no second path to the same screen without a distinct job",
		"Match the interruption to the consequence: inline for a recoverable error, confirmation only for an irreversible or high-impact action, and undo in place for a reversible one",
		"No decorative eyebrow pill, capsule badge, or status dot above a heading unless it marks a real state; drop a label or subtitle the headline already says",
		// States
		"Loading names what it is loading",
		'No "No data available" with a decorative illustration or bare spinner; first-run, no-results, and permission-denied states read differently, and a permission-denied state names who can grant access',
		"Show only the actions the current role can use",
		"Keep the typed value when validation fails and move focus to the first invalid field; no error before the user types or leaves a field",
		"A long-running action shows real stage or progress and stays cancellable or navigable; no fake progress bar and no blocking spinner for a multi-step job",
		"Label generated content, show the input or source it came from, and let the user edit or reject it",
		// Copy
		'A specific verb on each button: "Send invoice", "Create project"; no "Click here", "Learn more", or decorative arrow on every action',
		'An error message names what failed and the fix; no "Oops", blame, or apology',
		"No unverifiable claim (10,000+ teams, 10x faster) and no invented trust content: logo walls, testimonials, client names, avatars, ratings, stats, or activity feeds from people who do not exist. Leave the section out until real named evidence exists",
		'No filler that passes the any-product test unchanged (for example, "Build faster. Ship smarter.")',
		"A page or section ends on its last concrete fact; no closing aphorism",
		"No decorative 01/02/03 numbering",
		"No botsplaining or leaked design notes; do not explain what the user can see or leave layout instructions in interface copy",
		"No repeated label, placeholder, and helper text saying the same thing; one label per field",
		"A chart title states the question the chart answers; label series directly instead of a legend where possible and cut reading instructions",
		"A success message names what changed without cheer",
		// Icons and imagery
		"No emoji as a feature icon, section icon, nav icon, label, status, or decoration",
		"No stock icon metaphors: sparkle or glow for AI, zap for fast, shield for secure, or the same five Lucide icons across unrelated concepts; pick the icon that names the specific meaning or use none",
		"No fake terminal window or macOS traffic-light dots as hero art unless a developer tool shows its real output",
		"No stock illustration with no connection to the product; prefer real photography or commissioned art when the image matters",
		"Generated imagery is not a default; reject warm yellow cast, waxy or poreless skin, garbled background text, and malformed hands",
		// Motion
		"Transitions at 150-400ms with one ease-out curve and a small set of durations; controls do not each animate on their own schedule",
		"No `transition-all`, hover scale jump on a card, bounce or elastic easing (including bouncy springs on simple UI), or elements flying in on load",
		"No same fade-up-on-scroll on every block",
		"No count-up on every stat, infinite logo marquee, scroll-jacking, parallax stacks, cursor follower, auto-rotating carousel, or tilt on hover as decoration",
		// Accessibility
		"Use native elements and landmarks before ARIA; no clickable div or span",
		"Moving focus into a dialog, returning it to the trigger on close, and trapping focus inside an open modal are part of every dialog",
		"Every informative image has alt text that states its point; decorative images have empty alt",
		"No horizontal page scroll at 390px or 200% zoom; content reflows without clipping",
		// Design-system discipline
		"The project's decisions (brief, tokens, type scale, components, states, bans, and each recorded exception) live in one file the agent reads every session",
		// Delivery gate
		"Default audit: name the median defaults left on the screen and the recorded product decision behind each; name the one deliberate departure",
		'Every control and nav destination in scope performs its real action or is labelled "Coming soon"',
		"A prototype or placeholder screen labels its placeholder data where the user can see it",
	];
	const flow = [
		"First run: what the user gets before setup, and how much they enter before the first useful result.",
		"Destructive and long-running actions: what confirms, what undoes, what shows progress, and what can be cancelled.",
		"Permissions: what each role sees, and whether the same action is enforced on the server.",
		"Generated content: whether output is labelled, sourced, and editable or rejectable.",
	];
	assert.match(rules, /An unchosen default that breaks a rule here is a `must-fix`/);
	assert.match(rules, /A deliberate recorded project choice that differs is a `user decision`/);
	for (const fragment of fragments) {
		assert.ok(rules.includes(fragment), `a UI rule is missing: ${fragment}`);
	}
	for (const line of flow) {
		assert.ok(reviewer.includes(line), `a uiux-reviewer flow line is missing: ${line}`);
	}
	for (const phrase of [
		"em dash",
		"not just X",
		"streamline",
		"robust",
		"manufactured-contrast",
		"uppercase with wide letter spacing",
	]) {
		assert.ok(!rules.includes(phrase), `ui.md restates a shared or retired rule: ${phrase}`);
	}
	const hypeWords = [
		"empower",
		"unleash",
		"next-level",
		"revolutionary",
		"transformative",
		"world-class",
		"industry-leading",
		"best-in-class",
		"enterprise-grade",
		"cutting-edge",
		"testament",
		"journey",
		"landscape",
		"tapestry",
		"vibrant",
		"meticulous",
		"myriad",
		"plethora",
		"unprecedented",
		"effortless",
		"in today's fast-paced world",
		"a new era",
		"the future of X",
	];
	for (const word of hypeWords) {
		assert.ok(
			!rules.toLowerCase().includes(word.toLowerCase()),
			`ui.md restates a shared hype word: ${word}`,
		);
	}
});

test("the interface rules pin the performance states inside the States section", () => {
	const states = flat(levelTwoSection(read(".rig/playbooks/ui.md"), "## States"));
	for (const rule of [
		"- A control shows its busy or pressed state when its action starts.",
		"- A skeleton reserves the layout the loaded content will occupy.",
		"- An optimistic update reconciles with the server and rolls back visibly on failure; no false success.",
	]) {
		assert.ok(states.includes(rule), `the UI state rule is missing: ${rule}`);
	}
});
