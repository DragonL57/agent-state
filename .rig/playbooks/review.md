# Review

Use this playbook when you launch or brief reviewers and when you handle their findings. Reviewers inspect and report; you, the orchestrator, judge what to act on, and the plan's author defends the plan by default. Reviewers follow `.rig/playbooks/reviewing.md`.

## The standard

The approval standard is in `reviewing.md`'s `The standard` section: approve a change that clearly improves code health and has no open `must-fix`, unless the user explicitly accepts it. You judge findings against the code, not the author.

## Steps

Every step that applies runs. A change above the single-file exemption takes the review step. Do not ask the user whether to review. A change whose review step did not run is reported as a defect in the run.

1. **Choose the reviewers.** A plan gets its own review before the user approves it. Review a change only after it is built: a change still being written owes no reviewer. The review runs in the run that built the change, once the wave's slices land; the turn budgets in step 3 bound it, and there is no separate first-response deadline inside that run. TODO: name a first-response time for a review requested outside the run that built the change; no latency rule exists. The orchestrator chooses the reviewers from the diff. A change above the single-file exemption gets a baseline round of `spec-reviewer` and `taste-reviewer` in parallel, once the wave has landed. The single-file exemption in `AGENTS.md` owes neither reviewer, so A3's missing-reviewer finding does not apply to it. The orchestrator never reviews its own change in place of them. A review round starts at most five agents at once, the ceiling in `AGENTS.md`; never launch every role by default and never spawn a reviewer per slice, per file, or per finding. The bullets below add a role to the baseline round only when the change touches what that role protects:
   - `test-reviewer` when behavior, tests, test infrastructure, or a shipping-code bug fix warrants evidence review;
   - `docs-reviewer` when a documented rule changed;
   - `uiux-reviewer` when the change adds or alters anything a user sees or operates: a screen, component, layout, style, interface copy, or a flow.

   The user reads a change touching a path on the sensitive-path list in `HARNESS.md`. The list decides who must read the change; reviewer choice is by role, and no per-path owner file exists. TODO: name per-path ownership if this repository gains one. Keep each reviewer to its role.
2. **Brief each reviewer** with the template below. State in the brief the turn budget set in step 3 and the efficiency instruction from `reviewing.md`. The reviewer chooses its checks and judges independently. `Task and specification` carries what the change does and why; the public record is the Backlog task and the commit subject, as `CONTRIBUTING.md` defines. Ask the author to correct a description that no longer matches the diff before the review starts.
3. **Set the budget** in the launch call: 12 turns for a plan review, 20 for ordinary reviews, 30 for interface review, 8 for a correction check. The launch call wins, because no agent file pins `max_turns`. Lower budgets freely. For an increase, ask the user with a decision-changing question and the extra turns requested.
4. **Decide each finding.** Fix valid, in-scope, proportionate findings yourself on a change you write alone. Hand every other finding to the `implementer`. Reject a finding that is wrong, duplicated, out of scope, or disproportionate with a reason someone else can check against the code, the contract, or the evidence (for example "rejected: needs input above 65,535, which `parse.py:40` rejects"). Judge severity by the definitions in `reviewing.md` rather than the reviewer's heading, and say when you reclassify a finding. Ask the user only for a remaining product, scope, or risk choice. Bring every such choice, including each reviewer's user decision, to the user in one checkpoint with its options, and build none of them until the user chooses. Give every must-fix an explicit outcome, and get the user's acceptance before keeping the change with a valid must-fix unresolved. A finding is settled by a change in the code or by a reason someone can check; a promise to clean up later is not a settlement. If the fix belongs outside this change, file the Backlog task and assign it to the author. If the author is right, drop the finding and say so. Keep report-only audits report-only until the user asks for changes.
5. **Check corrections locally.** Send a correction delta only when a must-fix landed. After fixing findings, identify what changed and which findings or evidence it affects, and send only that delta to the reviewers that raised it, with the correction-check turn budget from step 3 passed explicitly in the launch call (on pi, `Agent(max_turns: <turns>, ...)`). Reopen settled or rejected findings only with new evidence. When two reviewers disagree on one finding, or the same finding returns twice, decide it only after one refutation from a reviewer on a different model.
6. **Record the cost.** Append each review's `Turns` line, its wall-clock minutes, and any timed-out commands to the task notes. Record each finding's outcome beside them: fixed, waived, or wrong. These numbers let the user decide whether budgets or reviewers need to change; Rig sets no baseline.

## Brief template

```
Revision: <branch against its merge base, commit range on the default branch, or the working diff limited to the named paths>
Scope for this role: <what to judge; what belongs to other reviewers>
Task and specification: <IDs and paths>
Existing evidence: <checks already run and their results>
Settled findings: <findings already decided, with their outcome>
Open questions: <what you want answered>
Budget: <turns> turns. Work efficiently, as `reviewing.md` says.
```

## Small changes

A change carries one thing, its tests, and the documentation that is no longer true, in one diff. `reviewing.md` E1 caps a review at 400 changed lines; split the change there before review. `AGENTS.md`'s single-file exemption is the floor below it. Keep a refactor and a behavior change in separate changes. `workflow.md` owns how slices are planned.

## When a reviewer cannot run

Use `fallback-runner` only when a reviewer cannot launch or complete because its provider, quota, session, or model is unavailable. Give it an explicit alternate model (omitting one silently inherits yours), the failed reviewer's agent definition verbatim, the `reviewing.md` playbook beside this one, and the brief. Pass the failed reviewer's turn budget explicitly in the launch call, since `fallback-runner` carries none of its own. Choose a model different from the writer's, and report every substitution to the user. The substitution is reported as a defect in the run, and the review still counts.

## Limits

Turn budgets and the timeouts in `reviewing.md` are experimental. A turn limit stops a reviewer that keeps taking turns; it leaves a long single command or an unproductive line of inquiry unbounded. How each editor enforces the limit is described in the specialist routing and bounded review specifications.

## Emergencies

An emergency is a small change that keeps a major launch alive, fixes a production bug that hurts users, addresses a legal obligation, or closes a major security hole. The definition is narrow: wanting to ship this week, a long-built feature, a reviewer in another timezone, a Friday afternoon, or a manager's soft deadline is not an emergency.

This repository has no expedited path: every change above the single-file exemption takes the review step, and the user reads a sensitive-path change. TODO: name who may authorize an emergency review and what it waives; no local convention exists.
