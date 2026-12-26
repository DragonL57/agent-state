# The rig

The rig is my personal coding setup for AI agents on [pi](https://pi.dev). `agent-state` backs up this setup in Git and restores it to each machine's pi home.

## How the rig is put together

The rig is a set of small parts that one agent session reads in order. The contract sets the rules, playbooks carry the procedures, agents give each role its scope, skills load for a matching task, and Backlog, the observation store, and each project's knowledge file keep work, lessons, and compiled facts between sessions.

| Part | Where | What it does |
| --- | --- | --- |
| Contract | `pi/AGENTS.md` | Rules every session reads: invariants and routing for workflow, delegation, code quality, the response-style pointer, Git safety, and the pi host facts. |
| Playbooks | `.rig/playbooks/` | Step-by-step procedures and shared rules the rig uses: workflow, review and reviewing, parallel work, workspaces, core rules, testing, writing, design, docs, UI, product, architecture, security, performance, debugging, loop, prune, and observation review. Agent cards compile the rules they need through includes; the orchestrator reads the procedures in place. |
| Workspaces | `tools/workspace.py`, `.rig/playbooks/workspaces.md` | One branch, one worktree, and one runtime namespace per task in a host-local registry, with a project-owned `.rig-env.sh` adapter for runtime services. |
| Agents | `pi/agents/` | Self-contained role cards: `implementer`, `scout`, `planner`, `plan-critic`, `review-coordinator`, `spec-reviewer`, `taste-reviewer`, `test-reviewer`, `docs-reviewer`, `uiux-reviewer`, `security-reviewer`, and `performance-reviewer`. |
| Workflows | `pi/workflows/` | Saved pi workflows rendered to `~/.pi/agent/workflows/`: `plan-swarm` for scouting, planning, and critique; `build-review` for a build wave, routed reviewers, and the review coordinator. Both are invoked by name through `SubagentWorkflow`, with a recorded fallback to named `Agent` calls. |
| Skills | `pi/skills/` | Instructions an agent loads when a task matches: `agent-state`, `agentic-system-design`, `apple-design`, `browser-sessions`, `grilling`, `instruction-craft`, `project-knowledge`, and `verify-app`. |
| Prompts | `pi/prompts/` | Explicit slash commands, such as `/duo`. |
| Harness notes | `pi/HARNESS.md` | Pending harness work and settled decisions, rendered beside the contract. |
| Work tracking | `backlog/` | Backlog tasks that hold the plan, acceptance criteria, notes, and final summary for a change. |
| Observation store | `observations/`, `tools/observe.py`, `.rig/playbooks/observations.md` | One file per correction, repeated workflow, or failed rule. `observe.py brief` reports the open queue and when a review is due; workflow step 6 and session startup in Resume apply safe automatic upgrades through the normal review and check gate. |

```text
rig source (one clone, beside the pi home)
  pi/                   contract, agents, skills, prompts, workflows, settings/subagents/adapter subsets, permission policy, launcher
  .rig/playbooks/       procedures
  backlog/              task plans and outcomes
  observations/         lessons and review queue
          |
          | python3 -I tools/state.py sync  (pull renders too)
          v
pi home  ~/.pi/agent
          |
          v
agent session reads the rendered contract and compiled self-contained agent cards; the orchestrator opens playbooks and tools from the clone through `{{AGENT_STATE}}`
```

The contract is the entry point for every session. Agent cards compile their rules from `.rig/playbooks/` through `{{include: ...}}` at render time, so each card is self-contained and a subagent reads only the repository's own `AGENTS.md` when present and its brief. The orchestrator still reads the playbooks in place and runs the two saved workflows. Skills open when a task matches their trigger, and prompts are explicit slash commands.

Backlog owns the work item. Task notes and the final summary carry session state between agents. The observation store holds lessons that outlive one session; `brief` reports a review due at 10 open entries or when the oldest entry is 14 days old, and `.rig/playbooks/observations.md` gives the review procedure.

Playbooks stay in the clone and are read in place by the orchestrator; includes compile the rules a subagent needs into its rendered card, and `pi/workflows/*.js` renders to `~/.pi/agent/workflows/`. Rendered contracts, agents, prompts, skills, and workflows reach clone files through `{{AGENT_STATE}}`, which resolves to the clone root; playbooks carry the same token for paths in the clone. Only the pi-facing files are written into `~/.pi/agent`. `docs/rendering.md` owns rendering details.

## The rig as a graph

### Schema-2 scope-locked graph

For every new plan, plan approval records `--lock-scope` and a schema-2 hash of the canonical plan and AC text. AC checkbox state, status, notes, and final summary stay outside the hash, so finalization can still mark `commit`. Later scope edits fail closed. One global correction budget of two fail marks spans the task history across plan-review, build, review, and verify. The second fail stops the run; a third fail or any other non-stop mark is rejected without append.

The locked successors are `plan` -> `plan-review` -> `build` -> `review` -> `verify` -> `commit`. Failed verify returns only to `build`, then review runs again. Post-lock skips and verify-to-plan returns are disabled. No edge creates a Backlog task. Generic stop requires explicit same-scope `--resume`; `--terminal` stops, cap stops, and `commit` cannot resume. New scope requires an owner-requested new task.

### Legacy schema-1 graph

The definitions, drawings, per-node budgets, verify-to-plan return, and automatic stop read-through below apply only to tasks with no schema-2 mark. New plans use the scope-locked graph above.

The rig is an agentic computation graph: a run is a path through fixed nodes, and the policy around it changes only through a gated upgrade. Both drawings below are Mermaid.

- **Node:** one workflow step or one planned unit.
- **Edge:** the handoff from one node to the next.
- **Gate:** a command or read-back whose output picks the edge.
- **Scheduler:** the orchestrator session that runs `tools/riglog.py next` to pick the next node from the ledger and records each mark. `tools/riglog.py mark` enforces the run graph transitions, records a `--skip` only with a non-empty `--note`, and `tools/riglog.py next` reads a trailing `stop` through to the resume node.
- **Loop:** a rework edge that re-enters an earlier node, with a fixed two-round budget on the plan-review and review must-fix edges; the review must-fix edge resumes the unit's implementer and the raising reviewer's sessions.

`.rig/playbooks/workflow.md` owns the binding procedure, and `tools/riglog.py` records one mark per node in the host-local ledger.

The run graph starts at Resume and ends at one local commit or a stop condition, over six phases: `plan` -> `plan-review` -> `build` -> `review` -> `verify` -> `commit`. The plan-review loop re-enters step 1 for at most two rounds, the review must-fix loop re-enters step 3 and resumes the unit's implementer and the raising reviewer's sessions for at most two rounds, and a failed verify returns to `plan` or `build` before the run reaches `review` again. `tools/riglog.py mark` enforces the successor table, the owning-node fail returns, the first-mark note rule, the two `--skip` cases with a non-empty `--note`, and the recovery ban that rejects skips while a fail return is unresolved; `tools/riglog.py next` reads a trailing `stop` through to the resume mark, keeps a cap-reached stop with its cap reason, and lists the owning-node marks after a failed verify. Handoff records the phase chain as `Phases: <phase> -> ...` in the task notes, and when the ledger has no marks for the task Resume falls back to that chain: it records the phase after the last phase with `--note <chain>`, reads through a trailing `stop` to take the successor of the phase before it, and treats a chain ending at `commit` as done with no mark. On a task with no marks on this host, the first mark is `plan`, or `stop`; any other phase in the chain, including `commit`, needs a non-empty `--note` naming that chain.

```mermaid
flowchart TD
    R["Resume: no mark"] --> S1["1 Plan with plan-swarm"]
    S1 --> G1{"check-plan gate"}
    G1 -->|"pass: mark plan"| S2["2 Plan-review gate"]
    G1 -->|"fail: return to plan"| S1
    S2 --> G2{"plan review verdict"}
    G2 -->|"must-fix: back to plan, max 2 rounds"| S1
    G2 -->|"clean: mark plan-review"| S3["3 Build units with build-review"]
    S3 --> G3{"implementer-check gate"}
    G3 -->|"fail: rework unit"| S3
    G3 -->|"pass: mark build"| S4["4 Review"]
    S4 --> G4{"review verdict"}
    G4 -->|"must-fix: back to build, resume implementer, max 2 rounds"| S3
    G4 -->|"clean: mark review"| S5["5 Verify"]
    S5 --> G5{"verify checks"}
    G5 -->|"fail: plan defect"| S1
    G5 -->|"fail: build defect"| S3
    G5 -->|"pass: mark verify"| S6["6 Hand off and commit"]
    S6 -->|"mark commit"| DONE["Done: one local commit"]
    S1 -->|"stop condition: mark stop"| STOP["Stop to user"]
    S3 -->|"stop condition: mark stop"| STOP
    STOP --> USER["User"]
```

The policy graph shows where policy edits come from. Ledger marks and observation records reach the automatic upgrade gate. A gate that allows one cluster of observations with the same target updates one existing playbook, agent, skill, doc, or focused check; a contract change stays at the stop condition. The next run reads the updated policy, and the observation loop stops at two failed fix attempts. The six workflow nodes, their edges, and their fail returns are in the run graph above.

```mermaid
flowchart LR
    LEDGER["Host-local ledger events.jsonl"] --> REPORT["riglog report and brief"]
    OBS["Observation records"] --> OBSBRIEF["observe.py brief"]
    REPORT --> GATE{"Automatic upgrade gate"}
    OBSBRIEF --> GATE
    GATE -->|"allowed: one cluster of the same target"| POLICY["Policy: playbooks, agents, skills, docs, checks"]
    GATE -->|"blocked, contract change, or two failed fix attempts: leave open"| OBS
    POLICY -->|"read on Resume"| RUN["Run graph: Resume to commit"]
    RUN -->|"each node writes a mark"| LEDGER
```

## The rig workflow

The full procedure lives in `.rig/playbooks/workflow.md`. A run that asks for a grant also goes through the gate in step 1: when a check can fail and one command prints a number that improves, the loop shape in `.rig/playbooks/loop.md` applies; a check with no number picks the plan flow; no check that can fail means no unattended run. The workflow has no approval gate for reversible steps; its only stops are the stop conditions in pi/AGENTS.md under Workflow, recorded with `mark stop` at any step.

| Step | What you do | What it produces |
| --- | --- | --- |
| Resume | At session start, when the repository has `backlog/`, run `backlog instructions overview` and read the open Backlog task, including the last session's handoff notes in its notes and final summary. Run `python3 -I "$AGENT_STATE_DIR/tools/observe.py" brief` and verify the state with `git status -sb`, `git log --oneline -5`, the referenced Backlog tasks, and the checks they name. Read open observations and run a ready automatic upgrade. When the repository has `backlog/`, `riglog.py next --task <TASK-id>` prints the task's next node from its ledger marks; `.rig/playbooks/workflow.md` Resume has the full procedure. | Current state, gates to watch, a review-due flag, and the first action. |
| 1. Plan | Reuse or create a Backlog task. Write the plan before the first edit: files, units, checks, exit condition, defaults, and out of scope; add acceptance criteria, and route the task to the playbooks and skills workflow step 1 names. Invoke `plan-swarm` by name with areas, units, context, and lenses so `scout`, `planner`, and `plan-critic` return drafts and critiques; verify each draft and write the merged plan, card, and graph yourself. | A Backlog task with a plan and acceptance criteria, plus routed sketches and checks. A granted run's plan also records the shape, judge files, budget, and stop conditions; a loop run's plan also names the metric command and the may-change list. |
| 2. Plan-review gate | Send the plan to the baseline `spec-reviewer` for a change above the single-file exemption; add `taste-reviewer` for an architecture sketch or user-visible code-shape choice, `uiux-reviewer` for anything the user sees or operates, `security-reviewer` only when security is routed, and `performance-reviewer` only when performance is routed. Fix valid findings and report what you rejected and why. | Review reports and a reviewed plan. |
| 3. Build | Apply plan defaults and reviewer user decisions with a safe default; ask one numbered batch for user-only answers that have no safe default. For shipping code, write failing invariants first. Compute wait-ordered waves from the graph and invoke `build-review` by name with `{task, plan, waves}` for shared-checkout units; it runs one test-first `implementer` per ready unit, its routed reviewers on a passing check, and one `review-coordinator` for two or more reports. Worktree and workspace units use named `Agent` calls: a worktree unit spawns with `Agent(isolation: "worktree")` and a runtime unit gets a rig workspace after the current-turn go-ahead naming the workspace. Count implementers and reviewers together: eight active subagents by default; start at five when the split is uncertain. A workflow failure falls back the same way with the substitution reported as a defect. | Tested units and a per-unit review corpus. |
| 4. Review | Judge the build-review reports and run any remaining review round while other units keep running. Launch every reviewer of a round in one message; a single stream gets one round, and a batch only within the 400-line cap with one verdict per stream or tree. The coordinator consolidates findings and coverage only, with no verdict; the orchestrator computes the verdict and states the decision. Fix valid findings; a must-fix returns to step 3. A must-fix resumes the unit's implementer session and the raising reviewer's session with only the delta. | Review reports and verdicts, with each finding fixed, waived, or decided. |
| 5. Verify | Read the diff, run proportionate checks, and report the real output, including any failure. Mark each `Done when` clause met or not met, record what the checks did not cover, and stop once current criteria and checks pass. For schema-2 locked tasks, a failed verify returns only to step 3 and plan defects stop terminally; schema-1-only tasks keep the legacy step 1 or step 3 return. | Check results that settle the change, with each `Done when` item met or not met and what the checks did not cover. |
| 6. Hand off and commit once | Write the session handoff into the task notes; append the recorded phase chain. Run the retrospective and automatic upgrade gate; resolve or enter observations; make one local commit without asking for the task (an automatic upgrade also commits its resolution moves). Push, merge, and other gated git actions stay on the user's go-ahead. | One local commit for the task, a task record, and the entered or resolved observations named, or observations: none. |

## Backing up and restoring with agent-state

`agent-state` is the Git repository and small manager that keep one pi setup in sync. One clone per machine holds the source, and `~/.pi/agent` holds rendered output. Keep the clone beside the pi home; the manager refuses a clone nested inside the home it renders.

### Quick start

```bash
git clone https://github.com/DragonL57/agent-state.git ~/agent-state
export AGENT_STATE_DIR=~/agent-state    # add to your shell profile
python3 -I ~/agent-state/tools/state.py sync
```

The clone the script lives in is the default when `AGENT_STATE_DIR` is unset. The observation snippets read `$AGENT_STATE_DIR`; each snippet says what to do when it is unset.

pi's home is `~/.pi/agent`. `AGENT_PI_HOME` overrides the home the manager renders, which is how the tests render into temporary directories. `info` prints the state path, the pi home, and origin.

### What sync renders

`sync` renders the contract, `HARNESS.md`, compiled agent cards, prompts, skills, workflows, and the tracked permission policy and launcher, and merges the tracked settings, subagents, and adapter subsets. It expands `{{include: <clone-relative path>}}` in every rendered text source, so each card is self-contained and names no playbook path. Host-local MCP server entries in `~/.pi/agent/mcp.json` stay local and manual. It removes rendered copies of sources that disappeared, prunes orphan entries from the renderer-owned agent, prompt, skill, and workflow trees, and refuses source symlinks, symlinked owned home trees, or symlinked mapped parents before writing. Every `{{AGENT_STATE}}` token in a rendered file becomes the clone root. No tracked source file may hard-code a home path. `docs/rendering.md` owns the render map, token rewrite, settings and adapter merge, drift coverage, missing-source and symlink rules, and troubleshooting.

Never edit a rendered file (`~/.pi/agent/AGENTS.md`, `HARNESS.md`, `agents/*`, `prompts/*`, `skills/*`, `workflows/*`, `bin/pi`, `pi-permissions.jsonc`, `mcp-adapter.json`) or a key the tracked settings, subagents, or mcp-adapter subset owns; edit `pi/` in the clone, then run `sync`; `.rig/playbooks/` and `tools/` stay in the clone and are read in place.

### Commands

pi exposes the manager as `/agent-state <verb>` through the `extensions/pi-state/` extension. The extension runs `tools/state.py`; a shell runs the same script with `python3 -I <clone>/tools/state.py <verb>`.

`/agent-state configure [clone-url]` is the extension's setup verb: it connects `origin` when the clone has none, then renders the pi home and reloads pi; a clone that already has `origin` reports that and stops without rendering. A fork URL replaces the default remote.

`pull`, `status`, `snapshot`, `push`, `sync`, `check`, and `info` are defined in `docs/design.md`; `docs/security.md` covers host-only paths, secret checks, and task-code checks.

The `agent-state` skill documents the manager. `pi/skills/agent-state/SKILL.md`, `docs/design.md`, `docs/rendering.md`, and `docs/security.md` hold the details.

## Mistral Vibe (opt-in derived slice)

The rig can derive an opt-in Mistral Vibe host from the same canonical sources, with pi remaining the default. `backlog/docs/specs/vibe-host.md` is the authoritative specification; `backlog/decisions/decision-19` records the rationale and supersedes decision-5 as a whole.

### Vibe commands

From the clone root, this example renders and inspects only disposable homes:

```bash
(
  set -euo pipefail
  export AGENT_STATE_DIR="$PWD"
  export AGENT_STATE_TEST=1
  tmp="$(mktemp -d)"
  trap 'rm -rf -- "$tmp"' EXIT
  export HOME="$tmp/home"
  export VIBE_HOME="$tmp/runtime-vibe"
  export AGENT_PI_HOME="$tmp/pi"
  export AGENT_VIBE_HOME="$tmp/vibe"
  mkdir -p "$HOME" "$VIBE_HOME" "$AGENT_PI_HOME" "$AGENT_VIBE_HOME"
  unset AGENT_STATE_HOSTS
  python3 -I "$AGENT_STATE_DIR/tools/state.py" sync                            # unset selector: pi only
  AGENT_STATE_HOSTS=vibe python3 -I "$AGENT_STATE_DIR/tools/state.py" sync     # derived Vibe home only
  AGENT_STATE_HOSTS=pi,vibe python3 -I "$AGENT_STATE_DIR/tools/state.py" sync  # both disposable homes
  AGENT_STATE_HOSTS=vibe python3 -I "$AGENT_STATE_DIR/tools/state.py" check
  AGENT_STATE_HOSTS=vibe python3 -I "$AGENT_STATE_DIR/tools/state.py" info     # names each selected home
)
```

Every real-home sync or cutover requires fresh explicit owner approval of the current exact owner-read manifest. Do not remove the temporary-home overrides or run against the default homes without that approval and manifest.

## pi setup

Clone the repository beside the pi home and render as in the quick start, then restart pi:

```bash
git clone https://github.com/DragonL57/agent-state.git ~/agent-state
export AGENT_STATE_DIR=~/agent-state
python3 -I ~/agent-state/tools/state.py sync
```

The package is private and clone-first: install nothing from npm or the pi package registry. A clone made with `git clone` already has `origin`; `/agent-state configure [clone-url]` adds `origin` to an existing clone that has none, renders the pi home, and reloads pi. A clone that already has `origin` reports that and stops without rendering. If the clone does not exist, `configure` errors with the `git clone` line instead of creating state inside the pi home. Pass a URL to use a fork: `/agent-state configure https://github.com/you/agent-state.git`.

The extension lives in `extensions/pi-state/`. `pi/settings.json` lists `{{AGENT_STATE}}/extensions/pi-state/index.ts` in `extensions`, so `sync` wires the clone copy into pi's settings. The extension finds the clone through `AGENT_STATE_DIR`, then `PI_STATE_DIR`, then `PI_CODING_AGENT_DIR`, then `~/agent-state`.

`sync` also renders `~/.pi/agent/bin/pi` from `pi/bin/pi`, `~/.pi/agent/workflows/*.js` from `pi/workflows/*.js`, merges `pi/subagents.json` and `pi/mcp-adapter.json`, and renders the permission policy from `pi/pi-permissions.jsonc`; host-local MCP server entries in `~/.pi/agent/mcp.json` stay local and manual. The launcher is a copy of the pi 1.10.0 managed launcher that defaults `MCP_DIRECT_TOOLS=__none__` and `PI_BG_FEATURES=process` when unset, so each request carries the `mcp` gateway and namespace proxies instead of every deferred MCP schema, and background work keeps the process tools. Tracked settings disable `builtin:codemode` and `builtin:tool-search`, the policy denies the four built-ins `defaultTools` excludes, subagent descriptions use compact mode with workflows enabled (`workflowToolExposure: "skill"`) and a concurrency cap of 8, and role definitions exclude tool packages they do not use. An explicit env value still wins. On a pi upgrade, copy the new managed launcher over `pi/bin/pi` and keep the two env defaults. `python3 -I tools/measure_surface.py` prints request counts from a throwaway home rendered only from tracked files; host-local MCP servers are outside that number.

### Early compaction

The `pi-compact-at` extension lives in `extensions/pi-compact-at/`. `pi/settings.json` lists `{{AGENT_STATE}}/extensions/pi-compact-at/index.ts` in `extensions`, so `sync` wires the clone copy into pi's settings. It decides when to compact and precomputes a background summary below the threshold; `@lll9p/pi-better-compaction` stays the summarizer on pi's normal compaction path, its package source is unchanged, and its behavior is configured through the host-local `~/.pi/agent/extensions/pi-better-compaction/config.json`.

- **Threshold.** The default is 30% of the active model's context window used, so a 1M model compacts at 300,000 tokens. A fixed count accepts `k` or `m` suffixes, such as `250k` or `1.5m`, or a plain integer such as `250000`, and `off` disables it. Percentages run from 1 to 99, decimals allowed, and fixed counts from 50,000 to 10,000,000. The resolved threshold has a 50,000-token floor because pi keeps 20,000 recent tokens and compactions below the kept tail fail with "Nothing to compact".
- **When it runs.** The extension sets pi's native compaction threshold for the active model, so pi compacts mid-run when context usage reaches the resolved threshold, between tool batches or before the next assistant response, and continues the run. The reserve is `window - limit + 1`, so pi's `contextTokens > window - reserve` check fires at or above the limit; a limit above the window sets reserve `0` and leaves only pi's overflow path. When no active model exists or the native write is unavailable, the settled fallback triggers `ctx.compact` only on `agent_settled`, when pi is idle, the run was not aborted, and no messages are queued. The extension never aborts an active turn.
- **Futility.** Two consecutive threshold compactions that leave usage at or above the threshold stop further attempts, warn once, and cancel later native threshold compactions until usage drops below the threshold or the threshold changes. Aborted threshold compactions clear the awaiting state without a warning or futile count; a failed one warns once without counting.
- **Background precompute.** While usage is below the resolved threshold in a precompute band, the extension starts one background summary using pi 1.11.0's `compact()` with the model and thinking that better-compaction's configured-model fallback would use, or the session model and thinking where that path falls back to pi's default. The band starts `min(60,000, max(8,000, floor((limit - cycleStart) / 2)))` tokens below the threshold, where `cycleStart` is the first below-threshold usage after a reset and stays fixed for the cycle. Precompute starts only when pi compaction is enabled, the threshold is valid and on, compaction has not stopped after futility, better-compaction does not handle the provider natively, fewer than two failed attempts are recorded in the cycle, no held summary or job is active, and the minimum post-swap footprint fits before the threshold. The planner mirrors pi's projection, so active `context_edit` entries that survive projection are allowed (pi recovery omissions and replacements), and edits summarized away before the newest compaction boundary are ignored. The plan and held summary record the ordered active projected context-edit ids; a new active edit during preparing aborts the job, including when a completed turn reaches the threshold with no intervening observation, and a change to those ordered ids makes a held summary stale, which counts one failed attempt. Configured model and thinking come from the host-local better-compaction config through a read-only adapter pinned to version 0.7.4; in that adapter, a `responsesCompactApis` value that is not a string array (or contains a non-string) discards that override and keeps the defaults, and supported string entries are filtered to the two Responses APIs `openai-responses` and `openai-codex-responses`. Precompute stays off for `anthropic-messages` and APIs listed in `responsesCompactApis` when that config enables better-compaction's native handling. On a completed `turn_end` at or above the threshold, a valid held summary is applied through pi's boundary draft when the branch and compaction lineage are unchanged, the active projected context-edit ids match the held summary, the first kept entry is present, the summary is nonempty, and the projected post-swap context fits at or below the threshold minus the lead. Error or aborted turns, manual compaction, overflow, and threshold checks before a turn or before the first assistant response skip the held summary and fall back to pi's normal compaction; a stale, failed, or unfit summary also falls back without cancelling. On `agent_settled` with `aborted: true`, the extension skips `observe` so an aborted run does not start a billed background summary; observation waits for the next event. Completed summaries that are not ready and errors count toward a two-attempt per-cycle cap, retries pause until the next compaction, model change, or new session, and session start or shutdown, threshold, model, or compaction-enabled changes, compaction events, and branch switch, fork, or tree clear the in-memory state. A boundary-draft compaction emits only `entry_appended` and not `session_compact`, `compaction_start`, or `compaction_end`, so the extension's status transition and one info notification surface it. Background summaries that never apply are still billed as tokens. Tests prove zero summarizer calls at the boundary hook when a held summary applies; live latency is unverified.
- **Native settings.** The override lives in the host-local `~/.pi/agent/settings.json` under `compaction.modelOverrides["<provider>/<id>"].reserveTokens`, with previous and applied values recorded in `~/.pi/agent/pi-compact-at-native.json`. `off` restores every recorded model only when its current value still equals the applied value, leaves external edits and unowned overrides carrying `reserveTokens` untouched with a warning, and removes empty override and compaction containers after a restore. Writes take a lock on `<settings.json>.lock`, refuse malformed files without overwriting them, and run only on session start, model change, or `/compact-at`. Per-session values stay host-local and are not tracked; compaction settings in a project's `.pi/settings.json` win. Pi reloads settings on startup or `/reload`: `/compact-at` changes reload immediately when the session is idle, and while busy they write the file and tell you to run `/reload` after the current run or compaction finishes. Session-start and model-change writes notify you to run `/reload`; until then, the previously loaded native threshold stays active and the settled fallback also applies.
- **Config.** `~/.pi/agent/pi-compact-at.json` has one schema: `{"default":"30%"}` where the value is a percent threshold, a `k`/`m` token count, a plain integer token count, or `"off"`. A missing file or `{}` means the built-in 30% default. The old `{"defaultLimit":250000}` file is invalid: delete it or replace it. An invalid file warns once per distinct problem and keeps the last valid default; `/compact-at global` reports the problem on each request, and status names the broken config and tells you to edit or delete it.
- **Compaction model.** `@lll9p/pi-better-compaction` reads `~/.pi/agent/extensions/pi-better-compaction/config.json`; the package source stays unchanged. `compactionModel` takes `"provider/model-id"`, or `null` for the current chat model, and `compactionThinkingLevel` takes `off`, `minimal`, `low`, `medium`, `high`, `xhigh`, or `max`. `responsesCompactApis` lists the APIs that use native Responses compaction; `[]` disables it because native compaction ignores the model and thinking settings, so the configured fallback model runs on Responses APIs (`openai-responses` and `openai-codex-responses`) instead. The tradeoff is no opaque native checkpoint continuity, and a failed compaction warns and falls open to pi's default compaction. The config is host-local and untracked, `state.py sync` neither creates nor prunes it, and each host chooses its own model. This host uses:
  ```json
  {
    "compactionModel": "commandcode/deepseek/deepseek-v4.1-flash-fast",
    "compactionThinkingLevel": "high",
    "responsesCompactApis": []
  }
  ```
- **Command.** `/compact-at` and `/compact-at status` print the effective threshold, its source (`session`, `config`, or `default`), the resolved token count for the active model, current usage, state, a `precompute:` line, and a `native:` line showing applied, pending reload, off, unavailable, or unknown (read error). The `precompute:` line shows `off` with the reason (`threshold off`, `threshold unresolved; use a model with a valid context window`, `compaction stopped`, `pi compaction is disabled in settings`, or `better-compaction handles this provider natively`); `idle` with the wait or block reason (`waiting for context usage`, `waiting for the next turn`, `starts at <tokens> tokens`, `not enough room before threshold; pi's normal compaction will run`, `at threshold; the next completed turn uses pi's normal compaction`, or `retries paused until the next compaction, model change, or new session`); `preparing (background summary)`; `held (summary <tokens> tokens, kept <tokens> tokens)`; `precompute: failed (falls back to pi's normal compaction): <sanitized error>`; or, after two failures in a cycle, `precompute: failed (falls back to pi's normal compaction; retries paused until the next compaction, model change, or new session): <sanitized error>`. Background summaries that never apply are still billed as tokens. `/compact-at 30%` and `/compact-at 250k` set a session threshold; `off` disables the session and restores earlier native reserves; `default` clears the session choice and follows the config. `global <value|off>` writes the file default, `global default` writes 30%, and `global` alone shows the file default. Session choices persist on the current branch and resume with it.

### Web search

The `websearch` extension lives in `extensions/websearch/`. `pi/settings.json` lists `{{AGENT_STATE}}/extensions/websearch/index.ts` in `extensions`, so `sync` wires the clone copy into pi's settings. `core.ts` resolves the key, builds the Exa request, calls the API, and formats results; `index.ts` registers the tool, command, footer indicator, and session replay.

The `websearch` tool queries the Exa search API at `https://api.exa.ai/search`. It takes `query` and optional `type` (`auto`, `fast`, `instant`, `deep-lite`, `deep`, `deep-reasoning`), `numResults`, `category`, `includeDomains`, `excludeDomains`, `startPublishedDate`, `endPublishedDate`, `moderation`, `userLocation`, `contents` (`highlights`, `text` with `maxCharacters`, `summary`, `none`), and `maxAgeHours`. The defaults are `type` `auto`, `numResults` 10, and `contents` highlights. A failed Exa request or a malformed response body returns a named error.

- **Key.** The Exa key comes from `EXA_API_KEY`, then `exa.apiKey` in the pi home `settings.json` (`~/.pi/agent/settings.json` or `$PI_CODING_AGENT_DIR/settings.json`). The key stays host-local and is never committed, and a project `.pi/settings.json` is not consulted. With no key, the tool reports setup text naming both sources; an unreadable or malformed home settings file reports an error naming the file instead of claiming no key.
- **Command.** `/websearch on|off|status` reports whether the tool is on or off, turns it on or off in the active tool set, and persists the choice on the current session branch as a `websearch-state` custom entry, which resumes with the branch. When the tool is off, the footer shows `websearch off`.

### Moving off the old `pi-state` layout

Earlier versions kept the checkout inside the pi home, so `~/.pi/agent` was the repository itself. That no longer works. The clone renders the pi home, and the manager refuses a clone nested inside a home it writes because rendering would overwrite the clone's own sources.

Move the checkout out in one step:

```bash
git clone https://github.com/DragonL57/agent-state.git ~/agent-state
export AGENT_STATE_DIR=~/agent-state
python3 -I ~/agent-state/tools/state.py sync
```

Do not delete `~/.pi/agent` to clean this up. It also holds host-only state that never belonged in the repository, such as `auth.json`, sessions, and package caches, and it may hold uncommitted edits. Remove only the rendered leftovers, and only after `~/agent-state` renders:

```bash
# Old rendered playbooks; the rig's sources are now .rig/playbooks/.
rm -rf ~/.pi/agent/rig/playbooks

# The old checkout's own git metadata, once ~/agent-state is rendering.
# This does not touch auth.json, sessions/, npm/ or any untracked file.
rm -rf ~/.pi/agent/.git
```

Before removing `.git`, check for uncommitted work:

```bash
git -C ~/.pi/agent status --short
```

Anything listed there is not in the repository. Move it into `~/agent-state` and `snapshot` it, or keep the file where it is. Remove `.git` only when that list is empty or accounted for.

## Repository layout

```text
pi/                  the rig source mirrored to ~/.pi/agent
  AGENTS.md          the full contract, including the pi host facts
  agents/            self-contained agent cards, compiled and rendered to ~/.pi/agent/agents/
  prompts/           slash commands such as /duo
  workflows/         saved plan-swarm and build-review workflows, rendered to ~/.pi/agent/workflows/
  skills/            SKILL.md trees, copied to ~/.pi/agent/skills/
  HARNESS.md         pending harness work and settled decisions, rendered beside the contract
  settings.json      tracked settings subset, merged into ~/.pi/agent/settings.json
  subagents.json     tracked subagents subset, merged into ~/.pi/agent/subagents.json
  mcp-adapter.json   tracked adapter subset, merged into ~/.pi/agent/mcp-adapter.json
  pi-permissions.jsonc tracked permission policy, rendered to ~/.pi/agent/pi-permissions.jsonc
  bin/pi             launcher, rendered to ~/.pi/agent/bin/pi with mode 0755
.rig/playbooks/      playbook sources and shared rules compiled into cards and read by the orchestrator
backlog/             Backlog tasks and their plans, notes, and summaries
observations/        one file per correction or repeated workflow; local/ is untracked
extensions/pi-state/ the /agent-state command extension: core.ts and index.ts
extensions/pi-compact-at/ early compaction: core.ts, config.ts, native.ts, compaction-plan.ts, precompute-summary.ts, precompute.ts, and index.ts
extensions/websearch/ web search through Exa: core.ts and index.ts
tools/state.py       the manager
tools/observe.py     the observation store: new, list, check, brief, resolve
tools/riglog.py      the run ledger: mark, next, check-plan, report, brief, graph, check; ledger directory at $RIG_LOG_DIR, else $XDG_STATE_HOME/rig/ledger, else ~/.local/state/rig/ledger, holding events.jsonl; deleting the ledger directory shown by brief resets the record
tools/workspace.py   the workspace manager: create, list, status, destroy, gc
tools/measure_surface.py the tracked-only request-surface measurement: tools and character counts
tests/               tests for the manager, observation store, rig rules, and extension
docs/                design, rendering, and security notes
```

The repository is `agent-state` (MIT). `package.json` is private and carries no pi package manifest; `pi/settings.json` lists the three extensions under `extensions/`, and `sync` wires them into `~/.pi/agent/settings.json`.

`{{AGENT_STATE}}` is the only path a tracked source file may use. The renderer resolves it to the clone, where playbooks, prompts, and `tools/state.py` live. A tracked source file that hard-codes a home path is a bug.

## Secrets

Host-local credentials stay out of the tree. `docs/security.md` owns the host-only paths, the literal-secret checks, and the snapshot refusals; keep the tracked `pi/settings.json`, `pi/subagents.json`, `pi/mcp-adapter.json`, `pi/pi-permissions.jsonc`, and `pi/bin/pi` free of credentials and track a template such as `.env.example` with no real values.

## Who this repository is for

The rig is written for one person's machines and states operating rules, Git hygiene, and environment facts that describe a private setup. `agent-state` is public because the owner chose to keep it public. Read `pi/AGENTS.md` before relying on anything here. It is not a general-purpose template.

## Development

Node 24 LTS is the development runtime (`.node-version`). Python 3.11 or newer runs the observation store (`tomllib`). Use the official Node binary or a version manager. The Ubuntu `nodejs` package is compiled without TypeScript support, so the `.ts` imports in the tests fail with `ERR_UNKNOWN_FILE_EXTENSION`.

```bash
npm test                    # node --test: manager, observation store, rig rules, extension
npm run typecheck           # tsc --noEmit
npm run check:observations  # the observation store
npm run check               # all three
python3 -I tools/state.py check   # drift and currency for the rendered pi home
python3 -I tools/measure_surface.py # tracked-only request-surface counts against the historical baseline
```

The suite renders into temporary homes only. With `AGENT_STATE_TEST=1` set, `sync`, `pull`, `status`, `check`, and `info` refuse to render or report a home unless `AGENT_PI_HOME` is given; `snapshot` and `push` do not read a home and still run. Every test that spawns the manager hands over a pi home. CI runs `npm ci` and `npm run check` on the Node version in `.node-version`.

## History

A fork of [moejay/pi-state-sync](https://github.com/moejay/pi-state-sync) (MIT), renamed and extended into the rig's Git-backed configuration for pi: the contract, playbooks, agents, skills, prompts, observation store, and the manager that renders `~/.pi/agent`.

## License

MIT
