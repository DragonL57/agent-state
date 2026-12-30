# Design the system

Use this document to design or change an agentic system: its workflow, routing, roles, handoffs, and checks. The run flow is in [workflow.md](workflow.md). The role charters are in [roles.md](roles.md).

Treat every owner-experience starting point in this framework as a starting point, not a constant. Second-hand course and benchmark figures are sole-homed and marked UNVERIFIED in [architecture.md](architecture.md) → "Course methods and second-hand results". See [heuristics.md](heuristics.md). Use the fewest agents and model calls that clear the exit check; do not cap work by diff size, turns, minutes, or assignments.

## Model the flow first

Name five things before you write any rule.

- Entry trigger: the event that starts the work.
- Exit check: the command or observable result that proves done.
- Actors: the roles that do the work.
- Artifacts: the files and records the flow reads and writes.
- Handoffs: what passes from one actor to the next.

Give every step four fields.

- Input: the artifact the step reads.
- Output: the artifact the step writes.
- Check: the command or read-back that proves the output.
- Failure branch: the node that owns the fix when the check fails.

Write the model as a flow map.

```text
entry: <the trigger that starts the work>
exit check: <command or observable result>
artifacts: <inputs and outputs the flow carries>
steps:
  - <step>: input <artifact>; output <artifact>; check <command or result>; on failure <branch>
handoffs: <from> -> <to>: files, settled facts, rejected approaches, evidence, check
stop conditions: <named condition and next action>
```

## Pick the simplest flow shape

Choose the simplest shape that clears the exit check. These shapes come from published agent-design writing. The choice among them is a judgment call, not a verified optimum.

- When the steps are known and fixed, use a prompt chain. Run the steps in order. Feed each output to the next step.
- When the input decides the next step, use routing. Name the decision, its allowed outcomes, and the owner of each route.
- When the work splits into independent parts, use orchestrator-workers. The orchestrator plans, briefs, and judges. Workers edit disjoint files. See [roles.md](roles.md).
- When a check can score the output, use evaluator-optimizer. Stop the loop at pass or repeated failure.

When two shapes fit, pick the one with fewer actors. Add a shape only when a real case needs it.

## Plan as a graph

Give every step four fields: a goal, the input it needs, the tool it will use, and a condition that says it is done. These map onto the step contract in [Model the flow first](#model-the-flow-first): the goal and input form the Input, the tool is the actor or mechanism, and the done condition is the Check. Every step still names its Output and Failure branch. Without a done condition, the agent decides by feeling.

Order the steps as a dependency graph rather than a list. Steps whose inputs are ready can run together. Because a plan is data, code can check it before anything runs: does every tool exist, does any step wait on a later one, and does every step have a done condition? A broken plan costs one model call to fix; the same mistake found at step 12 costs 12 steps.

Choose the planning shape by what you know:

- While still discovering the problem, use the ReAct think-act-look loop. It adapts to new evidence but takes the next step that looks good.
- When the pieces and their dependencies are known, write the graph up front and run ready steps together: LLMCompiler plans tool calls as a graph, while ReWOO writes a plan with placeholders filled as results arrive.
- When attempts are free, reversible, and easy to score, use Tree of Thoughts style search: propose several options, score them, and backtrack. Do not search over sent emails or irreversible actions.
- For a long job, plan in two levels: a few milestones for the whole job, and detailed steps only for the milestone you are in. Details for later are guesses that go out of date.
Replan on the named triggers in [workflow.md](workflow.md) → "Replan triggers". Keep the finished steps and rewrite only what is left. Sources and second-hand UNVERIFIED figures for these shapes are in [architecture.md](architecture.md) → "Course methods and second-hand results" and "Sources".

## Write decisions as rows

Put each decision in a decision table. One row per decision.

| moment | condition | owner | action | artifact | check | failure |
| --- | --- | --- | --- | --- | --- | --- |
| <when the decision fires> | <the trigger> | <who decides> | <the choice> | <where the choice is recorded> | <command or evidence> | <branch when the check fails> |

- Route at the step where the decision fires.
- Give every route a caller and an output.
- When a list names topics but no moment, do not call it a route.
- When order matters, write numbered steps. Otherwise write bullets.

## Keep one home per rule

- Give each rule one document and one section.
- Link to that home from the places that use the rule. Do not copy the rule.
- When two documents state the same rule, delete one and link to the other.
- Keep each rule at the step where it fires. Do not rely on a summary to carry it.

## Hand off state, not transcripts

- Persist state in task notes, plans, and decision records.
- Resolve every unknown a repository read or command can settle before you ask the user.
- Give each fresh agent the files, settled facts, rejected approaches, evidence, and check. The brief template is in [roles.md](roles.md).

## Design review checklist

Run this checklist before you build, and again when the design changes.

- [ ] The entry trigger and the exit check are named.
- [ ] Every step has an input, an output, a check, and a failure branch.
- [ ] The flow uses the simplest shape that clears the exit check.
- [ ] Every decision is a row with a moment. No topic list poses as a route.
- [ ] Every route has a caller and an output. No route is dead.
- [ ] Every rule has one home. No rule is copied into two documents.
- [ ] Every handoff carries files, settled facts, rejected approaches, evidence, and a check.
- [ ] Every loop names a stop condition. See [workflow.md](workflow.md).
- [ ] No approval gate sits on a reversible step.
- [ ] No silent fallback turns a failure into a default.
- [ ] Every irreversible action stops for the owner. See [workflow.md](workflow.md).
- [ ] Every model call names a stop condition and a failure path.
- [ ] Every stored fact has one owner and a deletion path.
- [ ] Every stop names a next action.
