---
updated_date: '2026-12-22T01:16:17Z'
id: decision-4
title: Route security through spec-reviewer S7 with one trigger list
date: '2026-12-22T01:11:41Z'
status: accepted
---
## Context

<!-- SECTION:CONTEXT:BEGIN -->
The contract's # Security rules had no route; workflow step 1 had no security condition; no reviewer owned a security checklist; the single-file exemption let a one-file auth or secret change skip review. The security field's sources are broad, so the playbook holds one sketch and twelve decidable red flags and names canonical sources for work beyond a change.
<!-- SECTION:CONTEXT:END -->

## Decision

<!-- SECTION:DECISION:BEGIN -->
No security agent. `spec-reviewer` owns S7 against `.rig/playbooks/security.md` and runs on any change the trigger names: one that touches authentication, authorization, secrets, untrusted input, network exposure, crypto, personal data, or a new dependency, hardens or exposes a host, or is a security fix, including a single-file one. One trigger list is used in the workflow route, the review bullet, and the contract carve-out. The 12 # Security rules stay as invariants in `shared/AGENTS.md`.
<!-- SECTION:DECISION:END -->

## Consequences

<!-- SECTION:CONSEQUENCES:BEGIN -->
A security-touching one-file change owes one `spec-reviewer` run; no new agent or skill pack is installed; the trigger list is pinned by `tests/rig-security-rules.test.mjs`.
<!-- SECTION:CONSEQUENCES:END -->

## Alternatives

<!-- SECTION:ALTERNATIVES:BEGIN -->
A `security-reviewer` agent (cost: an extra launch per review round, overlap with S3 and T9, reverses the TASK-11/TASK-25 removal of the extra reviewer); no carve-out (cost: one-file auth and secret changes get no reviewer); keeping the playbook to one source (cost: the sources the playbook names add distinct rules).
<!-- SECTION:ALTERNATIVES:END -->

