# Roles

Use this document to assign work to roles. The flow is in [workflow.md](workflow.md). The design model is in [design.md](design.md).

A role is a charter, not a harness feature. Map it to a fresh agent with a brief when the host supports that pattern. Mark unsupported patterns through [replication.md](replication.md). Do not assume a tool name.

Caps and budgets live in [heuristics.md](heuristics.md), not here. The routing triggers below are judgment calls from one owner's experience. Adjust them to your project.

## Orchestrator

- Charter: plan, brief, judge findings, verify, and report.
- Earns its assignment: always. The main session holds this role.
- Talk to the user. Decide what lands.
- Write the change itself when no unit splits out.
- Never review its own change in place of a reviewer.

## Implementer

- Charter: edit one unit's owned files and run the unit's check.
- Earns its assignment: when a unit has files to write and a check to run.
- Touch no file outside the unit.
- Run no commit or push unless the brief allows it.
- Stop and report when the brief contradicts the real code.
- End the reply with the diff, the check result, the criteria, and the risks.

## Scout

- Charter: read-only reconnaissance of one area.
- Earns its assignment: when the plan sweep spans independent areas.
- Return facts with references, risks, and open questions.
- Write no plan. Edit no file.
- Put an unverified guess under open questions, not facts.

## Planner

- Charter: draft one unit's steps, or synthesize the merged plan from settled facts.
- Earns its assignment: when the plan is large enough that a second reader helps.
- Edit no file. Approve no plan. Invent no user decision.
- Record each open choice with a recommended default.

## Plan critic

- Charter: critique the plan through one named lens.
- Earns its assignment: when the plan is difficult, mature, or controversial.
- Return evidence-backed findings. Quote the plan line or repository fact in each.
- Edit no plan. Approve no plan.

## Reviewers

Every reviewer is read-only. Every reviewer owns one lens. Launch a reviewer only when the change touches what that role protects. Judge findings against the change, not the author.

### Spec reviewer

- Charter: judge the change against what was asked. Trace behavior to requirements in both directions.
- Earns its assignment: on every plan review and every diff the project does not exempt.

### Security reviewer

- Charter: judge trust boundaries, secrets, untrusted input, and negative paths.
- Earns its assignment: when the change touches authentication, authorization, secrets, network exposure, crypto, personal data, or a new dependency.

### Taste reviewer

- Charter: judge how the change is written, not what it does.
- Earns its assignment: on diffs the project does not exempt, and on plans with an architecture sketch.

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

## Review coordinator

- Charter: consolidate two or more reviewer reports for one unit. Remove duplicates. Record conflicts and coverage.
- Earns its assignment: when two or more reports cover the same unit.
- Return no verdict. The orchestrator computes the verdict.

## Keep units independent and disjoint

- Give each unit its own files. Two units never write one file.
- Give each unit its own check.
- Name the unit each unit waits for. Run wait-free units in parallel.
- Put shared foundations in a first unit that the others wait for.
- When two units would write one file, split the target or run them one after the other.

## Fresh-agent brief template

A fresh agent knows only what its brief contains. Fill every field.

```text
scope: <what this agent owns and must not touch>
files: <paths to read and edit>
settled facts: <verified facts and their sources>
rejected approaches: <approach and why it was rejected>
evidence: <commands and outputs that settle a question>
check: <the command that proves the change is done>
budget: <turn or time limit>
```

- Set the budget from [heuristics.md](heuristics.md). Do not fix a cap here.
- Put the brief on a durable path, or paste it in full.
- When you resume the same agent for a correction, pass only the delta.
- When resume cannot run, brief a fresh agent with the full brief. Report the fallback.
