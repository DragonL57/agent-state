# Roles

Use this document to assign work to roles. The flow is in [workflow.md](workflow.md). The design model is in [design.md](design.md).

A role is a charter, not a harness feature. Map it to a fresh agent with a brief when the host supports that pattern. Mark unsupported patterns through [replication.md](replication.md). Do not assume a tool name.

The routing triggers below are judgment calls from one owner's experience. Adjust them to your project.

## Orchestrator

- Charter: plan, brief, judge findings, verify, and report.
- Earns its assignment: always. The main session holds this role.
- Talk to the user. Decide what lands.
- Write the change itself. Delegate only when the scope splits into parts that independent owners finish in parallel.
- For multi-area work, use [playbooks/research.md](playbooks/research.md) and [playbooks/plan.md](playbooks/plan.md).
- Never review its own change in place of a reviewer.

## Implementer

- Charter: edit the files its brief owns and run the brief's check.
- Earns its assignment: only when the scope splits into parts that independent owners finish in parallel.
- Touch no file outside its brief.
- Run no commit or push unless the brief allows it.
- Stop and report when the brief contradicts the real code.
- End the reply with the diff, the check result, the criteria, and the risks.

## Harness designer

- Charter: audit and change the five harness subsystems so instructions, state, verification, scope, lifecycle, workflow nodes, and Modulator gates fit as one system.
- Earns its assignment: on any change to the rig contract, role cards, playbooks, skills, hooks, or run graph.
- Follow the fit check in [harness-engineering.md](harness-engineering.md). Route trust-boundary changes to the security reviewer; never review its own design change in place of a reviewer.

## Reviewers

Every reviewer is read-only. Every reviewer owns one lens. Launch a reviewer only when the change touches what that role protects. Judge findings against the change, not the author. The brief carries the whole diff plus the affected call sites, wrappers, and signature headers outside the diff. See [harness.md](harness.md).
The reflection ladder in [verification.md](verification.md) → "The reflection ladder" owns check strength; use a fresh-context reviewer above same-context self-review.

### Spec reviewer

- Charter: judge the change against what was asked. Trace behavior to requirements in both directions.
- Earns its assignment: on every diff the project does not exempt, and on plans sent for review.

### Security reviewer

- Charter: judge trust boundaries, secrets, untrusted input, and negative paths.
- Earns its assignment: when the change touches authentication, authorization, secrets, network exposure, crypto, personal data, or a new dependency.

### Taste reviewer

- Charter: judge how the change is written, not what it does.
- Earns its assignment: on diffs the project does not exempt.

### Test reviewer

- Charter: judge whether the evidence is necessary, effective, independent, and proportionate.
- Earns its assignment: when the change ships behavior or touches tests.

### Docs reviewer

- Charter: judge documentation drift against the final behavior.
- Earns its assignment: when a documented rule, contract, or procedure changes.

### UI/UX reviewer

- Charter: judge what a user sees and operates. Start from the project's own tokens and components.
- Earns its assignment: when the change alters a screen, component, copy, or flow.

### Performance reviewer

- Charter: judge baselines and measured claims.
- Earns its assignment: when the change touches a hot path, a limit, or a performance claim.

## Give a delegate its own files

- Give each delegate its own files. Two delegates never write one file.
- Give each delegate its own check.
- Name the delegate each one waits for. Run wait-free delegates in parallel.
- Launch wait-free implementers in one message when separate lanes shorten the critical path; name each owned path, its check, and a link to [security.md](security.md) → "Sort tools into three execution tiers" for the up-front partial-failure policy.
- Put shared foundations in a first delegate that the others wait for.
- When two delegates would write one file, run them one after the other.
- When the work does not split into parallel parts, the main session writes it.

## Fresh-agent brief template

A fresh agent knows only what its brief contains. Fill every field.

```text
scope: <what this agent owns and must not touch>
files: <paths to read and edit>
settled facts: <verified facts and their sources>
rejected approaches: <approach and why it was rejected>
evidence: <commands and outputs that settle a question>
check: <the command that proves the change is done>
```

- Put the brief on a durable path, or paste it in full.
- When you resume the same agent for a correction, pass only the delta, the diffs tried, and the exact failure output. Drop the agent's prior diagnosis. See [harness.md](harness.md).
- When resume cannot run, brief a fresh agent with the full brief. Report the fallback.
