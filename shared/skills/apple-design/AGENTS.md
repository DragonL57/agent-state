# AGENTS.md

Operating manual for AI agents working in this repository, or using it from another project.

When the user asks to review a design, audit UI/UX or accessibility, improve a layout, adapt an app
for iPhone Duo, implement Liquid Glass or glassmorphism, make a design less generic, review an app
icon, widget, or Live Activity, audit a codebase or Apple Pay checkout, or evaluate any visual or
interaction design, read `SKILL.md` in full beside this file and follow it.

## Refreshing the references

```bash
node scripts/pull-hig.mjs                 # pull from developer.apple.com into references/
node scripts/pull-hig.mjs --cache .cache  # also keep the raw JSON for fast re-runs
```

After running the script, review `git diff --stat` and spot-check a changed file. Run the checks
below. When a page `liquid-glass.md` links to changed, refresh `liquid-glass.md`. When pages are
added or removed, update the page counts in `README.md` and `SKILL.md`, and add or
remove the page in the "Every page, by Apple's section" table in `SKILL.md`. When a new "Designing
for" page has no platform metadata (its `Platforms covered` line names no platform), add its slug
to `DESIGNING_FOR_COVERAGE` in the script.

## Checks before finishing any change

```bash
node --check scripts/pull-hig.mjs
node scripts/pull-hig.mjs --cache .cache && git status --short   # second run must change nothing
grep -rl 'doc://' references/hig                                  # must print nothing
npx skills add . --list                                           # must find the apple-design skill
ls references/hig | while read -r f; do sed -n '/^### Every page/,/^## /p' SKILL.md | grep -q "\`$f\`" || echo "not in the page table: $f"; done   # must print nothing
grep -o '`[a-z0-9-]*\.md`' SKILL.md | tr -d '`' | sort -u | while read -r f; do [ -f "references/hig/$f" ] || echo "no such page: $f"; done   # must print nothing
```

## Conventions

- Keep `SKILL.md` under 450 lines; past 500 the loader reads only part of it.
- Do not edit a generated page in `references/hig/` or `references/hig-lookup.md` by hand; re-run
  the script.
- Quote Apple's text in `references/hig/`; do not paraphrase it. Keep cross-platform translation
  in `references/cross-platform.md`, `SKILL.md`, and `liquid-glass.md`, and code patterns in
  `references/code-audit.md`, not in the pulled files.
- Do not add pages to `references/hig/` by hand; change `OMITTED_PAGES` or the platform rule in the
  script instead.
- Register a hand-written file in `references/hig/` in `CURATED_FILES`, and open it with
  `> Curated guide`, as `liquid-glass.md` does, instead of the generated header (`> Source: <...>`
  followed by `> Section:`).
- Commit generated changes separately from hand-written changes.
- Do not commit `.cache/`, `.omc/`, or other local state.
