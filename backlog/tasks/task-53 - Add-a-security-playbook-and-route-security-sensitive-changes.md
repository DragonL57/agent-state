---
id: TASK-53
title: Add a security playbook and route security-sensitive changes
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-21T18:23:41Z'
updated_date: '2026-12-22T01:20:59Z'
labels: []
dependencies: []
priority: medium
type: enhancement
ordinal: 52000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The contract's # Security rules are always-on invariants with no route: workflow step 1 has no security condition, no reviewer owns a security checklist, and a one-file change under 30 lines takes no reviewer at all. Add .rig/playbooks/security.md condensing the field's sources into a trust-boundary sketch and twelve checkable red flags, route it from workflow step 1, bind it to spec-reviewer as S7, and carve security-touching single-file changes out of the no-reviewer exemption.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 .rig/playbooks/security.md holds the severity sentence, the five sketch lines, the twelve red flags, and the Security work beyond a change line naming the on-demand sources; tests/rig-security-rules.test.mjs pins each
- [x] #2 workflow.md step 1 routes authentication, authorization, secrets, untrusted input, network exposure, crypto, personal data, or a new dependency to security.md, and the exemption sentence sends that change to spec-reviewer on the security checklist
- [x] #3 review.md step 1 sends a change touching the trigger list, including a single-file change, to spec-reviewer on the security checklist; shared/agents/spec-reviewer.md reads security.md and holds S7; shared/agents/implementer.md reads it when routed
- [x] #4 shared/AGENTS.md sends a one-file change touching the trigger list to spec-reviewer on the security checklist (sensitive path: the owner reads the diff before sync or commit)
- [x] #5 tests/rig-security-rules.test.mjs, tests/rig-routing.test.mjs, and tests/rig-product-rules.test.mjs pass; npm run check exits 0
- [x] #6 README.md lists security in the playbook catalog, backlog/decisions/ records the S7 and trigger-list choice, and CHANGELOG.md carries the TASK-53 entry
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-53 plan

Goal: give the rig a security playbook with a moment, route it from workflow step 1, and bind it to the existing `spec-reviewer` role as S7, without adding an agent.

## Routes used

`agentic-system-design` (route and reviewer shape), `instruction-craft` (wording of every edited rule), `writing.md` (playbook and changelog prose), `testing.md` (pinning tests), `docs.md` (README and changelog stay in their existing homes; one Backlog decision records the choice). No product, architecture, or UI sketch applies: the change adds an instruction route, not a module or screen.

## Plan-review outcomes (spec-reviewer, 8 of 12 turns, changes needed)

- Fixed must-fix 1: one trigger list now appears in all four homes: workflow route, workflow exemption sentence (pointer), review bullet, and contract carve-out. The literal list is `authentication, authorization, secrets, untrusted input, network exposure, crypto, personal data, or a new dependency`.
- Fixed must-fix 2: the full literal playbook text and S7 sentence are in this plan below, with a source map for each red flag.
- Fixed must-fix 3: AC#1 and AC#6 are rewritten to name the exact required text and files; the playbook's last red flag is the beyond-a-change line (no separate section).
- Fixed must-fix 4: README keeps the catalog line; the route is recorded in the new Backlog decision and the changelog, and AC#6 names those files.
- Fixed minor: the workflow exemption sentence uses the token path; the plan step A3 also updates the failure message next to the count assertion.
- Accepted user decisions: include `shared/agents/implementer.md` in the read route; create one Backlog decision recording the S7 choice and the trigger list.

## Trigger list (one literal, all homes)

`authentication, authorization, secrets, untrusted input, network exposure, crypto, personal data, or a new dependency`

Used in:
- `.rig/playbooks/security.md` trigger line;
- `.rig/playbooks/workflow.md` step 1 route line;
- `.rig/playbooks/workflow.md` line 7 exemption pointer ("unless the security route sends it to `spec-reviewer` on the security checklist");
- `.rig/playbooks/review.md` step 1 security bullet;
- `shared/AGENTS.md` single-file exemption bullet.

## Route sketch (agentic-system-design)

| Moment | Condition | Owner | Action | Artifact | Check | Failure branch |
|---|---|---|---|---|---|---|
| workflow step 1 plan | change touches the trigger list; or hardens or exposes a host; or is a security fix | orchestrator | read `security.md`, write its five-line sketch in the plan | plan sketch | plan review by `spec-reviewer` | an omitted sketch line is a `must-fix` in plan review |
| review step 1 | change touches the trigger list, including a one-file change | orchestrator | add `spec-reviewer` on the security checklist (S7) | review report | S7 in `spec-reviewer` | missing `spec-reviewer` is A3 `Unverified` |
| workflow step 5 handoff | the plan routed `security.md` | implementer | read `security.md` with the other routed playbooks | implementer edit | implementer check | stop and report a missing handoff |

## Files

- `tests/rig-security-rules.test.mjs` (new): pins the playbook's severity sentence, five sketch fields, twelve red flags, and beyond-a-change line; pins the trigger list in the workflow route, the workflow exemption sentence, the review bullet, and the contract carve-out; pins the spec-reviewer read line, the seven-check count, and S7; pins the implementer read list.
- `tests/rig-routing.test.mjs`: add the security route row to the routes array in the plan-routes test.
- `tests/rig-product-rules.test.mjs`: change "six checks" to "seven checks" and the failure message "the check count is not six" to "the check count is not seven".
- `.rig/playbooks/security.md` (new): severity sentence, `## Sketch before code` (five lines), `## Red flags` (twelve, last one **Security work beyond a change**).
- `.rig/playbooks/workflow.md`: step 1 route line; line 7 exemption pointer.
- `.rig/playbooks/review.md`: step 1 security bullet; exemption exception sentence; `spec-reviewer` owns product S6 and security S7.
- `shared/agents/spec-reviewer.md`: read line names `security.md`; count seven; add S7.
- `shared/agents/implementer.md`: item 1 read list names `security.md`.
- `shared/AGENTS.md`: single-file exemption bullet sends a trigger-list change to `spec-reviewer` on the security checklist. Sensitive path.
- `README.md`: playbook catalog line names security.
- `CHANGELOG.md`: `[Unreleased]` entry under TASK-53.
- `backlog/decisions/decision-4 - ...md` (created with `backlog decision create`): records S7 ownership and the trigger list.

## Slices

A  tests: `tests/rig-security-rules.test.mjs`, `tests/rig-routing.test.mjs`, `tests/rig-product-rules.test.mjs`
   check: `node --test tests/rig-security-rules.test.mjs tests/rig-routing.test.mjs tests/rig-product-rules.test.mjs` (fails before Slice B, passes after)
B  instructions after A: `.rig/playbooks/security.md`, `.rig/playbooks/workflow.md`, `.rig/playbooks/review.md`, `shared/agents/spec-reviewer.md`, `shared/agents/implementer.md`, `shared/AGENTS.md`
   check: `npm run check`
C  docs after B: `README.md`, `CHANGELOG.md`, Backlog decision via CLI
   check: `npm run check`

Slices: A; B after A; C after B.

## Steps (one file, one edit)

A1 `tests/rig-security-rules.test.mjs`: write the pinning tests.
A2 `tests/rig-routing.test.mjs`: add the security route row.
A3 `tests/rig-product-rules.test.mjs`: change "six checks" to "seven checks" and the failure message to "the check count is not seven".
B1 `.rig/playbooks/security.md`: write the playbook from the literal text below.
B2 `.rig/playbooks/workflow.md`: add the step 1 route line and the line 7 exemption pointer.
B3 `.rig/playbooks/review.md`: add the step 1 bullet, the exemption exception, and S7 ownership.
B4 `shared/agents/spec-reviewer.md`: add `security.md` to the read line, change the count to seven, add S7.
B5 `shared/agents/implementer.md`: add `security.md` to the read list.
B6 `shared/AGENTS.md`: add the security carve-out to the single-file exemption bullet.
C1 `README.md`: add security to the playbook catalog line.
C2 `CHANGELOG.md`: add the TASK-53 entry under `[Unreleased]`.
C3 `backlog decision create`: record the S7 and trigger-list choice.

## Literal text

### `.rig/playbooks/security.md` (full file)

```markdown
# Security

Use this playbook when a task touches authentication, authorization, secrets, untrusted input, network exposure, crypto, personal data, or a new dependency; when it hardens or exposes a host; or when it is a security fix. An unchosen default that breaks a rule here is a `must-fix`; a deliberate project choice that differs is a `user decision` with its options and costs, recorded in the project knowledge file.

## Sketch before code

In the plan, name each:
- trust boundary: every entry point (request, file, queue, model output, CLI argument), who controls the data crossing it, and the owner that validates it;
- protected asset: each row, file, endpoint, or secret, its owner, and the permission check enforced there;
- sink: each place untrusted input reaches SQL, a shell, HTML, a file path, an outbound URL, a template, a deserializer, CSV, or JSON;
- secret: where it comes from, who reads it, and what happens on rotation;
- negative path: the request from another user, the malformed input, the expired token, the reused reset token, and what each returns.

## Red flags

- **Missing ownership check**: an object fetched by id with no check that the caller owns it at the owner; a resource id another account can guess or enumerate, where a collection scoped to the caller would do. Check: a negative-path test where user B asks for user A's object.
- **Credential and session flow**: a session that survives logout; a password reset that leaves other sessions alive; a reset token that is guessable, never expires, or works twice; an OAuth2 flow without `state`; an open redirect after login; a login or OTP route with no attempt limit; an OTP echoed in the response; a token in a GET parameter; a cookie without `httpOnly` and `secure`; an email or phone change with no verification sent to the current owner. Check: one negative-path test per case.
- **Untrusted input at a sink**: apply the `AGENTS.md` Security rules at the boundary; build JSON with the serializer; prove the malformed, oversized, and wrong-type cases reject.
- **Uploads**: sanitize the filename, strip metadata, and store the file off the execution path.
- **Browser headers and cookies**: serve every route over HTTPS with HSTS, CSP, `X-Frame-Options`, a CSRF token, and `SameSite` cookies; add subresource integrity to third-party scripts. `X-XSS-Protection` stays absent or `0`.
- **Secret exposure**: check that the value never appears in the tree, the logs, or an error message.
- **Permissive default**: TLS verification off, TLS below 1.2, open CORS, debug mode, a public bind, a datastore with a default password, or a failure path that grants access. Check: a config test or the launch command.
- **Exposed host**: key-only SSH in an allow group, a default-deny firewall, automatic security updates, a non-root service user, a privileged-action log, and a backup. Follow the host guide or CIS Benchmarks for the commands.
- **New dependency**: a named reason, a pinned version, a CVE check, and a read of its install scripts.
- **Untrusted model output**: validate it before any query, shell, path, HTML, or tool call; least-privilege tool permissions; no secrets in prompts; a spend cap.
- **Personal data**: collect the minimum, redact it in logs, name its retention and deletion path, and encrypt it at rest.
- **Security work beyond a change**: name the source and level in the plan and record what stayed out of scope: OWASP ASVS 5.0 for app verification, OWASP Cheat Sheets for one topic, CIS Benchmarks for a host, MITRE ATT&CK or ATLAS for detection and AI threats, and the cybersecurity skills library for incident response or pentesting.
```

### Source map for the playbook

| Red flag | Source |
|---|---|
| Missing ownership check | Fallible security-guide checklist, "User data & authorization" (ownership, serially iterable ids) |
| Credential and session flow | Fallible checklist, "Authentication systems" (session destroy, reset tokens, OAuth state, open redirect, OTP limits, cookies) |
| Untrusted input at a sink | Fallible checklist, "Sanitization of input"; `AGENTS.md` # Security; OWASP ASVS 5.0 |
| Uploads | Fallible checklist, "User data & authorization" (filename, off-server storage, EXIF) |
| Browser headers and cookies | Fallible checklist, "Security headers & configurations"; OWASP Secure Headers Project (X-XSS-Protection deprecated) |
| Secret exposure | Fallible checklist secrets/mobile rows; `AGENTS.md` # Security |
| Permissive default | Fallible checklist, "Operations" (debug mode, TLS, default datastore passwords); `AGENTS.md` # Security |
| Exposed host | How-To-Secure-A-Linux-Server; CIS Benchmarks |
| New dependency | Cybersecurity skills library, "Supply chain security"; `architecture.md` |
| Untrusted model output | `architecture.md` LLM rules; skills library, "AI security"; MITRE ATLAS |
| Personal data | Fallible checklist, "Operations" (encryption at rest); GDPR/privacy rows of the skills library |
| Security work beyond a change | Skills library's 34 domains; OWASP ASVS 5.0, CIS Benchmarks, MITRE ATT&CK/ATLAS |

### `.rig/playbooks/workflow.md`

Step 1 route line, inserted after the `workspaces.md` line:

```markdown
     - authentication, authorization, secrets, untrusted input, network exposure, crypto, personal data, or a new dependency: `{{AGENT_STATE}}/.rig/playbooks/security.md`;
```

Line 7 sentence, replaced in place:

```markdown
Every step that applies runs. A change above the single-file exemption takes plan review and the review step; a single-file change under the exemption takes no reviewer, unless the security route sends it to `spec-reviewer` on the security checklist, and still writes the plan, starting from its defaults when it has 2+ steps. A change whose review step did not run is reported as a defect in the run.
```

### `.rig/playbooks/review.md`

Step 1 exception, replaced in place:

```markdown
A single-file change under the exemption in `AGENTS.md` sends no plan, diff, or message to a reviewer and takes no review step, except a change the security bullet sends to `spec-reviewer`; A3's missing-reviewer finding does not apply to the exempt change.
```

New bullet after the `uiux-reviewer` bullet:

```markdown
   - `spec-reviewer` on the security checklist when the change touches authentication, authorization, secrets, untrusted input, network exposure, crypto, personal data, or a new dependency, including a single-file change;
```

Reviewer-choice sentence:

```markdown
   Reviewer choice is by role; `spec-reviewer` owns product S6 and security S7.
```

### `shared/agents/spec-reviewer.md`

Read line (replaced):

```markdown
Read `{{AGENT_STATE}}/.rig/playbooks/docs.md`, `{{AGENT_STATE}}/.rig/playbooks/product.md`, and `{{AGENT_STATE}}/.rig/playbooks/security.md`; `{{AGENT_STATE}}/.rig/playbooks/reviewing.md` owns the contract read, scope, limits, and report format.
```

Count sentence (replaced): `Then judge the diff on seven checks.`

New check after S6:

```markdown
- **S7** Check the diff against `security.md`: report each red flag the change breaks, quoted, and each sketch line the plan leaves out. Follow `security.md`'s severity model.
```

### `shared/agents/implementer.md`

Item 1 read list gains `{{AGENT_STATE}}/.rig/playbooks/security.md` after `architecture.md`.

### `shared/AGENTS.md` single-file exemption bullet (sensitive path)

```markdown
- **One file, 30 changed lines or fewer: write it alone.** Use no implementer
  and send no plan, diff, or message to a reviewer. A change touching
  authentication, authorization, secrets, untrusted input, network exposure,
  crypto, personal data, or a new dependency goes to `spec-reviewer` on the
  security checklist. Report a change with no reviewer as the single-file
  exemption.
```

### `README.md` playbook catalog line

Add `security` after `architecture`:

```markdown
| Playbooks | `.rig/playbooks/` | Step-by-step procedures the rig uses: workflow, review and reviewing, parallel work, workspaces, testing, writing, design, docs, UI, product, architecture, security, debugging, loop, prune, and observation review. |
```

### `CHANGELOG.md` entry

```markdown
### TASK-53 Add a security playbook and route security-sensitive changes

- `.rig/playbooks/security.md` condenses the security sources into one severity sentence, a five-line trust-boundary sketch, and twelve red flags, ending with the on-demand sources for work beyond a change.
- `workflow.md` step 1 routes authentication, authorization, secrets, untrusted input, network exposure, crypto, personal data, and new dependencies to the playbook; `review.md` step 1 sends those changes, including a single-file change, to `spec-reviewer`; `shared/agents/spec-reviewer.md` gains S7 and reads the playbook; `shared/agents/implementer.md` reads it when routed.
- `shared/AGENTS.md` sends a security-touching one-file change to `spec-reviewer` on the security checklist; `README.md` lists the playbook; `tests/rig-security-rules.test.mjs` pins the playbook text, the route, S7, and the carve-out; decision-4 records the S7 and trigger-list choices.
```

### Backlog decision (via `backlog decision create`)

Title: `Route security through spec-reviewer S7 with one trigger list`

- Context: The contract's # Security rules had no route; workflow step 1 had no security condition; no reviewer owned a security checklist; the single-file exemption let a one-file auth or secret change skip review. The security field's sources are broad, so the playbook holds one sketch and twelve decidable red flags and names canonical sources for work beyond a change.
- Decision: No security agent. `spec-reviewer` owns S7 against `.rig/playbooks/security.md` and runs on any trigger-list change, including a single-file one. One trigger list is used in the workflow route, the review bullet, and the contract carve-out. The 12 # Security rules stay as invariants in `shared/AGENTS.md`.
- Alternatives: A `security-reviewer` agent (cost: an extra launch per review round, overlap with S3 and T9, reverses the TASK-11/TASK-25 removal of the extra reviewer); no carve-out (cost: one-file auth and secret changes get no reviewer); keeping the playbook to one source (cost: the three sources add distinct rules).
- Consequences: A security-touching one-file change owes one `spec-reviewer` run; no new agent or skill pack is installed; the trigger list is pinned by `tests/rig-security-rules.test.mjs`.

## Assumptions and defaults

- No new agent: `spec-reviewer` owns S7 (user agreed the current agents handle security).
- The playbook is `.rig/playbooks/security.md`; `docs/security.md` keeps owning agent-state's own boundary.
- The contract's `# Security` rules stay as invariants; the playbook adds the sketch, checks, severity, host line, and sources without restating them.
- The single-file exemption skips plan review and taste-reviewer; `spec-reviewer` on S7 still runs for a trigger-list change.
- `shared/AGENTS.md` is on the sensitive-path list: after implementation and `npm run check`, show the literal `git diff -- shared/AGENTS.md` for the owner's read, then sync, `state.py check`, close TASK-53, and commit. Push stays on the user's explicit go-ahead.
- No new dependency; no `FINDINGS.md`.

## Out of scope

- A `security-reviewer` agent or any agent addition.
- Installing the cybersecurity skills library or vendoring external checklists.
- Editing the 12 `# Security` rules in `shared/AGENTS.md`.
- Host hardening automation or CIS tooling.

## Done when

`npm run check` exits 0 with the new `tests/rig-security-rules.test.mjs` passing; after the owner's read of the sensitive `shared/AGENTS.md` diff, `python3 -I tools/state.py sync` and `python3 -I tools/state.py check` exit 0.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Plan review (spec-reviewer, 8 of 12 turns, changes needed). Fixed: unified the trigger list across workflow route, workflow exemption sentence, review bullet, and contract carve-out; put the full literal playbook text, S7, and the other literal edits in the plan with a source map; rewrote AC#1 and AC#6; updated the spec-reviewer check-count failure message; README route gap resolved by decision record and AC#6. Accepted defaults: include shared/agents/implementer.md read line; create decision-4.

Verification evidence: npm run check exits 0 on the working tree (213 tests pass, 0 fail; tsc --noEmit clean; tools/observe.py check: 2 files, 0 problems). Failing-first: before slice B, 5 tests failed (new security tests, routing route row, check-count pin); after slice B, 13 of 13 tests in the three touched test files passed.

Review report:
- Plan review (spec-reviewer, 8 of 12 turns): changes needed; 4 must-fix and 1 minor fixed in the plan before editing (unified trigger, literal texts, testable ACs, README/decision, count failure message).
- Review round (working tree, one round under the 400-line cap): spec-reviewer 5/20 turns, 1.4 min, 1 must-fix fixed; taste-reviewer 5/20 turns, 1.1 min, clean, 2 minor fixed; test-reviewer 12/20 turns, 2.1 min, clean, 1 minor fixed; docs-reviewer 8/20 turns, 1.8 min, 1 must-fix + 4 minor fixed. No timed-out commands.
- Correction checks (8-turn budget): spec-reviewer 2/8 turns, 0.4 min, clean; docs-reviewer 3/8 turns, 0.3 min, clean.
- Corrections applied: trigger condition extended to the full condition (eight-item list, host hardening or exposure, or a security fix) in security.md, workflow.md, review.md, shared/AGENTS.md, decision-4, and the two tests; review bullet moved before uiux-reviewer; contract carve-out folded inline with except; skills library named mukul975/Anthropic-Cybersecurity-Skills; decision-4 alternatives names the playbook's sources; trigger sentence and test message pinned.

Pending: owner read of git diff -- shared/AGENTS.md (sensitive path), then python3 -I tools/state.py sync, python3 -I tools/state.py check, close TASK-53, and one local commit. Push needs separate go-ahead.

Owner read git diff -- shared/AGENTS.md and approved on 2026-12-22. python3 -I tools/state.py sync: rendered 20 files into pi, exit 0. python3 -I tools/state.py check exit 0. TASK-53 closed Done.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added .rig/playbooks/security.md (severity sentence, five-line sketch, twelve red flags, on-demand sources), routed the security condition from workflow step 1, gave spec-reviewer S7, carved security-touching single-file changes out of the no-reviewer exemption, recorded decision-4, and pinned the playbook, route, S7, and carve-out in tests. npm run check passes (213 tests); state.py sync and state.py check exit 0 after the owner read shared/AGENTS.md.
<!-- SECTION:FINAL_SUMMARY:END -->
