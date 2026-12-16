---
id: TASK-6
title: >-
  Revise instruction-craft against the agents.md format and Anthropic's skill
  guide
status: Done
assignee: []
created_date: '2026-11-20T07:04:00Z'
updated_date: '2026-12-16T06:54:03Z'
labels: []
dependencies: []
ordinal: 6000
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The skill states its rules with no vendor, model, author, arXiv id, or URL in SKILL.md or references/skills.md; the evidence and source lists are gone.
The body stays under 500 lines.
Every claim carries its source.
The citation list holds no claim the body does not use.

- [x] #2 references/skills.md holds the skill-authoring rules (layout, the description as routing key, the 500-line cap, one-level references, scripts, words, testing with a second session) and the skill links to it.
Section 1 is gone; its rules stand in section 2.
references/skills.md holds the skill-authoring rules that section 5 links to.
Section 6 carries the nearest-file rule.
The body stays under 500 lines.
No vendor, company, product, or model name appears in either file.

- [x] #3 The AGENTS.md format and the nearest-file rule are stated in the trimming section, with no CLAUDE.md-only line.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Delete the evidence section and the source list. Move the skill rules into references/skills.md. Put the AGENTS.md format and the nearest-file rule in the placement section. Cut every vendor, model, author, arXiv id, and URL.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Closed against the landed skill in commit 8b0cea7. User rulings applied there: no citations of any kind; nearest-file rule in the trimming section (section 5); format shape only; no CLAUDE.md line; skill rules live in references/skills.md. The earlier ACs required both sources and no source names; they were replaced with criteria matching the landed skill.
<!-- SECTION:NOTES:END -->
