# Agent framework maintenance

This repository is the canonical plain-Markdown source for one owner's personal AI coding framework. It teaches agents how to design and replicate the workflow in their own harness. It does not render a harness home.

## Start here

1. Read [README.md](README.md) for orientation.
2. Read [framework/README.md](framework/README.md) for the concept map, topic homes, and ownership boundaries.
3. Read the task record and the document that owns the affected rule.
4. Read [framework/security.md](framework/security.md) before changing trust boundaries or sensitive files.
5. Follow [framework/replication.md](framework/replication.md) when adapting the framework to another harness.

The owner's current message overrides this file.

## Repository boundaries

- `framework/README.md` owns the concept and topic map.
- `framework/workflow.md` → "Backlog owns the work" is the single home for task files, commit codes, and hand off records when `backlog/config.yml` exists; `backlog/decisions/` and `observations/` hold history, not rules.
- The framework book is plain Markdown and needs no renderer, package install, or build step. `extensions/agent-rig/` is the tracked single Pi extension; its `check.mjs` is the only runnable check.

## Maintain this book

0. Follow [framework/workflow.md](framework/workflow.md) → "Backlog owns the work" and carry the task code into the changelog and commit subject.
1. Use `observations/README.md` or a task note to capture a correction, failed check, or repeated workflow.
2. Use `framework/README.md` and [framework/writing.md](framework/writing.md) to locate and edit the rule home.
3. Use `backlog/decisions/` for a material choice and [framework/heuristics.md](framework/heuristics.md) for a numerical tuning record.
4. Use [framework/verification.md](framework/verification.md) for evidence and [framework/roles.md](framework/roles.md) for independent reviewer routing.
5. Update [CHANGELOG.md](CHANGELOG.md) and every link made false by the edit.

## Owner gates

- Follow [framework/security.md](framework/security.md) for action classification and [framework/replication.md](framework/replication.md) for backup and recovery procedures.
- The owner reads `AGENTS.md`, `framework/security.md`, `framework/replication.md`, and material decision records before their commit.
- Push, remote changes, external publication, and real-home changes need separate explicit owner approval.
