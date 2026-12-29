# Contributing

## Set up

No package install, build step, or test suite is required. Read [AGENTS.md](AGENTS.md), [README.md](README.md), and the [framework map](framework/README.md).

## Make a change

Follow the maintenance workflow in [AGENTS.md](AGENTS.md). Use a branch for a large rewrite or a change that needs owner review. Update [CHANGELOG.md](CHANGELOG.md) and every link made false by the change.

## Verify and review

Follow [verification.md](framework/verification.md) for evidence and [roles.md](framework/roles.md) for independent reviewer routing. Owner gates are in [AGENTS.md](AGENTS.md).

## Write the change record

Use a short subject starting with the task code derived under [framework/workflow.md](framework/workflow.md) → "Backlog owns the work" (prefix from `backlog/config.yml`, number from `backlog/tasks/` and git history). Explain why the change exists, what changed, and what remains unverified. Keep the description proportional to the diff. Follow [writing.md](framework/writing.md) for document wording.

## Protect private material

Follow [security.md](framework/security.md). Never include credentials, private session transcripts, host-only state, or private observation bodies in a change or review fixture. Use fake sentinels.
