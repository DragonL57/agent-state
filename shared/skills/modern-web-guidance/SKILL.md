---
name: modern-web-guidance
description: "Provides Google Chrome's Modern Web Guidance corpus: 209 markdown guides on the web platform. Use when writing or reviewing web UI structure and client-side capability: which HTML element or CSS/JS API to use, dialogs and popovers, menus, tabs, cards, tables, forms and validation, dark mode and color-scheme, container queries, anchor positioning, view transitions, scroll-driven animation, accessibility mechanics, Core Web Vitals, security and sanitization, passkeys, PWA, WebAssembly, WebMCP. Does not own visual design judgment or look and feel, apple-design owns that."
---

# Modern Web Guidance

## Corpus is local, not in git

`guides/` and `INDEX.md` are gitignored.

- When `guides/` is missing, say so and run `bash sync.sh` before answering from memory.
- Run `bash sync.sh` once to install the pinned corpus (network once, about 700 KB download); run it with `--check` to verify, and `--latest` to move to upstream main and print the sha to pin.

## Workflow

1. Read `INDEX.md`; when it is absent, list `guides/*/`. Pick candidate ids by title.
2. When titles are ambiguous, narrow with a literal search, for example `grep -ril "popover" guides/`.
3. Read the matching guide in full with the read tool: `guides/<discipline>/<id>.md`, for example `guides/ui-components/dialog.md`. Guides run 2 to 50 KB.
4. Apply the guide, then check the code against its own gotchas section before you report.
5. When the guide changed the implementation, cite its id in the report.

When a guide names `npx -y modern-web-guidance@latest retrieve "<id>"`, ignore it: translate the id to `guides/<discipline>/<id>.md` and read the file.

## Rules

- When the guide and model memory disagree on platform capability, follow the guide and say which id you followed. Web APIs and Baseline status move faster than training data.
- Cap a fallback at 50 LOC or a conditionally loaded polyfill; do not ship a bundled shim.
- Experimental APIs (Origin Trial and volatile single-engine features) stay locked until a project opts in through `.mwgrc` (`allowOriginTrials`, `allowVolatileFeatures`). When a guide mentions one, ask first; do not adopt it.
- Do not invent a guide id. When nothing matches after rephrasing once, answer without the corpus and say it is not covered.

## Out of scope

Do not use the corpus for backend, data, infrastructure, CI, build tooling, or system architecture.
