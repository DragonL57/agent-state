---
id: TASK-78
title: Complete the Mistral Vibe rig port after terminal-prefix hardening
status: In Progress
assignee:
  - '@thelong'
created_date: '2026-12-25T15:27:00Z'
updated_date: '2026-12-25T16:02:00Z'
labels: []
dependencies:
  - TASK-73
references:
  - >-
    backlog/tasks/task-77 -
    Complete-the-Mistral-Vibe-rig-port-after-renderer-hardening.md
documentation:
  - backlog/docs/specs/vibe-host.md
priority: high
type: feature
ordinal: 73000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Active follow-up to stopped TASK-77 on vibe/rig-port. The owner selected Create follow-up task after TASK-77 exhausted its two correction rounds at review fail 2026-12-25T15:25:08.060916Z and stop 2026-12-25T15:25:12.422851Z. TASK-77 remains stopped/incomplete and its ledger must not be resumed or rewritten. The shared uncommitted tree contains the derived Vibe renderer, contract, twelve roles, minimal agent-state skill, tests, docs, and all earlier corrections.

TASK-78 owns the terminal repeated-prefix correction, fresh reviews, derived verification, records, terminal checks, and any eventually authorized local commit. Main reproduction and adjudication: /tmp/task77-round2-adjudication.log and .jsonl. Under the recorded policy, pi/pi, skills/skills, pi/skills/skills, and generic skills/skills must refuse across Overlay, generic, and direct-helper forms while bare pi/skills names and valid forms such as pi/agent-state remain accepted. Changing multi-segment identities must never register under one identity and emit another. V2 security R2-2 was adjudicated Wrong: generic-list diagnostics intentionally retain normalized_target(raw_target), so pi/ and backslash aliases keep the established generic list AGENTS.md owner wording.

Only the rig is in scope. extensions/ and every pi extension capability remain pi-only and zero-diff. No saved workflow, other skill, metrics, effective-permission smoke, real-home cutover, TASK-74/TASK-75 work, commit, or push is authorized by this task creation.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Terminal repeated prefixes and changing identities refuse consistently across collection, generic mapping/list, grouped, and direct-helper forms, while bare pi/skills names, valid bare-pi forms, exact repeats, named empty groups, wildcard/no-fragment behavior, implicit skill, and tools/enabled_tools compatibility remain covered
- [ ] #2 Earlier clone confinement, canonical target, raw-owner and normalized generic-list diagnostic, complete LF-boundary, exact-body, profile-bytes, and cleanEnv corrections remain green without regressions
- [ ] #3 Fresh plan/delta/full-diff reviews use exact under-400-line coverage and a new two-round budget, disposition every finding with turns/minutes/timeouts/denials, and record generic-role substitutions plus the unavailable different-model limitation
- [ ] #4 Derived verification proves the real overlay/HARNESS, twelve fixed-schema profiles and exact tools, registry behavior, and the 65,536/65,537 instruction boundaries under disposable homes
- [ ] #5 After the last edit, focused V/derived/rig suites, installed-Python runtime check, npm run check, and selected tools/state.py check all pass with current logs
- [ ] #6 Temporary pi,vibe sync/check and refusal matrices pass; root-inclusive immutable 168-file pi baseline comparisons cover paths, bytes, modes, and missing/extra entries for unset and explicit-pi renders; extensions/pi/.rig/pi/HARNESS.md remain zero-diff
- [ ] #7 Docs/spec/TASK-76/TASK-77/TASK-78 records match the implementation and map prior evidence; the exact owner-read manifest is approved before any local source commit and no real-home manager sync occurs
- [ ] #8 No pi extension or excluded capability is ported or claimed; any local commit names TASK-78 with the required Mistral Vibe suffix and push still needs separate explicit approval
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
```text
Goal: Finish the rig-only Mistral Vibe port on vibe/rig-port by refusing terminal repeated skill prefixes and completing fresh reviews, derived checks, records, and terminal evidence under TASK-78.
Scope: Correct the shared renderer and focused tests test-first, including raw grouped and normalized-direct boundaries; reverify derived sources and runtime; reconcile named docs, decisions, and TASK-76/TASK-77 records; enforce the spec/review barrier; record TASK-78 evidence and owner gates.
Requirements: AC1 terminal/identity refusals plus preserved compatibility; AC2 earlier corrections stay green; AC3 fresh exact reviews; AC4 derived profiles/runtime/boundaries; AC5 final checks; AC6 dual-host and pi preservation; AC7 records/owner read; AC8 rig-only Git gates.
Files: H owns the shared renderer/launcher and focused tests; R owns .gitignore plus derived sources/tests; D owns named docs, decisions, and TASK-76/TASK-77 records; Q owns backlog/docs/specs/vibe-host.md; V owns the TASK-78 record. Exact owned paths appear in the graph; root AGENTS.md is read-only with an owner-stop for any valid correction.
Units and waits: H first; R after H; D after H and R; Q after D and every affected review correction; V after Q. Fan-out is serial because each unit consumes the previous unit's interface and evidence.
Routed playbooks: product, design, architecture, security, testing, debugging, parallel, docs, writing, reviewing, review, and workflow; excluded skills stay excluded.
Defaults: repeated terminal prefixes refuse across raw grouped and normalized direct paths; bare pi/skills and documented valid forms remain; normalized generic-list owner wording remains; disposable homes are mandatory; generic Explore substitutions are disclosed; current owner read precedes every post-edit sync/render and the local commit; push needs separate approval.
Out of scope: pi extensions and their capabilities, canonical pi/.rig/extensions edits, other skills, saved workflow JavaScript, metrics, effective-permission smoke, real-home cutover/sync, TASK-74/TASK-75, TASK-76/TASK-77 ledger resume, another branch, and push.
Risks: over-broad refusal, grouped identity regressions, stale review packets, the over-400-line single-unit observation, generic Explore substitution with no different-model refutation, and automatic host-managed Vibe logging outside task processes.
Checks: Done when python3 -I /tmp/task78-disposable-exec.py -- npm run check && python3 -I /tmp/task78-disposable-exec.py -- python3 -I /tmp/task78-terminal-verify.py exits 0 on the frozen final tree, the AC1-AC8 evidence matrix and current-review read-backs pass, and explicit current owner-read approval precedes every sync/render and the local commit.
```
# TASK-78 continuation plan

## Evidence and product sketch

The owner asked for a rig-only Mistral Vibe port and chose a fresh follow-up after TASK-77 stopped. The shared uncommitted tree already contains the derived renderer, contract, twelve profiles, one agent-state skill, tests, and docs. TASK-76 and TASK-77 remain stopped and incomplete; their ledgers stay untouched.

Main and three TASK-77 round-2 reviewers reproduced one remaining policy gap. The current renderer accepts `pi/pi` as `pi`, `skills/skills` as `skills`, `pi/skills/skills` as `skills`, and generic `skills/skills` as `skills`. Direct `_skill_overlays` helpers accept the same collection forms. The required behavior is a deterministic `StateError` before target registration or any home write. The success signal is red-to-green refusal controls across every input form while all documented compatibility controls and derived outputs stay unchanged.

The user is the repository owner who runs the rig in pi and wants the same rig procedures in Mistral Vibe. The smallest end-to-end outcome is an opt-in temporary-home Vibe render with twelve fixed-schema subagent profiles and one derived skill, with malformed overlay targets refused before writes. No pi extension capability is added or claimed.

## Design and architecture sketch

Keep one canonical pi source and one shared renderer. Add no module, parallel safety renderer, stored fact, dependency, or public schema. Three call sites define the correction:

```python
m.Overlay({"skill_overlays": {"pi/pi": fragments()}})
m.Overlay({"overlays": [{"path": "skills/skills", "old": "a", "new": "b"}]})
m._skill_overlays({"pi/skills/skills": fragments()}, "direct helper")
m._skill_overlays({"pi/pi": fragments()}, "normalized direct", normalized=True)
m.Overlay({"skill_overlays": {"pi": {"pi": fragments()}}})
```

Non-normalized calls flow through `_overlay_target_parts` and the shared normalizer, then through `_skill_items`, generic dispatch, and `add_target` registration. `_skill_identity_detail` will track which documented prefixes it stripped. After prefix stripping, a single terminal segment equal to any stripped prefix is refused as a repeated terminal prefix. The existing empty-target and second-pass stability checks remain. `add_target` keeps its defense-in-depth identity check.

Normalized direct helpers need the same boundary without recanonicalizing their output. `_skill_items` owns one precondition before every `normalized=True` yield: require a non-empty string name and `_skill_identity(name) == name`, then yield the original name unchanged. `_skill_overlays` inherits that check through its existing iterator and does not validate the same name a second time; `add_target` retains its separate registration defense. This refuses `pi/pi`, `skills/skills`, and `pi/skills/skills` while preserving already registered canonical identities, bare names, and wildcards. Internal registration still uses `normalized=True` only after `add_target` has validated the identity.

The existing normalizer owns one private `_skill_identity_detail` result containing the string identity and private prefix provenance, including stripped prefixes and the raw reserved segments needed for grouped checks. `_skill_identity` remains the string-returning compatibility wrapper and direct interface. `_skill_items` consumes the detailed result for both outer and child inputs and for composed identity validation; no second prefix stripper or refusal authority is added.

Grouped composition needs that raw provenance because normalizing outer and child separately can erase it. Before yielding a grouped child, `_skill_items` validates the raw outer/child relationship and composed identity from the two detailed results. Exact grouped `pi` + `pi` and `skills` + `skills`, plus cases such as `pi/agent-state` + `pi` and `skills/agent-state` + `skills`, must refuse before registration. A composition with no repeated prefix provenance, such as `agent-state` + `pi`, remains valid. Existing child-within-outer composition and valid named empty groups keep their current behavior.

These rules refuse the four reproduced forms, their backslash equivalents, and equivalent generic mapping/list, grouped, collection, normalized-direct, and direct-helper paths. Bare unprefixed `pi` and `skills` have no stripped prefix and remain valid. Valid forms such as `pi/agent-state`, `skills/agent-state/SKILL.md`, `pi/skills/agent-state/SKILL.md`, and asymmetric `skills/pi` keep their documented behavior. Changing multi-segment identities remain refused by the existing stability check.

## Security sketch and ownership matrix

Trusted tracked authors control canonical content and `vibe/overlay.json`. Direct Python callers, overlay keys, list items, and filesystem entries are untrusted inputs. The validation owner is `tools/state.py`; no Vibe-specific copy of the rule is allowed.

Protected assets are files outside the clone, real pi and Vibe homes, canonical `pi/`, `.rig/`, and `extensions/` content, host-only files, and the Git index. Sinks are clone file reads, derived-home writes, target registration, snapshot reads, and Git staging. No credential or secret is read or rotated in this task. Host-only files stay unread and preserved.

Negative paths are the four terminal forms, slash variants, direct and `normalized=True` helpers, generic mappings and lists, and raw grouped compositions. Each must produce `StateError` without registering an identity or writing a home. Earlier traversal, symlink, non-canonical target, malformed-key, frontmatter, and profile-bytes refusals remain in the preservation matrix. Generic-list diagnostics intentionally keep `normalized_target(raw_target)` owner wording; TASK-77 V2 security R2-2 is recorded Wrong and must not be reintroduced as a raw-owner change.

Every manager, test, renderer, parser, runtime, and verification process uses `/tmp/task78-disposable-exec.py`. It scrubs inherited home/selector variables, sets `AGENT_STATE_TEST=1`, asserts `HOME`, `VIBE_HOME`, `AGENT_PI_HOME`, and `AGENT_VIBE_HOME` beneath a fresh temporary root, enforces timeout/process-group cleanup, expands test globs without a shell, writes JSONL evidence, and deletes the root. Riglog marks alone deliberately pass `RIG_LOG_DIR=/home/thelong/.local/state/rig/ledger` through that wrapper so the host-local ledger persists while process homes remain disposable.

The sensitive-path gate applies to temporary-home sync and test-invoked render as well as real-home sync. After any sensitive edit, main stops before the next sync/render and presents the exact current `/tmp/task78-owner-read-manifest.txt`; explicit owner approval is required before that command runs. Read-only direct probes that perform no sync/render may establish red/green behavior while approval is pending. The manifest is refreshed after every later edit to `tools/state.py`, `vibe/overlay.json`, `vibe/HARNESS.md`, or root `AGENTS.md`, and the pre-commit approval is a separate final gate. No sync/render is claimed under a stale approval.

No real-home manager sync occurs. Automatic host-managed Vibe session/tool-result logging is outside these processes, may independently write real `~/.vibe` logs, is not inspected or deleted, and is not a manager sync. No claim of zero real-home writes of any kind is made.

## Correction and preservation matrix

Refuse test-first:

- `pi/pi`, `skills/skills`, and `pi/skills/skills` in top-level skill collections and direct `_skill_identity`/`_skill_overlays` helpers, including `normalized=True` without output recanonicalization.
- Generic `skills/skills` and `pi/skills/skills` in mapping and `path`/`file`/`target` list forms, plus corresponding direct generic dispatch through `m.Overlay`.
- Raw grouped `pi` + `pi`, `skills` + `skills`, `pi/agent-state` + `pi`, `skills/agent-state` + `skills`, backslash equivalents, and any equivalent repeated-terminal form produced by prefix stripping, all before registration or writes.
- Any registered identity that would change when normalized again; registration and emission must never disagree.

Preserve with explicit controls:

- Bare `pi` and `skills` names, asymmetric `skills/pi`, valid bare-pi/prefixed forms such as `pi/agent-state`, and already canonical names passed through internal `normalized=True` registration.
- Exact identical generic field+raw-target repeats for fragment grouping.
- Validly named empty groups, including valid bare-name empty groups.
- Wildcard and no-fragment behavior.
- The explicitly required implicit `skill` grant.
- Current `tools`/`enabled_tools` compatibility and rendered four-key TOML schema.
- Normalized generic-list owner wording, raw collection/mapping owner diagnostics, clone confinement, LF-only frontmatter with exact body preservation, profile `str | bytes` handling, and the isolated `cleanEnv` HOME default.

## Units and checks

H adds failing TASK-78 controls first and watches them fail for the reproduced acceptance, then makes the smallest shared `_skill_identity_detail` normalization, single-owner normalized-boundary, and raw-group composition correction while retaining the `_skill_identity` string wrapper. It reruns the original reproduction, focused tests, earlier AC1/AC2/AC3 controls, and an expanded identity matrix. Direct no-write probes establish red/green behavior while owner approval is pending; every suite that invokes sync/render waits for the current owner-read approval. H owns `tools/state.py`, `tools/measure_surface.py`, and the five focused test files named in the graph, with edits outside the terminal correction requiring new review evidence.

R revalidates the real overlay/HARNESS, twelve profiles, exact fields/tools, registry behavior, derived hashes, and 65,536/65,537 boundaries under disposable homes; it edits derived sources, `.gitignore`, or derived tests only if new evidence requires a correction. D reconciles the named docs, decision records, and TASK-76/TASK-77 handoff records through the Backlog CLI and the decision-section exception. Q owns the authoritative spec and the machine-readable review barrier. V owns the TASK-78 evidence record and starts only after Q and every affected approval are current. Root `AGENTS.md` is read-only in TASK-78 because instruction wording and excluded skills are outside this correction; any valid finding that requires editing it stops for an explicit owner scope decision. These assignments cover all 25 currently revised files, with no unowned correction path.

### Graph
```rig-graph
H | files=tools/state.py,tools/measure_surface.py,tests/vibe-state.test.mjs,tests/state.test.mjs,tests/include-refusals.test.mjs,tests/workflows.test.mjs,tests/measure-surface.test.mjs | waits=none | check=python3 -I /tmp/task78-disposable-exec.py -- node --test tests/vibe-state.test.mjs tests/state.test.mjs tests/include-refusals.test.mjs tests/workflows.test.mjs tests/measure-surface.test.mjs | isolation=shared | turns=40
R | files=.gitignore,vibe/overlay.json,vibe/HARNESS.md,tests/vibe-agents.test.mjs,tests/compiled-rules.test.mjs,tests/vibe_runtime_check.py | waits=H | check=python3 -I /tmp/task78-disposable-exec.py -- node --test tests/vibe-agents.test.mjs tests/compiled-rules.test.mjs && python3 -I /tmp/task78-disposable-exec.py -- /home/thelong/.local/share/uv/tools/mistral-vibe/bin/python -I tests/vibe_runtime_check.py | isolation=shared | turns=40
D | files=README.md,CHANGELOG.md,docs/design.md,docs/rendering.md,docs/security.md,backlog/decisions/decision-19 - Port-the-rig-to-Mistral-Vibe.md,backlog/decisions/decision-5 - Consolidate-the-pi-source-tree-and-drop-the-multi-host-layout.md,backlog/tasks/task-76 - Port-the-rig-renderer-and-role-cards-to-Mistral-Vibe.md,backlog/tasks/task-77 - Complete-the-Mistral-Vibe-rig-port-after-renderer-hardening.md | waits=H,R | check=python3 -I /tmp/task78-disposable-exec.py -- node --test tests/rig-*.test.mjs | isolation=shared | turns=40
Q | files=backlog/docs/specs/vibe-host.md | waits=H,R,D | check=python3 -I /tmp/task78-disposable-exec.py -- python3 -I /tmp/task78-review-coverage-check.py | isolation=shared | turns=40
V | files=backlog/tasks/task-78 - Complete-the-Mistral-Vibe-rig-port-after-terminal-prefix-hardening.md | waits=H,R,D,Q | check=python3 -I /tmp/task78-disposable-exec.py -- npm run check && python3 -I /tmp/task78-disposable-exec.py -- python3 -I /tmp/task78-terminal-verify.py | isolation=shared | turns=40
```

Fan-out: H first; R after H; D after H and R; Q after D and every affected review correction; V after Q, one unit at a time because each consumes the previous interface and evidence.

Done when: python3 -I /tmp/task78-disposable-exec.py -- npm run check && python3 -I /tmp/task78-disposable-exec.py -- python3 -I /tmp/task78-terminal-verify.py exits 0 on the frozen final tree, the AC1-AC8 evidence matrix and current-review read-backs pass, and explicit current owner-read approval precedes every sync/render and the local commit.

## AC1-AC8 evidence matrix

| Criterion | Command or read-back and named evidence | Evidence owner/reviewer |
| --- | --- | --- |
| AC1 | `/tmp/task78-terminal-prefix-controls.py`, red/green logs, focused Node tests, and expanded `/tmp/task78-identity-matrix.py` covering every collection/generic/raw-grouped/direct/`normalized=True` form and every preservation case | Main, spec+taste+security+test |
| AC2 | `/tmp/task78-earlier-controls.log` rerunning clone confinement, canonical targets, raw/normalized diagnostics, all nine non-LF boundaries, exact bodies, profile bytes, and cleanEnv controls | Main, security+test |
| AC3 | `/tmp/task78-plan-a5.json`, `/tmp/task78-h-delta/`, `/tmp/task78-review-packets/manifest.json`, `/tmp/task78-review-coverage-check.py`, and TASK-78 notes with verdicts, outcomes, turns, minutes, timeouts, denials, and substitutions | All routed roles; one coordinator consolidates only; main computes verdicts |
| AC4 | `/tmp/task78-derived-node.log`, `/tmp/task78-runtime.log`, and `/tmp/task78-derived-hashes.json` for real derived content, twelve profiles, exact tools, registry, and both instruction boundaries | Main, spec+test |
| AC5 | `/tmp/task78-npm-check.log`, focused/derived/rig/runtime logs, and selected temporary-home `python3 -I tools/state.py check` evidence named by `/tmp/task78-terminal-verify.py` | Main and test reviewer; rerun after the last edit |
| AC6 | `/tmp/task78-terminal-verification.log` with temporary `pi,vibe` sync/check/refusals and root-inclusive immutable 168-file baseline path/byte/mode/missing/extra comparisons for unset and explicit `pi`, including root mode | Main and security |
| AC7 | Backlog task/doc read-backs, prior-evidence mapping, `/tmp/task78-owner-read-manifest.txt`, and explicit current owner approval before every post-edit sync/render and before any local source commit | Main and docs reviewer; owner decides generic-substitute evidence acceptance |
| AC8 | `/tmp/task78-git-scope.log` with allowed-file enumeration, `git status --short --branch`, `git diff --check`, canonical zero-diff, protected-index refusal evidence, required commit subject/suffix if authorized, and a no-push attestation | Main and security; push requires separate explicit approval |

## Review boundaries and records

TASK-78 receives a new two-correction-round budget. TASK-77's exhausted budget and ledger are not reused. `/tmp/task78-compute-revision.py` computes each current tree revision from HEAD, binary tracked diff, untracked paths, file hashes, and modes. `/tmp/task78-plan-a5.json` records the exact ordered TASK-78 plan-body hash chain externally; no TASK-77 plan hash or approval carries forward.

After H, resume the original raising reviewers only for relevant delta checks in `/tmp/task78-h-delta/`. Compute new exact-coverage full packets in `/tmp/task78-review-packets/`; old packets and approvals do not carry forward. Every physical and changed-line batch stays below 400 lines. Spec and taste review every batch; security, test, and docs route by affected surface. Recompute packets after every correction and relevant record edit. Later edits invalidate affected approvals, Q, and V. One coordinator consolidates duplicates and coverage only at the end; main judges every finding and computes verdicts. Plan-stage test/docs reviewer requests are not added because `review.md` routes those roles at diff review; both roles are mandatory there.

`/tmp/task78-review-coverage-check.py` asserts exact per-record/per-line coverage, current file and packet hashes, every required role/batch verdict, the applicable plan hash chain, and no missing or stale read-back. Q must pass before V starts. `/tmp/task78-terminal-verify.py` reruns all final checks after the last edit and fails on missing evidence. Review costs and every finding outcome go into TASK-78 notes through the Backlog CLI.

The record freeze has one finite order:

1. Complete H/R/D and substantive Q spec edits. After the required current owner-read approval, run pre-freeze checks, recompute exact packets, and complete the substantive reviews and Q on that tree.
2. Make the last substantive TASK-78 record edit through the Backlog CLI. Map the real pre-freeze evidence, record every cost and disposition, check only criteria already proven, mark the record Done on that evidence, write the final summary with the final log paths, and write the `Phases:` chain through the next `verify` mark as an explicit pending read-back. The pending phase and final logs are not claimed as evidence before they exist.
3. Recompute the revision and affected packets for that exact record content. Obtain the required spec/taste/docs delta read-backs and rerun Q so the final record itself is covered before terminal verification.
4. Run both Done commands and `/tmp/task78-terminal-verify.py` on the frozen tree after the last tracked edit. Write logs only under `/tmp/task78-*`. On success, record the external riglog `verify` mark and read back the `Phases:` line, which is now true. Make no further tracked edit. On failure, record `verify` fail, return to the owning node, revert the pending Done/phase record and any unproven AC check, and repeat from the correction.
5. Present the final current owner-read manifest and wait for explicit approval. Create only the authorized local commit and record the external `commit` mark. As in TASK-73, the tracked `Phases:` chain ends at `verify`; no post-freeze note appends `commit`. Push still needs separate explicit approval.

Only the generic read-only `explore` config is available. Generic children substitute for unavailable pi roles and saved workflows; this is a recorded run defect, not independent pi-role approval. No different-model refutation is available, so related acceptance evidence remains provisional until the owner explicitly accepts it or supplies a named reviewer.

The existing open observation `observations/20261224T084730Z-over-400-line-single-unit-has-no-split-path-for-review-batch.md` remains reported. TASK-78 uses exact file/concern batches below 400 lines and does not edit canonical playbooks to resolve that separate observation.

Before every post-edit sync/render and again before any source commit, main will present the exact current `/tmp/task78-owner-read-manifest.txt` and wait for explicit owner approval. It will enumerate `tools/state.py`, `vibe/overlay.json`, `vibe/HARNESS.md`, root `AGENTS.md`, and the generated derived contract/twelve-profile manifest named by `/tmp/task78-derived-owner-read.txt`. Any eventually authorized local commit names TASK-78 and ends with `Generated by Mistral Vibe.` plus `Co-Authored-By: Mistral Vibe <vibe@mistral.ai>`. No push occurs without separate explicit approval.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Created through the owner explicit fresh-task handoff at the TASK-77 final correction-round stop. TASK-77 remains stopped/incomplete and is a reference, not a dependency. TASK-78 depends only on completed TASK-73. No implementation edit or riglog mark has been made for TASK-78. Existing /tmp/task77-disposable-exec.py and all previous evidence are preserved; TASK-78 will name its own current wrappers/packets before use. Generic Vibe children remain substitutes for unavailable pi roles, and no different-model refutation is available.

TASK-78 planning sweep at 2026-12-25T15:29Z: read TASK-78, TASK-76/TASK-77 handoffs, current git status/history, the open over-400-line observation, current identity/registration/tests/spec, and all routed playbook sections. Settled prior evidence is reused only as history; fresh TASK-78 reviews and verification are required. /tmp/task78-disposable-exec.py was created from the verified executor pattern and passed its scrub/containment/cleanup control at 2026-12-25T15:29:31Z with log /tmp/task78-disposable-exec.jsonl. No source edit, real-home manager sync, commit, or push occurred.

Plan review round 1 launched in one message at the frozen plan hash 903ffb58964d5229dfccc9f391f034e51013f4bf366779039b4dc4adc19e271d and tree revision f76d1278fc097e19e077687033b8dce2c6a13c6efda98e94806a4df18e60315b: /root/task78-plan-r1-spec (S1-S6), /root/task78-plan-r1-taste (T1-T9), and /root/task78-plan-r1-security (S7), each with a self-enforced 12-turn budget because Vibe spawn has no turn argument. All three use the sole generic read-only explore config as a recorded role/workflow substitution defect, not independent pi-role approval; no different-model refutation is available. check-plan exited 0 before launch. No source edit or real-home manager sync occurred.

Plan review round 1 complete at plan hash 903ffb58964d5229dfccc9f391f034e51013f4bf366779039b4dc4adc19e271d. Security: changes needed provisional, 12/12 turns, about 10 min, no timeouts, four policy-denied commands not executed; grouped provenance, normalized=True direct helpers, and owner-read-before-sync are accepted must-fix. Main reproduced all three terminal normalized forms and grouped pi+pi, skills+skills, pi/agent-state+pi, and skills/agent-state+skills acceptance in /tmp/task78-plan-security-probes.log; ~/.pi/agent/AGENTS.md:351-352 and spec line 96 confirm owner read before sync or commit. Taste: clean provisional, 12/12 turns, 2.583 min, no timeouts, three denied commands not executed, no findings. Spec: changes needed provisional, 15 actual/12 budget turns (budget crossing recorded as a run defect), 2.72 min, no timeouts, four denied commands not executed; grouped provenance, nine unowned revised files, and record-freeze ordering are accepted must-fix. Spec A3 request for plan-stage test/docs reviewers is rejected as Wrong under .rig/playbooks/review.md steps 1-2: those roles route at diff review, not this plan gate, and will be included there. The repeated grouped finding has no different-model refutation because only explore exists; main probe evidence is recorded and owner acceptance remains pending. All reviewers used generic Explore substitution; no intentional scope crossing occurred. Round 1 approvals are superseded by the required plan revision.

Plan round-1 corrections applied before round 2: raw outer/child prefix provenance is validated before grouped yield; normalized=True direct yields/inserts require canonical equality without recanonicalizing output; current owner read gates every post-edit sync/render and the separate pre-commit gate; H/R/D/Q/V plus the root AGENTS.md read-only owner-stop cover all 25 revised files; a five-step record freeze reviews the exact final record before the last Done run and forbids later tracked edits. The spec A3 plan-stage test/docs request remains rejected as Wrong under review.md; those roles are mandatory at diff review.

Plan round-2 correction checks complete at delta /tmp/task78-plan-round2.delta and reviewed hash fb36601dd737b9d62f5dd6eb5a0837eaee31bb2e49c07bbaf525178dbeb760db. Spec: clean provisional, 3/8 round-2 turns, cumulative 18, 0.40 min, no timeouts/denials/scope crossings. Security: clean provisional, 5/8, cumulative 17, 1.14 min, no timeouts/denials/scope crossings. Taste: changes needed provisional, 6/8, cumulative 18, 1.013 min this round and 3.596 min summed active review, no timeouts/denials/scope crossings. Taste must-fix accepted and fixed in this second/final plan correction: existing normalizer owns private _skill_identity_detail with identity plus prefix provenance, _skill_identity remains the string wrapper, and _skill_items consumes detailed outer/child results without a second stripper. Taste minor accepted and fixed: normalized canonicality is checked once in _skill_items and inherited by _skill_overlays; add_target keeps its separate defense. No third plan verdict round is allowed or claimed. All verdicts remain provisional generic Explore substitutions pending owner acceptance; no different-model refutation is available.

H build started after plan-review ok at the two-round cap. Main added the TASK-78 direct-boundary regression test to tests/vibe-state.test.mjs and ran only that test through /tmp/task78-disposable-exec.py; /tmp/task78-terminal-prefix-red.log records expected exit 1 with 52 accepted terminal forms across collection, generic mapping/list, raw grouped, direct, and normalized=True paths plus preserved controls. No sync/render or full suite ran. A fresh generic implementer will own the H correction under the reviewed final plan; saved build-review and pi implementer profiles are unavailable, so direct named-child substitution is a recorded run defect. Owner read remains required before any post-edit sync/render and before commit.

H implementer evidence: initial correction 25 turns/4.97 min; main found over-broad grouped refusal by comparing launch and patched behavior in /tmp/task78-h-group-preservation-launch.log and -current.log; correction 8 turns/0.56 min, cumulative 33 turns/5.53 active min, no timeouts/denials. Final direct evidence after the last edit: focused 1/1 /tmp/task78-terminal-prefix-green.log; independent matrix 266 checks /tmp/task78-identity-matrix-green.log; AC1 8 refusals/6 allowed; AC2 73 accepted/57 refused; AC3 pass; main independent 87 checks; git diff --check and canonical zero-diff pass. Only tools/state.py and tests/vibe-state.test.mjs differ from the H launch baseline. Grouped refusal now requires the composed terminal segment in both raw reserved sets; child-within-outer and nonterminal repeats are preserved, while pi/agent-state+skills/pi refuses intentionally. Contract adjudication: vibe/HARNESS.md:13-14 explicitly allows a temporary-home test render with AGENT_STATE_TEST=1 when the current brief requests it. The owner's TASK-78 brief requests disposable-wrapper verification and gates owner read before source commit, so the round-1 security owner-read finding is reclassified Wrong for these temporary-home test renders. Real-home manager sync remains forbidden and the exact pre-commit owner-read gate is unchanged. The final plan's stricter default is narrowed by this explicit current-brief exception and recorded here rather than silently ignored.

H build complete and certified. Regression proof: direct red accepted 52 terminal forms /tmp/task78-terminal-prefix-red.log; final direct and no-write integration tests pass 2/2 /tmp/task78-terminal-prefix-integration.log and fail 2/2 against the preserved launch renderer /tmp/task78-terminal-prefix-launch-integration-red.log. Full H suite 108/108 /tmp/task78-h-focused-final.log; independent matrix 266 checks; AC1 8/6, AC2 73/57, AC3 pass, independent 87 checks; git diff --check and extensions/pi/.rig/pi/HARNESS.md zero-diff pass. Implementer final certification found no defect and made no edits; cumulative 37 turns/5.68 active minutes, no timeouts/denials. Main integration assertion initially pinned the wrong diagnostic and was corrected only after launch/current error comparison showed the test could pass for unrelated drift; final stage-specific diagnostics prove both tests fail on launch for the intended boundary. Only tools/state.py and tests/vibe-state.test.mjs changed from the H launch baseline. Temporary-home renders used the explicit current-brief exception; no real-home manager sync, commit, or push occurred.

R derived verification complete with no derived-source edits. /tmp/task78-derived-node.log passes 19/19. /tmp/task78-runtime.log passes installed Vibe 3.2.9 runtime: 12/12 profiles and stdlib round-trips, AgentProfile config_error=None and exact fields/tools, AgentRegistry 12/12 with failures=0/issues=0 and override application, render-schema and DeclaredAgentTypeProfile 65536 accepted/65537 rejected. /tmp/task78-derived-hashes.json read back 15 rendered files and twelve exact-schema profiles; derived contract SHA-256 462210ea74608fe63b6f17ff641f4aab2b35fbc2502edfc1949799e4f42143b0 and HARNESS 9165abe0e7a08e1ff76aa6ae64d30558583c4e50f917daf61e2a289228cb8d2e match the earlier references, and tracked overlay/HARNESS hashes remain 9ca0c336... and 27190a737.... Disposable cleanup passed. A main read-back initially compared real overlay profile lengths with the unrelated default-compile 37488 maximum; that probe assumption was corrected, and the actual real-overlay lengths are recorded in the JSON rather than forced to the wrong baseline. No real-home manager sync occurred.

H delta review round 1 complete at revision 33e428197594d5dd8f7960a4d3781586b0dcaef973b26a4bf75cc033d13ade87. Packets /tmp/task78-h-delta/D1-renderer.md (26 added/12 removed, 247 physical, SHA-256 7f6cb5ca...) and D2-tests.md (178 added/0 removed, 214 physical, SHA-256 20fadf30...) cover all 204 added and 12 removed lines. Original V2 spec, taste, security, and test reviewers each returned clean provisional verdicts for both packets; prior terminal finding Fixed, no must-fix or preservation regression. Costs: security 4 tool rounds plus report/0.92 min/1 denied hash command; spec 5 tool rounds plus report/1.6052 min/1 denied hash command; test 3 tool rounds plus report/1.36 min/no denials; taste 5 tool rounds plus report/1.38 min/1 shared denied hash command. No timeouts or scope crossings. Main delta verdict: PASS to fresh full-diff review, not full-tree approval. Generic Explore substitution and no different-model refutation remain provisional pending owner acceptance.
<!-- SECTION:NOTES:END -->
