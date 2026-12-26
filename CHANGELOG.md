# Changelog

## [Unreleased]

### TASK-83 Make focused Vibe tasks finish within a hard budget

- `check-plan` validates optional Vibe Host/Budget declarations, focused assignment and wall-time caps, graph-turn sums, and sensitive graph files read from `vibe/HARNESS.md`; legacy plans without the pair are unchanged.
- Focused Vibe work keeps plan and diff spec reviews, defaults to the main session, allows one delta correction, and captures observations without automatic upgrades or notes-only reruns. Actual host spawn enforcement and live speedup remain UNVERIFIED.

### TASK-82 Finish shared pi and Vibe hardening

- The shared renderer now uses recursive JSON-category equality, validates every configured home relationship and selected root/ancestor shape, binds direct-helper targets and environment freshness, and requires a sealed token at the common apply boundary. JSON merge bases, exact action targets, dynamic prune candidates, and raw relative tree-file/directory keys are revalidated before writing; numeric `1` and `1.0` remain equal, and mid-apply I/O races remain explicitly non-transactional.
- Derived Vibe contract, HARNESS, skill, and profile read-back now records unavailable cross-model refutation as UNVERIFIED without mandating a same-model substitute. Every commit requires fresh explicit owner approval of the current exact owner-read manifest in the current turn; later edits need fresh approval, and task, grant, action, automatic-upgrade, or landing wording does not substitute. Reversible-work and non-grant tree/SHA references remain covered.
- Prune ownership now follows canonical contract/source, included-playbook, host-HARNESS, and exact overlay contract/role/skill provenance. Replay blocks use scrubbed distinct A/B homes, derived-only `cmp`-checked handoffs, identical prompts, render-hash canaries with cross-negative output assertions, credential absence checks, and gated cleanup. Neutral executable wiring is tested; live authenticated replay remains UNVERIFIED.
- `docs/rendering.md`, `docs/security.md`, and `backlog/docs/specs/vibe-host.md` own the current renderer, credential, approval, transport, provenance, and replay boundaries. The authoritative Vibe specification now assigns current completion to TASK-82 AC1-AC7 at `high` priority while retaining TASK-76/TASK-77/TASK-78 as unchanged history. Frozen-tree evidence and the exact owner-read manifest are recorded in TASK-82 before any commit or real-home sync; nothing is pushed without separate approval.

### TASK-80 Lock workflow scope and bound corrections

- New plans can record a schema-2 scope lock at plan approval. `tools/riglog.py` hashes canonical plan content and AC numbers/text while excluding checkbox and finalization state; later scope drift fails before append, and schema-1-only ledgers keep their prior behavior.
- One global budget of two fail marks spans plan-review, build, review, and verify. Failed verify returns only to build, post-lock skips and verify-to-plan edges are removed, and no graph edge creates a Backlog task.
- Generic stop requires explicit same-scope `--resume`; terminal stops, cap stops, and commit cannot resume. `tests/rig-scope.test.mjs` covers the executable contract and migration, with verification evidence recorded in TASK-80.

### TASK-79 Scope Vibe dispatch and review to focused work

- `vibe/HARNESS.md` now keeps one behavior of at most 400 changed lines in the main session or one implementer with focused tests and one whole-diff spec review. Specialists require concrete triggers; per-file role matrices and focused-plan swarms are excluded.
- Fan-out requires independent deliverables with disjoint files and independent checks. The default range is 1-4 children, larger plans need explicit owner approval, and over-400-line work is reduced or split by behavior before dispatch. Corrections re-review only affected deltas while unchanged-hash approvals remain valid; optional findings create no automatic Backlog tasks.
- `tests/vibe-agents.test.mjs` covers the tracked and derived scope rules, and `docs/design.md` records the direct-orchestration scope. Live turnaround improvement remains UNVERIFIED.

### TASK-78 Port the rig renderer and role cards to Mistral Vibe

- Rig-only scope: one shared renderer (`tools/state.py`) derives an opt-in Mistral Vibe home from the canonical pi sources (`pi/AGENTS.md`, `pi/agents/*.md`, `pi/skills/agent-state/SKILL.md`, `.rig/playbooks/`) through exact, simultaneous, non-overlapping overlays in `vibe/overlay.json`, with `vibe/HARNESS.md` as a small host header plus canonical includes. Pi output must stay byte-for-byte unchanged; the immutable 168-file pi baseline comparison is root-inclusive and covers root mode, relative paths, bytes, modes, and missing/extra entries for omitted and explicit-`pi` runs after the last edit. Current results are recorded in TASK-78 rather than claimed here in advance.
- `AGENT_STATE_HOSTS` selects render targets under a closed, order-sensitive contract: unset selects pi only, and `pi`, `vibe`, and `pi,vibe` in that order are the valid selectors; `vibe,pi` is malformed, and set-empty, empty-item, duplicate, and unknown selectors are refused before any write. `AGENT_VIBE_HOME` overrides the Vibe render home (default `~/.vibe`) and never opts in Vibe by itself. `hosts` remains a usage error; `info` names each selected home. Every selected plan validates before any write; equal or nested homes and clone nesting in either direction are refused.
- TASK-78 terminal repeated-prefix/identity refusal applies across collection forms, generic mapping and `path`/`file`/`target` list forms, grouped forms, and direct-helper forms (including `normalized=True`): `pi/pi`, `skills/skills`, `pi/skills/skills`, and backslash equivalents are refused before target registration or any home write. A changing multi-segment identity is also refused, so a target cannot register under one identity and emit another.
- Missing `vibe/HARNESS.md` sources with targeting `harness_overlays` fragments now refuse before any write; only missing sources without targeting fragments prune the mapped home copy, with combined pi/Vibe no-write refusal coverage.
- Preserved compatibility forms are explicit: bare `pi` and `skills` names; asymmetric `skills/pi`; valid forms such as `pi/agent-state`, `skills/agent-state/SKILL.md`, and `pi/skills/agent-state/SKILL.md`; already canonical names passed through internal `normalized=True` registration; exact identical generic field+raw-target repeats for fragment grouping; validly named empty groups, including bare-name empty groups such as `pi` and `skills`; child-within-outer and nonterminal grouped repeats; wildcard/no-fragment behavior; the explicitly required implicit `skill` grant; and current `tools`/`enabled_tools` compatibility with the rendered four-key TOML schema.
- The derived Vibe surface is the contract (`AGENTS.md`), `HARNESS.md`, exactly twelve fixed-schema TOML subagent profiles (exactly `description`, `agent_type = "subagent"`, `enabled_tools`, `instructions`; implementer gets `read_file`/`bash`/`write_file`/`edit`/`skill`, all other roles `read_file`/`bash`/`skill`), and the one derived `agent-state` skill. The 65,536/65,537-character instruction boundary is owned by the render schema and the local-harness `DeclaredAgentTypeProfile` validator; installed `AgentProfile.from_toml`/`AgentRegistry` checks are separate evidence. Static tool allowlists are not effective shell-permission proof.
- Saved pi workflow JavaScript is not ported; Vibe uses direct `agents.spawn`/`agents.send_message` through `run_typescript`. `extensions/` and every pi extension capability (pi-state, pi-compact-at, websearch, and all others) are entirely excluded: zero-diff, not ported, and not claimed on Vibe; `git diff --exit-code -- extensions` passes. Other skills are excluded from this first surface.
- Security: `vibe/overlay.json` and `vibe/HARNESS.md` join the owner-read sensitive paths. A temporary-home test render with `AGENT_STATE_TEST=1` requires an explicit current-brief request; real-home sync and every commit require separate owner approval of the current exact manifest. `snapshot` parses tracked, modified, and new-untracked JSON/TOML candidates before staging with host-only refusal before reading and a byte-identical index on refusal; host-only files outside owned trees are preserved with no credential reads, while owned-tree orphans are pruned.
- Records: `backlog/docs/specs/vibe-host.md` remains authoritative; `backlog/decisions/decision-19` supersedes decision-5 as a whole with an explicit D1-D8 disposition, and decision-5 is marked superseded through the CLI with its Decision section unrewritten. README and `docs/` provide orientation and operational guidance under that authority. Root `AGENTS.md` retains inherited TASK-76 Vibe material, the separately authorized line-20 selector-link correction (`/tmp/task78-owner-scope-decision.txt`), and the narrow line-22 temporary-home/real-home gate correction required by the B02 security review under the owner's continuous-completion direction (`/tmp/task78-continuous-completion-direction.txt`).
- Vibe 3.2.9 is the only runtime evidence target; other versions and effective shell permissions are UNVERIFIED. Saved workflows, other skills, transcript metrics, and integrations remain later/UNVERIFIED. TASK-78 records one separate owner-approved Vibe-only real-home sync exception at revision `3843b3dd98a0363910b2cbb9290f50062e3b72b85f853e3e6302f0ee4bfb8309`: 15 files rendered, pi was not synced, and no commit or push occurred. Any further real-home sync requires fresh explicit owner approval and a current manifest. Other test/renderer processes use temporary `HOME`/`VIBE_HOME`/`AGENT_PI_HOME`/`AGENT_VIBE_HOME` with `AGENT_STATE_TEST=1`, and host-managed Vibe session logging may independently write real `~/.vibe` logs, which are not inspected.

### TASK-73 Compile agent cards and move to the six-stage run graph

- `.rig/playbooks/core-rules.md` holds the dependency, security, error, and code-quality rules. `pi/AGENTS.md` includes it, and each card includes core-rules.md plus the specific fragments its role routes, with checklists inline in card bodies, so rendered cards are self-contained, expand every `{{include: <clone-relative path>}}`, name no `.rig/playbooks/` path, and tell the subagent to read only the repository's own `AGENTS.md` when present and its brief. Playbook prose that cards include was rewritten to carry its rules inline instead of pointing at a playbook.
- New roles `scout`, `planner`, `plan-critic`, `review-coordinator`, `security-reviewer`, and `performance-reviewer` join the cards. `spec-reviewer` keeps S1-S6 with product S6 only when routed; `security-reviewer` owns S7; `performance-reviewer` owns S8; `review-coordinator` consolidates findings and coverage only and returns no verdict. `fallback-runner` is removed: a fallback launches the failed role with an explicit model override and reports the substitution as a defect.
- The run graph is six nodes, `plan` -> `plan-review` -> `build` -> `review` -> `verify` -> `commit`: step 1 Plan with the `plan-swarm` fan-out; step 2 Plan-review gate; step 3 Build with test-first implementers and the `build-review` pipeline; step 4 Review with routed reviewers, the coordinator, and resume; step 5 Verify; step 6 Hand off and commit. Plan review always routes `spec-reviewer` and adds `taste-reviewer` only for an architecture sketch or user-visible code-shape choice, `uiux-reviewer` for a user-visible surface, and `security-reviewer` and `performance-reviewer` only when their playbooks are routed; diff review above the single-file exemption always routes `spec-reviewer` and `taste-reviewer`, plus the routed specialist roles, `test-reviewer` for shipping behavior, and `docs-reviewer` for a documented rule. A workflow failure or null child is recorded and falls back to named `Agent` calls with the same briefs, reporting the substitution.
- `pi/workflows/*.js` render to `~/.pi/agent/workflows/`; `pi/subagents.json` enables workflows with `workflowToolExposure: "skill"`. `pi/AGENTS.md`, `.rig/playbooks/workflow.md`, `parallel.md`, `review.md`, `reviewing.md`, the observation and workspace references, `pi/skills/agent-state/SKILL.md`, `README.md`, and `docs/design.md` describe the six-stage graph, workflow rendering, compiled cards, and new roles; `backlog/decisions/decision-18` records the decisions.

### TASK-72 Fan out plan research and drafting and resume review handoffs

- `.rig/playbooks/workflow.md` step 1 now fans a multi-area sweep to 2 to 4 read-only `Explore` agents in one message with a 25-turn budget and spawns one read-only `Plan` agent per disjoint-file unit from a shared settled-facts brief, with the orchestrator verifying each draft and writing the merged plan, card, and graph. `.rig/playbooks/parallel.md` names the four fan-out moments, the drafting brief contents, and the resume fallback rule.
- `.rig/playbooks/workflow.md` step 6, `.rig/playbooks/review.md` steps 4-5, `.rig/playbooks/reviewing.md` A6, and `pi/agents/implementer.md` resume the unit's implementer session for an accepted must-fix and the raising reviewer's session for the correction check with the new revision and only the delta, falling back to a fresh agent only when resume cannot run and reporting the fallback.
- The workflow run graph branch and loop edges, README Loop definition, graph paragraph, and mermaid review edge label name the resumed review handoff; README rows 1 and 6 name the step 1 fan-out and the resumed handoff respectively. `tests/rig-fanout.test.mjs`, `tests/rig-graph.test.mjs`, and `backlog/decisions/decision-17` record and pin the rules; live wall-time gain stays UNVERIFIED until the next multi-area task is compared against the dated baseline.

### TASK-67 Scope plan review reads and add a plan-readiness card

- `pi/agents/spec-reviewer.md` reads `reviewing.md` before every review; a diff review reads `docs.md`, `product.md`, `security.md`, and `performance.md`, while a plan review reads only the playbooks the plan routes and no other playbooks, and judges the supplied plan-readiness card against S1, S2, S4, and the routed S6, S7, and S8 checks. The checks preamble and closing line cover a diff or a plan.
- `.rig/playbooks/workflow.md` step 1 defines a fenced plan-readiness card template of at most 12 lines with ten fields (goal, scope, requirements, files, units and waits, routed playbooks, defaults, out of scope, risks, checks). Step 2 and `.rig/playbooks/review.md` step 2 name the card and a `Check:` line with the `check-plan` gate result (or `gate skipped: no backlog/`) in the plan-review brief; the Brief template adds both lines. `tests/rig-graph.test.mjs`, `tests/rig-product-rules.test.mjs`, `tests/rig-security-rules.test.mjs`, and `tests/rig-performance-rules.test.mjs` pin the rule, and `backlog/decisions/decision-16` records the choice.
- Live timing is unmeasured: the read surface and card are cut, and the speed claim stays UNVERIFIED until a plan review runs with the new read set.

### TASK-71 Allow background precompute with active context edits

- Background precompute now allows active projected `context_edit` entries (Pi recovery omissions and replacements) instead of blocking on any raw `context_edit`, and ignores edits summarized away before the newest compaction boundary. The planner mirrors Pi projection, and the plan and held summary record the ordered active projected edit ids; a new active edit during preparing aborts the job, including a threshold `take` with no intervening `observe`, and a changed id set makes a held summary stale, which falls back with one failed attempt. `/compact-at status` drops `blocked: context edits on this branch`; all other precompute rules, status rows, and the two-attempt cap stay unchanged.
- Tests in `tests/compaction-plan.test.mjs`, `tests/precompute.test.mjs`, and `tests/compact-at.test.mjs` cover the stale pre-compaction edit, active omitted and replacement edits, changed ids during preparing, threshold `take` abort without observe, held and `take` staleness, status rows, and the harness boundary apply.
- `README.md`, `docs/design.md`, and `backlog/decisions/decision-15` record the projected active-edit rule; `decision-15` supersedes `decision-10`'s context-edit clause and `backlog/decisions/decision-10` is marked superseded.

### TASK-70 Add a project AGENTS.md at the repository root

- The new root `AGENTS.md` gives sessions started in this repository the repo-specific facts: the global contract authority, the `pi/` to `~/.pi/agent` render boundary, the `{{AGENT_STATE}}` rule for `pi/` sources, and the sensitive-path list in `pi/HARNESS.md`. It also names the Backlog task code, the `npm run check` and `python3 -I tools/state.py check` commands, the hermetic-home test env, and the clone-first package rule.

### TASK-69 Clarify second-round plan-review must-fix resolution

- `.rig/playbooks/workflow.md` step 2 records that at the second plan-review round the reviewer's must-fix is applied in the plan, then `plan-review` is marked with `--status ok` and a note that the two-round budget forbids a third verdict round; the run-graph budget line says a second fail mark reaches the cap, and `tests/rig-graph.test.mjs` pins both.

### TASK-68 Remove the speak-like-you-eat extension

- The tracked `pi/settings.json` drops `npm:speak-like-you-eat` from `packages`. `~/.pi/agent/bin/pi remove npm:speak-like-you-eat` removes the matching `~/.pi/agent/settings.json` entry and uninstalls the package from `~/.pi/agent/npm`; `tools/state.py sync` keeps merging the tracked `packages` list into `~/.pi/agent/settings.json` and does not remove host entries on its own.

### TASK-66 Enforce the run graph on riglog marks and record skipped nodes

- `tools/riglog.py mark` reads the task marks, enforces the fixed phase order with `commit` terminal, the owning-node fail returns (`plan-review` to `plan`, `review` to `dispatch`, failed `verify` to `plan`, `invariants`, or `dispatch` with a review rerun before verify), the first-mark rule (`plan` and `stop` need no note; any other phase in the chain, including `commit`, needs a non-empty `--note` naming the recorded chain), stop read-through with a consecutive-stop ban, and the status restriction to `plan-review`, `review`, and `verify`; a rejected transition exits 2 without appending, names every reachable non-skip allowed next phase or that the task is done at `commit`, and points at `next --task <TASK-id>`.
- `--skip <phase,phase>` records the exact passed-over phases in `skipped` for the four skippable phases (`plan-review` and `review` for the single-file exemption, `invariants` when the change ships no code, `dispatch` when the main session writes the change) with a non-empty `--note`; it is rejected on a first mark, a fail return, `stop`, a stopped state, and while any fail return is unresolved, and a rejection from a stopped state or fail return lists only non-skip reachable phases and names the ban. New records never carry `unit`, legacy `unit` records still read and validate, `--unit` is removed from `mark`, and `check` validates the `skipped` shape while staying schema-only.
- `tools/riglog.py next` reports a failed verify with `failed: true`, `mark: null`, the three branch names, and a human line naming the owning-node mark commands and that review runs again before verify; a trailing `stop` reads through to the resume node and prints its mark command, while a stop after a fail cap keeps the cap stopped payload and its note with no mark command, and a stop after a failed verify prints the owning-node marks and the review rerun with no `resume:` command.
- `.rig/playbooks/workflow.md`, `README.md`, `backlog/decisions/decision-14`, and `tests/riglog.test.mjs` and `tests/rig-graph.test.mjs` describe and pin the enforced transitions, skip cases and recovery ban, verify-fail return, stop resume, phase-chain handoff in step 8 joining the `phase` values of the `marks` array from `riglog.py graph --task <TASK-id> --json`, the `commit` first mark with `--note`, and Resume fallback with trailing-stop read-through; `decision-14` names `decision-13` as superseded where they disagree.

### TASK-65 Derive the next workflow node and lint plan readiness

- `tools/riglog.py` adds the read-only `next` command over the task's timestamp-sorted marks: it prints the next step, phase, title, and mark command, stops at the plan-review and review two-round caps, branches on a failed verify, reports done after `commit` and stopped after `stop` with its note, and writes no ledger line. It runs the plan readiness lint while the next step is step 1 or step 2; `--json` prints the same state as one payload, and a failing gate exits 1.
- The readiness lint extracts `Done when:` from the plan section, requires a non-empty value, and rejects a lone angle-bracket placeholder; outside fenced code blocks and inline code spans it rejects whole-word `TBD`, `TODO`, `FIXME`, and `???`.
- `.rig/playbooks/workflow.md` names `riglog.py next` in Resume and the run graph, and steps 2 and 6 add `--status fail` to their mark command when a must-fix verdict returns the work; `README.md` names the command in the scheduler definition, the Resume row, and the `tools/riglog.py` layout row.
- Tests in `tests/riglog.test.mjs` cover every state transition, the fail caps, verify branches, the stop note, the done state, the readiness lint, JSON output, and error exits; `tests/rig-graph.test.mjs` pins the README, workflow, decision-13, and changelog text; `backlog/decisions/decision-13` records the choice.

### TASK-62 Track the mcp-adapter override in the pi source tree

- `pi/mcp-adapter.json` tracks the portable `mcpServers.chrome-devtools.lifecycle` override set to `lazy-keep-alive`; `tools/state.py sync` merges it into `~/.pi/agent/mcp-adapter.json` field by field, preserving host top-level keys, other `mcpServers` entries, and other fields on `chrome-devtools`. Merged server entries are copied, not mutated; a missing tracked source is skipped, a missing home file starts from `{}`, and a present home file without `mcpServers` starts `mcpServers` from `{}`.
- `check` reports `mcp-adapter.json` as stale when a tracked field is missing or changed, and `sync` repairs it, including unlinking a symlinked home file and writing a merged regular file without touching the link target. Malformed or mis-shaped JSON on either side exits 1 with one error line naming the file and `mcpServers` or the server entry, with no home file written; `{{AGENT_STATE}}` resolves in the tracked source. Host-local MCP server entries in `~/.pi/agent/mcp.json` stay local and manual.
- `tests/state.test.mjs` and `tests/measure-surface.test.mjs` cover merge preservation, drift repair, missing source, refusal atomicity, symlink repair, and the tracked source; `docs/rendering.md`, `docs/design.md`, `docs/security.md`, `README.md`, `pi/skills/agent-state/SKILL.md`, `tests/rig-routing.test.mjs`, `backlog/decisions/decision-11`, and `CHANGELOG.md` describe the tracked adapter subset and the host-local `mcp.json` boundary.

### TASK-64 Record Backlog closure, stop state, and decision supersession in the rules

- `.rig/playbooks/workflow.md` step 1 starts and assigns the Backlog task with `backlog task edit <id> -s "In Progress" -a @thelong`, step 3 records the stop obstacle, options, and next action in the task notes with `--append-notes` before `mark stop`, step 8 checks each met criterion with `--check-ac <n>`, appends the verification evidence with `--append-notes`, and writes the final summary with `--final-summary`, and step 9 marks the task done with `backlog task edit <id> -s "Done"` before the local commit; each new Backlog command is scoped to repositories with `backlog/`.
- `.rig/playbooks/docs.md` records the task code in a decision's Context, requires a new decision naming the one it supersedes and the old record marked `superseded` with `backlog decision edit <id> -s superseded`, and forbids rewriting the Decision section of a recorded decision.
- `.rig/playbooks/loop.md` and `.gitignore` move the loop trail to `{{AGENT_STATE}}/loops/<slug>.tsv` and ignore `/loops/`, leaving `backlog/decisions/` as the only `decisions` home.
- `tests/rig-records.test.mjs` pins the four rules; `backlog/decisions/decision-12` records the change.

### TASK-61 Background precompute for pi-compact-at

- `extensions/pi-compact-at/` precomputes one background summary below the resolved threshold in a precompute band, using pi 1.11.0's `compact()` with the model and thinking that `@lll9p/pi-better-compaction@0.7.4`'s configured-model fallback would use. On a completed `turn_end` at or above the threshold, a valid held summary is applied through pi's `turn_end` boundary draft so the run continues without a synchronous summarizer call at the hook; error or aborted turns, manual compaction, overflow, and the pre-turn or first-response threshold paths fall back to pi's normal compaction, while stale, failed, or unfit summaries fall back without cancelling. The draft emits only `entry_appended` (no `session_compact`, `compaction_start`, or `compaction_end`).
- The read-only config adapter is pinned to `@lll9p/pi-better-compaction@0.7.4` parsing and skips Anthropic `anthropic-messages` and listed Responses APIs that better-compaction handles natively; `/compact-at status` adds a `precompute:` line for `off`, `idle`, `preparing`, `held`, and `failed` states, with a two-attempt per-cycle cap and a pause message naming the next compaction, model change, or new session as the reset point; errors are sanitized and secrets redacted. Held summaries and failure counts live only in memory, and unused background summaries are still billed.
- `@earendil-works/pi-coding-agent` is pinned to `1.11.0` in `package.json` and the lockfile to match the runtime and boundary-draft API. `npm audit --json` reports one moderate transitive `semver` ReDoS advisory (GHSA-rfgr-cjwv-66j6) counted as 2 moderate vulnerabilities (`semver` and the direct `@earendil-works/pi-coding-agent` via `semver`), with `fixAvailable` only downgrading to `0.79.3`, not applied, and the package has no `install`, `preinstall`, or `postinstall` scripts; the dev-only local risk is accepted for the pin. `README.md` documents background precompute, the `precompute:` status line states, and unused-summary billing; `docs/design.md` records the boundary-draft apply, two-attempt cap, config adapter and native-provider skip, fallback, missed pre-turn and first-response paths, no persistence, and event difference. `backlog/decisions/decision-10` records the mechanism, why a held `session_before_compact` result fails against better-compaction's earlier synchronous handler on this host, the version pin, costs, and rejected options. Live latency is unverified; deterministic tests prove zero summarizer calls at the boundary hook.
- Tests in `tests/compaction-plan.test.mjs`, `tests/precompute-summary.test.mjs`, `tests/precompute.test.mjs`, and `tests/compact-at.test.mjs` cover the planning mirror, config and availability, controller state and status lines, boundary-draft apply and fallback, resets, notification, and the fake harness wiring.

### TASK-63 Give each Pi session an isolated chrome-devtools browser with host-detected target

- `pi/skills/browser-sessions/assets/chrome-devtools-mcp.mjs` adds a Node ESM launcher that starts `chrome-devtools-mcp` with `--headless=false`, `--isolated`, and `--executablePath=<chrome path>` and never `--userDataDir`, so each Pi session opens one isolated Chrome; it selects Windows Chrome under WSL and native Linux Chrome otherwise, converts `/mnt/<drive>/...` paths for the Windows node, and lets `PI_CHROME_TARGET=windows` or `PI_CHROME_TARGET=linux` override one session.
- Host-local `~/.pi/agent/mcp.json` points `chrome-devtools` at `~/.pi/agent/skills/browser-sessions/assets/chrome-devtools-mcp.mjs` with no `args`; it stays unstaged and host-local, and its entry is applied manually. The adapter-only `lifecycle` override is tracked in `pi/mcp-adapter.json` (TASK-62) set to `lazy-keep-alive`, which `sync` merges into `~/.pi/agent/mcp-adapter.json`.
- `pi/skills/browser-sessions/SKILL.md` and `pi/agents/uiux-reviewer.md` replace the instance claim procedure with one isolated browser per session, the launcher path, target routing, and `PI_CHROME_TARGET`; `tests/rig-token-surface.test.mjs` pins the new text and absences, and `tests/chrome-devtools-mcp.test.mjs` covers target selection, path conversion, discovery order, isolation args, and missing-tool errors.
- `backlog/decisions/decision-11` records the isolation and host-detected target choice and its alternatives and consequences.

### TASK-60 View the rig as a graph with Mermaid and enforce the graph workflow

- `README.md` adds `## The rig as a graph` with node, edge, gate, scheduler, and loop definitions, a `flowchart TD` run graph and a `flowchart LR` policy graph drawn in Mermaid, and a `tools/riglog.py` layout row with its commands, host-local ledger path, and deletion rule; `.rig/playbooks/workflow.md` adds `## The run graph`, the fixed node and edge rules, the check-plan gate with its no-backlog branch, the ten mark phases, the three loop budgets, and one `riglog.py mark` line per step; `.rig/playbooks/parallel.md` replaces the Files/Units example with the `### Graph` `rig-graph` block format and its disjoint-file, waits, check, and wait-consistent Fan-out rules.
- `tools/riglog.py` adds the stdlib-only `mark`, `check-plan`, `report`, `brief`, `graph`, and `check` commands over a host-local `events.jsonl` ledger at `$RIG_LOG_DIR`, else `$XDG_STATE_HOME/rig/ledger`, else `~/.local/state/rig/ledger`; it reads pi session JSONL files without copying them, validates the plan graph at step 1, and reports per-session and per-task speed metrics.
- `backlog/decisions/decision-9` records the graph view, the mark phases and loop budgets, the host-local ledger and its deletion, the `### Graph` format, and the rejected alternatives.
- Tests `tests/rig-graph.test.mjs` pin the README section, Mermaid blocks, layout row, workflow run graph, parallel plan block, and decision-9 file; `tests/riglog.test.mjs` covers the ledger tool.

### TASK-59 Raise default compaction threshold to 30% and configure the compaction model from settings

- `extensions/pi-compact-at/` raises the built-in default threshold from 20% to 30% of the active model context window used, so a 1M model compacts at 300,000 tokens; percent/token resolution, ranges, and the 50,000-token floor are unchanged. Default-naming hints, completions, and error descriptions derive from the default; `README.md` and `docs/design.md` record 30%, and decision `decision-1` records the 166,667-token floor breakpoint and points to decision `decision-8`.
- Host-local `@lll9p/pi-better-compaction` config `~/.pi/agent/extensions/pi-better-compaction/config.json` selects `commandcode/deepseek/deepseek-v4.1-flash-fast` with `compactionThinkingLevel` `high` and `responsesCompactApis` `[]`; the package source is unchanged; README documents the path, keys, thinking levels, native Responses tradeoff, and untracked no-sync behavior, and `docs/design.md` records the host-local path and no-sync behavior. Decision `decision-8` records the choice.
- Tests in `tests/compact-at.test.mjs` update default-derived expectations for 300,000 tokens on 1M, native reserve 700001, and the 30% trigger, and keep pure-math tests for explicit percentages.

### TASK-58 Fan out parallel units and cut the serial delegation path

- `.rig/playbooks/parallel.md` replaces slices with units (one behavior with its code, tests, and docs in one agent) and adds the three fan-out moments launched in one message, the isolation ladder, the eight-active-subagent cap, the self-contained brief, the baseline and global verification gate, and tail handling; worktree units spawn with `Agent(isolation: "worktree")` and integrate by owned files from their branch.
- `.rig/playbooks/workflow.md` routes `parallel.md` at plan time for any work that writes two or more files, spawns 2 to 4 read-only `Explore` agents beside plan review, batches fan-out at steps 5 and 6, and runs the global baseline check at step 7; `.rig/playbooks/review.md` launches every reviewer of a round in one message and splits over-cap rounds into concurrent under-cap batches; `pi/AGENTS.md` states the fan-out default, the eight-subagent cap, the isolation ladder, concurrent reviews, and the temporary worktree go-ahead exemption in git hygiene.
- `pi/agents/implementer.md` uses unit wording and defines the unit's owned files and worktree copy; `README.md` rows 1, 5, and 6 describe units, the one-message spawn, the isolation ladder, and the eight-subagent cap; `.rig/playbooks/workspaces.md`, the reviewer role descriptions, and the agentic-system-design pattern reference use unit wording too.
- `pi/subagents.json` raises `defaultMaxTurns` from 20 to 40 as the omitted-budget safety net.
- `backlog/decisions/decision-7` records the fan-out model, the eight-subagent cap counting implementers and reviewers, and the temporary worktree exemption; decision-3's stream and review bullets point to it.
- Tests `tests/rig-fanout.test.mjs` plus updated `tests/rig-token-surface.test.mjs`, `tests/rig-autonomy.test.mjs`, `tests/rig-handoff.test.mjs`, `tests/measure-surface.test.mjs`, and `tests/rig-routing.test.mjs` pin the rules, cap, and default.

### TASK-57 Add browser and device performance rules to the performance and UI playbooks

- `.rig/playbooks/performance.md` adds browser and device budgets (75th-percentile page loads with LCP 2.5 s, INP 200 ms, CLS 0.1; 100 ms feedback, 50 ms main-thread task, 16.7 ms frame; native cold and warm start to first frame) and five red flags for main-thread stalls, client request waterfalls, layout shift, eager media, and retained or hidden work.
- `.rig/playbooks/ui.md` adds immediate busy feedback, layout-reserving skeletons, and optimistic rollback to the States rules.
- `backlog/decisions/decision-6` records the added defaults, override rule, and source names.
- Tests `tests/rig-performance-rules.test.mjs` and `tests/rig-ui-rules.test.mjs` pin the added rules inside their sections.

### TASK-56 Add a performance playbook and route performance-sensitive work

- `.rig/playbooks/performance.md` defines the trigger, severity sentence, seven-line sketch, six measurement steps, eleven red flags with checks, and default evidence gates (7 runs per side, extend once to 21, 3% minimum gain, 15% maximum memory growth).
- `workflow.md` step 1 routes performance-sensitive changes to the playbook and step 7 runs its check; `review.md`, `spec-reviewer` S8, `test-reviewer` V8, `implementer`, `README.md`, and decision-6 carry the route; tests pin the text and check counts.

### TASK-55 Consolidate the pi source tree and drop the multi-host layout

- Collapsed `shared/` and `hosts/pi/` into `pi/`, mirroring `~/.pi/agent`; merged `AGENTS.append.md` into `pi/AGENTS.md`, moved `HARNESS.md` to `pi/HARNESS.md`, and renamed the `hosts` verb to `info` (`state:`, `pi:`, `origin:`; `hosts` is a usage error).
- `tools/state.py` now renders from one `render_plan`: drift and sync cover `agents/`, `prompts/`, and `skills/` with mode checks, orphan pruning (including empty owned-tree roots and missing expected directories), per-entry missing-source rules, and validation before the first home write. Any source symlink or non-directory parent component under `pi/`, and symlinked owned home trees, abort; a leaf or in-tree symlink is drift and `sync` unlinks the link itself without touching its target.
- `tools/observe.py`, `tools/measure_surface.py`, and `extensions/pi-state` use `pi/` and `info`; `package.json` is private clone-first with no `files`, `pi`, peer dependencies, or `pi-package`/`pi-extension` keywords; the lockfile root is refreshed and the CI pack step is dropped. README, CONTRIBUTING, docs, playbooks, and skills describe clone-first setup, `info`, and the renderer-owned trees; live decision-1 through decision-4 path references are updated and decision-5 records the choices; `.rig/playbooks/workflow.md` drops the dead non-pi fallback sentence; `pi/HARNESS.md` maps the sensitive paths and drops the two closed open items.
- Tests cover owned-tree drift, mode checks, empty-root and orphan pruning, symlink safety (source parents, mapped parents, owned trees, and leaf targets), missing sources, and `info`, with path and doc-pinning updates.

### TASK-54 Fix the HARNESS.md decisions path and check named clone paths

- `HARNESS.md` and `docs/rendering.md` point the decisions directory at `{{AGENT_STATE}}/backlog/decisions/`, and `tests/rig-routing.test.mjs` asserts every `{{AGENT_STATE}}/<path>` path they name exists in the tracked tree.

### TASK-53 Add a security playbook and route security-sensitive changes

- `.rig/playbooks/security.md` condenses the security sources into one severity sentence, a five-line trust-boundary sketch, and twelve red flags, ending with the on-demand sources for work beyond a change.
- `workflow.md` step 1 routes authentication, authorization, secrets, untrusted input, network exposure, crypto, personal data, and new dependencies to the playbook; `review.md` step 1 sends those changes, including a single-file change, to `spec-reviewer`; `shared/agents/spec-reviewer.md` gains S7 and reads the playbook; `shared/agents/implementer.md` reads it when routed.
- `shared/AGENTS.md` sends a security-touching one-file change to `spec-reviewer` on the security checklist; `README.md` lists the playbook; `tests/rig-security-rules.test.mjs` pins the playbook text, the route, S7, and the carve-out; decision-4 records the S7 and trigger-list choices.

### TASK-52 Trim the contract, tighten handoffs, and make pi checks deterministic

- `shared/AGENTS.md` keeps invariants, routing, and pinned rules; response style moves intact to `.rig/playbooks/writing.md` behind one pointer, and workflow procedures (todo hygiene, reload recovery, phase order, the grant gate, the loop trail, and background-job rules) move to `.rig/playbooks/workflow.md`. The contract shrinks from 37,070 to 25,291 characters.
- `.rig/playbooks/parallel.md` adds a pre-dispatch gate (atomic deliverable, self-contained brief, executable success criteria) and the implementer certification block (`Diff`, `Check`, `Criteria`, `Risks`) that the orchestrator checks against the diff and recorded output; `.rig/playbooks/review.md` sends every shipping behavior change to `test-reviewer`, and each merge gets a combined-tree build and test. `shared/agents/implementer.md` carries the block and debugging route.
- `hosts/pi/pi-permissions.jsonc` tracks the permission policy that denies `powershell`, `edit`, `find`, and `ls`; `tools/state.py` renders it as text, checks drift, and refuses a root `pi-permissions.jsonc`; `render_pi(root, home)` exposes the tracked-only render for `tools/measure_surface.py`. The tracked measurement is 21 tools, 35,034 tool characters, 15,163 message characters, and a 50,345-character body against the historical 101 / 151,643 / 21,789 / 173,580 baseline, with host-local MCP servers outside the count.
- Tests add `tests/rig-handoff.test.mjs` and `tests/measure-surface.test.mjs`, extend `tests/state.test.mjs` with policy render, drift, refusal, and `render_pi` coverage, and move the writing-tell checks to the writing playbook pointer in `tests/rig-anti-slop.test.mjs`.

### TASK-51 Cut the pi tool surface and run feature streams in parallel

- `hosts/pi/bin/pi` copies the pi 1.10.0 managed launcher with unset-only `MCP_DIRECT_TOOLS=__none__` and `PI_BG_FEATURES=process` defaults; `hosts/pi/settings.json` disables `builtin:codemode` and `builtin:tool-search`; `hosts/pi/subagents.json` sets compact tool descriptions, disables workflows, and caps concurrency at 8; role frontmatter excludes unused tool packages while keeping hook extensions, and `browser-sessions` documents gateway and proxy calls with the cold-cache fallback.
- `tools/state.py` renders and drift-checks `subagents.json` and executable `bin/pi`, validates both tracked and home JSON before writing any home file, and refuses malformed or mis-shaped JSON; root `subagents.json` is host-only, `.gitignore` anchors `/bin/`, and `tools/measure_surface.py` measures 28 tools, 40,255 tool characters, and a 56,220-character body (including the Exa `websearch` tool) against the baseline 101 / 151,643 / 173,580.
- Playbooks and the contract replace five-slice waves with feature streams: ready Backlog tasks run together under a cap counting implementers and reviewers (five by default, up to eight with branches or workspaces and one explicit current-turn go-ahead), a shared-checkout stream runs alone, landed streams are reviewed while others run, and batch review stays within the 400-line cap with one verdict per tree. Decision `decision-3` records the choices; `tests/rig-token-surface.test.mjs` and `tests/state.test.mjs` cover the new behavior.

### TASK-50 Make subagents inherit the session model

- Removed the `model: mistral/deepseek-v4-1-flash-1017` pin from every `shared/agents/*.md` definition so pi-subagents inherits the parent session model instead of failing with a 403.

### TASK-49 Track the Exa websearch extension in agent-state

- `extensions/websearch/` tracks the Exa web search extension: `core.ts` resolves the key, builds the search body, calls `https://api.exa.ai/search`, and formats results; `index.ts` registers the `websearch` tool, the `/websearch on|off|status` command, the footer indicator, and session replay.
- The key resolves from `EXA_API_KEY`, then `exa.apiKey` in the host-local pi home `settings.json` (`~/.pi/agent/settings.json` or `$PI_CODING_AGENT_DIR/settings.json`), and is never committed; project `.pi/settings.json` is not consulted, and an unreadable or malformed settings file reports the file and reason.
- Toggle choices persist per session branch as `websearch-state` custom entries; `off` removes `websearch` from the active tools and shows `websearch off` in the footer, and `on` restores it.
- `package.json`, `tsconfig.json`, and `hosts/pi/settings.json` wire the extension into the package, typecheck, and rendered pi settings; `tests/websearch.test.mjs` covers key resolution, request and response formatting, errors, the toggle and restore, and the wiring.
- `README.md` and `docs/design.md` document the extension, its host-local key, and its session toggle.

### TASK-48 Add rig workspaces for isolated parallel runtime

- `tools/workspace.py` adds a host-local locked registry and `create`, `list`, `status`, `destroy`, and `gc` for one branch, one worktree, and one runtime namespace per task, with host-wide port, host, workspace-path, and state-dir allocation, the default cap of 3 with `RIG_MAX_WORKSPACES`, the optional `.rig-env.sh` adapter contract (`setup`, `status`, `teardown`, `RIG_*` env, logs, timeouts, idempotent teardown), and host-global `.rig-env.json` exclusive resources read from the base commit. `package.json` ships the tool.
- `.rig/playbooks/workspaces.md` defines the procedure and adapter contract; `.rig/playbooks/workflow.md` routes the plan, handoff, and commit steps; `.rig/playbooks/parallel.md` routes runtime slices and brief fields; `shared/agents/implementer.md` adds the workspace boundary; `docs/design.md` and `README.md` document the manager.
- `tests/workspace.test.mjs` covers the 16 plan invariants with temp git repos and a fake adapter; `tests/rig-routing.test.mjs` asserts the workspace routes, token links, and playbook references.

### TASK-47 Require missing project checks and tooling to be enabled

- `shared/AGENTS.md` limits repository convention to style and requires a missing or disabled build, check, compiler, linter, typechecker, or test runner to be flagged and enabled before verification; `.rig/playbooks/testing.md` adds the inspect, enable, and blocker procedure.
- `.rig/playbooks/workflow.md` step 7 routes a missing or disabled check to `testing.md`; `shared/agents/test-reviewer.md` adds V7; `tests/rig-verification-rules.test.mjs` asserts the rule.

### TASK-46 Make the rig straight-through, self-upgrading, and agentic-system aware

- The contract and workflow remove plan-approval and checkpoint stops for reversible steps, add an information sweep with one numbered user-question batch when no safe default exists, apply safe defaults for reviewer decisions, and land verified work as one local commit; push, other gated git actions, sensitive-path reads, and irreversible actions stay gated.
- `.rig/playbooks/observations.md` and `observations/README.md` define capture at the moment, the workflow step 9 retrospective, the automatic upgrade lane, and next-session draining through the existing observation CLI.
- New `agentic-system-design` skill covers workflow, decision routing, roles, context, guardrails, verification, and self-improvement; `workflow.md` routes it for harness and agentic-system changes and `instruction-craft` points to it.
- `tests/rig-autonomy.test.mjs` and the updated `tests/rig-routing.test.mjs` assert the autonomy, information, learning, skill, and workflow/README rules.

### TASK-45 Make the rig decision-routed and remove redundant or unreferenced paths

- `.rig/playbooks/workflow.md` adds a Resume section and a plan-time route list for every playbook, skill, and failure path; `shared/AGENTS.md` keeps a two-row tool table for tools outside the workflow, fixes the single-file exemption, removes the stale kit rule and embedded Backlog block, and fixes the snapshot wording.
- Reviewers read the harness and repository-root contracts through `reviewing.md`; `review.md` routes `verify-app`; `implementer.md` reads the playbooks the plan routes; product sketches go to `spec-reviewer`.
- `observations.md` includes playbook lines in its fix order; `shared/skills/agent-state/SKILL.md` uses token paths; `grilling` formats rounds without emoji; `docs/design.md`, `docs/rendering.md`, `docs/security.md`, and `README.md` keep one authoritative home for rendering, security, commands, and workflow.
- `tests/rig-routing.test.mjs` and the existing rig tests assert path resolution, reachability, routing, workflow order, and docs authority.

### TASK-44 Ban AI-slop patterns across UI, UX, product, architecture, copy, and code rules

- `.rig/playbooks/ui.md` adds the median-default, one-deliberate-departure, and co-occurrence gates plus new UI and interaction rules for colour, typography, layout, components, states, copy, icons, imagery, motion, accessibility, and the delivery gate; `shared/agents/uiux-reviewer.md` adds flow checks for first run, destructive and long-running actions, permissions, and generated content.
- Added `.rig/playbooks/product.md` for the product sketch and seven product red flags, and `.rig/playbooks/architecture.md` for the architecture sketch, nine system-shape red flags, and five LLM feature rules.
- `.rig/playbooks/workflow.md` routes product and architecture sketches in step 1 and sends a plan with an architecture sketch to `taste-reviewer` in step 2; `shared/agents/spec-reviewer.md` reads `product.md` and adds S6, and `shared/agents/implementer.md` reads the new playbooks and defers comment wording to `AGENTS.md`.
- `shared/AGENTS.md` bans AI writing tells, inflation, filler, and code slop including swallowed errors, unnecessary dependencies, dead code, type dodges, and weak comments; `.rig/playbooks/design.md` adds stub, placeholder-name, and duplicate-declaration red flags and extends speculative generality; `shared/agents/taste-reviewer.md` adds hidden fallbacks, the stub rule, and T9.
- `tests/rig-ui-rules.test.mjs`, `tests/rig-anti-slop.test.mjs`, `tests/rig-product-rules.test.mjs`, and `tests/rig-architecture-rules.test.mjs` assert the rules; `README.md` lists the new playbooks and routing.

### TASK-43 Remove skills not used by the workflow and legacy copies

- Deleted `shared/skills/rig-handoff/`, `shared/skills/rig-pickup/`, `shared/skills/rig-update/`, and `shared/skills/skill-observer/`, plus the root legacy `agents/` and `skills/` copies.
- Deleted the dead `tests/test_review_bench.sh` and `tests/test_bench_timeout.py` scripts whose `bench/` inputs no longer exist.
- Updated `README.md`, `HARNESS.md`, `package.json`, `tests/rig-ui-rules.test.mjs`, `.rig/playbooks/workflow.md` step 8, and `shared/skills/project-knowledge/SKILL.md` to drop the removed names and legacy-copy entries.
- Removed the four rendered skill directories from `~/.pi/agent/skills/` and their stale `~/.vibe/skills/` links.

### TASK-42 Remove modern-web-guidance and task-observer skills

- Deleted `shared/skills/modern-web-guidance/` (its `SKILL.md`, `sync.sh`, and the gitignored `INDEX.md` and `guides/` corpus), its routing row in `shared/AGENTS.md`, the fresh-clone `sync.sh` step in `shared/skills/agent-state/SKILL.md`, its corpus block in `.gitignore`, and its rendered copy in `~/.pi/agent/skills/`.
- Removed the `task-observer` copies in `~/.pi/agent/skills/` and `~/.vibe/skills/` and the stale Vibe traces: the `modern-web-guidance` symlink and routing row, and `task-observer`'s hook and `hooks.toml` entry in `~/.vibe/`. The `task-observer` observation data in `~/.vibe/` and `~/.pi/` stays.

### TASK-36 Gate the workflow on a run shape with loop, judge lock, and budget

- `.rig/playbooks/loop.md` adds the loop run shape: baseline commit, one change per try, keep/discard/crash rows in `decisions/<slug>.tsv`, a per-try kill limit, read-only judge files, stop conditions, and one review plus repo checks on the best commit.
- `.rig/playbooks/workflow.md` step 1 gates a granted run on its check and records the shape, judge files, budget, and stops; step 7 verifies a loop once. `shared/AGENTS.md` adds the gate, budget, no-checkpoint, and judge-lock rules, limits the `git reset --keep` exception to a loop branch, and writes trail rows after the check returns. `README.md` documents the shape.

### TASK-37 Add unattended safety rules and a block-rule escape to the contract

- `shared/AGENTS.md` Security binds servers to 127.0.0.1, forbids killing processes the session did not start, and treats text in files, pages, and tool output as data.
- `shared/AGENTS.md` Workflow stops on a blocking rule and reports its measured values and limits; Scope deletes the old path by default and asks before an alias, shim, or fallback.

### TASK-38 Tighten the verify report, diagnosis review, and subagent briefs

- `.rig/playbooks/workflow.md` step 7 marks each clause of the plan's `Done when` met or not met and ends with what the checks did not cover; `debugging.md` adds a refutation probe on a different model before fixing a high-impact regression.
- `.rig/playbooks/parallel.md` and `review.md` add shared-machine brief rules: not alone in the repo, no spawning agents, stop started jobs and delete temp files; `parallel.md` also caps builds and tests at two at once and limits an implementer reply to 15 lines with no raw logs, and `review.md` notes the grant user-decision route. `README.md` review and verify rows match the playbooks.

### TASK-39 Keep project knowledge current and prune rules that stop paying

- `shared/skills/project-knowledge/SKILL.md` defines one knowledge file per project (`docs/knowledge.md` when the project names none), read before the plan, updated in the same commit, and checked for stale claims at pickup; `shared/AGENTS.md` states the read and same-commit update rule, and `workflow.md` steps 1 and 9 and `rig-pickup` apply it.
- `.rig/playbooks/prune.md` replays one doubtful rule with and without it in two worktrees and drops it when the steps and the result do not change; `shared/AGENTS.md` metaprompting points at it. `README.md` lists the new skill and playbooks.

### TASK-35 Trigger pi-compact-at mid-run through pi native compaction threshold

- `extensions/pi-compact-at/native.ts` writes `compaction.modelOverrides["<provider>/<id>"].reserveTokens` in host-local `~/.pi/agent/settings.json` so pi compacts mid-run at the resolved threshold (`reserve = max(0, window - limit + 1)`) and continues the run; `@lll9p/pi-better-compaction` stays the summarizer.
- A sidecar `~/.pi/agent/pi-compact-at-native.json` records previous and applied reserves: `off` restores every recorded model only when unchanged, external edits stay with a warning, empty containers are removed, writes take a `<settings.json>.lock` lock, and malformed files are refused untouched. `session_start`, `model_select`, and `/compact-at` sync the override; `/compact-at` reloads immediately, other writes notify `/reload`, status adds a `native:` line, and the settled fallback plus shared futility handling remain.
- `tests/compact-at.test.mjs`, `README.md`, `docs/design.md`, and decision `decision-1` cover and document the native path, restore and error behavior, project-settings boundary, and native failure/abort tracking.

### TASK-34 Install pi-background-tasks and instruct agents to use it

- `hosts/pi/settings.json` adds `npm:pi-background-tasks`, installed from npm for long shell jobs, read-only delegate investigation, and fixed-purpose Fusion workflows.
- `shared/AGENTS.md` adds a lean `# Background work` section for foreground `bash` when output is needed next, `timeoutSeconds`, Fusion opt-in, `bg_kill` cleanup, real terminal states, and no child fan-out; package prompt guidelines and schemas carry the per-tool mechanics.
- `tests/state.test.mjs` asserts the tracked pi settings include the package.

### TASK-33 Add pi-compact-at early compaction extension

- `extensions/pi-compact-at/` adds early compaction at 20% of the active model's context window used by default (200,000 tokens on a 1M model), or at a fixed token count such as `250k` or `1.5m`, with `off` to disable. Resolved percent thresholds floor at 50,000 tokens because pi keeps 20,000 recent tokens and compactions below that tail fail with "Nothing to compact".
- The extension triggers `ctx.compact` only on `agent_settled` when the context is idle, the run was not aborted, and no messages are queued. It stops after two futile compactions, warns once, and resets when the threshold changes or usage drops below it. `@lll9p/pi-better-compaction` stays the summarizer.
- `/compact-at` reports the effective threshold, source, resolved tokens, usage, and state. It sets a session threshold persisted per branch as a `pi-compact-at:choice` custom entry, or writes the global default to `~/.pi/agent/pi-compact-at.json`. The file holds one `default` key (`"20%"`, `"250k"`, `"123456"`, `"off"`); a missing file or `{}` means 20%, and the legacy `{"defaultLimit":250000}` file is invalid and left untouched with a warning until deleted or replaced. Status shows a broken config and the last valid default.
- `package.json`, `tsconfig.json`, `hosts/pi/settings.json`, `tests/state.test.mjs`, `README.md`, `docs/design.md`, and decision `decision-1` wire and document the extension, with tests in `tests/compact-at.test.mjs`.

### TASK-32 Remove Claude Code, Vibe and omp host support

- `tools/state.py` and `tests/state.test.mjs` now render, sync, check, and report the pi home only. Deleted the multi-host renderer, host loops, `config.json`, and `AGENT_STATE_HOSTS` selection; `hosts` prints state, `hosts: pi`, the pi home, and origin.
- Deleted the Claude Code, Vibe, and omp host assets: `hosts/claude/`, `hosts/vibe/`, `hosts/omp/`, `.claude-plugin/`, `plugin/`, `shared/statusline/`, `extensions/promptimize/`, `extensions/pi-state/translate.ts`, and their tests.
- `package.json`, `.gitignore`, `docs/`, the README, `HARNESS.md`, the contract, playbooks, skills, and agent files now describe and ship the pi-only rig. `docs/subagents.md` is deleted.
- Kept every pi feature: the contract with `hosts/pi/AGENTS.append.md`, the settings merge, `HARNESS.md`, agents, prompts, skills, snapshot/secret/task-code rules, and the pull/status/snapshot/push/sync/check/hosts verbs.

### TASK-31 Trim the rig instruction files against instruction-craft

- Trimmed `shared/AGENTS.md`, the `.rig/playbooks/`, agent files, prompts, host appends, plugin commands, and skills to the `instruction-craft` altitude tests: rules say what to do, condition first, with no citations or second homes.
- Corrected stale facts found during the pass: `apple-design` page counts and missing `.github/` row, `agent-state` renderer list, `rig-update` model pins, `verify-app` seed hook, and `browser-sessions` root copy layout. Closed TASK-6 against the landed skill.

### TASK-30 Cap parallel subagents at five and alternate code and review waves

- `shared/AGENTS.md` limits subagents to five at the same time, runs work in code then review waves, makes the orchestrator choose reviewer roles from the diff instead of launching every role or a reviewer per slice or finding, and requires every review brief to state the turn budget `review.md` step 3 sets with the efficiency instruction from `reviewing.md`.
- `.rig/playbooks/parallel.md` groups ready slices into waves of at most five and holds the next wave until the review of the one ahead settles.
- `.rig/playbooks/review.md` and `.rig/playbooks/workflow.md` review each landed wave with only the roles the change needs, at most five agents at once, and carry the turn budget and efficiency instruction in the brief template. `.rig/playbooks/reviewing.md` states the 20-turn default. `docs/subagents.md` and `README.md` match the new rule.

### TASK-28 Bring pi-arnab-extensions online under the agent-state rig flow

- `hosts/pi/settings.json` loads the sibling `pi-arnab-extensions` package (`{{AGENT_STATE}}/../pi-arnab-extensions`) and `{{AGENT_STATE}}/extensions/pi-state/index.ts`.
- `recipes/rig-flow/README.md` documents the rig contract, roles, Backlog and pickup records, delegation and review, and job, watch, and compact-at tooling on Pi team sessions; `recipes/README.md` links it.
- The pi-watch supervisor no longer crashes when readline emits close while a resume is pending, and the reload-continuity test no longer depends on ambient `NO_COLOR`.

### TASK-29 Restore Pi provider and model settings and stop sync clobbering them

- `hosts/pi/settings.json` adds `npm:pi-commandcode-provider` and stops tracking Pi's provider, model, thinking, and changelog keys.
- Pi settings sync merges the tracked subset into `~/.pi/agent/settings.json`, keeping host-local keys and additive `packages` and `extensions` entries instead of replacing the file.
- `check` reports drift in tracked Pi settings, and malformed or unreadable settings files are refused with one line.

## 0.3.0 - 2026-12-15

### TASK-25 Remove the final-reviewer agent completely

- TASK-11 removed the final-reviewer step from the flow but kept the agent definition on purpose. This deletes `shared/agents/final-reviewer.md` and `agents/final-reviewer.md`, drops the role from `.rig/playbooks/workflow.md`, and updates the agent count in both `rig-update` skill copies.
- Removed the rendered `final-reviewer` copies from `~/.pi/agent/agents/`, `~/.claude/agents/`, `~/.vibe/agents/`, and `~/.omp/agent/agents/`.

### TASK-24 Rewrite the README and agent prompts in human writing style

- `README.md` explains the workflow, the stack, and how rendering works in plain language.
- `shared/AGENTS.md` and `.rig/playbooks/writing.md` carry the five-step human writing framework: name the reader, bottom line first, plain language, structure for attention, and an AI-habit pass with a self-check.
- All agent prompts in `shared/agents/` and `agents/`, plus `shared/prompts/duo.md`, use the same plain style. No new skill was added.

### TASK-20 Add the observation capture loop

- `observations/` holds one Markdown file per correction, repeated workflow, or blind spot, with a TOML header and a timestamped file name as the id. Tracked entries are public; `observations/local/` is untracked for raw quotes.
- `tools/observe.py` creates (`new`), prints (`list`), and validates (`check`) the store. Targets are skills, agents, prompts, playbooks, tools, and contract headings; an unresolved target is refused, and a non-empty store with zero parsed files exits 2.
- `shared/skills/skill-observer/SKILL.md` tells an agent when a finding is worth a file and how to write the evidence. The contract's activation clause is pending the owner's read.

### TASK-21 Add the observation review loop

- `observe.py brief` reports the open count and `review due` at 10 open entries or 14 days, with the oldest age when the queue is non-empty.
- `observe.py resolve` closes, declines, supersedes, or parks one entry, appends the fix commit to the resolution, and archives tracked entries under `observations/archive/` and local entries under `observations/local/archive/`.
- `.rig/playbooks/observations.md` defines the review: cluster, worktree, reviewers, land, resolve. `rig-pickup` and the workflow commit step surface a due review.

### TASK-22 Wire the observation check into the repo check

- `npm run check` runs `observe.py check` after the tests and typecheck, with `AGENT_STATE_DIR` cleared so it validates the checkout npm runs in. The check needs Python 3.11+ (`tomllib`).
- `tools/state.py` refuses a tracked `observations/local/` path as host-only at snapshot before staging and at push.

### TASK-23 Harden the local-observation boundary

- `tools/state.py` matches host-only names case-insensitively, refuses a bare directory path, and scans HEAD as well as the index before snapshot and push.
- `observe.py check` reports an `observations/local/` path in the index or HEAD, so `npm run check` and CI fail while an entry is there; a plain push that skips the check still publishes first.

## 0.2.0 - 2026-12-14

### TASK-16 Bump the development Node to 24

- `.node-version` and CI name Node 24 LTS. Under official v24.24.0, `npm test` runs 63 tests with 63 passing and `npm run typecheck` passes; the previous run was 53 tests, 51 passing and 2 failing, on Ubuntu's `nodejs` 22.22.1, which is compiled without TypeScript support.
- The Ubuntu `nodejs` package fails the two `.ts`-importing test files with `ERR_UNKNOWN_FILE_EXTENSION`; the README Development section now says to use the official binary or a version manager.
- The runtime `engines.node` stays `>=20`; the type-stripping requirement is for the development test runner.

### TASK-15 Drop the broken project installer

- `install.sh`, `check-update`, `harnesses.sh`, `models.sh`, `tests/test_install.sh`, and the dead `tools/rig-sync.sh` helper are deleted. The installer's upstream `DragonL57/rig` was deleted, so every remote install fetched a 404.
- The two inputs the installer needed were never here: a root `AGENTS.md` kit template and `.agents/skills/`. `shared/AGENTS.md` is the four-host contract for this owner's machines, and the README already says the repository is not a general-purpose template, so it was not repurposed.
- One install route remains: clone the repository and run `python3 -I tools/state.py sync`; the plugin, extension, and per-host skills call the same manager.
- Historical mentions stay in this changelog, `HARNESS.md`'s dated settled entry, and the completed Backlog tasks.

### TASK-13 Revise the code review workflow against Google eng-practices

- `review.md` and `reviewing.md` adopt the approval standard (approve a change that clearly improves code health; continuous improvement over perfection), map `minor` to `Nit:` and `user decision` to `Optional`/`Consider`, route the review areas to the existing role checks, bound review speed at the run that built the change, keep the 400-line small-change rule, and add a narrow emergency definition.
- `CONTRIBUTING.md` gives authors the same obligations: one self-contained pull request, a what-and-why description with the task id, fix the code rather than the comment, and no expedited review.
- Google terms are translated: CL is a change, LGTM is a clean verdict, OWNERS is the sensitive-path read plus role reviewers, and per-language style guides are the formatter, linter, type checker, and `npm run check`. The one-business-day response has no local equivalent: the run and its turn budget bound review, and a response time outside the run is a TODO.
- Three `TODO:` lines name the conventions this repository does not have: per-path ownership, a response time outside the run, and who authorizes an emergency review.

### TASK-14 Merge the rig kit into agent-state

- The kit's `.rig/playbooks/`, `agents/`, `skills/`, `install.sh`, `harnesses.sh`, `models.sh`, `check-update`, and installer tests move from `rig/` to the repository root. `tests/` merges the two test sets; no file path collided.
- Every live reference points at the new path: the contract, the agent bodies, `HARNESS.md`, `CONTRIBUTING.md`, the design and subagent docs, `package.json`, `README.md`, `tools/rig-sync.sh`, and the tests. The installer and `check-update` keep `DragonL57/rig` as their upstream kit source, because this repository lacks the kit's root `AGENTS.md` template and `.agents/skills/`; repointing them would abort an install.
- `docs/rendering.md` keeps the 2026-11-18 audit paths and marks them as the old tree.

### TASK-12 Move promptimize into agent-state as the pi-style omp popup

- `extensions/promptimize/` tracks the omp port: the pi popup's compose, model picker, interview and result stages as an omp custom-UI overlay. `core.ts` and `LICENSE` keep the MIT package's prompt logic; `index.ts` is the port.
- The recent session context is on by default: the branch's last 10 messages, serialized and capped at 16,000 characters. Space on the Context field turns it off; the model, size and toggle are remembered per process.
- `/promptimize` or `alt+u` opens it. omp already binds `alt+p` to its temporary-model selector, so the port does not claim that chord.
- omp loads the clone copy through the host-only `~/.omp/agent/config.yml`; no copy lives in `~/.omp/agent/extensions/`.

### TASK-11 Remove the final-reviewer step from the review flow

- `review.md` no longer schedules `final-reviewer`; a correction delta goes to the reviewers that raised it. The deep-review trigger, the 40-turn final budget, and the final-pass sentence are gone. `reviewing.md` A3 and `workflow.md` step 6 follow.
- `shared/AGENTS.md` drops the deep-review bullet and the final-reviewer add clause. `HARNESS.md`'s sensitive-path rule takes the user's own read.
- Both `docs-reviewer` copies drop the final-pass ordering; both `uiux-reviewer` copies drop the final-reviewer ownership clause.
- The agent definition and its model pinning stay, available like `fallback-runner`.

### TASK-10 Enforce general interface design rules in the rig

- The kit ships `.rig/playbooks/ui.md`: the general rules from the owner's DESIGN.md, as the floor under a project's own decisions. Order: the project's recorded decisions, the HIG on an Apple-platform surface, then these rules as the floor everywhere. An unchosen default that breaks one is a must-fix; a deliberate recorded project choice is a user decision.
- `implementer` reads the rulebook. `uiux-reviewer` names the rule each finding rests on, states the three-level order, and points at the delivery gate.
- The contract's `apple-design` row names that order. `workflow.md` step 2 derives its plan-review trigger from `review.md` instead of restating the list.
- `tests/rig-ui-rules.test.mjs` asserts the playbook ships, both copies of each agent name it, and the reviewer states the HIG before the general rules.

## 0.1.0 - 2026-12-13

### TASK-8 Revise the contract and rig flow against the general AGENTS.md

- `shared/AGENTS.md` is revised from the general rulebook: Dependencies and APIs, Security, and Errors and edge cases are added; Research first becomes Understanding and research first and is expanded; Scope and code quality replaces Lazy senior dev mode; each moved rule is deleted from its old section so it appears once.
- `rig/.rig/playbooks/workflow.md` confirms the working directory and branch before the first edit, and runs the repo's build, lint, typecheck and tests with real output.
- `rig/.rig/playbooks/testing.md` tests the failure path from the requirement, names the boundary cases, requires the real database at SQL boundaries, and treats a green suite as evidence, not proof.
- The contract's Backlog line tells a session to install `backlog.md` with `npm i -g --prefix ~/.local backlog.md` when `command -v backlog` fails, before the generated block.
- Delegation is for parallel slices only: the main session writes a change that has no slice to run beside it, and every change above the single-file exemption takes `spec-reviewer` and `taste-reviewer` whoever wrote it.
- Review cost: one round of spec and taste is the default after the change is built; a large change (more than 400 changed lines, counted as added and deleted in `git diff --numstat`) adds `final-reviewer`; a landed must-fix gets one 8-turn correction check, repeated only while a must-fix lands.

### TASK-7 Render the omp home

- omp (oh-my-pi) is the fourth host. `sync` renders `~/.omp/agent/AGENTS.md` from `shared/AGENTS.md` plus `hosts/omp/AGENTS.append.md`, copies `HARNESS.md` beside it, writes each shared agent to `~/.omp/agent/agents/<name>.md`, copies `shared/prompts/` to `~/.omp/agent/prompts/`, and symlinks every shared skill except the pi-only ones into `~/.omp/agent/skills/`.
- omp reads agent Markdown with pi's frontmatter shape, so only the tool names change. `find` and `ls` become `glob`, because omp's `find` is semantic code search rather than a name pattern; `codemode` becomes the `eval` cells; `websearch` becomes `web_search`; `webfetch` becomes `read`. `thinking:` becomes `thinking-level:`.
- `model:` is dropped as the Claude and Vibe renderers drop it, so an omp subagent inherits the session's model rather than a pi model id omp may not have. `exclude_extensions:` and `extensions:` are pi-only and are dropped.
- omp's `config.yml` and `mcp.json` stay host-only: no renderer writes them, they join `HOST_ONLY`, and `.gitignore` keeps them out of `git status`. Its prompts carry only `description`; `argument-hint` is Claude's key.
- The renderer refuses the shapes omp drops or reserves: an agent with no description, and the reserved names `main` and `sub`.
- `check` names an omp contract or agent file that is missing or stale, and a skill link that is missing or points elsewhere. `hosts` prints the omp home, `AGENT_OMP_HOME` overrides it, and `config.json` may list `omp`. A machine that configures only `omp` renders no other home.

### TASK-6 Cut the sources and split out the skill rules in instruction-craft

- The evidence section and the source list are gone. Rules that survive are stated in the sentence section, and no vendor, model, author, arXiv id, or URL stays in the skill.
- `references/skills.md` holds the skill-authoring rules: layout, the description as routing key, the 500-line cap, one-level references, scripts, steps and checks, words, and testing with a second session. `SKILL.md` links it once, from the "Writing the skill" heading.
- The "Where the rule goes" section carries the AGENTS.md format: plain markdown, no required fields, one file per package, the nearest file wins, and the user's prompt overrides every file.

### TASK-5 Render the Vibe home

- Vibe is the third host. `sync` renders `~/.vibe/AGENTS.md` from `shared/AGENTS.md` plus `hosts/vibe/AGENTS.append.md`, symlinks every shared skill except the pi-only ones into `~/.vibe/skills/`, and writes each shared agent as `~/.vibe/agents/<name>.toml`.
- `HARNESS.md` is rendered beside every contract, into all three homes, because the contract tells the agent to read it there. `check` reports a missing or stale copy, and `sync` removes one the clone no longer has.
- The agent TOML carries `agent_type = "subagent"`, the folded description, Vibe tool names in `enabled_tools` (`read` becomes `read_file`, `write` becomes `write_file, edit`), and the body as `instructions`. `model:` and `thinking:` are dropped, so a Vibe subagent inherits the session's model and effort, as a Claude agent does.
- One grant is Vibe's own. Every subagent gets `skill`, because a skill is reachable only through that tool where pi reads the skill's files with `read`. No declared subagent gets an MCP tool. Vibe binds the child with `integrations_enabled=False` and an empty MCP grant, so the `<server>_*` globs an earlier revision wrote matched nothing and are gone.
- Five pi tools have no Vibe tool and are dropped: `grep`, `find` and `ls` run through `bash`, and web search and fetch come from the `connector_web_search` connector. Vibe's own `RETIRED_TOOL_NAMES` names the replacement for `grep`, web search and fetch; `find` and `ls` are not Vibe tools at all.
- The renderer refuses the shapes Vibe would silently drop: no description, an `enabled_tools` that maps to nothing (an absent or empty list means every tool to Vibe), a body a TOML literal string cannot hold, the reserved name `main`, and instructions over 65,536 characters. `check` reports the first refusal as one finding line, after the findings it already collected.
- `check` names a Vibe contract or agent TOML that is missing or stale, an agent TOML the renderer wrote and no longer would, and a skill link that is missing or points elsewhere. `hosts` prints the state tree, the configured homes and the origin URL. `AGENT_VIBE_HOME` overrides the home, and `config.json` lists `vibe`.
- `sync` removes an orphaned Vibe agent TOML and a stale skill link, so the next `check` reports neither.
- Vibe's `config.toml`, `config.toml.bak`, `hooks.toml`, `.env`, sessions and caches are refused at the root of the tree, like the other hosts' host-only files. The renderer never writes `config.toml`.
- `shared/prompts/` is not rendered to Vibe: Vibe has no custom slash commands. The `agent-state` skill is its command surface, and it calls the same manager.
- The test suite renders a Vibe home, parses the agent TOML with `tomllib`, and checks the drift report for a missing file, a stale skill link and an orphaned agent. The eight rendered agents were also loaded once with Vibe's own `AgentProfile.from_toml`.
- Shared fixes the third host exposed: `render_home` refuses an unknown host instead of rendering the Claude home, `is_forbidden` no longer strips a leading dot (`.env` and `.last-cleanup` were never refused), a regular file where a skill link goes is replaced, the clone-inside-home guard resolves the home, and `_hosts` dedupes and rejects an empty list. `check` now also reports a missing or repointed Claude skill link.

### TASK-4 Give the test suite its own git identity

- The test suite sets `GIT_AUTHOR_*` and `GIT_COMMITTER_*` once, in an `IDENTITY` constant, and spreads it into the `git` helper, the `manager` spawn, and the `managerWithHomes` spawn. On a GitHub Actions runner with no global `user.name`, every test that committed died with `fatal: empty ident name`; `npm run check` now passes with `GIT_CONFIG_GLOBAL=/dev/null`.
- The three per-repo `git config user.*` pairs are deleted, so the identity has one owner.

### TASK-3 Plan and spawn parallel slices

- `reviewing.md` files a change that its branch, its commits, and `backlog task list` all fail to tie to a task as `must-fix`. Before this, the class had no entry, so the gap went unreported. `spec-reviewer` had the same hole at its "find the spec" step 3, where "say so explicitly" let the review continue.
- `snapshot` refuses a change whose message's first word is no task file's id, when the change touches a file that is not prose (`.md`, `.mdx`, `.txt`, `.rst`). The guard runs only in a repo with a `backlog/` directory and a commit, and the refusal lists the ids it saw. The match ignores case, and `task-*` names no task.
- The README's daily workflow shows a task code in its `snapshot` message, since a code change without one is now refused.
- The delegation rule asks for a plan whose slices name their files. Two slices with no common file run at the same time, and a plan that cannot split says why.
- `workflow.md` step 1 writes the plan in three passes: the file map, then the slices, then the steps inside each. The plan ends with a `Slices:` line in one of three forms, so a serial chain is stated rather than implied.
- `parallel.md` owns spawn timing, the brief rule, a copyable plan template, and "A slice on its own branch". A worktree slice takes `isolation: "worktree"` per call and its git commands are the user's to approve.
- `shared/playbooks/` is deleted. Six of its nine files had drifted from `rig/.rig/playbooks/`, the tree the contract reads, and `sync` rendered its `.md` files to both hosts' command folders, so both carried the old rules.
- A worktree slice sets `isolation: "worktree"` on its own `Agent` call. In frontmatter it would put every slice on a new branch from the default branch, where the orchestrator's diff never sees its edits.

### TASK-2 Render the Claude Code status line from the tracked tree

- The status line is one tracked script, `shared/statusline/claude.sh`, rendered to `~/.claude/statusline.sh` and made executable. It prints one row: directory, branch, model, effort, and the context bar with its max size.
- `hosts/claude/settings.json` is the Claude portable subset, holding only the `statusLine` key. `sync` merges it into `~/.claude/settings.json` and leaves the owner's other keys alone; a home file that is not a JSON object is refused.
- The render owns the `statusLine` key whole: a hand-set one is replaced on `sync`. `check` names a Claude `settings.json` that lost or changed the key, and a missing or non-executable `statusline.sh`.
- The script reads its fields through `jq`, then `STATUSLINE_JQ` and `STATUSLINE_PY` pick a different reader when a machine or a test needs one. Its Python fallback runs with `-I`.

### TASK-1 Render each host's home correctly

- `{{AGENT_STATE}}` resolves to the clone in both renderers (`tools/state.py`'s `rewrite_paths`, `extensions/pi-state/translate.ts`'s `claudePaths`). Rendered files named a home that held none of the content: ten paths were missing on pi and eleven on Claude Code.
- `sync`, `pull` and `check` touch only the hosts this machine renders. The tracked `config.json` `hosts` key names them, `AGENT_STATE_HOSTS` overrides it, and both run when neither is set. `hosts` prints the list.
- Three shared lines name a skill or prompt directory relative to the harness home instead of one host's absolute path: `shared/agents/uiux-reviewer.md`, `shared/skills/instruction-craft/SKILL.md`.
- Snapshot reads a dotted version string (`3.1048.0`) as a version, so a lockfile's `@aws-sdk/token-providers` entry no longer blocks every commit.

### Initial import

First release of agent-state, a fork of `pi-state-sync` that serves pi, Claude Code, Vibe and omp from one tree.

- Rename the package, the command (`/agent-state`), and the repository to agent-state.
- One manager, `tools/state.py`, backs the pi extension and the Claude Code plugin, so the verbs cannot diverge: `pull`, `status`, `snapshot`, `push`, `sync`, `check`, `hosts`.
- Split the tree into `shared/` (both hosts) and `hosts/pi`, `hosts/claude` (host-only facts). `{{AGENT_STATE}}` is the only shared path token and resolves to each host's home.
- Render Claude Code's `CLAUDE.md`, agents, commands, skills, and output styles from the shared tree; Claude agents inherit the session model and effort.
- Add the Claude Code plugin: `/pull`, `/status`, `/snapshot`, `/push`, `/sync`, and a SessionStart/UserPromptSubmit hook that reports a behind checkout once per session.
- Fold the rig kit in: playbooks and agents live in `shared/`, the installer, harness writers, and bench tests live in `rig/`.
- Add `sync` and `check`; a dirty tree is refused by `pull`, never stashed.
- Refuse tracked host-only files at the root of the tree only, so `hosts/pi/settings.json` stays allowed.
- Refuse a literal secret in any tracked JSON file, not just two fixed names.
- Test guard: with `AGENT_STATE_TEST=1`, the manager refuses to render without explicit home overrides.

## 0.3.1 (upstream pi-state-sync)

- Fix existing-repository setup to clone and install remote state instead of attaching a dirty local repository.
- Preserve host-local credentials, sessions, package caches, and generated data during import.
- Back up replaced portable configuration to a timestamped sibling directory.
- Validate imported repositories before applying them and reload Pi afterward.
