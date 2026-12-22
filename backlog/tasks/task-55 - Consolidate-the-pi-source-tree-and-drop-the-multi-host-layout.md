---
id: TASK-55
title: Consolidate the pi source tree and drop the multi-host layout
status: Done
assignee: []
created_date: '2026-12-22T01:55:00Z'
updated_date: '2026-12-22T04:09:00Z'
labels: []
dependencies: []
priority: high
type: enhancement
ordinal: 54000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The rig runs pi only after TASK-32 removed the other hosts, but the tree and docs still carry the multi-host shape: shared/ is still called portable, hosts/pi/ is a single-host directory under a plural hosts/, hosts/pi/AGENTS.append.md splits 11 pi facts from the contract, the hosts verb prints hosts: pi, package.json ships hosts/ without the contract, and drift skips rendered agents, prompts, and skills. Collapse the render source into one pi/ directory that mirrors the pi home, merge the append into the contract, rename the verb to info, make the repository clone-first, and close the drift gap for the rendered trees.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Render sources live under pi/ (AGENTS.md with the pi environment facts folded in, HARNESS.md, agents/, prompts/, skills/, settings.json, subagents.json, pi-permissions.jsonc, bin/pi); shared/, hosts/, and AGENTS.append.md are gone; no live code, doc, instruction, test, or Backlog decision file references the old paths or the hosts verb (historical Backlog tasks and past CHANGELOG entries excepted).
- [x] #2 tools/state.py drives sync and drift from one pi/ render plan: every rendered file in agents/, prompts/, and skills/ is compared including modes, orphan files/symlinks, empty orphan directories, an empty owned-tree root, and a missing expected directory are drift, sync removes or creates them, and info prints state, pi home, and origin; check, status, sync, pull, snapshot, and push keep their existing behavior outside the newly renderer-owned trees.
- [x] #3 tools/observe.py and tools/measure_surface.py point at pi/, and the contract target checks pi/AGENTS.md.
- [x] #4 package.json is a private clone-first dev manifest with files, pi, peerDependencies, peerDependenciesMeta, and pi-package/pi-extension keywords removed; package-lock.json root metadata is refreshed; CI drops the npm pack step; README no longer documents pi install or package pi declarations; .gitignore comments name the pi/ paths.
- [x] #5 Live docs and instructions use the new layout and verb: README.md, CONTRIBUTING.md, docs/design.md, docs/rendering.md, docs/security.md, pi/HARNESS.md, pi/skills/agent-state/SKILL.md, pi/skills/agentic-system-design/references/patterns.md, .rig/playbooks/{prune,workspaces,observations,review,reviewing,workflow}.md, and extensions/pi-state show info.
- [x] #6 Tests cover the new drift tree, empty-root and orphan pruning, symlink safety (including source parent components and mapped parents), missing-source rules, and info output; the full suite passes and npm run check exits 0.
- [x] #7 CHANGELOG.md carries the TASK-55 entry under [Unreleased]; observations are evaluated (brief, queue outcome, automatic-upgrade gate recorded); one local commit lands on branch task-55-pi-source-layout after the owner's sensitive-path read.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-55 plan: consolidate the pi source tree

Goal: one pi-only render source. `shared/` and `hosts/pi/` collapse into `pi/`, which mirrors `~/.pi/agent`; the 11-line `AGENTS.append.md` joins the contract; the `hosts` verb becomes `info`; `package.json` becomes a private clone-first dev manifest; and one render plan drives sync and drift across every rendered file in `agents/`, `prompts/`, and `skills/`, with orphan pruning in those three trees.

## Routes used

- `{{AGENT_STATE}}/.rig/playbooks/product.md`: verb and setup flow change plus deletion behavior in owned trees; product sketch below.
- `{{AGENT_STATE}}/.rig/playbooks/architecture.md`: module boundary for the render plan, stored facts, symlink and failure paths.
- `{{AGENT_STATE}}/.rig/playbooks/design.md`: render-plan shape, pass-through and single-use abstraction check.
- `{{AGENT_STATE}}/.rig/playbooks/docs.md`: docs rewrite, doc ownership, decision-5, and historical records.
- `{{AGENT_STATE}}/.rig/playbooks/testing.md`: failing-first tests for drift, prune, symlink safety, and `info`.
- `{{AGENT_STATE}}/.rig/playbooks/writing.md`: README, docs, CHANGELOG, decision wording.
- `agentic-system-design` and `instruction-craft` skills loaded (rig shape and contract wording change).
- `{{AGENT_STATE}}/.rig/playbooks/security.md`: the renderer writes into the pi home and maps tracked source paths; route security and spec-reviewer S7. Sketch below; the sensitive-path list mapping settles as default D8.

## Security sketch

- Trust boundary: CLI arguments and environment paths (`AGENT_STATE_DIR`, `AGENT_PI_HOME`), tracked files under `pi/`, and existing home files or symlinks under `~/.pi/agent`; `tools/state.py` validates every input before the first home write.
- Protected asset: the owner's home files (`settings.json`, `subagents.json`), the clone-inside-home boundary, and sensitive tracked files (`pi/AGENTS.md`, settings, subagents, permissions, launcher, `tools/state.py`); owner-only filesystem access, the sensitive-path read gate, and symlink rejection enforce it.
- Sink: file paths in writes, unlinks, and chmod under the pi home, JSON merges into `settings.json` and `subagents.json`, and `{{AGENT_STATE}}` token substitution in rendered text; validation and the read-only `render_plan` reject unsafe paths before any write, and `sync` never follows a leaf symlink.
- Secret: none introduced; the only environment inputs are the clone and home paths, and host-only keys read from home JSON files merge without being copied into tracked files.
- Negative path: malformed JSON, wrong subagent shapes, missing required contract, any source symlink or non-directory parent component, symlinked owned tree or mapped parent, and a clone inside the home each exit 1 with one error line and no home write; a leaf or in-tree symlink is drift and `sync` unlinks it without touching its target.
## Product sketch

- User and job: the owner maintains one pi setup in Git; edits instructions, agents, prompts, skills, and tracked settings; renders them to `~/.pi/agent`; checks for drift and inspects the setup state.
- Current workaround: the tree says `shared/` and `hosts/pi/`, `hosts` prints a `hosts: pi` line, setup docs mention `pi install`, and `check` ignores hand edits or leftovers under `agents/`, `prompts/`, and `skills/`.
- Smallest end-to-end outcome: `pi/` is the single source mirroring the home; `info` reports `state`, `pi`, and `origin`; `check` reports every stale, missing, or orphaned rendered entry, including modes and owned-tree leftovers; `sync` repairs or prunes them; README and docs describe clone-first use.
- Non-goals: multi-host support, publishing a renderable package, restructuring the playbooks, or rewriting historical task records.
- Success signal: `python3 -I tools/state.py info` prints the three lines; `hosts` exits non-zero as a usage error; a hand edit or extra file in a rendered tree makes `check` fail with its path and `sync` clear it; `npm run check` passes.
- Failure path: malformed JSON, bad shape, unreadable source, symlinked source, symlinked owned tree, or a clone inside the home aborts before any home write with one error line; a missing required contract is an error; a removed `HARNESS.md`, agent, prompt, or skill removes its rendered copy; a hand-placed file under `agents/`, `prompts/`, or `skills/` is deleted by `sync`, which docs state plainly.

## Information sweep (on worktree, HEAD d81a188, branch task-55-pi-source-layout)

- Code: `tools/state.py` binds `SHARED = shared` and `PI = hosts/pi`; `pi_contract` appends `AGENTS.append.md`; `_render_pi` renders agents/prompts/skills only in sync; `drift()` skips those trees; `cmd_hosts` prints `hosts:  pi`. `tools/observe.py` hard-codes `shared/...` paths and `(root / "shared")`. `tools/measure_surface.py` sets `TRACKED = ROOT / "hosts" / "pi"`. `extensions/pi-state/core.ts` lists `hosts` in `COMMANDS`; `index.ts` names it in description, help, triggers.
- Tests: 214 passing at d81a188. `tests/state.test.mjs` builds `shared/` plus `hosts/pi/` and asserts `hosts`; 13 other test files reference `shared/`, `hosts/pi/`, `HARNESS.md`, or doc wording. `websearch.test.mjs` asserts `package.json` `files` and `pi.extensions`; `observe.test.mjs` builds a `shared/` fixture; `measure-surface.test.mjs` compares `hosts/pi/pi-permissions.jsonc`.
- Docs and live records: README, docs/design.md, docs/rendering.md, docs/security.md, HARNESS.md, pi/skills/agent-state/SKILL.md, .rig/playbooks/prune.md and workspaces.md name old paths or `hosts`. `backlog/decisions/decision-1..4` also name `hosts/pi/...`, `shared/AGENTS.md`, and `hosts` in decision-3's launcher-upgrade sentence.
- Package and CI: `package.json` ships `files` with `hosts/` and no `shared/`, declares `pi.extensions`, peer deps, and `pi-package`/`pi-extension` keywords; `package-lock.json` root carries the peer fields; `.github/workflows/ci.yml` runs `npm pack --dry-run --ignore-scripts`; README claims `package.json` declares each extension under `pi` and documents `pi install`.
- HARNESS.md open items: partial drift coverage, and `npm pack` hosts-without-shared. Both are settled by this task.
- Review findings: symlink traversal and prune safety undefined; missing-source rules inconsistent; slice A/B check commands conflicted; decisions not covered by D7; observation evaluation and automatic-upgrade gate absent; owner-read happened before review; product route missing; single expected-state plan absent; append rewrite duplicated Environment facts; lockfile and CI orthogonality; docs ownership unstated.
- Git: branch task-55-pi-source-layout in worktree /home/thelong/Projects/agent-state-task-55 at d81a188; main clean and equal to origin/main; node_modules copied and ignored.
- Owner decisions taken in chat: 1 `pi/` source directory; 2 merge the append; 3 rename `hosts` to `info`; 4 clone-first package. Remaining defaults below.

## Decisions and defaults

- D1 source directory is `pi/`, one directory mirroring `~/.pi/agent`. Rejected: keep `shared/` + `hosts/pi/` (misleading portable/host labels), `rig/` (collides with the setup name).
- D2 `pi/AGENTS.md` is one file: the current append facts fold into the existing `# Environment facts` section — add `~/.pi/agent/settings.json` to the existing disabled-tools bullet and add a manager-command bullet naming the verbs with `info`; no separate `# Pi host facts` heading. Rejected: keep `AGENTS.append.md` or a second host-facts heading (duplicate truth).
- D3 verb `info` replaces `hosts`. Output is `state:  <root>`, `pi:     <home>`, `origin: <url|not set>`; the `hosts:  pi` line is deleted. Calling `hosts` is a usage error. Rejected: keep `hosts` (multi-host vocabulary).
- D4 private clone-first manifest: `package.json` adds `"private": true` and drops `files`, `pi`, `peerDependencies`, `peerDependenciesMeta`, and the `pi-package`/`pi-extension` keywords; `package-lock.json` root metadata is refreshed with `npm install --package-lock-only --ignore-scripts` (confirm only these fields change). `.github/workflows/ci.yml` drops the `npm pack --dry-run --ignore-scripts` step; README drops `pi install` and the claims that `package.json` declares extensions under `pi`, and documents clone + `sync` + restart. Rejected: add `pi/` to `files` (packed copy still needs a clone; extension resolves the clone), keep the pack step (packs tests/backlog/.rig, checks nothing shippable).
- D5 renderer-owned `agents/`, `prompts/`, `skills/` trees and per-entry absence rules:
  - Required: `pi/AGENTS.md`; missing is an error before any write.
  - Removed when source is absent: `pi/HARNESS.md` and any file under `pi/agents/`, `pi/prompts/`, `pi/skills/`; home copy/symlink is drift and `sync` removes it (a missing source tree prunes its home tree).
  - Skipped when source is absent, leaving the home untouched and not drift: `pi/settings.json`, `pi/subagents.json`, `pi/pi-permissions.jsonc`, `pi/bin/pi`.
  - `agents/` and `prompts/` map `*.md`; `skills/` copies every file and compares modes; launcher expects mode 0755.
  - Drift reports orphan files and symlinks under the three home trees, empty orphan directories, an empty owned-tree root with no source tree, and a missing expected home directory; `sync` removes orphan entries and any now-empty directory not needed by an expected file, and creates missing expected directories. Report paths are the absolute home path (directory paths with trailing `/`).
  - Symlinks: never follow. Any source symlink or non-directory parent component under `pi/`, a symlinked owned home tree, or a symlinked mapped parent directory aborts validation with one error and no write; a symlink at a mapped leaf or inside an owned tree is drift, and `sync` unlinks the link itself and writes the expected regular entry (or leaves nothing for an orphan), never touching its target. Test asserts an outside target survives a prune.
  - Risk accepted: a hand-placed file under those three home trees is removed; docs already say the home holds rendered output only. Rejected: report orphans without deleting (check never clears), ownership manifest (extra home state).
- D6 add Backlog decision-5 recording D1-D8, the rejected options, private-package consequence, and the sensitive-path mapping cost.
- D7 historical Backlog tasks and past CHANGELOG entries keep old paths; unrelated third-party skill content is not rewritten. `backlog/decisions/decision-1..4` are live knowledge and have their path references updated; `pi/skills/agentic-system-design/references/patterns.md` updates its live `pi/HARNESS.md` reference; decision-5 records the change.
- D8 sensitive-path list maps narrowly, preserving prior sensitivity: `pi/AGENTS.md`, `pi/settings.json`, `pi/subagents.json`, `pi/pi-permissions.jsonc`, `pi/bin/pi`, `tools/state.py`. `pi/HARNESS.md`, `pi/agents/**`, `pi/prompts/**`, `pi/skills/**` stay non-sensitive, as their `shared/` and root `HARNESS.md` equivalents were. Default applied; user could instead choose `pi/**` (every skill/agent/harness edit then needs a read). Recorded in decision-5 and task notes.

## Architecture sketch

Source tree in the clone:

```text
pi/                         # tracked source, mirrors ~/.pi/agent
  AGENTS.md -> home AGENTS.md              token rewrite; required
  HARNESS.md -> home HARNESS.md            token rewrite; absent removes copy
  agents/*.md -> home agents/*.md          token rewrite; renderer-owned tree
  prompts/*.md -> home prompts/*.md        token rewrite; renderer-owned tree
  skills/<name>/** -> home skills/<name>/** copied; .md/.sh/.py token rewrite; modes compared; renderer-owned tree
  settings.json -> home settings.json      JSON merge; packages/extensions additive; absent skips
  subagents.json -> home subagents.json    JSON merge, shape-checked; absent skips
  pi-permissions.jsonc -> home pi-permissions.jsonc  token rewrite, comments kept; absent skips
  bin/pi -> home bin/pi                    token rewrite, mode 0755; absent skips
```

- Ownership: `tools/state.py` owns one read-only `render_plan(root, home)` returning ordered actions (write file/copy tree entry with mode, merge with shape check, remove absent entry, owned-tree expected sets) plus the expected trees; `drift(root)` compares the plan against the home and scans orphans; `sync` validates the whole plan (sources, JSON merges, shapes, permissions, launcher, symlinks) before the first home write, then applies writes and prunes. Merge probe wrappers (`pi_settings_sync`/`pi_subagents_sync` probe paths) go away; one action consumer serves both commands.
- Render map: `PI = Path("pi")` is the only bound source root. `is_state_root` accepts `tools/state.py` or `pi/`.
- Drift: expected text/byte content and modes per mapped file, merge comparisons from the plan, launcher text and execute bit, sorted deterministic paths for files, symlinks, and orphan/empty directories under the three owned trees.
- Sync: prints the same `Rendered N files into: pi.` line.
- Failure paths: malformed JSON, wrong shapes, unreadable source, source symlink or non-directory source parent, symlinked owned tree/parent, or clone-inside-home abort before writes with one error line; explicit per-entry missing rules above; `check` stays silent and exits 0 outside a checkout.
- Stored facts: none new in the home; no manifest. Deleted facts: `shared/` and `hosts/` paths.

## Files

- Move/merge (tracked, via mv and edit): `shared/AGENTS.md` (plus folded append facts) -> `pi/AGENTS.md`; `shared/agents/*` -> `pi/agents/`; `shared/prompts/*` -> `pi/prompts/`; `shared/skills/*` -> `pi/skills/`; `hosts/pi/settings.json` -> `pi/settings.json`; `hosts/pi/subagents.json` -> `pi/subagents.json`; `hosts/pi/pi-permissions.jsonc` -> `pi/pi-permissions.jsonc`; `hosts/pi/bin/pi` -> `pi/bin/pi`; `HARNESS.md` -> `pi/HARNESS.md`; remove `shared/`, `hosts/`, `AGENTS.append.md`.
- `tools/state.py`: single `PI` source, merged contract, `render_plan`, mapped render and drift, symlink-safe orphan prune, `info` command, docstrings.
- `tools/observe.py`: contract and target paths under `pi/`.
- `tools/measure_surface.py`: `TRACKED = ROOT / "pi"`.
- `extensions/pi-state/core.ts`, `index.ts`: `hosts` -> `info` in commands, description, help text.
- `package.json`: D4 manifest; `package-lock.json`: refreshed root metadata; `.github/workflows/ci.yml`: drop pack step; `.gitignore`: comment names `pi/settings.json` and `pi/pi-permissions.jsonc`, anchors unchanged.
- `tests/state.test.mjs` (F): fixture paths, new failing-first tests for owned-tree drift, empty-root and orphan prune, mode drift, missing required/removed/skipped sources, symlink safety (source root, source parent components, mapped parents, owned trees, leaf targets), `info` output, and `hosts` rejection.
- Slice A tests (implementer): `observe`, `measure-surface`, `core`, `websearch`, `rig-token-surface`, `rig-architecture-rules`, `rig-handoff`, `rig-ui-rules`, `rig-security-rules`, `rig-anti-slop` — path/fixture/verb updates, websearch package assertion, test coverage as needed.
- Slice B docs and tests: `README.md`, `CONTRIBUTING.md`, `docs/design.md`, `docs/rendering.md`, `docs/security.md`, `pi/HARNESS.md`, `pi/skills/agent-state/SKILL.md`, `pi/skills/agentic-system-design/references/patterns.md`, `.rig/playbooks/prune.md`, `.rig/playbooks/workspaces.md`, `.rig/playbooks/observations.md`, `.rig/playbooks/review.md`, `.rig/playbooks/reviewing.md`, `.rig/playbooks/workflow.md`, plus doc-pinning tests `tests/rig-routing.test.mjs`, `tests/rig-autonomy.test.mjs`, `tests/rig-product-rules.test.mjs`, `tests/rig-verification-rules.test.mjs`.
  - Ownership: `docs/rendering.md` owns render/drift/prune/merge/symlink/missing-source rules; `docs/design.md` owns command boundaries and the one-tree layout; README, SKILL.md, and HARNESS.md orient or link only. HARNESS.md keeps settled entries only while true, deletes the two open items, and maps the D8 sensitive-path list. Keep the pinned sentences tests assert (`{{AGENT_STATE}}/backlog/decisions/`, clone-path existence, `tools/state.py` or `pi/`, docs ownership, README workflow rows, observations lines).
- Slice C records (main session): `backlog/decisions/decision-1..4` path updates, new `backlog/decisions/decision-5 ...`, `CHANGELOG.md` TASK-55 entry under `[Unreleased]`, task notes.
- Out of scope: unrelated playbook content, third-party skill content, historical tasks and past CHANGELOG entries, `tools/workspace.py`, `extensions/pi-compact-at`, `extensions/websearch` code.

## Slices

- F foundation (main session): failing-first drift/prune/symlink/info tests in `tests/state.test.mjs`, watch them fail; move/merge sources; rewrite `tools/state.py`, `tools/observe.py`, `tools/measure_surface.py`, `extensions/pi-state/{core,index}.ts`, `package.json`, `package-lock.json`, `.github/workflows/ci.yml`, `.gitignore`. Check: `node --test tests/state.test.mjs` plus `npx tsc --noEmit`.
- A tests (implementer, after F): files listed above, disjoint from B. Check: `node --test tests/observe.test.mjs tests/measure-surface.test.mjs tests/core.test.mjs tests/websearch.test.mjs tests/rig-token-surface.test.mjs tests/rig-architecture-rules.test.mjs tests/rig-handoff.test.mjs tests/rig-ui-rules.test.mjs tests/rig-security-rules.test.mjs tests/rig-anti-slop.test.mjs`.
- B docs and doc-pinning tests (implementer, after F, beside A): files listed above, disjoint from A. Check: `node --test tests/rig-routing.test.mjs tests/rig-autonomy.test.mjs tests/rig-product-rules.test.mjs tests/rig-verification-rules.test.mjs`.
- C record (main session): decision updates and decision-5, CHANGELOG entry, task notes; disjoint files, may run beside A/B.
- Slices: F; A and B parallel after F; C after F. Combined check: `npm run check`.

## Verification and stop

- `Done when: npm run check` exits 0 in the worktree (test suite, `tsc --noEmit`, observations check).
- Review round first: after A, B, and C land and `npm run check` passes, run one review round within the 400-line cap (split into rounds if above): spec-reviewer and taste-reviewer baseline, test-reviewer for behavior/tests, docs-reviewer for documented rules. Read every diff myself, judge findings, hand fixes to implementer or fix locally; re-run `npm run check`. A post-fix sensitive-path change requires a fresh read and sync.
- Sensitive-path stop: after review fixes and final `npm run check`, stop for the owner to read the diff of `tools/state.py`, `pi/AGENTS.md`, `pi/settings.json`, `pi/subagents.json`, `pi/pi-permissions.jsonc`, `pi/bin/pi`, and the `pi/HARNESS.md` sensitive-path list change (D8). Record the read outcome in task notes.
- After the owner's read: run `python3 -I tools/state.py sync`, `check`, `info`; verify clean; land one local commit on branch task-55-pi-source-layout (`TASK-55 ...`). Then run the step 9 observation evaluation: `python3 -I tools/observe.py brief` and `list --open`, record the queue outcome, and apply the automatic-upgrade gate from observations.md (one qualifying cluster -> its own commit and resolution, or record why none qualifies); finish with `observe.py check`.
- Leave push/merge to a later go-ahead. If the owner stops or the read changes scope, leave the worktree state exact and report it.

## Plan-review outcomes

- spec-reviewer: changes needed.
  - fixed: symlink rules and outside-target test added (D5).
  - fixed: per-entry missing-source rules, empty-dir reporting, full pre-read/validate before writes (D5, architecture).
  - fixed: slices split into disjoint parallel A and B with independently passing checks (Slices).
  - fixed: decisions 1-4 path refs updated, live/historical boundary stated (D7, Files, C).
  - fixed: observation evaluation and automatic-upgrade gate added to verification (AC7).
  - fixed: review moved before owner read; post-read sensitive change requires fresh read/sync.
  - fixed: product.md route and product sketch added.
- taste-reviewer: clean, provisional with 5 minor accepted:
  - fixed: one `render_plan` expected-state source for sync and drift; probe wrappers removed; skill modes compared.
  - fixed: per-entry absence rules encoded on map entries.
  - fixed: append folded into existing Environment facts, no new heading.
  - fixed: lockfile root refreshed; CI pack step dropped; private manifest choice recorded.
  - fixed: docs ownership named (`docs/rendering.md` vs `docs/design.md`; others link).
- user decision (sensitive-path list widening): applied default D8, narrow mapping preserving prior sensitivity; recorded in decision-5 and notes; user could ask for `pi/**` instead. Minor AC wording tightened in the Backlog task.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Plan review round: spec-reviewer changes needed, 7/12 turns, ~9 min, no timed-out commands; plan updated with D5 symlink/absence/report rules, D7 decision updates, A/B split, D8 default, product sketch, observation gate, review-before-read. taste-reviewer clean provisional, 12/12 turns, ~10 min, 5 minors all accepted: single render_plan, absence rules, append folded, lockfile/CI, docs ownership.

Final review round (worktree HEAD d81a188, 5-scope review, each under E1 cap):
- spec-core (`tools/state.py` 1-581, package/CI/.gitignore/extensions): changes needed. Must-fix: symlinked mapped source parent (`pi/bin`) was followed or silently skipped. Fixed with `_check_source_path`, which rejects any symlink or non-directory parent component under `PI` before every source read, plus the `root/pi` guard in resolved `render_plan`. The tests for symlinked root/listing/source-parent (including dangling) and mapped home parent were added.
- taste-core (`tools/state.py` 582-981): changes needed. Must-fix: empty owned-tree root present with absent source reported no drift while `sync` deleted it. Fixed in `_drift_tree`/`_scan_orphans`; later correction found a residual missing-empty-subdir case with files, fixed by reporting every missing expected directory and adding the skill empty-subdir add/remove test. Minors: extracted `_scan_entry` (branch counts now `_drift_tree` 8, `_scan_orphans` 5, `_scan_entry` 7, `_scan_orphan_dir` 4), removed single-use `_file_matches` (uses `_file_state`), moved clone guard into `render_plan`.
- test-state (`tests/state.test.mjs`, `tests/observe.test.mjs`, `tests/measure-surface.test.mjs`, `tools/observe.py`, `tools/measure_surface.py`): changes needed. Must-fix: four symlink guards could be deleted without failing tests. Added cases for symlinked `root/pi`, nested source entries (including `pi/agents/sub/linked` and `pi/skills/example/linked`), symlinked and dangling `pi/bin`, symlinked mapped home parent, symlinked JSON leaf with outside target preserved, and empty owned-tree roots/subdirectories. In a temp copy, replacing `_reject_source_symlinks(entry)` with `pass` makes test 42 fail.
- docs-reviewer (all live docs/instructions/records): changes needed. Must-fix: record the `.rig/playbooks/workflow.md` non-pi fallback deletion and add the security sketch/trigger note in TASK-55. Added route to `security.md` and spec-reviewer S7, five-line `## Security sketch`, expanded AC2/AC5/AC6, and aligned Files/D5/D6/D7/architecture/failure paths with the diff; README, CONTRIBUTING, docs/design, docs/rendering, CHANGELOG, decision-5 wording updated.
- test-path-pins (11 `tests/rig-*.test.mjs` and `tests/websearch.test.mjs`): clean with two minors. Fixed both: `tests/rig-routing.test.mjs` asserts the six D8 sensitive paths in `pi/HARNESS.md` and their tracked existence; `tests/rig-token-surface.test.mjs` pins the folded D2 contract facts (`Host runs the pi harness`, `~/.pi/agent/settings.json`, verb list including `info`).
- Costs (initial): spec-core 15/20 turns, ~12 min, no timed-out commands; taste-core 16/20, ~14 min, none; test-state 17/20, ~6 min, none; docs-reviewer 20/20 (turn limit), ~8 min, none; test-path-pins 10/20, ~5 min, none. Correction checks (8-turn budget): spec-core clean 4 observed transcript turns (no Turns line), ~5 min, none; taste-core first clean 5/8 then after minors clean 3/8, none; test-state first recheck still raised nested-symlink must-fix 5/8, second clean 2/8, none; docs-reviewer clean 4/8, none. Every must-fix/minor outcome is fixed or clean; no waiver remains.
- Final verification after fixes: `npm run check` exit 0 (222 tests, 0 failures; `tsc --noEmit` clean; observations 0 files/0 problems); `git diff --check HEAD` exit 0; `python3 -m py_compile tools/state.py tools/observe.py tools/measure_surface.py` exit 0. No real-home `sync` run yet; owner sensitive-path read is the next stop.

Owner read and landing verification (worktree /home/thelong/Projects/agent-state-task-55):
- Owner sensitive-path read approved on the full diff (1022 lines, 43,902 bytes; SHA-256 1ce6cd4d8d252a3c9f6454d0083081fb97ecc29a7a803c8413bbbbadb0ed40a8) with answer `approved`; no changes requested.
- Real-home render with `AGENT_STATE_DIR=/home/thelong/Projects/agent-state-task-55`: `info` printed `state: /home/thelong/Projects/agent-state-task-55`, `pi: /home/thelong/.pi/agent`, `origin: https://github.com/DragonL57/agent-state.git`; `sync` printed `Rendered 13 files into: pi.`; `check` exited 0; repeated `info` identical. The first invocation inherited `AGENT_STATE_DIR=/home/thelong/Projects/agent-state` and refused at `root/pi` before any write; reran set to the worktree; main checkout stayed clean.
- Observation gate: `observe.py brief` -> `observations: 0 open; review due: no`; `list --open` empty; `check` -> `observations: 0 file(s), 0 problem(s)`. No open entry, no entry written, no automatic-upgrade cluster.
- Final checks: `npm run check` exit 0 (222 tests, 0 failures; `tsc --noEmit` clean; observations 0 files/0 problems); `git diff --check HEAD` clean; `python3 -m py_compile tools/state.py tools/observe.py tools/measure_surface.py` exit 0.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
TASK-55 consolidates the pi-only setup into one tracked `pi/` source mirroring `~/.pi/agent`: `shared/` and `hosts/pi/` are gone, `AGENTS.append.md` folds into `pi/AGENTS.md`, `HARNESS.md` moves under `pi/`, `hosts` becomes `info`, and the package is private clone-first with no `files`/`pi`/peer fields or CI pack step. `tools/state.py` drives sync and drift from one validated `render_plan` across mapped files and the `agents/`, `prompts/`, and `skills/` trees, with mode checks, orphan/empty-root/missing-directory pruning, missing-source rules, and symlink rejection before home writes; observe, measure-surface, extensions, docs, playbooks, skills, decisions, and tests follow the new layout. Verified with `npm run check` (222 tests, tsc clean, observations 0 files/0 problems), owner sensitive-path read approved, real-home sync/check/info clean, and diff/pycompile clean. Observations: none open, no automatic upgrade. Residual risks: local validation-to-write race, no ownership manifest by design. Push and merge remain for a later go-ahead.
<!-- SECTION:FINAL_SUMMARY:END -->
