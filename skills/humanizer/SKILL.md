---
name: humanizer
description: >-
  Rewrites and reviews English prose so it reads like a person wrote it without changing meaning.
  Use when drafting or editing chat replies, reports, docs, changelogs, or prose in files, or
  when text sounds stiff, inflated, or AI-written. Catches staged run-ups, colon reveals,
  forced triads, decorative dashes, and filler.
---

# Humanizer

Canonical rules: `/home/thelong/Projects/agent-state/framework/writing.md` → "Use plain human writing". Upstream source for the 26 watched patterns: https://github.com/blader/humanizer (MIT, `SKILL.md` v5.0.2). The colon-reveal form comes from [issue #399](https://github.com/blader/humanizer/issues/399) and is not yet in v5.0.2.

## Procedure

1. Read the whole piece. Find the point. Leave writing that already works alone.
2. Protect meaning and apply the watched staging patterns in the canonical rules.
3. Read the result aloud, then compare it with the original. Restore any position, qualifier, or next step the edit lost.

## Output

- Pasted text or prose inside a task: return only the finished writing.
- Show the edits: give the finished text once, then briefly explain the most useful changes.
- Review only: point to the passages worth changing and explain why. Leave files untouched.
- File edit: read the whole file from disk first. Edit only prose. Leave code, commands, paths, YAML metadata, data, and link targets untouched. Report the sections reviewed and any you could not cover.

Loading this skill does not authorize committing or pushing.
