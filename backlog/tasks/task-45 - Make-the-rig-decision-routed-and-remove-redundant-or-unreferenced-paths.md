---
id: TASK-45
title: Make the rig decision-routed and remove redundant or unreferenced paths
status: Done
assignee:
  - '@thelong'
created_date: '2026-12-20T12:05:43Z'
updated_date: '2026-12-20T14:13:49Z'
labels: []
dependencies: []
priority: medium
type: docs
ordinal: 45000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The rig has procedures, agents, skills, and documentation, but their triggers do not form one reliable routing surface. Several playbooks have no entry point, playbook cross-references use paths that break outside this repository, the global contract carries project-specific Backlog text and a stale kit rule, and documentation repeats the same renderer and security facts in several homes. The audit also found verify-app with no workflow entry point. The revision puts each route where its decision fires, removes redundant and unreferenced material, and keeps the procedure straightforward.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The rig routes every playbook and skill from the step where it fires; the tool table keeps only tools with no workflow position and gives a usable never condition.
- [x] #2 Playbook references resolve from the agent-state clone in every repository; a routing test asserts every playbook, agent, skill, and prompt is reachable and every referenced playbook exists.
- [x] #3 Orphan and conflicting instructions are fixed: debugging, docs, writing, instruction-craft, and verify-app have entry points; reviewers read repo-root AGENTS through reviewing.md; the stale kit rule, global Backlog block, snapshot wording, single-file plan review, and grilling emoji conflict are removed or corrected.
- [x] #4 workflow.md and README.md describe one procedure and order from resume through commit; product, architecture, and UI routing names the right reviewer; docs/design.md, docs/rendering.md, docs/security.md, and README.md keep one authoritative home for rendering, security, and workflow facts.
- [x] #5 CHANGELOG.md has a TASK-45 entry under [Unreleased]; npm run check passes; after the owner reads the shared/AGENTS.md diff, tools/state.py sync and env -u AGENT_STATE_DIR python3 -I tools/state.py check pass.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
# TASK-45 plan: make the rig decision-routed and remove redundant or unreferenced paths

## Interpretation

The rig is the instruction set: `shared/AGENTS.md`, `.rig/playbooks/`, `shared/agents/`, `shared/skills/`, `shared/prompts/`, `README.md`, `docs/`, and the checks in `tests/`. This task makes every rule findable at the moment its decision fires, makes playbook references work from any repository, and removes duplicated or unreferenced paths. It does not change runtime code under `tools/` or `extensions/`, and it does not create a new skill or playbook.

## Baseline gate

TASK-44 is Done in Backlog but its 11 modified and 6 untracked files are still in this worktree. Before any TASK-45 source edit:

1. Get the user's explicit go-ahead to commit and push TASK-44.
2. Stage TASK-44 files only, commit with a message beginning `TASK-44`, and push with the manager or Git.
3. Confirm `git status -sb` is clean and HEAD matches origin.
4. Start TASK-45 from that clean tree. Do not mix TASK-44 and TASK-45 changes.

The user must also read the `shared/AGENTS.md` diff after implementation, before sync or commit, because it is a sensitive path in `HARNESS.md`.

## Audit findings

### Mapping and path correctness

1. **Playbook references break outside this clone.** `workflow.md` steps 1, 2, 4, 5, 6, 7, and 9 use `.rig/playbooks/<name>` relative to the current project; `debugging.md:6`, `docs.md:3`, `observations.md:22`, `parallel.md:3,9,32`, `review.md:3`, and `reviewing.md:9,50` use relative or bare names; `loop.md:3` names `workflow.md` without a route; `shared/skills/agent-state/SKILL.md:12` names `.rig/playbooks/` relative inside a rendered skill. In another repository `.rig/playbooks/` does not exist. Playbooks are read in place from the clone and are not rendered (`tools/state.py` `_render_pi` renders only `shared/AGENTS.md`, `HARNESS.md`, `shared/agents/*`, `shared/prompts/*`, and `shared/skills/*`), so the plan defines the token in `workflow.md` and `docs/rendering.md` and states the read-in-place rule in the contract. `README.md` and `CONTRIBUTING.md` and `docs/` are repository docs and may keep repository-relative paths.
2. **Workflow concepts are split across two homes.** `workflow.md` has steps 1-9 with no Resume section; README has a 7-row table with Resume, Plan, Build, Review, Verify, Record, Hand off. `review.md:11`, `reviewing.md:38`, `workflow.md:5`, and `shared/AGENTS.md:114-122` describe the single-file exemption differently. A reader cannot tell whether a single-file change owes plan review.

### Decision routing

3. **The contract's Tool routing table is a topic list, not a decision route.** `shared/AGENTS.md:584-596` has a 12-row table with `todo`, `apple-design`, `instruction-craft`, `browser-sessions`, `verify-app`, and `agent-state`, and the `agent-state` row says `Never` in its never-when cell. It omits all playbooks, `grilling`, and `project-knowledge`. The rules it duplicates live in `workflow.md` step 1, `uiux-reviewer.md`, or nowhere. `instruction-craft` is named in the table but not at the workflow plan step where instruction wording is drafted; the open observation `20261218T072918Z-instruction-craft-skill-not-loaded-when-drafting-ai-instruct.md` records exactly that miss.
4. **Plan routing names the wrong reviewer for product.** `workflow.md:22` and `review.md` send a product choice to `taste-reviewer`, while `spec-reviewer` owns the product check S6 and `taste-reviewer.md:13` reads only `design.md` and `architecture.md`. The product sketch and product gate need `spec-reviewer`; `taste-reviewer` keeps the architecture sketch and code-shape choice.
5. **Reviewers read different rules.** Each reviewer reads the contract at the harness home but no reviewer instruction tells it to read a repository-root `AGENTS.md`; `reviewing.md` owns the common review procedure but not the contract read. The implementer loads five playbooks unconditionally (`product.md`, `ui.md`, `architecture.md` even for backend work) and never names `docs.md`, `writing.md`, or `debugging.md`.

### Orphans and unreferenced paths

6. **`debugging.md` has no router.** It is named only in README's playbook list; no contract, workflow step, or agent points to it. `docs.md` and `writing.md` are read only by `docs-reviewer`/`spec-reviewer`; the orchestrator and implementer write docs and commit messages without a route.
7. **`verify-app` is shipped but never called.** The skill exists at `shared/skills/verify-app/SKILL.md` with an `assets/drive.py`, and README lists it, but it appears only in the Tool routing row `shared/AGENTS.md:595`; no playbook, review step, or agent invokes it. This is the clearest unreferenced addition.
8. **`observations.md` omits playbooks from its fix order.** Line 12 chooses a fix in the order skill, agent/prompt/contract, new skill; it never offers a line in an existing playbook even though playbooks own most procedures.
9. **`prune.md` has only a contract trigger.** `shared/AGENTS.md:577-579` names it when the model or harness changes; that is its route. Line 15's `shared/AGENTS.md` path names `/tmp/prune-without/shared/AGENTS.md`, the scoped worktree, so it is already correct and stays unchanged.

### Redundancy, conflicts, and stale text

10. **The global contract carries an auto-generated Backlog block.** `shared/AGENTS.md:602-624` duplicates the Backlog CLI workflow with an embedded CRITICAL_INSTRUCTION block and instructions version. The contract already has `When the repo has backlog/` rules at lines 253-256 and a task-code rule at 457.
11. **The stale `kit` rule is still in the contract.** `shared/AGENTS.md:570-573` says a playbook or agent is rendered from the kit and to edit the kit first; the kit was merged into `shared/` and there is no kit (CHANGELOG TASK-14).
12. **Snapshot wording is inconsistent.** `shared/AGENTS.md:429-430` says a verified change gets `agent-state snapshot`; `workflow.md:33` says the single commit or an `agent-state snapshot`; `README.md:52` says commit or snapshot. One sentence should say one commit on go-ahead, made with `git commit` or `snapshot`.
13. **The grilling skill conflicts with the contract.** `shared/skills/grilling/SKILL.md:13-21` uses the question and arrow emoji in its required format; `shared/AGENTS.md:312-313` bans decorative emoji, and UI rules ban emoji decoration. The skill should format rounds without emoji.
14. **Rendering and security facts have three homes.** `docs/design.md:47-81` duplicates `docs/rendering.md` render map, token, settings, drift, clone guard, and `docs/security.md` snapshot/check details; `README.md:71-104` repeats those tables and command details; `README.md:191-193` repeats the host-only names and literal-secret rules from `docs/security.md`; `docs/rendering.md` and `docs/security.md` do not say which document owns which facts. One authoritative home per fact: rendering in `docs/rendering.md`, security in `docs/security.md`, system shape and commands in `docs/design.md`, orientation and workflow in `README.md`.
15. **Minor reference drift.** `docs/design.md:85` says agent bodies do not repeat playbook read preambles, which is now false for six reviewer agents; `docs/design.md:25` says `{{AGENT_STATE}}` resolves only in rendered files, while playbooks will now use it too; tests `rig-ui-rules.test.mjs:15` still say "kit" in a test title.

## Revision design

### One route per moment

- **Resume** lives in `workflow.md` as a short section before the steps, copied from README row 1: `backlog instructions overview` and reading the open task and its handoff notes only when the repository has `backlog/`; `observe.py brief`, `git status -sb`, `git log --oneline -5`, and checking referenced checks always.
- **Plan** lives in `workflow.md` step 1 as a route list. Each condition opens a line naming the playbook or skill to read:
  - product scope, user flow, or new/changed AI feature: `product.md`;
  - new modules, public interfaces, or types crossing a module boundary: `design.md`;
  - new/changed module, service, dependency, persistent store, cross-module contract, or LLM feature: `architecture.md`;
  - screen, component, layout, style, interface copy, or flow: `ui.md`;
  - documented behavior, recorded choice, or falsified hypothesis: `docs.md`; any document, playbook, prompt, or multi-line commit message: `writing.md`;
  - bug fix or failure whose cause is unknown: `debugging.md`;
  - shipping code or tests: `testing.md`;
  - editing any instruction file: load `instruction-craft` before drafting wording;
  - the user asks whether something works in the running app, or the change touches a feature in the target app's feature map: load `verify-app`; when `verify/features.tsv` or `verify/drive.py` is absent, the plan adds them to the change.
- **Review plan** in `workflow.md` step 2: `spec-reviewer` for every change above the single-file exemption (product gate S6 included); `taste-reviewer` for an architecture sketch or a code-shape choice the user will see; `uiux-reviewer` for anything `review.md` step 1 gives it.
- **Review** in `workflow.md` step 6 and `review.md`: reviewers read the harness and repository-root contracts through `reviewing.md`; `review.md` step 2 routes `verify-app` when the change includes the target app's feature map and driver and puts its result under `Existing evidence`; `testing.md` and `debugging.md` fire at step 4/7.
- **Commit** in `workflow.md` step 9: `observe.py brief`, observation write or `observations: none`, observation review pointer, project knowledge update, single commit or snapshot on go-ahead.
- **Tools with no workflow step** keep a two-row `# Tool routing` table in `shared/AGENTS.md`: `browser-sessions` (first browser call; never when no browser is in play) and `agent-state` (manager command or pi/rig change; never when a project task touches none of those). Its intro says the table is for tools that fire outside a workflow step. `instruction-craft` moves to the workflow plan route and a `# Metaprompting and self-repair` line for a long session or an unclear rule home; `verify-app` moves to workflow step 1, workflow step 7, and `review.md` step 2. `todo` is already named in `workflow.md` step 1. `grilling` and `project-knowledge` are already named in `workflow.md` step 1.
- **`apple-design`** moves to `ui.md`, which is already the UI route: its opening line says to load the `apple-design` skill on an Apple-platform surface.

### Playbook path rule

Playbooks are read in place from the clone and are not rendered. Every file reference in a route, a Read instruction, or a path literal uses `{{AGENT_STATE}}/.rig/playbooks/<name>`; prose paths use the token, and shell commands continue to use `$AGENT_STATE_DIR`. `workflow.md` opening and `docs/rendering.md` define that `{{AGENT_STATE}}` in playbooks names the clone root. `shared/AGENTS.md` states that playbook files are read in place from the clone and are not rendered. `shared/skills/agent-state/SKILL.md` uses the token for the playbook directory because skills are rendered. Rule prose may keep the short name after its read line names the file, for example `product.md` in S6. `README.md`, `CONTRIBUTING.md`, and `docs/` are repository docs and may keep repository-relative paths. A new test scans instruction roots (`shared/AGENTS.md`, `.rig/playbooks`, `shared/agents`, `shared/skills`, `shared/prompts`) and fails on a relative `.rig/playbooks/` path there.

### Single-file exemption

One home in `shared/AGENTS.md`: one file and 30 changed lines or fewer means write it alone, use no implementer, send no plan, diff, or message to a reviewer, and report it as the single-file exemption. A change above the exemption gets plan review, user approval, and the review step. `workflow.md:5` and `review.md:11` repeat only the exception they enforce.

## Per-file changes and exact wording

### Slice A: contract, workflow, README, and docs dedupe files not assigned elsewhere

Files: `shared/AGENTS.md`, `.rig/playbooks/workflow.md`, `README.md`.

**`shared/AGENTS.md`**
1. In `# Workflow`, add before the plan bullet: `At session start, follow the Resume section in `{{AGENT_STATE}}/.rig/playbooks/workflow.md`. Playbook files are read in place from the clone, not rendered.` Change the plan bullet to: `Do not start work before the plan exists: for a request with 2+ steps, write the plan and get the user's approval before the first edit; a change above the single-file exemption also sends the plan to the reviewers `{{AGENT_STATE}}/.rig/playbooks/workflow.md` step 2 names. The procedure and the plan's contents are in `{{AGENT_STATE}}/.rig/playbooks/workflow.md` step 1.`
2. Merge lines 120-122 into: `- **One file, 30 changed lines or fewer: write it alone.** Use no implementer and send no plan, diff, or message to a reviewer; report it as the single-file exemption.`
3. Replace the stale kit step in `# Metaprompting and self-repair` with: `3. When a skill owns the moment, edit that skill with one rule. When a rule belongs to a playbook or agent, edit its source under `{{AGENT_STATE}}`; when the source is unavailable, record the fix in `HARNESS.md` under Open and leave the rendered copy alone.` Add before that list: `When a session has grown long or the home of a rule is unclear, load the `instruction-craft` skill.`
4. Replace the Git hygiene snapshot bullet with: `- A verified change lands as one commit in this repository on the user's go-ahead, made with `git commit` or `agent-state snapshot`.`
5. Replace lines 598-624 with the compact Backlog rule after lines 253-256: `- When the repo has `backlog/`, run `backlog instructions overview` at the start of each conversation; read `task-creation`, `task-execution`, or `task-finalization` before the matching action; use `backlog <command> --help` for an unfamiliar command; edit tasks through the CLI. When `command -v backlog` fails, the main session installs it with `npm i -g --prefix ~/.local backlog.md`, confirms `~/.local/bin` is on PATH, and runs `backlog instructions overview`.`
6. Replace the Tool routing section with:

```
# Tool routing

Tools with a natural place in the flow are named there. This table is for the
ones that fire outside a workflow step.

| Tool | Load it when | Never when |
|---|---|---|
| `browser-sessions` | Before the first browser call of any task | No browser in play |
| `agent-state` | Any `agent-state` command, or a task touching pi settings, skills, agents, prompts, playbooks, or the agent-state repository | A project task that touches none of those |
```

**`.rig/playbooks/workflow.md`**
1. Add at the top, before `## Resume`: `Paths written as `{{AGENT_STATE}}/...` in this playbook and other playbooks name the clone root; these files are read in place, not rendered.` Then add before `## Steps`:

```
## Resume

At the start of a session, when the repository has `backlog/`, run `backlog instructions overview` and read the open Backlog task including handoff notes in its notes and final summary. Run `python3 -I "$AGENT_STATE_DIR/tools/observe.py" brief` (when `AGENT_STATE_DIR` is unset, use the clone path the contract names). Verify the state with `git status -sb`, `git log --oneline -5`, the referenced Backlog tasks, and the checks they name. Leave changes you did not make alone and report them.
```

2. Update line 5 to: `Every step that applies runs. A change above the single-file exemption takes plan review and the review step; a single-file change under the exemption takes no reviewer and still writes the plan and gets the user's approval when it has 2+ steps. A change whose review step did not run is reported as a defect in the run.`
3. Rewrite step 1 into short paragraphs and a route list, keeping every existing obligation: confirmation of cwd/branch; plan fields; the route list with token paths (product, design, architecture, ui, docs, writing, debugging, testing, instruction-craft, verify-app); project knowledge; grant gate and loop shape; Backlog/todo; grilling; plan-as-a-graph bullets; `Slices:` forms. Exact route list:

```
   - **Route the task.** Read the playbook for each condition that matches, and include its sketch when the playbook defines one:
     - product scope, a user flow, or a new or changed AI feature: `{{AGENT_STATE}}/.rig/playbooks/product.md`;
     - new modules, public interfaces, or types that cross a module boundary: `{{AGENT_STATE}}/.rig/playbooks/design.md`;
     - a new or changed module, service, dependency, persistent store, cross-module contract, or LLM feature: `{{AGENT_STATE}}/.rig/playbooks/architecture.md`;
     - a screen, component, layout, style, interface copy, or flow: `{{AGENT_STATE}}/.rig/playbooks/ui.md`;
     - documented behavior, a recorded choice, or a falsified hypothesis: `{{AGENT_STATE}}/.rig/playbooks/docs.md`; any document, playbook, prompt, or multi-line commit message: `{{AGENT_STATE}}/.rig/playbooks/writing.md`;
     - a bug fix or a failure whose cause is unknown: `{{AGENT_STATE}}/.rig/playbooks/debugging.md`;
     - shipping code or tests: `{{AGENT_STATE}}/.rig/playbooks/testing.md`;
     - editing any instruction file: load the `instruction-craft` skill before drafting the wording;
     - the user asks whether something works in the running app, or the change touches a feature in the target app's feature map: load the `verify-app` skill; when `verify/features.tsv` or `verify/drive.py` is absent, the plan adds them to the change.
```

4. Step 2 exact text: `2. **Review the plan.** Send the plan to `spec-reviewer` before any code exists, except for a single-file change under the exemption. Send it to `taste-reviewer` when the plan carries an architecture sketch or a code-shape choice the user will see. Send it to `uiux-reviewer` when the plan touches anything `{{AGENT_STATE}}/.rig/playbooks/review.md` step 1 gives that reviewer. Set the budget from `{{AGENT_STATE}}/.rig/playbooks/review.md` step 3. Fix what they find, and tell the user what you rejected and why.`
5. Step 4 end: `When a check fails for a reason the plan does not name, follow `{{AGENT_STATE}}/.rig/playbooks/debugging.md`.` Replace remaining relative playbook paths with token paths.
6. Step 7 add before the loop sentence: `When the user asks whether a feature works in the running app, load the `verify-app` skill. When a check fails for a reason the plan does not name, follow `{{AGENT_STATE}}/.rig/playbooks/debugging.md`.` Step 9 opening: `After the spec is done and reviewed, land the work as one commit on the user's go-ahead, made with `git commit` or `agent-state snapshot`.` Use token paths for `observations.md`.

**`README.md`**
1. Replace lines 71-106 (sync details, command table, duplicate security notes) with an orientation block: `### What sync renders` keeps `Never edit a rendered file (`~/.pi/agent/AGENTS.md`, `HARNESS.md`, `agents/*`, `prompts/*`, `skills/*`) or a key the tracked settings subset owns; edit `shared/`, `hosts/pi/`, or `HARNESS.md` in the clone, then run `sync`; `.rig/playbooks/` and `tools/` stay in the clone and are read in place.` and a link to `docs/rendering.md`; `### Commands` keeps the `/agent-state` extension line, the configure line, one line saying `pull`, `status`, `snapshot`, `push`, `sync`, `check`, and `hosts` are defined in `docs/design.md`, and a link to `docs/security.md` for host-only paths, secret checks, and task-code checks. Remove the duplicated command table, render table, settings merge details, and drift note. Keep the `agent-state` skill and docs links.
2. Replace `## Secrets` lines 191-193 with one orientation sentence and link: `Host-local credentials stay out of the tree. `docs/security.md` owns the host-only paths, the literal-secret checks, and the snapshot refusals; keep the tracked `hosts/pi/settings.json` portable and track a template such as `.env.example` with no real values.`
3. Replace the 7-row workflow table with the 10-row table in workflow order. Exact left cells: `Resume`, `1. Plan`, `2. Review the plan`, `3. Get the user's approval`, `4. Write the invariants as failing tests`, `5. Hand off to the implementer`, `6. Review`, `7. Verify and stop`, `8. Hand off the session state`, `9. Commit once`. The Resume row says to run `backlog instructions overview` and read the open task when the repository has `backlog/`. The plan row uses the corrected routing: spec-reviewer for the plan above the single-file exemption, taste-reviewer for an architecture sketch or user-visible code-shape choice, uiux-reviewer for what the user sees or operates. The commit row says one commit on the user's go-ahead, made with `git commit` or `agent-state snapshot`.
4. Update line 12 playbook list if names change (no names change); line 14 keep skill list; line 39 and 82 say playbooks carry the token too, and `docs/rendering.md` owns rendering details.

### Slice B: review flow and reviewer agents

Files: `.rig/playbooks/review.md`, `.rig/playbooks/reviewing.md`, `shared/agents/implementer.md`, `shared/agents/spec-reviewer.md`, `shared/agents/taste-reviewer.md`, `shared/agents/docs-reviewer.md`, `shared/agents/test-reviewer.md`, `shared/agents/uiux-reviewer.md`, `shared/agents/fallback-runner.md`.

1. `reviewing.md` after the intro sentence: `Before reviewing, read the contract in `AGENTS.md` at the harness home and any `AGENTS.md` in the repository root. Your agent definition names the playbooks your role reads.` Update E2 to name `runtime check` in `Existing evidence`. Replace every bare `review.md` in `reviewing.md` with `{{AGENT_STATE}}/.rig/playbooks/review.md` and the bare `design.md` with `{{AGENT_STATE}}/.rig/playbooks/design.md` (lines 9, A3, A4, A7, Approve, and When the author pushes back).
2. Replace each reviewer's contract sentence with its playbook reads and the reviewing pointer; do not keep the old `Read the contract in AGENTS.md ... Follow reviewing.md` sentence:
   - `docs-reviewer.md`: `Read `{{AGENT_STATE}}/.rig/playbooks/docs.md` and `{{AGENT_STATE}}/.rig/playbooks/writing.md`; `{{AGENT_STATE}}/.rig/playbooks/reviewing.md` owns the contract read, scope, limits, and report format.`
   - `spec-reviewer.md`: `Read `{{AGENT_STATE}}/.rig/playbooks/docs.md` and `{{AGENT_STATE}}/.rig/playbooks/product.md`; `{{AGENT_STATE}}/.rig/playbooks/reviewing.md` owns the contract read, scope, limits, and report format.`
   - `taste-reviewer.md`: `Read `{{AGENT_STATE}}/.rig/playbooks/design.md` and `{{AGENT_STATE}}/.rig/playbooks/architecture.md`; `{{AGENT_STATE}}/.rig/playbooks/reviewing.md` owns the contract read, scope, limits, and report format.`
   - `test-reviewer.md`: `Read `{{AGENT_STATE}}/.rig/playbooks/testing.md`; `{{AGENT_STATE}}/.rig/playbooks/reviewing.md` owns the contract read, scope, limits, and report format.`
   - `uiux-reviewer.md`: `Read `{{AGENT_STATE}}/.rig/playbooks/ui.md`; `{{AGENT_STATE}}/.rig/playbooks/reviewing.md` owns the contract read, scope, limits, and report format.`
3. `implementer.md` item 1 becomes: `1. Read the contract in `AGENTS.md` at the harness home and any `AGENTS.md` in the repository root. It defines the code style you must produce, and its priority order is binding. Read `{{AGENT_STATE}}/.rig/playbooks/design.md` and `{{AGENT_STATE}}/.rig/playbooks/testing.md`; read the playbooks the approved plan routes for the files you edit: `{{AGENT_STATE}}/.rig/playbooks/ui.md`, `{{AGENT_STATE}}/.rig/playbooks/architecture.md`, `{{AGENT_STATE}}/.rig/playbooks/product.md`, `{{AGENT_STATE}}/.rig/playbooks/docs.md`, `{{AGENT_STATE}}/.rig/playbooks/writing.md`, or `{{AGENT_STATE}}/.rig/playbooks/debugging.md`.`
4. `review.md` step 1: clarify the single-file exemption sentence as in the design; add reviewer ownership mapping for product: `spec-reviewer` owns product S6. Step 2: add `When the change includes the target app's feature map `verify/features.tsv` and driver `verify/drive.py`, load `verify-app`, run it, and put its result under `Existing evidence:` with the screenshot path. Do not create map or driver files during review; report a missing map as an evidence gap.` Update all playbook references to token paths.
5. `fallback-runner.md` keeps its reviewing read line; add token path for reviewing.

### Slice C: remaining playbook routes, observation fix order, grilling format

Files: `.rig/playbooks/debugging.md`, `.rig/playbooks/docs.md`, `.rig/playbooks/writing.md`, `.rig/playbooks/loop.md`, `.rig/playbooks/observations.md`, `.rig/playbooks/parallel.md`, `.rig/playbooks/ui.md`, `shared/skills/agent-state/SKILL.md`, `shared/skills/grilling/SKILL.md`.

1. Replace every relative/bare playbook mention in these playbook files with `{{AGENT_STATE}}/.rig/playbooks/<name>`; prose paths use the token, and shell commands keep `$AGENT_STATE_DIR`; in `observations.md:22` replace the `$AGENT_STATE_DIR` prose path with the token. `shared/skills/agent-state/SKILL.md:12` replaces `.rig/playbooks/` with `{{AGENT_STATE}}/.rig/playbooks/`.
2. `ui.md` opening line appends: `Load the `apple-design` skill when the surface is an Apple-platform surface.`
3. `observations.md` line 12 fix order becomes: `a check that fails on the mistake; a rule line in an existing skill; a line in an existing playbook, agent, prompt, or contract; a new skill. A new skill or a contract change becomes a Backlog task.`
4. `shared/skills/grilling/SKILL.md` format block replaces the question and arrow emoji with plain `Q1 - **<question title>**: <question body...>` and `Recommendation: <your recommended answer>` lines, preserving the blank lines and `---` between questions. No emoji remain.
5. `docs.md` trigger keeps its condition and names `{{AGENT_STATE}}/.rig/playbooks/writing.md`; `debugging.md`, `writing.md`, `loop.md`, and `parallel.md` only path/trigger corrections.

### Slice D: routing tests and changelog

Files: `tests/rig-routing.test.mjs` (new), `tests/rig-product-rules.test.mjs`, `tests/rig-ui-rules.test.mjs`, `tests/rig-architecture-rules.test.mjs`, `CHANGELOG.md`.

1. New `tests/rig-routing.test.mjs` with tests:
   - every `{{AGENT_STATE}}/.rig/playbooks/<name>` reference in instruction roots (`shared/AGENTS.md`, `.rig/playbooks`, `shared/agents`, `shared/skills`, `shared/prompts`) exists, and those roots contain no relative `.rig/playbooks/` reference; `workflow.md` contains `Paths written as \`{{AGENT_STATE}}/...\``, `docs/rendering.md` contains `` `{{AGENT_STATE}}` in them names the clone root `` and `` Playbooks under `.rig/playbooks/` are read in place and are not rendered ``, and `shared/AGENTS.md` contains `Playbook files are read in place from the clone, not rendered.`; `workflow.md` and `reviewing.md` have no bare backtick-quoted short playbook name (all playbook references are token paths), and elsewhere in instruction roots a bare short playbook name appears only in a paragraph that also contains the token path for that file;
   - every playbook, agent, skill, and prompt is named by another instruction file or README (reachability; no orphans), including `verify-app` in `workflow.md` and `review.md`, `debugging.md`, `docs.md`, `writing.md`, `instruction-craft`, `prune.md` in the contract, `apple-design` in `ui.md`, `browser-sessions` and `agent-state` in the tool table, and `grilling` and `project-knowledge` in `workflow.md` step 1;
   - workflow plan routes each condition to the right playbook, `review.md` routes `verify-app`, `reviewing.md` owns the repository-root contract read, the Tool routing table has exactly the `browser-sessions` and `agent-state` rows, no never-when cell has the literal value `Never`, and `instruction-craft` and `verify-app` are absent from the table;
   - the removed strings are absent from instruction roots plus README and docs: `edit the kit first`, `BACKLOG.MD GUIDELINES START`, emoji markers in `grilling`, and the old product-to-taste phrases `a product choice the user will see or the plan carries an architecture sketch` and `send a product choice or a plan carrying an architecture sketch to \`taste-reviewer\``;
   - workflow headings and README workflow rows follow the same order with this exact mapping: `## Resume`/`Resume`, `1. **Write the plan.**`/`1. Plan`, `2. **Review the plan.**`/`2. Review the plan`, `3. **Get the user's approval.**`/`3. Get the user's approval`, `4. **Write the invariants as failing tests**`/`4. Write the invariants as failing tests`, `5. **Hand off to the implementer**`/`5. Hand off to the implementer`, `6. **Review**`/`6. Review`, `7. **Verify and stop.**`/`7. Verify and stop`, `8. **Hand off the session state**`/`8. Hand off the session state`, `9. **Commit once.**`/`9. Commit once`;
   - docs authority: `docs/design.md` has no rendering guarantee, drift, or snapshot sections and links to `docs/rendering.md` and `docs/security.md`; README has no sync-render table, no command table, and `## Secrets` has no host-only name list or literal-secret rule; `docs/rendering.md` and `docs/security.md` name their owned facts.
2. Update existing tests that assert the old workflow route text, the old reviewer read sentence, or introduce the word `kit` in a test title; keep every TASK-44 rule assertion intact.
3. Add under `[Unreleased]` in `CHANGELOG.md`:

```
### TASK-45 Make the rig decision-routed and remove redundant or unreferenced paths

- `.rig/playbooks/workflow.md` adds a Resume section and a plan-time route list for every playbook, skill, and failure path; `shared/AGENTS.md` keeps a two-row tool table for tools outside the workflow, fixes the single-file exemption, removes the stale kit rule and embedded Backlog block, and fixes the snapshot wording.
- Reviewers read the harness and repository-root contracts through `reviewing.md`; `review.md` routes `verify-app`; `implementer.md` reads the playbooks the plan routes; product sketches go to `spec-reviewer`.
- `observations.md` includes playbook lines in its fix order; `shared/skills/agent-state/SKILL.md` uses token paths; `grilling` formats rounds without emoji; `docs/design.md`, `docs/rendering.md`, `docs/security.md`, and `README.md` keep one authoritative home for rendering, security, commands, and workflow.
- `tests/rig-routing.test.mjs` and the existing rig tests assert path resolution, reachability, routing, workflow order, and docs authority.
```

### Slice E: docs authority

Files: `docs/design.md`, `docs/rendering.md`, `docs/security.md`.

1. `docs/design.md`: delete sections `Rendering guarantees`, `Drift and check behavior`, and `Snapshot and push rules`. In `The clone is not a home`, replace the five bullets about clone resolution, home path, resolved paths, and the clone-inside-home guard with one pointer to `docs/rendering.md`. In the token section, replace the paragraph with one pointer to `docs/rendering.md`. In the settings-subset section, keep one summary sentence and point to `docs/rendering.md` for the merge, additive keys, refusal behavior, and drift probe. Under `Command boundaries`, add one line saying rendering details are in `docs/rendering.md` and host-only paths, literal-secret checks, and task-code checks are in `docs/security.md`. Keep repository-relative paths in the design doc. Keep command boundaries; rewrite `Why agent and playbook bodies stay together` to say agent bodies use `{{AGENT_STATE}}/.rig/playbooks/` references so they read from the clone in any repository.
2. `docs/rendering.md`: add a scope sentence at top: owns render map, token rewrite, settings merge, drift coverage, clone guard, hermetic tests, troubleshooting; points to `docs/design.md` for command boundaries and `docs/security.md` for safety checks. Add: `Playbooks under `.rig/playbooks/` are read in place and are not rendered; `{{AGENT_STATE}}` in them names the clone root.` Add: `Never edit a rendered file in the home; edit sources in the clone and run sync.`
3. `docs/security.md`: add a scope sentence at top: owns host-only paths, literal-secret checks, and the task-code check; points to `docs/design.md` for command boundaries. Keep all security behavior details here.

## Slices

Slices: A, B, C, D, E in parallel.

Each slice changes a disjoint file set. Implementers must follow the exact route wording and path style in this plan; no slice edits another slice's files.

## Review and checks

1. Run `npm run check` and `git diff --check` after all slices land. `npm run check` must exit 0 with all existing and new tests passing, typecheck clean, and observations check clean.
2. Catch-up check (scoped to instruction roots, so the new routing test's own patterns do not match): `git grep -n '\.rig/playbooks/' -- shared/AGENTS.md .rig/playbooks shared/agents shared/skills shared/prompts | grep -v '{{AGENT_STATE}}/\.rig/playbooks/'` must be empty; `git grep -nE '\`(product|design|architecture|ui|docs|writing|debugging|testing|workflow|review|reviewing|parallel|loop|observations|prune)\.md\`' -- .rig/playbooks/workflow.md .rig/playbooks/reviewing.md` must be empty; `git grep -n 'edit the kit first' -- shared/AGENTS.md .rig/playbooks shared/agents shared/skills README.md docs` and `git grep -n 'BACKLOG.MD GUIDELINES' -- shared/AGENTS.md .rig/playbooks shared/agents shared/skills README.md docs` must be empty; the `grilling` skill format must contain no question or arrow emoji (check the code points U+2753 and U+27A1).
3. Send the whole landed diff to `spec-reviewer`, `taste-reviewer`, `docs-reviewer`, and `test-reviewer` in parallel, 20-turn budgets, with the minimum turn budget and shared-machine rules; `uiux-reviewer` is not triggered because no screen, component, layout, style, interface copy, or user flow changes. Fix every must-fix and valid minor, then re-run checks. Correction checks are one check sent only to reviewers that raised must-fixes, 8-turn budgets.
4. Present the `shared/AGENTS.md` diff to the user for the sensitive-path read. Only after the user reads and approves, run `python3 -I tools/state.py sync` and `env -u AGENT_STATE_DIR python3 -I tools/state.py check`; both must exit 0.
5. Record TASK-45 notes with slice results, reviewer verdicts, commands, and any waiver; check the five acceptance criteria only when each is proven; set TASK-45 Done through the Backlog CLI; then report the commit and push state on the user's go-ahead.

## Done when

`npm run check` exits 0 and `env -u AGENT_STATE_DIR python3 -I tools/state.py check` exits 0 after the sensitive-path approval, with TASK-45 acceptance criteria 1-5 checked and the TASK-45 task notes updated.

## Out of scope

- Runtime code under `tools/` and `extensions/`, including drift coverage and the `npm pack` files list in `HARNESS.md`.
- Changing the `pi-compact-at` user guide in README.
- Creating new skills, playbooks, prompts, or dependencies.
- Editing `shared/skills/*` wording other than the `grilling` emoji format and the `agent-state` path reference required by this plan.
- Committing TASK-45 or pushing it before the user's go-ahead.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Landed Slices A-E:
- Slice A: shared/AGENTS.md adds the Resume/route rule, merges the single-file exemption, replaces the stale kit step, fixes snapshot wording, compacts the Backlog block, and keeps a two-row tool table; .rig/playbooks/workflow.md adds the token-path sentence, Resume section, plan route list, verify-app and debugging routes; README.md replaces duplicated rendering/security/command details with links and the 10-row workflow table.
- Slice B: .rig/playbooks/reviewing.md owns the harness and repo-root contract read; reviewer agents use token paths; implementer reads only the playbooks the approved plan routes; review.md routes verify-app and product sketches to spec-reviewer.
- Slice C: playbook references use {{AGENT_STATE}}/.rig/playbooks/<name>; ui.md routes apple-design; observations.md fix order includes playbooks; grilling uses plain Q1/Recommendation format; agent-state skill uses the token.
- Slice D: new tests/rig-routing.test.mjs asserts token resolution, read-in-place rule, bare-name rule, reachability, route mapping, removed strings, workflow/README order, and docs authority; product/UI tests updated; CHANGELOG.md has the TASK-45 entry.
- Slice E: docs/design.md keeps pointers; docs/rendering.md and docs/security.md own their facts and scope sentences.

Review wave (20-turn budgets): spec-reviewer clean; taste-reviewer clean; docs-reviewer changes needed; test-reviewer changes needed. Must-fixes fixed: restored snapshot and clone-resolution facts in docs/security.md and docs/rendering.md and guarded them in tests; tightened the bare-name matcher in tests/rig-routing.test.mjs and switched route assertions to flat() with step 4/step 7 assertions. Triaged minors fixed: README dedupe and wording, grilling/emoji cleanup done, uiux-reviewer read order, shared/AGENTS.md rewrapping and token paths in reviewer-choice lines, security refusal wording narrowed to tracked-path refusals, docs scope sentences. Correction checks: docs-reviewer clean; test-reviewer clean. No waiver.

Commands:
- npm run check: exit 0, 153 tests pass, typecheck clean, observations: 1 file(s), 0 problem(s)
- git diff --check: exit 0
- catch-up greps: empty (no relative .rig/playbooks paths, no bare backtick playbook names in workflow.md/reviewing.md, no stale kit or Backlog block, no grilling emoji)
- Owner read and approved shared/AGENTS.md diff
- python3 -I tools/state.py sync: rendered 17 files into pi, exit 0
- env -u AGENT_STATE_DIR python3 -I tools/state.py check: exit 0
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Made the rig decision-routed: every playbook and skill has a route at the step where it fires, playbook paths resolve from the agent-state clone in any repository, reviewers read the contract through reviewing.md, verify-app and debugging are called, and docs/README keep one authoritative home per fact. Removed stale kit and Backlog text, fixed single-file exemption and snapshot wording, removed grilling emoji, and added tests/rig-routing.test.mjs. Checks: 153 tests pass, state sync/check pass after owner review. Committed locally; push separate.
<!-- SECTION:FINAL_SUMMARY:END -->
