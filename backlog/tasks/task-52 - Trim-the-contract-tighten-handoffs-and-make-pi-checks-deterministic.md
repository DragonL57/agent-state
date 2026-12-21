---
id: TASK-52
title: Trim the contract, tighten handoffs, and make pi checks deterministic
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-21T09:13:02Z'
updated_date: '2026-12-21T10:06:43Z'
labels: []
dependencies: []
priority: medium
type: enhancement
ordinal: 51000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The TASK-51 design review found that the always-loaded contract is still about 37 KB, delegations lack a mandatory evidence block, review and integration checks leave gaps, and the measured pi surface depends on host-local files. This change applies the approved tracked fixes: move procedural guidance into playbooks, tighten agent handoffs and verification, render the host permission policy through hosts/pi, and measure only the tracked configuration.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 shared/AGENTS.md holds invariants and routing only; response-style procedure lives in .rig/playbooks/writing.md, workflow procedure lives in the workflow and review playbooks, and rig tests pin the new locations and pass
- [x] #2 .rig/playbooks/parallel.md requires a three-part pre-dispatch gate (atomicity, self-containment, executable success criteria) and a fixed implementer self-certification block that the orchestrator checks before reviewers run
- [x] #3 .rig/playbooks/review.md requires test-reviewer for every shipping behavior change, and .rig/playbooks/parallel.md requires a combined-tree build and test after each merge
- [x] #4 hosts/pi/pi-permissions.jsonc holds the built-in deny policy; tools/state.py renders it to the pi home, reports drift, keeps it host-only, and refuses to commit it from the clone root; tests/state.test.mjs covers render, drift, and refusal
- [x] #5 tools/measure_surface.py renders the tracked tree into a throwaway home, and its numbers are recorded in docs/design.md, CHANGELOG.md, decision-3, and the task; host-only MCP servers are outside that number and documented
- [x] #6 npm run check passes, state.py sync and check pass, and the user has read the sensitive-path diff (hosts/**, tools/state.py, shared/AGENTS.md) before sync or commit
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-52 plan

Goal: close the tracked gaps from the TASK-51 design review: thin the always-loaded contract, require evidence at handoff and integration, and make the pi permission policy and surface measurement reproducible from tracked files.

## Product sketch

- The user is the owner running pi sessions and delegating coding work; the job is landing reviewed work quickly without burning context on rules and duplicated checks.
- Today the owner relies on a 37 KB contract, implementer replies checked by hand, and host-local permission and measurement files that drift from the tree.
- The smallest end-to-end outcome: procedures live in playbooks, every implementer certifies its diff and fresh check, every shipping behavior change gets independent test evidence and a combined-tree check, and the permission policy and surface numbers come from tracked files.
- Non-goals: no UI, no new dependency or package install, no host MCP server change, and no concurrency-cap change.
- Success signal: `python3 -I tools/measure_surface.py` prints the recorded lower request counts, a test proves the throwaway measure home contains only tracked render output plus installed runtime directories, and `python3 -I tools/state.py check` is clean after sync.
- Failure path: a failing check or drift stops the run before sync and commit, and the user sees the exact failing output and the sensitive-path diff.

## Assumptions and defaults

- The response-style rules move to `.rig/playbooks/writing.md` intact; wrapped lines are joined there to keep Slice A under the 400-line cap. No rule is dropped unless it is a duplicate.
- `shared/AGENTS.md` keeps invariants, routing, and every string pinned by `tests/rig-*.test.mjs`; procedures move to `workflow.md`, `review.md`, `loop.md`, or `writing.md`. Tests that pinned a moved rule follow it to its new home.
- Contract pointer uses the token form `{{AGENT_STATE}}/.rig/playbooks/writing.md`.
- `hosts/pi/pi-permissions.jsonc` is the same policy currently host-local (`powershell`, `edit`, `find`, `ls` denied), comments included. It renders as text and stays host-only at the clone root.
- `tools/measure_surface.py` renders only tracked files into a throwaway home and symlinks only the existing installed runtime directories (`install`, `npm`, `git`). It copies no host config and reads no host `mcp.json`, `mcp-adapter.json`, `settings.json`, `subagents.json`, or `pi-permissions.jsonc`. Host-local MCP servers are documented as outside the number; the 101-tool baseline stays historical.
- `decision-3` records the refreshed current numbers and the permission policy in place; no new decision.
- Sensitive-path gate: stop after implementation and local checks and show the full literal `git diff -- hosts shared/AGENTS.md tools/state.py` for the user's read, then sync, check, close TASK-52 with the measured numbers, and commit after approval. Push stays on the user's explicit go-ahead.
- Routes used: `writing.md`, `testing.md`, `instruction-craft`, `agentic-system-design`, `docs.md`, `product.md`, `architecture.md`, `design.md`.

## Architecture sketch

- Component owner: `tools/state.py` owns tracked-to-home rendering. New public surface: `render_pi(root: Path, home: Path) -> list[str]`; it binds the module's source roots to `root`, validates tracked JSON before any write, renders every tracked pi source into `home`, and returns the written paths. Its sole external caller is `tools/measure_surface.py`.
- Dependency direction: `tools/measure_surface.py` imports `tools/state.py`; `state.py` never imports the measurement script. `measure_surface.py` owns the throwaway home, installed-directory symlinks, mock HTTP server, and request capture; it reaches no private state helper.
- Data flow: clone tracked sources -> `render_pi(ROOT, temp_home)` -> temp home plus symlinked `install`/`npm`/`git` and a written `models.json` -> pi CLI with `PI_CODING_AGENT_DIR=temp_home` -> mock POST -> tool/message/body counts. The tracked permission policy belongs to `hosts/pi/pi-permissions.jsonc`; the home copy is an output, never an input.
- Call site sketch: `written = STATE.render_pi(ROOT, home)` inside `_build_home(home)`. Rejected simpler option: keep reading the host home and skip selected names; rejected because `measure_surface.py` then still depends on untracked host files. No new store, service, or dependency.

## Files

### Slice A - contract and writing

- `shared/AGENTS.md`: replace the response-style body with a short pointer to `{{AGENT_STATE}}/.rig/playbooks/writing.md`. Trim procedures from `# Workflow` (detailed gather/ask, knowledge-file and todo/reload procedure, loop-trail detail, promise/harness/review-request detail, most of `## Autonomy grant`'s operating bullets, Backlog CLI detail, `## Phases`), `# Background work`, and duplicate process bullets; keep the invariants, stop conditions, single-file exemption, feature-stream rules, autonomy default/safe-default/irreversible-stop rules, Git safety, code quality, environment facts, metaprompting, and tool routing.
- `.rig/playbooks/writing.md`: own the response-style procedure, five steps, output rules, self-check, and more output rules; update the intro sentence.
- `.rig/playbooks/workflow.md`: absorb the trimmed contracts procedures into Resume and steps 1, 3, 6, 7, and 9, and route the loop trail to `{{AGENT_STATE}}/.rig/playbooks/loop.md`; keep the existing step headings and order used by `tests/rig-routing.test.mjs`.
- `tests/rig-anti-slop.test.mjs`: read writing-tell bullets, filler/hype lists, and style rules from `.rig/playbooks/writing.md`; read code-slop rules from `shared/AGENTS.md`; assert the contract points to the writing playbook. Repoint any other moved-prose pin in `tests/rig-routing.test.mjs`, `tests/rig-autonomy.test.mjs`, `tests/rig-verification-rules.test.mjs`, `tests/rig-token-surface.test.mjs`, or `tests/rig-product-rules.test.mjs` to the playbook that now owns it.

### Slice B - handoff and integration checks

- `.rig/playbooks/parallel.md`: add the three-part pre-dispatch gate (atomicity, self-containment, executable success criteria), the fixed implementer self-certification block and its orchestrator check, and the combined-tree build and test after each merge.
- `.rig/playbooks/review.md`: require `test-reviewer` for every shipping behavior change.
- `shared/agents/implementer.md`: require the same self-certification block before the implementer replies.
- `tests/rig-handoff.test.mjs`: pin the gate, the block fields in both files, the orchestrator check, the `test-reviewer` trigger, and the combined-tree check.

The fixed block fields are `Diff`, `Check`, `Criteria`, and `Risks`: files changed with a one-line behavior change; the check command, exit code, and result line run after the last edit; each acceptance criterion met or the one unmet; unresolved risk or `none`. The orchestrator compares the block with `git diff -- <stream files>` and the recorded check output before launching reviewers; a missing field, stale check, or mismatch returns the work to the implementer.

### Slice C - deterministic pi policy and measurement

- `hosts/pi/pi-permissions.jsonc`: tracked copy of the built-in deny policy.
- `tools/state.py`: add `pi-permissions.jsonc` to `HOST_ONLY`, render and drift-check it from `hosts/pi`, refuse it at the clone root, expose `render_pi(root, home)` for the measurement script, and update the docstring.
- `tools/measure_surface.py`: build a throwaway home by calling `STATE.render_pi(ROOT, home)` first, symlink only existing `install`, `npm`, and `git` directories, copy nothing else, and assert the home holds only rendered files plus those three links and `models.json` before running pi. Drop the host `mcp.json`, `mcp-adapter.json`, settings, and subagents merge path.
- `tests/state.test.mjs`: cover permission render, drift, missing-source behavior, root refusal, and the render entry point.
- `tests/measure-surface.test.mjs`: call the measurement script's `_build_home` against a throwaway home without starting pi and assert its entries are a subset of the rendered tree plus existing installed-directory links and no host-only config.
- `README.md` and `shared/skills/agent-state/SKILL.md`: update render-source, host-only, drift, do-not list, and measurement wording to include `hosts/pi/pi-permissions.jsonc` and tracked-only measurement.
- `docs/design.md`, `docs/rendering.md`, `docs/security.md`: document the permission render and tracked-only measurement; refresh `## Lean tool surface` numbers. Keep the pinned `docs/rendering.md` sentence and map headings intact.
- `CHANGELOG.md`: add the TASK-52 entry under `[Unreleased]` with the measured numbers.
- `backlog/decisions/decision-3 - Keep-the-pi-tool-surface-lean-and-run-ready-tasks-as-feature-streams.md`: update the current measurement and permission-policy record through the Backlog CLI.

## Steps and checks

1. Slice A (target <=350 changed lines): edit `writing.md`, trim `AGENTS.md`, move detail into `workflow.md`, update the anti-slop test and any repointed pins. Check: `node --test tests/rig-anti-slop.test.mjs tests/rig-routing.test.mjs tests/rig-autonomy.test.mjs tests/rig-verification-rules.test.mjs tests/rig-token-surface.test.mjs tests/rig-product-rules.test.mjs`.
2. Slice B (target <=90 changed lines): edit `parallel.md`, `review.md`, `implementer.md`, add `tests/rig-handoff.test.mjs`. Check: `node --test tests/rig-handoff.test.mjs tests/rig-token-surface.test.mjs tests/rig-autonomy.test.mjs tests/rig-routing.test.mjs tests/rig-product-rules.test.mjs tests/rig-architecture-rules.test.mjs tests/rig-ui-rules.test.mjs`.
3. Slice C (target <=350 changed lines): add the tracked permission file; update `tools/state.py` and `tests/state.test.mjs`; run `node --test tests/state.test.mjs`; rewrite `tools/measure_surface.py`, add `tests/measure-surface.test.mjs`, run `node --test tests/measure-surface.test.mjs`, run `python3 -I tools/measure_surface.py`, and record the printed numbers in docs, CHANGELOG, `decision-3`, and TASK-52.
4. Run `npm run check`, `git diff --check`, and measure `shared/AGENTS.md` size before and after. Read back changed files and confirm `git diff --stat` per review subset.
5. Show the literal `git diff -- hosts shared/AGENTS.md tools/state.py` and stop for the user's read. After approval, run `python3 -I tools/state.py sync`, `python3 -I tools/state.py check`, close TASK-52 with all acceptance criteria and the measured numbers, then make the local commit. Push stays on the user's explicit go-ahead.

Slices: A; B after A; C after B. One shared checkout, one writer at a time. Review rounds cover Slice A, Slice B, and Slice C as separate path-bounded subsets because the combined change can exceed the 400-line cap; no review round reads more than 400 changed lines. If any subset exceeds 400 changed lines, split it before review.
Done when: `npm run check` exits 0; `python3 -I tools/measure_surface.py` prints the recorded numbers; after sync, `python3 -I tools/state.py check` exits 0; and the user has approved the sensitive-path diff.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Verification: npm run check -> 210 tests passed, 0 failed; tsc --noEmit clean; observe.py check -> 1 file, 0 problems; python3 -I tools/state.py sync -> rendered 20 files; python3 -I tools/state.py check -> exit 0; python3 -I tools/measure_surface.py -> tools 21, tool_chars 35034, message_chars 15163, body_chars 50345 (baseline 101, 151643, 21789, 173580); git diff --check clean. Review: slices A, B, C each clean from spec-reviewer, taste-reviewer, test-reviewer, docs-reviewer after correction checks. Sensitive-path diff shown and approved by user before sync.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Trimmed shared/AGENTS.md from 37,070 to 25,291 characters and moved response style to .rig/playbooks/writing.md and procedures to workflow.md and loop.md. Added the pre-dispatch gate, implementer certification block, test-reviewer trigger, and combined-tree check. Tracked hosts/pi/pi-permissions.jsonc with render, drift, and host-only refusal; tools/measure_surface.py now renders only tracked files. Measured surface: 21 tools, 35,034 tool chars, 15,163 message chars, 50,345 body chars against baseline 101 / 151,643 / 21,789 / 173,580; host-local MCP servers are outside the count. Verified: npm run check 210 passed, tsc clean, sync rendered 20 files, state.py check exit 0, git diff --check clean.
<!-- SECTION:FINAL_SUMMARY:END -->
