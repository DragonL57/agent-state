---
id: doc-1
title: Vibe host rendering
type: specification
created_date: '2026-12-25T13:29:00Z'
updated_date: '2026-12-26T16:34:00Z'
---
# Vibe host rendering

Authoritative product specification for the derived Mistral Vibe host slice originated in TASK-76 and continues under TASK-82. TASK-76 and TASK-77 remain stopped/incomplete historical records; TASK-78 remains historical port context with its task record unchanged; TASK-82 owns current completion. Renderer criterion IDs and priority are owned by TASK-82 AC1-AC7; focused throughput criteria are owned by TASK-83 AC1-AC5 (both priority `high`); `doc-1` identifies this specification. `README.md` and `docs/` provide orientation and operational guidance; this specification is authoritative if wording differs. Canonical shared procedures stay in `pi/AGENTS.md`, `pi/agents/*.md`, `pi/skills/agent-state/SKILL.md`, and `.rig/playbooks/`. Vibe-specific derivation inputs are bounded to `vibe/overlay.json` and `vibe/HARNESS.md`; this spec does not reproduce canonical procedures or create a second canonical role/skill tree. Product user/job, current workaround, smallest outcome, success signal, and failure path are owned by TASK-82's Evidence and product sketch and continuation plan; TASK-76/TASK-77/TASK-78 remain history and this specification does not duplicate them.

TASK-83 AC1-AC5 owns the focused throughput budget contract and its product sketch. The user is the owner running a small task; the workaround is a declared cap; the smallest outcome is one main-session behavior with mandatory plan and diff spec reviews; success is Done when inside the cap; budget exhaustion stops for an owner scope decision.

## Goals

- Derive an opt-in Mistral Vibe host from the one canonical rig source through exact overlays and one shared renderer (`tools/state.py`), leaving pi rendered output byte-for-byte unchanged.
- Render a derived Vibe contract (`AGENTS.md`), host procedure (`HARNESS.md`), exactly twelve TOML subagent profiles, and one derived `agent-state` skill into a selected Vibe home.
- Validate every selected plan before any write, with combined no-write refusal across homes.
- Preserve pi behavior, pi sensitive paths, and the `extensions/` tree exactly.

## Non-goals

- Real-home sync/cutover remains outside the standing TASK-82 scope. One bounded exception was separately owner-approved and completed for Vibe only at revision `3843b3dd98a0363910b2cbb9290f50062e3b72b85f853e3e6302f0ee4bfb8309`: 15 files rendered into `/home/thelong/.vibe`, pi was not synced, and no commit or push occurred; it remains TASK-78 history. Any further real-home sync or cutover requires fresh explicit owner approval and a current owner-read manifest. No real-home manager sync occurred under stopped TASK-76/TASK-77; `AGENT_STATE_TEST=1` test/renderer processes always use temporary homes.
- No saved pi workflow JavaScript port; Vibe orchestration uses direct `agents.spawn`/`agents.send_message` through `run_typescript`.
- No skills beyond `agent-state`; no transcript metrics, integrations, or effective shell-permission proof.
- `extensions/` and every pi extension capability (pi-state, pi-compact-at, websearch, and all others) are entirely excluded: zero-diff, not ported, and never claimed as available on Vibe.
- No new dependencies: stdlib `tomllib` plus a small fixed-schema TOML encoder only.

## Host selector contract

- `AGENT_STATE_HOSTS` selects render targets under a closed, order-sensitive contract: unset selects pi only; `pi` selects pi; `vibe` selects Vibe; `pi,vibe` selects both — in that order. `vibe,pi` is malformed and refused before writes.
- Set-but-empty or whitespace-only values, empty items (`pi,,vibe`), duplicates after trimming, unknown names, wrong-order values (`vibe,pi`), and other malformed values are errors before any write. Surrounding whitespace on a non-empty name is trimmed.
- `AGENT_PI_HOME` and `AGENT_VIBE_HOME` override the corresponding homes (defaults `~/.pi/agent` and `~/.vibe`). An `AGENT_VIBE_HOME` override never opts in Vibe; only the selector does. `VIBE_HOME` is the Vibe runtime home, distinct from the render override.
- Unselected homes and their `config.json` stay untouched.
- With `AGENT_STATE_TEST=1`, every selected home override must be set; test/renderer processes use temporary `HOME`, `VIBE_HOME`, `AGENT_PI_HOME`, and `AGENT_VIBE_HOME` and are never pointed at the owner's real homes. The separately approved Vibe-only real-home sync was a manager cutover, not an `AGENT_STATE_TEST=1` test/render, and had `AGENT_STATE_TEST` unset.
- Equal or ancestor-nested homes, and clone/home nesting in either direction, are refused before writes for every configured pi/Vibe path, including implicit defaults and unselected overrides. Selected roots and existing ancestors must be directories; missing selected directories remain creatable, while unselected paths receive relationship checks only.
- `hosts` remains a usage error. `info` prints `state:`, one line per selected home (`pi:` or `vibe:`), and `origin:`.

## Derived render map

| Vibe home path | Source | Derivation |
| --- | --- | --- |
| `AGENTS.md` | `pi/AGENTS.md` | Include expansion, simultaneous exact contract overlays from `vibe/overlay.json`, then `{{AGENT_STATE}}` resolution. |
| `HARNESS.md` | `vibe/HARNESS.md` | Small host header plus ordered canonical includes; include expansion, focused harness overlays, and token resolution. A missing source prunes the home copy only when no harness overlay fragments target it; targeting fragments refuse before any write. |
| `agents/<role>.toml` | `pi/agents/<role>.md` | Strict frontmatter read, include expansion, exact role overlays, tool mapping, fixed-schema TOML encode + reparse. Twelve profiles. |
| `skills/agent-state/**` | `pi/skills/agent-state/**` | Exact skill overlays; the only derived skill. |

Owned trees in the Vibe home: `agents/` and `skills/agent-state/`, plus the mapped `AGENTS.md` and `HARNESS.md` leaves. Orphans are pruned only inside owned trees; unknown root files and all host-only files survive. Source or owned-tree symlinks abort before writes; a mapped leaf symlink is replaced without touching its target.

## Canonical content and overlay invariants

- Canonical shared content is `pi/AGENTS.md`, `pi/agents/*.md`, `pi/skills/agent-state/SKILL.md`, and `.rig/playbooks/`. Vibe-specific derivation inputs are only `vibe/overlay.json` and `vibe/HARNESS.md`; they are bounded inputs, not a second canonical role/skill tree. Canonical pi content is never edited to make the Vibe mapping fit, and no Vibe overlay flows back into pi output.
- `vibe/overlay.json` carries exact old/new fragments, tool mapping, and the skill allowlist. Every old fragment must match exactly once in the expanded source; old fragments must not overlap; replacements apply simultaneously in original-position order and replacement text is never rescanned.
- `vibe/HARNESS.md` is a small host header plus canonical includes; it owns the Vibe procedure and the standing sensitive-path route.
- Overlay drift (no match, duplicate match, overlap, unknown key) fails loudly before any write.
- Pi serialization is unchanged: the original expanded Markdown. Vibe serializes only derived domain objects.

### Overlay target identity and refusal contract

- Target identities are canonicalized once and must remain unchanged on a second normalization. A changing multi-segment identity is refused before registration or emission, so a target cannot register under one identity and emit another.
- Terminal repeated prefixes (`pi/pi`, `skills/skills`, `pi/skills/skills`, and backslash equivalents) refuse across top-level collections, generic mapping and `path`/`file`/`target` lists, grouped forms, and direct helpers, including `normalized=True`. Refusal occurs before target registration or any home write.
- Grouped compositions with repeated-prefix provenance refuse. A composition without that provenance, such as `agent-state` + `pi`, remains valid; child-within-outer and nonterminal grouped repeats remain valid.
- Preserved forms are bare `pi` and `skills`, asymmetric `skills/pi`, valid forms such as `pi/agent-state`, `skills/agent-state/SKILL.md`, and `pi/skills/agent-state/SKILL.md`, already canonical names passed through internal `normalized=True` registration, exact identical generic field+raw-target repeats, validly named empty groups including bare-name empty groups, wildcard/no-fragment behavior, the implicit `skill` grant, and current `tools`/`enabled_tools` compatibility with the four-key profile schema.
- Raw collection/mapping owner diagnostics and normalized generic-list `normalized_target(raw_target)` owner wording are intentionally distinct. Clone confinement, canonical-target validation, LF-only frontmatter with exact body preservation, profile `str | bytes` handling, and isolated `cleanEnv` HOME behavior remain required.

## Shared renderer hardening

- JSON-category equality is recursive across additive membership, replacement, explicit stale-base, and merged-object drift. Booleans differ from numbers, including nested values, while numeric `1` and `1.0` remain equal.
- Direct render helpers bind their explicit root/home and operation host without acquiring a new ambient-home requirement. Every configured path, including unselected overrides and implicit defaults, stays distinct and non-nested; selected root/ancestor directory checks leave missing directories creatable.
- `apply_selected_plans` and the direct helpers share sealed context freshness, exact action/target manifests, current parent/leaf/tree shapes, dynamic prune candidates, raw relative tree-file/directory keys, and current JSON merge-base fingerprints. A token bound to the validated batch is required before `_apply_plan`; stale, mixed, mismatched, retargeted, unconfined, or unbindable plans fail before writing. Raw private helpers are not a supported public boundary, and mid-apply I/O races remain non-transactional and reported.

## Orchestration transport

Saved pi workflow JavaScript (`plan-swarm`, `build-review`) is not ported. Derived Vibe output replaces `SubagentWorkflow` invocation with direct named-child orchestration: `agents.spawn` and `agents.send_message` through `run_typescript`, with the orchestrator computing wait-ordered waves from the validated `### Graph` and scheduling them itself. No saved workflow, automatic scheduler, host queue, or automatic spawn isolation is claimed.

Current spawn has no model-selection argument, so cross-model refutation is UNVERIFIED. Derived contract, HARNESS, skill, and all twelve profiles record that limitation and any actual substitution; no different-model route or mandatory same-model substitute is claimed.

### Focused throughput budgets (TASK-83)

Focused Vibe plans declare `Host: vibe` and `Budget: mode=standard|focused, children=N, reviews=N, corrections=N, turns=N, minutes=N` in the opening readiness card. `check-plan` requires positive values, children at least reviews plus corrections, graph-turn sums within Budget turns, and focused caps children=4, reviews=2, corrections=1, turns=40, minutes=30. Focused graphs naming any path in the `vibe/HARNESS.md` owner-read list are refused; standard mode and plans without the pair keep existing behavior.

Focused work defaults to the main session, keeps mandatory plan and whole-diff spec reviews, permits at most one implementer and one delta correction, and captures observations without automatic upgrades or new tasks. Notes-only closeout does not rerun unchanged checks. Actual spawn counts and one-behavior classification are orchestrator-reported; host enforcement and live speedup remain UNVERIFIED.

## Role profiles

Exactly twelve profiles compile from the twelve canonical cards: `implementer`, `scout`, `planner`, `plan-critic`, `review-coordinator`, `spec-reviewer`, `taste-reviewer`, `test-reviewer`, `docs-reviewer`, `uiux-reviewer`, `security-reviewer`, `performance-reviewer`.

Each profile is fixed-schema TOML with exactly four keys: `description`, `agent_type`, `enabled_tools`, `instructions`. `agent_type` is always `"subagent"`. No model, thinking, or pi extension keys are emitted. The encoder emits deterministic TOML basic strings and reparses; round-trip fixtures assert exact domain-object equality, not merely successful reparsing.

Tool matrix (static allowlist, not effective shell-permission proof):

| Role | enabled_tools |
| --- | --- |
| `implementer` | `read_file`, `bash`, `write_file`, `edit`, `skill` |
| all eleven other roles | `read_file`, `bash`, `skill` |

Canonical declared tools map through `DEFAULT_VIBE_TOOL_MAP` plus overlay role maps: `read` -> `read_file`, `bash` -> `bash`, `write` -> `write_file` + `edit`, `edit`/`replace`/`replace_match`/`insert` -> `edit`, `grep`/`find`/`ls` -> `bash`, `skill` -> `skill`; `websearch`, `webfetch`, `todo`, `codemode`, and `mcp__*` map to no Vibe tool. `skill` is always present. An empty mapped allowlist is refused because it would grant every tool.

Instruction-limit ownership is split and must not be conflated:

- The render schema (the renderer's fixed-schema reparse) and the installed local-harness `DeclaredAgentTypeProfile` validator own the 65,536/65,537-character instruction boundary: 65,536 expanded characters pass, 65,537 fail.
- Installed `AgentProfile.from_toml` and `AgentRegistry` discovery are separate runtime checks (`config_error is None`, registry override application); they are not the length enforcer.

## Excluded skills and extension exclusion

- Only `agent-state` is derived. `browser-sessions` is excluded (pi MCP/`PI_CHROME_TARGET`); `verify-app` is excluded (depends on `browser-sessions`); `agentic-system-design`, `instruction-craft`, `project-knowledge`, `grilling`, and `apple-design` are excluded from this minimal first surface, not declared unusable. Excluded skills have no route or reference in any derived output.
- Extension exclusion is owned by [Non-goals](#non-goals); no second normative copy is maintained here.

## Runtime evidence and UNVERIFIED items

- Vibe 3.2.9 is the only runtime evidence target. All other Vibe versions are UNVERIFIED.
- Effective shell permissions are UNVERIFIED: `enabled_tools` is a static allowlist, and `bash` means effective read-only enforcement is not proven.
- `agents.spawn` currently has no turn, model, or isolation argument; budgets stay in the brief, are self-enforced, and actual turns are reported.
- Saved workflows, other skills, transcript metrics, integrations, and background integration are excluded from this port and UNVERIFIED; any future slice requires a new task and fresh explicit owner approval. Real-home cutover remains outside standing TASK-82 scope. The single Vibe-only exception remains recorded as TASK-78 history; any further real-home cutover requires a fresh explicit owner-approved change and current owner-read manifest. Temporary-home evidence does not authorize real-home access.
- Host-managed Vibe session logging may write under the real `~/.vibe` independently of test/renderer processes; no claim is made that no real-home write of any kind occurred, and those logs are not inspected.

## Derived instruction and replay boundaries

- Derived read-back covers the contract, HARNESS, skill, descriptions, and all twelve profile instruction bodies. Every commit-granting fragment requires fresh exact-manifest owner approval; reversible-work controls and non-grant tree/SHA references remain intact. Upgrade and resolution-moves commits require separate approvals, observation staging binds the approved upgrade SHA, workspace recovery creates from an approved base SHA, and worktree merge/cherry-pick integration requires both action and commit approval while push stays separate.
- Prune ownership follows provenance rather than a hard-coded two-file mapping: canonical contract/source, included canonical playbook through HARNESS, host-`vibe/HARNESS.md`-only text, or exact overlay-only contract/role/skill wording. Shared canonical edits are intentional shared changes only; otherwise the Vibe-only overlay owns the edit. Rendered output is never edited, and unrelated canonical and rendered outputs stay preserved.
- Replay uses actual `env -i` blocks with `PATH`, `AGENT_STATE_TEST=1`, explicit clone and `pi,vibe` selector, separate A/B path sets, and pairwise distinct non-nested temporary `HOME`, runtime `VIBE_HOME`, `AGENT_PI_HOME`, and render `AGENT_VIBE_HOME`. Sync and replay share render homes but use a separate runtime home. Only derived non-secret outputs are copied, every handoff file is checked with `cmp`, identical prompts read neutral render-hash canaries, and positive plus cross-negative output assertions prove correspondence. Cleanup covers worktrees, homes, exports, and results; forced fixture removal needs separate exact-path approval whether each path is dirty or clean. Live `auth.json` and `models-store.json` are never read or copied, and live authenticated replay is UNVERIFIED.

## Security and owner-read boundary

- Sensitive paths keep every existing pi entry (`pi/AGENTS.md`, `pi/settings.json`, `pi/subagents.json`, `pi/pi-permissions.jsonc`, `pi/bin/pi`, `tools/state.py`) and add `vibe/overlay.json` and `vibe/HARNESS.md`. A change touching a sensitive path waits for the owner's own read before sync or commit. A temporary-home test render with `AGENT_STATE_TEST=1` is allowed only when the current brief explicitly requests it; this exception never applies to real-home sync or commit. Every real-home cutover and every commit requires the owner's fresh explicit approval of the current exact owner-read manifest in the current turn, including the generated derived contract/profile manifest; any later edit or manifest change requires fresh approval. No task, grant, playbook, skill, earlier approval, request to land work, or action-level approval substitutes for commit approval.
- Before staging, `snapshot` collects tracked, modified, and new-untracked candidates, refuses host-only paths before reading them, and parses every JSON/TOML candidate (including a new untracked `vibe/overlay.json` and TOML fixtures) through the JSON/`tomllib` parsers into the same `literal_secrets` check. Direct JSON/TOML candidate paths are confined to canonical root-relative paths (absolute, traversing, or non-canonical spellings are refused), and symlink ancestors and leaves are refused before reading. `HOST_ONLY` matching is root-anchored and case-insensitive: a file entry refuses the exact root name and dot-suffixed backups beside it (`config.toml.bak` and dated `config.toml.bak.*`), and a directory entry refuses the bare root directory and its contents; template suffixes `.example`, `.sample`, `.template` stay trackable. Ordinary Git backup coverage is a separate layer: root-anchored `/*.bak` in `.gitignore` ignores plain root backups (`config.toml.bak`, `hooks.toml.bak`, `trusted_folders.toml.bak`, `vibehistory.bak`, `whoami_cache.json.bak`, and lock-file `.bak` names), and the pre-existing `*.bak.*` rule, not root-anchored, ignores dated backups such as `hooks.toml.bak.20261119144853` at any depth, including nested ones; nested plain backups (`nested/config.toml.bak`, `pi/agents/worker.md.bak`) are neither Git-ignored nor `HOST_ONLY` refusals and stay trackable, as do canonical sources (`vibe/overlay.json`, `vibe/HARNESS.md`, `agents/worker.toml`, `pi/agents/worker.md`). The literal-secret scan is suffix-based and does not parse `.bak` files, so nested plain JSON/TOML backups remain outside that scan; this accepted boundary is not a claim of complete secret detection. Malformed input or a literal secret leaves the index byte-identical and never echoes the value.
- Vibe host-only files and unmapped files outside owned trees are preserved and never read for rendering or echoed in errors: `config.toml`, `hooks.toml`, `trusted_folders.toml`, `.env`, `vibehistory`, logs, sessions, locks, caches, `shell-tool/`, `worktrees/`, and plugin data. Owned-tree orphans under `agents/` and `skills/agent-state/` are pruned; unknown root files and symlink targets are not touched. No credential reads.
- Combined selected plans validate before either home is written; the apply phase remains non-transactional for mid-apply I/O errors, and that limit is reported.

## Verification requirements

- TASK-83 tests cover valid and invalid budget grammar, every focused ceiling, card placement, graph-turn sums, legacy and standard preservation, and a custom sensitive list read from `vibe/HARNESS.md`; actual host spawn enforcement and controlled wall-time improvement remain UNVERIFIED.
- Focused red/green probes cover recursive JSON categories, selected root/ancestor shapes, every configured home relationship, direct-helper binding, stale contexts and merge bases, token-checked apply, retargeted actions, and dynamic prune candidates. Every refusal asserts unchanged selected homes and fake host-only sentinels.
- Six provenance regressions cover canonical contract/source, included playbook, host HARNESS, and exact overlay contract/role/skill ownership with unrelated source and rendered outputs byte-identical. The extracted prune blocks also run with a neutral fake runtime to prove scrubbed paths, `cmp` handoffs, identical prompts, distinct render-hash canaries, credential absence, output assertions, and cleanup; this does not claim live authenticated replay.
- Derived positive and negative read-back scans cover transport limits, every commit-approval fragment, reversible-work controls, unsafe prune/replay paths, and all 27 contract/HARNESS/skill/description/profile output identities.
- The immutable 168-file pi baseline comparison is root-inclusive and covers the root mode, relative paths, bytes, modes, and explicit missing/extra entries for omitted-selector and explicit-`pi` runs, with zero differences.
- Temporary pi+vibe sync/check with a scrubbed environment (`env -i`, temporary `HOME`/`VIBE_HOME`/`AGENT_PI_HOME`/`AGENT_VIBE_HOME`, `AGENT_STATE_TEST=1`) proves both homes render and check; every render refusal case leaves both homes unchanged (render does not write the Git index), and `snapshot` separately scans tracked, modified, and new-untracked JSON/TOML before staging and leaves the index byte-identical on refusal.
- stdlib profile tests plus the isolated installed-Python runtime check prove exactly twelve profiles, `agent_type = "subagent"`, non-empty fields, exact tools, `config_error is None`, registry discovery with zero failures/issues, and override application; the 65,536/65,537 boundary is proven separately at render-schema and local-harness levels.
- Derived-content comparisons cover all twelve roles and every routed check/report format. Negative scans prove no unexpanded include, playbook/harness-contract read, excluded-skill route, or unavailable capability claim (`SubagentWorkflow`, pi launcher/settings/permissions, `PI_CHROME_TARGET`, `mcp__*`, pi browser proxy, Exa, compaction claims) appears in any derived output. The only sensitive-path scan exemptions are these four exact HARNESS declaration lines; adding any claim to one of them remains forbidden:
  - ``- `pi/settings.json`: tracked pi settings merge source.``
  - ``- `pi/subagents.json`: tracked pi subagent merge source.``
  - ``- `pi/pi-permissions.jsonc`: tracked pi permission-policy render source.``
  - ``- `pi/bin/pi`: tracked pi launcher render source.``
- `git diff --exit-code -- extensions pi .rig pi/HARNESS.md` passes: `extensions/` and canonical pi content stay zero-diff.
- After the last edit, the focused V/derived/rig suites, isolated installed-Python runtime check, `npm run check`, and selected temporary-home `python3 -I tools/state.py check` must all pass on the frozen tree with current logs. Any later edit invalidates every component and requires a rerun; this is a requirement, not a claim that an unrun check has passed.
- TASK-82 AC1-AC7 closes only with the complete frozen-tree matrix, `git diff --check`, derived-output scans, and the exact final diff plus a newly generated current owner-read manifest presented for explicit approval before any commit or real-home sync. Nothing is pushed without separate explicit approval.
