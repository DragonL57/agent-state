---
id: TASK-81
title: Harden shared pi and Vibe rendering
status: In Progress
assignee:
  - '@thelong'
created_date: '2026-12-26T04:24:55Z'
updated_date: '2026-12-26T17:18:00Z'
labels: []
dependencies: []
priority: high
type: bug
ordinal: 76000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
After the local fast-forward of main to 456081e, read-only audits and isolated probes reproduced shared-feature defects: JSON boolean/number equality hides drift; a file-valued selected home permits partial combined writes; an aliased unselected home can be pruned; and derived Vibe instructions require unavailable cross-model review, bypass commit approval, use unsafe prune homes, and target the wrong prune source. Fix the renderer and derived overlay with regression tests and matching docs. Real-home sync, commit, and push remain separate owner-approval gates.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 JSON merge and drift use recursive JSON-type equality: booleans differ from numbers, numeric 1 and 1.0 remain equal, and additive and nested cases are covered
- [ ] #2 Selected home roots and every existing ancestor are validated as directories before any write; missing directories remain creatable and combined refusal leaves all homes unchanged
- [ ] #3 Every configured pi and Vibe home path, including unselected overrides and implicit defaults, is distinct and non-nested across direct render and apply entry points; unselected sentinels survive
- [ ] #4 All derived outputs record cross-model refutation as UNVERIFIED when model selection is unavailable and contain no mandatory different-model instruction
- [ ] #5 All derived outputs require fresh explicit owner approval of the current exact manifest before every commit and contain no commit-without-approval directive
- [ ] #6 Derived prune sync and replay blocks use scrubbed, pairwise distinct non-nested temporary HOME, runtime VIBE_HOME, pi and Vibe render paths, avoid live credentials, and edit the rule's owning source
- [ ] #7 Docs, specification, and changelog match the fixes; focused red-green tests, npm run check, isolated runtime and profile checks, root-inclusive pi baseline, and isolated pi,vibe sync and check pass on the frozen tree
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
```text
Goal: Make the merged pi/Vibe renderer safe and make every derived Vibe instruction match its actual transport and approval boundaries.
Scope: Fix the reproduced renderer and derived-content defects with focused regression tests and current docs.
Requirements: TASK-81 AC1-AC7; preserve canonical pi instructions, numeric compatibility, and host-only files.
Files: tools/state.py and renderer tests; vibe/overlay.json and derived-content tests; rendering/security/spec docs and CHANGELOG.md.
Units and waits: R renderer, then C derived content, then D docs; C executes the changed manager, and D documents the frozen result.
Routed playbooks: workflow, debugging, testing, security, design, architecture, docs, writing, review, parallel; agent-state skill.
Defaults: booleans differ from numbers while numeric 1 and 1.0 remain equal; only selected roots gain directory-type checks; every configured path gains relationship checks; Vibe-only wording stays in the overlay.
Out of scope: push, real-home sync, closing older tasks, porting extensions/workflows/other skills, historical rewrites, broad refactors, new dependencies, mandatory same-model substitutes.
Risks: all-path relationship checks reject some custom nested layouts; exact overlays fail loudly; generic same-model review and real-home runtime remain limited.
Checks: focused red-to-green tests, direct/apply probes, npm run check, isolated runtime/profile and pi-baseline checks, isolated pi,vibe sync/check, derived read-back scans, git diff --check.
```

## Evidence and scope

Local `main` fast-forwarded from `4f294ac` to `456081e` with no conflicts. The existing suite passed 569 tests and an isolated combined render produced 168 pi files and 15 Vibe files with a clean check.

Isolated probes reproduced three renderer defects:

1. `True` and `1` compare equal in merge/drift logic, including additive-list membership.
2. A regular-file Vibe home validates in a combined plan; pi writes before Vibe fails.
3. Selecting Vibe while the unselected pi override aliases Vibe's owned `agents/` directory deletes a sentinel `auth.json`.

Plan review also identified two unprotected variants: direct `render_pi`/`render_vibe` and `apply_selected_plans` bypass selector-only validation, and a regular-file ancestor of a later home can cause the same partial write. Derived-output inspection confirmed four instruction conflicts: unavailable cross-model review is mandated, commit language bypasses exact-manifest approval, prune commands omit a scrubbed distinct runtime home, and prune removes from `vibe/HARNESS.md` while claiming to test a contract rule.

## Architecture and security sketch

A shared validation context will contain the clone root and both configured host paths. Selected paths still resolve through `home_for`, preserving its selected-only `AGENT_STATE_TEST` override requirement. The other host resolves its explicit override or implicit default without acquiring that selected-only requirement. Implicit defaults participate in relationship checks.

Selected roots and every existing ancestor must be directories; genuinely missing directories remain valid. Unselected paths receive clone/home and equal/ancestor relationship checks, not a new independent directory-type refusal. Every configured pair must be distinct and non-nested.

Renderer-built `RenderPlan` objects will carry that context. `apply_selected_plans` will revalidate the complete context before any write and reject mixed contexts. Legacy manually built plans receive a fresh context from the current clone/environment. `render_pi` and `render_vibe` will route through the same apply boundary as `cmd_sync`, so direct helpers cannot bypass the checks.

A small `_json_equal` helper will compare JSON type categories recursively. Booleans are distinct from numbers; numbers retain numeric equality, so `1` and `1.0` remain equal. Objects, arrays, strings, numbers, booleans, and null retain their JSON types. `_merge_additive` and `_merge_stale` will share this helper.

Trust boundaries are CLI environment/path overrides and tracked JSON sources. Protected assets are both homes, especially unselected host-only files. Sinks are JSON merge writes, file creation, and owned-tree pruning. Tests use fake sentinels only and never read credentials. Negative paths cover nested boolean/number mismatches, regular-file roots and ancestors, equal/nested selected and unselected paths, direct helpers, apply-boundary context changes, and malformed overlays.

## Units and steps

### R — renderer safety

Files: `tools/state.py`, `tests/state.test.mjs`, `tests/vibe-state.test.mjs`.

1. Add failing regressions for `true`/`1`, `false`/`0`, and numeric `1`/`1.0`, nested in objects and arrays, across additive membership, replacement drift, and merged-object drift.
2. Add failing combined-sync cases for a regular-file selected root and a regular-file ancestor. Assert the earlier home is byte-for-byte untouched. Add positive missing-selected-home creation controls and pi-only/vibe-only controls with the other override absent.
3. Add direct `render_pi`/`render_vibe` and `apply_selected_plans` cases for unselected equal/nested overrides and context changes. Assert fake unselected sentinels and every selected home remain unchanged on refusal.
4. Run the focused tests and record the expected failures.
5. Implement recursive JSON-category equality and share it between additive membership and drift.
6. Implement the shared validation context, selected root/ancestor checks, all-configured-path relationship checks, and common apply-boundary revalidation. Route direct render helpers through it.
7. Run the focused tests and all original and reviewer-added reproductions.

R remains one file-owned write unit because its behaviors share `tools/state.py`. Its review is split by behavior into JSON, home-shape, and cross-host batches. Measure added plus deleted lines at each landed review boundary and keep each batch below 400 lines. Stop for an owner scope decision on overflow rather than adding reviewers or dispatching an over-cap batch.

### C — derived Vibe instructions

Files: `vibe/overlay.json`, `tests/vibe-agents.test.mjs`.

1. Add failing read-back assertions over the contract, HARNESS, derived skill, and all twelve profiles, not only the generated manifest.
2. Change exact Vibe overlay fragments only. Canonical pi instruction files stay unchanged. Update affected verbatim read-back expectations to the approved overlaid text while retaining independent canonical-pi comparisons and every negative scan.
3. Replace every mandatory different-model directive with the actual boundary: when model selection is unavailable, cross-model refutation is UNVERIFIED. Do not mandate a same-model substitute; an optional substitute needs separate owner direction.
4. Inventory and replace every derived commit-granting fragment, including Git hygiene, automatic upgrades, final handoff, observations, and the derived skill's daily workflow. Require fresh explicit owner approval of the current exact manifest before every commit. Preserve unrelated “without asking” wording for reversible work.
5. Replace prune sync and replay blocks with `env -i` commands using pairwise distinct, non-nested temporary `HOME`, runtime `VIBE_HOME`, `AGENT_PI_HOME`, and `AGENT_VIBE_HOME` paths. Sync and replay in one A/B tree share render homes but use a separate runtime home; the two trees use separate path sets. Include cleanup and remove any live-auth copy instruction.
6. Make prune name the rule's owning source and edit that same file: `pi/AGENTS.md` for a contract rule or `vibe/HARNESS.md` for a Vibe procedure rule.
7. Assert actual command blocks and all derived outputs. Negative scans reject unavailable-model mandates, every commit bypass, shared or nested runtime/render paths, live credential copying, and a hard-coded wrong prune source.

### D — current docs and release note

Files: `docs/rendering.md`, `docs/security.md`, `backlog/docs/specs/vibe-host.md`, `CHANGELOG.md`.

1. Document JSON-category equality, selected root/ancestor validation, implicit-default and unselected-override relationship checks, and direct/apply enforcement.
2. Align the authoritative Vibe specification with the derived approval, transport, and prune behavior.
3. Add the TASK-81 Unreleased changelog entry.
4. Review D as its own under-400-line batch and run the complete frozen-tree verification matrix.

## Defaults and limits

Numeric `1` and `1.0` remain equal; only JSON type-category confusion is fixed. Missing selected directories remain valid. Existing non-directory refusal applies to selected roots and their existing ancestors, not as a new independent restriction on an unrelated unselected path. Every configured path, including implicit defaults and unselected overrides, must be distinct and non-nested. This intentionally rejects some previously accepted custom layouts.

Vibe wording fixes stay in `vibe/overlay.json`; canonical pi instruction files do not change. No mandatory same-model probe is added. Cross-model evidence remains UNVERIFIED when the transport cannot select another model.

No real-home sync, commit, or push is authorized by this plan. Those actions need fresh explicit owner approval of the exact current manifest. No older task is closed and no historical record is rewritten. Generic same-model reviewers are a recorded substitution.

## Verification

Done when: focused regressions fail before the fix and pass after it; all original and reviewer-added probes refuse before writes; `npm run check` passes; isolated installed-Python profile/runtime checks pass; root-inclusive pi baseline comparisons cover bytes, modes, root mode, and missing/extra entries for omitted and explicit-pi selectors; canonical `extensions`, `pi`, `.rig`, and `pi/HARNESS.md` preservation checks pass; and an `env -i` temporary-home `AGENT_STATE_HOSTS=pi,vibe` sync and check pass with 168 pi files and 15 Vibe files.

Run the complete matrix again after the last edit on the frozen tree. Run `git diff --check`, inspect every changed file, verify derived output contains no unexpanded include or unavailable capability claim, and confirm the real homes were not written by test commands. Measure every review batch at its landed revision and keep it below 400 changed lines.

### Graph

```rig-graph
R | files=tools/state.py,tests/state.test.mjs,tests/vibe-state.test.mjs | waits=none | check=node --test tests/state.test.mjs tests/vibe-state.test.mjs | isolation=shared | turns=50
C | files=vibe/overlay.json,tests/vibe-agents.test.mjs | waits=R | check=node --test tests/vibe-agents.test.mjs | isolation=shared | turns=50
D | files=docs/rendering.md,docs/security.md,backlog/docs/specs/vibe-host.md,CHANGELOG.md | waits=C | check=npm run check | isolation=shared | turns=30
```

Fan-out: R first; C after R; D after C, because derived tests execute the changed manager and docs must describe the frozen result.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Plan review round 1: spec-reviewer, taste-reviewer, and security-reviewer all returned changes needed. Accepted revisions: preserve numeric 1/1.0 equality while distinguishing booleans from numbers; limit directory-type refusal to selected homes and their existing ancestors; check unselected configured overrides only for path relationships; do not mandate a same-model substitute for cross-model refutation; cover every derived commit-approval fragment and all derived outputs; protect direct render/apply entry points and non-directory ancestors; add frozen-tree preservation and per-behavior review budgets. Reviewer turns/minutes were not reported; no timeouts were reported. Generic Explore substitution and unavailable cross-model refutation remain recorded limitations.

Plan review round 2: spec, taste, and security again returned changes needed. Final accepted revisions: bind validation context to explicit root/home, selected hosts, every plan target, and current-environment freshness; refuse stale, mixed, mismatched, unconfined, or unbindable legacy plans; preserve explicit direct-helper homes without new ambient requirements. Resolve prune ownership through derivation provenance (canonical source, included playbook, host HARNESS, or exact overlay fragment) and attach each rendered A/B tree to its separate runtime home with a positive load assertion. Split work into serial JSON/home-shape/cross-host and transport/approval/prune packets with measured under-400 write and review batches. Spec reported 7/8 turns and no timed-out commands; other round-2 turn/minute reports were not supplied. No third verdict round is allowed.

Stopped: plan-review must-fix cap reached after two fail marks at 2026-12-26T04:31:00Z and 2026-12-26T04:35:01Z; riglog next reports "TASK-81: stopped; plan-review must-fix cap reached." Options: create a fresh owner-requested task carrying the revised plan and evidence, or stop with the completed local merge. Next: owner decision. No source fixes, real-home sync, commit, or push has been performed; local main is fast-forwarded to 456081e and the only worktree change is this new untracked TASK-81 record.

Superseded by decision-20 on 2026-12-26: the owner replaced the renderer-based product with a plain-Markdown framework. Archived as obsolete, not completed.
<!-- SECTION:NOTES:END -->
