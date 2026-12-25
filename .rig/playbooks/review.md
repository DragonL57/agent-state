# Review

Use this playbook when you launch or brief reviewers and when you handle their findings. The orchestrator judges what to act on; the plan's author defends the plan by default. Reviewers follow `{{AGENT_STATE}}/.rig/playbooks/reviewing.md`; each reviewer card compiles that text and its checklist through includes, so a reviewer reads only the repository's own `AGENTS.md` when present and its brief.

## The standard

The approval standard is in `{{AGENT_STATE}}/.rig/playbooks/reviewing.md`'s `The standard` section. You judge findings against the code, not the author.

## Steps

1. **Choose the reviewers.** The review runs in the run that built the change, once the stream or batch lands; the turn budgets in step 3 bound it, and there is no separate first-response deadline inside that run. A review requested outside the run that built the change starts when the orchestrator sends its brief, with no fixed response deadline. The orchestrator chooses the reviewers from the diff or plan. A diff review above the single-file exemption always owes `spec-reviewer` and `taste-reviewer` in parallel. A plan review always owes `spec-reviewer` and adds `taste-reviewer` only for an architecture sketch or user-visible code-shape choice. A single-file change under the exemption in `AGENTS.md` sends no plan, diff, or message to a reviewer and takes no review step, except a change the security bullet sends to `security-reviewer`; A3's missing-reviewer finding does not apply to the exempt change. A review round stays within the active-subagent cap in `AGENTS.md`. Launch every reviewer of a round in one message. Never launch every role by default and never spawn a reviewer per unit, per file, or per finding. The bullets below add a role to the baseline round only when the change touches what that role protects:
   - `test-reviewer` for every shipping behavior change, and when tests or test infrastructure changed;
   - `docs-reviewer` when a documented rule changed;
   - `security-reviewer` on the security checklist for a single-file or larger change that touches authentication, authorization, secrets, untrusted input, network exposure, crypto, personal data, or a new dependency, hardens or exposes a host, or is a security fix;
   - `performance-reviewer` only when the plan routes `{{AGENT_STATE}}/.rig/playbooks/performance.md`;
   - `uiux-reviewer` when the change adds or alters anything a user sees or operates: a screen, component, layout, style, interface copy, or a flow.

   The plan review gate routes `spec-reviewer`, adds `taste-reviewer` only for an architecture sketch or user-visible code-shape choice, and routes `uiux-reviewer` for a user-visible surface, `security-reviewer` only when the plan routes `{{AGENT_STATE}}/.rig/playbooks/security.md`, and `performance-reviewer` only when the plan routes `{{AGENT_STATE}}/.rig/playbooks/performance.md`. The diff review gate always routes `spec-reviewer` and `taste-reviewer`, plus `uiux-reviewer` for a user-visible surface, `security-reviewer` for the security triggers above, `performance-reviewer` only when the plan routes `{{AGENT_STATE}}/.rig/playbooks/performance.md`, `test-reviewer` for shipping behavior, and `docs-reviewer` for a documented rule.

   For a change built by an implementer, confirm its certification block against the diff and recorded check, as `{{AGENT_STATE}}/.rig/playbooks/parallel.md` says.

   Reviewer choice is by role; `spec-reviewer` owns S1-S6 (product S6 only when the plan routes the product rules), `security-reviewer` owns S7, `performance-reviewer` owns S8, `taste-reviewer` owns T1-T9, `test-reviewer` owns V1-V8, `docs-reviewer` owns D1-D3, and `uiux-reviewer` owns the UI rules and flow. The user reads a change touching a path on the sensitive-path list in `pi/HARNESS.md`; no per-path owner file exists in this repository. Keep each reviewer to its role.

   When the saved `build-review` workflow runs a unit, it launches the unit's routed reviewers in parallel only after the implementer's check passes. When two or more reviewer reports cover one unit or batch, one `review-coordinator` consolidates them. The coordinator returns consolidated findings, conflicts, duplicates, and coverage only, with no verdict; the orchestrator computes the verdict from the reports and states the decision. If the workflow or a child fails, record the failure, fall back to named `Agent` calls with the same briefs, and report the substitution as a defect.

   A review round covers one landed stream while other streams keep running. One round may cover a batch only when the streams' combined diff stays within `{{AGENT_STATE}}/.rig/playbooks/reviewing.md` E1's 400-line cap, the brief names each stream's revision and tree, and the round returns one verdict per stream or tree under A5's one approval per tree. When the combined diff exceeds the 400-line cap, split the round into under-cap batches by unit or stream and launch every batch's reviewers in the same message; mark a batch that cannot start within the active-subagent cap `Unverified` until its own round. Never approve one tree from another tree's review.
2. **Brief each reviewer** with the template below. State in the brief the turn budget set in step 3, the efficiency instruction from `{{AGENT_STATE}}/.rig/playbooks/reviewing.md`, and the shared-machine rules from the template. The reviewer chooses its checks and judges independently. When the change includes the target app's feature map `verify/features.tsv` and driver `verify/drive.py`, load `verify-app`, run it, and put its result under `Existing evidence:` with the screenshot path. Do not create map or driver files during review; report a missing map as an evidence gap. `Task and specification` carries what the change does and why; the public record is the Backlog task and the commit subject, as `CONTRIBUTING.md` defines. When a description no longer matches the diff, ask the author to correct it before the review starts. For a plan review, put the plan's plan-readiness card and a `Check:` line naming the `check-plan` gate result (`gate skipped: no backlog/` when the repository has no `backlog/`) in the brief, following the template below; do not paste the whole task.
3. **Set the budget** in the launch call: 12 turns for a plan review, 20 for ordinary reviews, 30 for interface review, 8 for a correction check. The launch call wins; no agent file pins `max_turns`. Lower budgets freely. For an increase, double the budget once and report the new number with the run's report; a second increase on the same review is a budget stop.
4. **Decide each finding.** Fix valid, in-scope, proportionate findings yourself on a change you write alone. Hand every other finding to the `implementer`. Resume the implementer session that wrote the unit for an accepted must-fix, passing the finding and the orchestrator's decision for it; re-brief a fresh implementer only when resume cannot run, and report the fallback. Reject a finding that is wrong, duplicated, out of scope, or disproportionate with a reason someone else can check against the code, the contract, or the evidence (for example "rejected: needs input above 65,535, which `parse.py:40` rejects"). Judge severity by the definitions in `{{AGENT_STATE}}/.rig/playbooks/reviewing.md` rather than the reviewer's heading, and say when you reclassify a finding. For every user decision, apply the plan default, or the conservative option when the plan names none, record the choice and what the user could say instead in the task notes, and continue. Stop only at a stop condition in AGENTS.md; put its options and costs in one message. Give every must-fix an explicit outcome; fix it, or stop and report the blocking finding without keeping a valid must-fix unresolved. A finding is settled by a change in the code or by a reason someone can check; a promise to clean up later is not a settlement. If the fix belongs outside this change, file the Backlog task and assign it to the author. If the author is right, drop the finding and say so. Keep report-only audits report-only until the user asks for changes.
5. **Check corrections locally.** After a must-fix lands, identify what changed and which findings or evidence it affects, and resume the reviewers that raised it with the new revision and only that delta (on pi, `Agent(resume: <agent-id>, max_turns: <turns>, ...)`), passing the correction-check turn budget from step 3 explicitly in the call; re-brief a fresh reviewer with `Agent(max_turns: <turns>, ...)` only when resume cannot run, and report the fallback. Reopen settled or rejected findings only with new evidence. When two reviewers disagree on one finding, or the same finding returns twice, decide it only after one refutation from a reviewer on a different model.
6. **Record the cost.** Append each review's `Turns` line, its wall-clock minutes, and any timed-out commands to the task notes. Record each finding's outcome beside them: fixed, waived, or wrong. Rig sets no baseline.

## Brief template

```
Revision: <branch against its merge base, commit range on the default branch, or the working diff limited to the named paths>
Scope for this role: <what to judge; what belongs to other reviewers>
Task and specification: <IDs and paths>
Plan-readiness card: <the plan's card for a plan review; omitted for a diff review>
Check: <command> -> exit <code>: <result line>
Existing evidence: <checks already run and their results>
Settled findings: <findings already decided, with their outcome>
Open questions: <what you want answered>
Shared machine: you are not alone in this repo. Do not edit outside your scope, do not spawn agents, stop the jobs you started, and delete your temp files. Your report follows the reviewing rules in your card.
Budget: <turns> turns. Work efficiently, as the reviewing rules in your card say.
```

## Small changes

A change carries one thing, its tests, and the documentation that is no longer true, in one diff. Split the change at `{{AGENT_STATE}}/.rig/playbooks/reviewing.md` E1's 400-line cap before review. `AGENTS.md`'s single-file exemption is the floor below it. Keep a refactor and a behavior change in separate changes. `{{AGENT_STATE}}/.rig/playbooks/workflow.md` owns how units are planned.

## When a reviewer cannot run

When a reviewer cannot launch or complete because its provider, quota, session, or model is unavailable, launch the failed role with an explicit model override. Pass the failed role's turn budget explicitly in the launch call, give it the same brief and the failed role's own name and card, and report the substitution as a defect in the run; the review still counts. `fallback-runner` is removed, so no separate fallback card exists.

## Limits

Turn budgets and the timeouts in `{{AGENT_STATE}}/.rig/playbooks/reviewing.md` are experimental. Do not rely on a turn limit to stop a long single command or an unproductive line of inquiry; it stops only a reviewer that keeps taking turns.

## Emergencies

An emergency is a small change that keeps a major launch alive, fixes a production bug that hurts users, addresses a legal obligation, or closes a major security hole. The definition is narrow: wanting to ship this week, a long-built feature, a reviewer in another timezone, a Friday afternoon, or a manager's soft deadline is not an emergency.

No expedited path exists: every change above the single-file exemption takes the review step (`{{AGENT_STATE}}/.rig/playbooks/workflow.md`), and a sensitive-path change keeps the user's own read from step 1.
