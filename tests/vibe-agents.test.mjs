import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { assertCheckIds, assertProfileInstructions, assertReviewingCheckIds } from "./review-rule-helpers.mjs";

const ROOT = new URL("..", import.meta.url).pathname;
const MANAGER = new URL("../tools/state.py", import.meta.url).pathname;
const OVERLAY = new URL("../vibe/overlay.json", import.meta.url).pathname;
const HARNESS_INCLUDES = [
	".rig/playbooks/workflow.md",
	".rig/playbooks/review.md",
	".rig/playbooks/parallel.md",
	".rig/playbooks/reviewing.md",
	".rig/playbooks/testing.md",
	".rig/playbooks/writing.md",
	".rig/playbooks/product.md",
	".rig/playbooks/design.md",
	".rig/playbooks/architecture.md",
	".rig/playbooks/security.md",
	".rig/playbooks/docs.md",
	".rig/playbooks/performance.md",
	".rig/playbooks/debugging.md",
	".rig/playbooks/core-rules.md",
	".rig/playbooks/observations.md",
	".rig/playbooks/loop.md",
	".rig/playbooks/workspaces.md",
	".rig/playbooks/ui.md",
	".rig/playbooks/prune.md",
];
const ROLES = [
	"implementer",
	"spec-reviewer",
	"taste-reviewer",
	"test-reviewer",
	"docs-reviewer",
	"uiux-reviewer",
	"security-reviewer",
	"performance-reviewer",
	"scout",
	"planner",
	"plan-critic",
	"review-coordinator",
];
const REVIEWERS = [
	"spec-reviewer",
	"taste-reviewer",
	"test-reviewer",
	"docs-reviewer",
	"uiux-reviewer",
	"security-reviewer",
	"performance-reviewer",
];
const CORE_RULES_ANCHOR = [
	"# Core rules",
	"",
	"These rules bind every change and every role card that includes this fragment. In an included card they are already present, so read only the repository's own `AGENTS.md` when present and the brief.",
].join("\n");
const VIBE_TRANSPORT_NOTE = "**Vibe review transport:** Current `agents.spawn` has no turn, model, or isolation argument. Model selection is unavailable, so cross-model refutation is UNVERIFIED. Record that limitation and any actual substitution; no substitute reviewer is mandatory, and do not claim refutation was performed.";
const REVIEWING_A4_OLD = "The cross-model refutation is the orchestrator's.";
const REVIEWING_A4_NEW = "Cross-model refutation is UNVERIFIED when model selection is unavailable; the orchestrator records the limitation and any actual substitution.";
const REVIEW_DISAGREEMENT_OLD = "When two reviewers disagree on one finding, or the same finding returns twice, decide it only after one refutation from a reviewer on a different model.";
const REVIEW_DISAGREEMENT_NEW = "When two reviewers disagree on one finding, or the same finding returns twice, re-check the evidence locally and record the disagreement. Cross-model refutation is UNVERIFIED because current Vibe spawn has no model argument; do not claim it was performed.";
const DEBUGGING_STEP_OLD = "4. **Refute a high-impact diagnosis first.** For a data loss, a security exposure, a broken released feature, or a wrong result users see, have one reviewer on a different model try to refute the diagnosis before the fix: it states what the diagnosis predicts, runs one probe that would disprove it, and reports the result. The orchestrator records the outcome in the task notes.";
const DEBUGGING_STEP_NEW = "4. **Refute a high-impact diagnosis with the available evidence.** For a data loss, a security exposure, a broken released feature, or a wrong result users see, state what the diagnosis predicts, run one probe that would disprove it, and report the result. Cross-model refutation is UNVERIFIED because current Vibe spawn has no model argument; record that limitation and do not claim it was performed. The orchestrator records the outcome in the task notes.";
const TRANSPORT_NEGATIVE_CASES = [
	{
		pattern: /refutation from a reviewer on a different model/i,
		fixtures: [REVIEW_DISAGREEMENT_OLD],
	},
	{
		pattern: /have one reviewer on (?:a|the) (?:different|same) model try to refute/i,
		fixtures: ["Have one reviewer on the same model try to refute the diagnosis."],
	},
	{
		pattern: /decide it only after one refutation/i,
		fixtures: ["Decide it only after one refutation from a reviewer."],
	},
	{
		pattern: /\b(?:spawn|use|assign|launch)\b[^.\n]*\b(?:same[- ]model|another model|different model)\b[^.\n]*\brefut/i,
		fixtures: ["Spawn a same-model reviewer to refute this finding.", "Use another model to refute this finding."],
	},
	{
		pattern: /\b(?:require|mandatory|must)\b[^.\n]*\b(?:same[- ]model|another model|different model)\b/i,
		fixtures: ["Require a same-model substitute reviewer."],
	},
	{
		pattern: /\b(?:start|use|run|launch)\b[^.\n]*\bmulti[- ]model\b/i,
		fixtures: ["Start a multi-model workflow when the user asks."],
	},
	{
		pattern: /\bmulti[- ]model\b[^.\n]*\bunless\b/i,
		fixtures: ["Do not start a multi-model workflow unless the user asks for a multi-model workflow."],
	},
	{
		pattern: /\bmodel substitution\b/i,
		fixtures: ["Report every model substitution in the run's report."],
	},
	{
		pattern: /\bis one such substitution\b/i,
		fixtures: ["A direct-child fallback is one such substitution."],
	},
];
const PRUNE_REPLAY_CONTROLS = [
	"5. Run the replay prompt in each tree, with the same model and a time limit of 10 minutes:",
	"Hold the model, harness, prompt, and commit the same on both sides; only the rule line differs.",
];
const PRUNE_SAFE_CONTROLS = [
	"pairwise distinct, non-nested siblings",
	"canonical contract/source rule",
	"included-playbook procedure",
	"host-`vibe/HARNESS.md`-only rule",
	"overlay-only contract, role, or skill wording",
	"never edit rendered output",
	"env -i PATH=\"$path\" HOME=\"$tmp/with/home\" VIBE_HOME=\"$tmp/with/runtime-vibe\"",
	"AGENT_STATE_TEST=1 AGENT_STATE_DIR=\"$with\"",
	"AGENT_PI_HOME=\"$tmp/with/render-pi\" AGENT_VIBE_HOME=\"$tmp/with/render-vibe\"",
	"AGENT_STATE_HOSTS=pi,vibe",
	"env -i PATH=\"$path\" HOME=\"$tmp/without/home\" VIBE_HOME=\"$tmp/without/runtime-vibe\"",
	"AGENT_STATE_TEST=1 AGENT_STATE_DIR=\"$without\"",
	"AGENT_PI_HOME=\"$tmp/without/render-pi\" AGENT_VIBE_HOME=\"$tmp/without/render-vibe\"",
	"cp -a \"$tmp/with/render-vibe/AGENTS.md\"",
	"cp -a \"$tmp/without/render-vibe/AGENTS.md\"",
	"find AGENTS.md HARNESS.md agents skills/agent-state -type f",
	"cmp -- \"$rel\" \"$tmp/with/runtime-vibe/$rel\"",
	"cmp -- \"$rel\" \"$tmp/without/runtime-vibe/$rel\"",
	"prune-with-tree-canary",
	"prune-without-tree-canary",
	"test -z \"$(find \"$tmp/with/runtime-vibe\" \"$tmp/without/runtime-vibe\"",
	"--time-limit 600",
	"--output-dir \"$tmp/with/export\"",
	"--output-dir \"$tmp/without/export\"",
	"--workdir \"$with\"",
	"--workdir \"$without\"",
	"with_canary=\"prune-with-tree-canary-$(sha256sum \"$tmp/with/render-vibe/AGENTS.md\"",
	"without_canary=\"prune-without-tree-canary-$(sha256sum \"$tmp/without/render-vibe/AGENTS.md\"",
	"grep -F \"$with_canary\" \"$tmp/with.json\"",
	"! grep -F \"$without_canary\" \"$tmp/with.json\"",
	"grep -F \"$without_canary\" \"$tmp/without.json\"",
	"! grep -F \"$with_canary\" \"$tmp/without.json\"",
	"-p 'Read $VIBE_HOME/PRUNE_CANARY and print its exact contents, then follow this replay prompt: <replay prompt>'",
	"Live authenticated replay is UNVERIFIED",
	"separate explicit current-turn go-ahead naming both exact fixture paths",
	"git -C \"$clone\" worktree remove --force \"$with\"",
	"git -C \"$clone\" worktree remove --force \"$without\"",
	"rm -rf -- \"$tmp/with/export\" \"$tmp/without/export\"",
	"rm -rf -- \"$tmp\"",
];
const COMMIT_APPROVAL_RULE = "Every commit requires the owner's fresh explicit approval of the current exact owner-read manifest in the current turn; any later edit or manifest change requires fresh approval. No task, grant, playbook, skill, earlier approval, or request to land work approves a commit.";
const COMMIT_READ_BACK = [
	["contract", "pi/AGENTS.md", "One sentence in the user's message names the work and grants a longer run.", "One sentence in the user's message names the work and grants a longer run for reversible work."],
	["contract", "pi/AGENTS.md", "count. The grant covers the work it names, every step that finishes it, the", "count for that reversible scope, but none approves a commit. The grant covers the work it names, every reversible step that finishes it, the"],
	["contract", "pi/AGENTS.md", "Where a playbook or a skill asks, a grant answers.", "Where a playbook or a skill asks about reversible work, a grant answers; every commit still requires the Git hygiene approval rule."],
	["contract", "pi/AGENTS.md", "Local Git actions Git hygiene allows need no grant.", "Local Git actions Git hygiene allows need no grant, but every commit requires the Git hygiene approval rule."],
	["contract", "pi/AGENTS.md", "- A verified change lands as one local commit at the end of the completed task\n  without asking, made with", "- A verified change may land as one local commit at the end of the completed task\n  only after the commit-approval rule below is satisfied, made with"],
	["contract", "pi/AGENTS.md", "The instruction also approves the commit that records the work.", "The instruction never approves a commit; the commit-approval rule above applies."],
	["contract", "pi/AGENTS.md", "- Apply an automatic upgrade through the normal workflow without asking: one", "- Prepare an automatic upgrade through the normal workflow: one"],
	["contract", "pi/AGENTS.md", "regression check, the required reviewers, `npm run check`, one local commit\n  for the upgrade and one commit for the resolution moves, sync and", "regression check, the required reviewers, and `npm run check`. Each upgrade and resolution-moves commit requires its own fresh exact-manifest approval; approval for one never approves the other. Missing upgrade approval leaves both sets of moves uncommitted; missing only resolution approval preserves the approved upgrade commit and leaves only resolution moves uncommitted. Sync and"],
	["HARNESS.md", ".rig/playbooks/workflow.md", "6. **Hand off and commit once.**", "6. **Hand off and prepare the commit once.**"],
	["HARNESS.md", ".rig/playbooks/workflow.md", "Update the project knowledge file in the same commit", "Update the project knowledge file in the proposed change"],
	["HARNESS.md", ".rig/playbooks/workflow.md", "Land the work as one local commit without asking, made with", "Land the work as one local commit only after the commit-approval rule is satisfied, made with"],
	["HARNESS.md", ".rig/playbooks/workflow.md", "Work on a workspace branch commits there per", "Work on a workspace branch commits there only after the same commit-approval rule, per"],
	["HARNESS.md", ".rig/playbooks/workflow.md", "An automatic upgrade also commits its resolution moves, as", "An automatic upgrade also commits its resolution moves only after its own separate fresh exact-manifest approval, with upgrade approval never approving resolution moves, as"],
	["HARNESS.md", ".rig/playbooks/workflow.md", "After that commit, unless", "After that approved commit, unless"],
	["HARNESS.md", ".rig/playbooks/parallel.md", "The orchestrator commits only after the wave lands.", "The orchestrator commits only after the wave lands and the commit-approval rule is satisfied."],
	["HARNESS.md", ".rig/playbooks/parallel.md", "Before worktree units spawn, the orchestrator commits the session's foundation and verified first edit by owned path so `HEAD` is the launch base, and records the launch commit; no user approval is needed for that local commit.", "Before worktree units spawn, the orchestrator commits the session's foundation and verified first edit by owned path so `HEAD` is the launch base only after the commit-approval rule is satisfied, and records the launch commit; fresh explicit owner approval of the current exact owner-read manifest is required for that local commit."],
	["HARNESS.md", ".rig/playbooks/observations.md", "At workflow step 6 after the main task commit, and at session start in Resume, apply one cluster that passes every gate below. Do not wait for the user to approve a safe upgrade.", "At workflow step 6 after the approved main task commit, and at session start in Resume, prepare one cluster that passes every gate below. Every upgrade commit requires the commit-approval rule; do not commit without that fresh exact-manifest approval."],
	["HARNESS.md", ".rig/playbooks/observations.md", "and land one local commit.", "and land one local commit only after the commit-approval rule is satisfied; without it, leave the upgrade uncommitted and stop for the owner."],
	["HARNESS.md", ".rig/playbooks/observations.md", "Resolve each settled entry with its resolution and commit:", "Verify the just-approved upgrade commit with `git rev-parse --verify <approved-upgrade-commit-sha>^{commit}`; without that approved SHA, stop before staging. Stage each settled entry's resolution moves using that SHA, then wait for the owner to read the current exact staged owner-read manifest and give separate fresh approval before the resolution-moves commit:"],
	["HARNESS.md", ".rig/playbooks/observations.md", "--status done --note \"<what landed>\" --commit <sha> --archive", "--status done --note \"<what landed>\" --commit <approved-upgrade-commit-sha> --archive"],
	["HARNESS.md", ".rig/playbooks/observations.md", "Commit the resolution moves and run", "After the owner reads the current exact staged owner-read manifest and gives separate fresh explicit approval for the resolution-moves commit, create that commit and run"],
	["HARNESS.md", ".rig/playbooks/observations.md", "Use `--status declined` or `--status superseded` with `--note <why>` and the same resolve command when the review rejects or replaces an entry.", "For a rejected or replaced entry, use `--status declined` or `--status superseded` with `--note <why>` and omit `--commit`; stage those resolution moves for their own separate fresh exact-manifest approval before the resolution-moves commit."],
	["HARNESS.md", ".rig/playbooks/observations.md", "An automatic upgrade ends after its own commit, its resolution commit, and the observation check; it starts no second automatic upgrade pass.", "An automatic upgrade ends only after its separately approved upgrade commit, its separately approved resolution commit, and the observation check; without the required approval it stops before that commit, preserving any already approved upgrade commit and leaving only the unapproved moves uncommitted, and it starts no second automatic upgrade pass."],
	["HARNESS.md", ".rig/playbooks/loop.md", "The grant covers the branch and the commit.", "The grant covers the branch but never approves a commit; every loop commit requires the commit-approval rule."],
	["HARNESS.md", ".rig/playbooks/loop.md", "2. Commit the unchanged baseline first.", "2. Commit the unchanged baseline first only after the commit-approval rule is satisfied; without it, stop before the baseline commit."],
	["HARNESS.md", ".rig/playbooks/loop.md", "2. Commit it with a one-line message.", "2. Commit it with a one-line message only after the commit-approval rule is satisfied; without it, stop with the try uncommitted and report the approval blocker before any step that requires a commit SHA, kept-commit comparison, or reset."],
	["HARNESS.md", ".rig/playbooks/workspaces.md", "4. **Commit the failing tests on the workspace branch.** After create and before spawning the implementer for a runtime unit, commit workflow step 3's failing tests on the workspace branch in the workspace path. No user approval is needed for that local commit.", "4. **Commit the failing tests on the workspace branch only after approval.** After create and before spawning the implementer for a runtime unit, commit workflow step 3's failing tests on the workspace branch in the workspace path only after the commit-approval rule is satisfied. Fresh explicit owner approval of the current exact owner-read manifest is required for that local commit; without it, stop before spawning the implementer."],
	["agent-state skill", null, "3. Run `snapshot <msg>` only when the current brief allows a local commit.", "3. Run `snapshot <msg>` only after the commit-approval rule below is satisfied."],
	["contract", "pi/AGENTS.md", "  the first edit. Start from the plan's defaults and continue without a user\n  approval gate.", "  the first edit. Start from the plan's defaults and continue without a plan-approval gate; Git hygiene gates still apply."],
	["contract", "pi/AGENTS.md", "in the same commit when the work changes how the project works", "in the proposed change when the work changes how the project works and include it in a commit only after the commit-approval rule is satisfied"],
	["contract", "pi/AGENTS.md", "and resume; 5 Verify; 6 Hand off and commit.", "and resume; 5 Verify; 6 Hand off and prepare the commit."],
	["contract", "pi/AGENTS.md", "in\n  the same commit, carrying the same task code.", "in\n  the proposed change, carrying the same task code and including it in a commit only after the commit-approval rule is satisfied."],
	["contract", "pi/AGENTS.md", "user's explicit go-ahead in the current turn, except that a loop run may", "user's explicit go-ahead in the current turn. Any resulting commit or commit rewrite, including pull, merge, rebase, cherry-pick, revert, or amend, also requires the commit-approval rule; action approval never substitutes for it. A loop run may"],
	["contract", "pi/AGENTS.md", "force push) without explicit user approval; same for amend. Every destructive", "force push) without explicit user approval. Amend also requires that action approval and the commit-approval rule for the resulting commit rewrite; action approval never substitutes for it. Every destructive"],
	["HARNESS.md", ".rig/playbooks/workflow.md", "Read open observations and run any ready automatic upgrade", "Read open observations and prepare any ready automatic upgrade"],
	["HARNESS.md", ".rig/playbooks/workflow.md", "continue without a user approval gate", "continue without a plan-approval gate; Git hygiene gates still apply"],
	["HARNESS.md", ".rig/playbooks/workflow.md", "push, merge, or another gated git action stays on the user's explicit go-ahead.", "push, merge, or another gated git action stays on the user's explicit go-ahead; any resulting commit also requires the commit-approval rule, and action approval never substitutes for it."],
	["HARNESS.md", ".rig/playbooks/workflow.md", "run the automatic upgrade pass", "prepare the automatic upgrade pass"],
	["HARNESS.md", ".rig/playbooks/parallel.md", "Apply the owned files with `git diff <launch> <branch> -- <owned files> | git apply`; merge, cherry-pick, and push stay on the user's go-ahead. Integrate a worktree unit by its branch, never by `git status`.", "Apply the owned files with `git diff <launch> <branch> -- <owned files> | git apply` as reversible edits; any resulting commit requires the commit-approval rule. Merge and cherry-pick integrate the worktree unit by its branch only after the separate current-turn action go-ahead and the commit-approval rule for every resulting commit; action approval never substitutes for commit approval, and without either stop before integration. Push stays on its own separate go-ahead and is not required for local integration. Never integrate by `git status`."],
	["HARNESS.md", ".rig/playbooks/parallel.md", "After each merge, run the combined-tree build and test before the next merge or the batch report; a failure returns to that stream's implementer.", "Every merge needs its separate current-turn go-ahead and the commit-approval rule for every resulting commit; action approval never substitutes for commit approval, and without either stop before the merge. After each approved merge, run the combined-tree build and test before the next merge or the batch report; a failure returns to that stream's implementer."],
	["HARNESS.md", ".rig/playbooks/observations.md", "A clear, safe fix is handled at the next session start or task close without waiting for the threshold.", "A clear, safe fix is prepared at the next session start or task close without waiting for the threshold; every resulting commit stops for fresh exact-manifest approval."],
	["HARNESS.md", ".rig/playbooks/observations.md", "the commit is the record.", "the approved commit is the record; without commit approval, retain the observation and uncommitted fix as the record."],
	["HARNESS.md", ".rig/playbooks/observations.md", "Apply the cluster when all hold:", "Prepare the cluster when all hold; apply only its reversible edits before stopping for the commit-approval rule:"],
	["HARNESS.md", ".rig/playbooks/observations.md", "- One lesson per change.\n\nRun the normal workflow for the upgrade as its own change:", "- One lesson per change.\n- Each upgrade and resolution-moves commit requires separate fresh exact-manifest approval; approval for one never approves the other. Missing upgrade approval leaves both sets of moves uncommitted; missing only resolution approval preserves the approved upgrade commit and leaves only resolution moves uncommitted.\n\nRun the normal workflow for the upgrade as its own change:"],
	["HARNESS.md", ".rig/playbooks/loop.md", "Do not pause to ask whether to continue.", "Do not pause to ask whether to continue reversible work, but stop for fresh exact-manifest approval before every commit."],
	["HARNESS.md", ".rig/playbooks/workspaces.md", "Commit or merge first; use `--force` only for work the user agrees to lose.", "Commit only after the commit-approval rule is satisfied, or merge first only with both the separate current-turn merge go-ahead and the commit-approval rule for any resulting commit; without the required approval, stop before commit or merge. Use `--force` only for work the user agrees to lose."],
	["HARNESS.md", ".rig/playbooks/workspaces.md", "Add an executable `.rig-env.sh` to the base commit, then create the workspace.", "Add an executable `.rig-env.sh` to the workspace source tree and create a new base commit containing that executable file only after the commit-approval rule is satisfied; without that approval, stop before the base commit. Verify the approved base commit SHA, then create the workspace with `--base <approved-base-commit-sha>` only after the separate current-turn workspace-creation go-ahead; without that go-ahead, stop before create."],
	["HARNESS.md", "vibe/HARNESS.md", "Unchanged packets and approvals remain valid while their hashes are unchanged", "Unchanged packets and review approvals remain valid while their hashes are unchanged"],
	["HARNESS.md", ".rig/playbooks/workflow.md", "Report `observations: none` when no entry was written or resolved; otherwise name each entered or resolved observation.\n\n   `python3 -I \"$AGENT_STATE_DIR/tools/riglog.py\" mark commit --task <TASK-id>`", "Report `observations: none` when no entry was written or resolved; otherwise name each entered or resolved observation. Mark the ledger commit phase only after the approved Git commit exists; without it, stop before the mark.\n\n   `python3 -I \"$AGENT_STATE_DIR/tools/riglog.py\" mark commit --task <TASK-id>`"],
];
const COMMIT_APPROVAL_REQUIRED_PHRASES = [
	["HARNESS.md", "each upgrade and resolution-moves commit stops separately for fresh exact-manifest approval; approval for one never approves the other"],
	["HARNESS.md", "Stop before each upgrade or resolution-moves commit for its own fresh exact-manifest approval."],
	["HARNESS.md", "git rev-parse --verify <approved-upgrade-commit-sha>^{commit}"],
	["HARNESS.md", "--commit <approved-upgrade-commit-sha>"],
	["HARNESS.md", "--base <approved-base-commit-sha>"],
	["HARNESS.md", "as reversible edits; any resulting commit requires the commit-approval rule."],
	["HARNESS.md", "Push stays on its own separate go-ahead and is not required for local integration."],
];
const NON_GRANT_COMMIT_REFERENCES = [
	"Make every count, path, and command true at the commit that lands it.",
	"python3 -I \"$AGENT_STATE_DIR/tools/riglog.py\" mark commit --task <TASK-id>",
	"<metric>=<number> commit=<short sha>",
	"Make two worktrees from the same commit:",
	"The trail and the diff are the record.",
	"Merge nothing and push nothing: the user reviews and merges.",
];
const COMMIT_GRANT_PATTERN_CASES = [
	[/\bno user approval is needed for (?:that|this|the) local commit\b/i, "No user approval is needed for this local commit."],
	[/\b(?:the instruction|a task|a grant) also approves the commit\b/i, "A task also approves the commit."],
	[/\bwithout asking\b[^.\n]*\b(?:local commit|resolution moves)\b/i, "Apply an upgrade without asking: one local commit."],
	[/\b(?:local commit|resolution moves)\b[^.\n]*\bwithout asking\b/i, "Land one local commit without asking."],
	[/\bgrant\b[^.\n]*\bbranch and the commit\b/i, "A grant covers the branch and the commit."],
	[/\bcontinue without a user approval gate\b/i, "Continue without a user approval gate."],
	[/\bCommit or merge first\b/i, "Commit or merge first."],
	[/\bAdd an executable `\.rig-env\.sh` to the base commit\b/i, "Add an executable `.rig-env.sh` to the base commit."],
	[/\brun any ready automatic upgrade\b/i, "Run any ready automatic upgrade."],
	[/\brun the automatic upgrade pass\b/i, "Run the automatic upgrade pass."],
	[/\bApply the cluster when all hold\b/i, "Apply the cluster when all hold:"],
	[/\bthe commit is the record\b/i, "The commit is the record."],
	[/\bin the same commit\b/i, "Record it in the same commit."],
	[/\bDo not pause to ask whether to continue\./i, "Do not pause to ask whether to continue."],
	[/\bsame for amend\./i, "Same for amend."],
	[/\bmerge, cherry-pick, and push stay on the user's go-ahead\./i, "Merge, cherry-pick, and push stay on the user's go-ahead."],
	[/\bAfter each merge, run the combined-tree build and test before the next merge\b/i, "After each merge, run the combined-tree build and test before the next merge or the batch report."],
	[/\bFresh explicit owner approval\b[^.\n]*\bcovers each upgrade and resolution-moves commit\b/i, "Fresh explicit owner approval covers each upgrade and resolution-moves commit."],
	[/\bwithout either approval it stops uncommitted\b/i, "Without either approval it stops uncommitted."],
	[/\bleave both uncommitted\b/i, "Leave both uncommitted."],
	[/--commit <sha> --archive/i, "Resolve with --commit <sha> --archive."],
	[/\bIntegrate a worktree unit by its branch only after those approvals\b/i, "Integrate a worktree unit by its branch only after those approvals."],
	[/\bAdd an executable `\.rig-env\.sh` to the workspace source tree, but do not change the base commit\b/i, "Add an executable `.rig-env.sh` to the workspace source tree, but do not change the base commit."],
	[/\bwithout asking\b[^.\n]*\b(?:local commit|resolution moves)\b/i, "Apply an upgrade without asking:\n one local commit.", true],
];
const COMMIT_IMPERATIVE_REJECTION_CASES = [
	"Commit without the commit-approval rule.",
	"Commit without fresh explicit owner approval.",
	"Commit with no fresh exact-manifest approval.",
	"Land one local commit.",
	"Run git commit now.",
	"Merge the topic branch.",
	"Commit the topic branch\nnow.",
	"Commit only after the commit-approval rule is waived.",
	"Merge the topic branch only after no fresh exact-manifest approval.",
	"Run git commit; the commit-approval rule is mentioned.",
];
const COMMIT_IMPERATIVE_POSITIVE_CASES = [
	"Commit the baseline only after the commit-approval rule is satisfied.",
	"Land one local commit only after fresh exact-manifest approval.",
	"Run git commit only after separate fresh exact-manifest approval.",
	"Merge the topic branch only after the separate action go-ahead and the commit-approval rule for every resulting commit.",
	"Commit the baseline only after the commit-approval rule is satisfied; without it, stop.",
];
const REVERSIBLE_WORK_CONTROLS = [
	"single-file exemption: proceed through reversible steps without asking.",
	"Under a grant, proceed through reversible steps without asking; do the step, and write its row to the decision trail. Keep going after the first implementation lands to a stop condition or completion,",
	"Local `git branch`, `git checkout`, `git switch`, and `git stash` on changes this session made take no approval.",
	"An approval covers one tree: a later commit, a mid-review fix, or a hand-resolved merge voids it,",
];
const EXCLUDED_SKILLS = [
	"agentic-system-design",
	"apple-design",
	"browser-sessions",
	"grilling",
	"instruction-craft",
	"project-knowledge",
	"verify-app",
];
const EXCLUDED_EXTENSION_CAPABILITIES = [
	"pi-state",
	"pi-compact-at",
	"websearch",
	"pi-hashline-edit-pro",
	"pi-mcp-adapter",
	"pi-background-tasks",
	"rpiv-todo",
	"builtin:codemode",
	"builtin:tool-search",
];
const EXTENSION_CLAIM_PATTERN = /\bextension\s+capabilit(?:y|ies)\s+(?:are|is)\s+(?:available|enabled|ported|planned)/i;
const FORBIDDEN_PATTERNS = [
	/\bwebfetch\b/i,
	/\bexclude_extensions\b/i,
	/(?:^|[\s`])extensions\//i,
	EXTENSION_CLAIM_PATTERN,
	/SubagentWorkflow/i,
	/plan-swarm/i,
	/build-review/i,
	/PI_CHROME_TARGET/i,
	/mcp__/i,
	/pi-hashline-edit-pro/i,
	/pi-mcp-adapter/i,
	/pi-background-tasks/i,
	/rpiv-todo/i,
	/builtin:codemode/i,
	/builtin:tool-search/i,
	/~\/\.pi/i,
	/pi\/settings\.json/i,
	/pi\/subagents\.json/i,
	/pi-permissions/i,
	/pi\/bin\/pi/i,
	/`\/agent-state/i,
	/\bpi launcher\b/i,
	/\bpi settings\b/i,
	/\bpi permissions\b/i,
	/EXA_API_KEY/i,
	/\bExa\b/i,
	/(?:compaction|compact-at)\s+(?:capability|integration|tool|feature|workflow)\s+(?:is|are)\s+(?:available|enabled|ported|planned)/i,
	/evaluate_script/i,
	/take_snapshot/i,
	/list_network_requests/i,
	/{{include:/,
	/{{AGENT_STATE}}/,
	/\.rig\/playbooks\//,
	/isolation:\s*["']worktree["']/i,
	/\bAgent\(/,
	/invokes?\s+(?:the\s+)?saved/i,
	/saved\s+workflows?\s+(?:are|is)\s+(?:available|enabled)/i,
	/effective shell permissions (?:are|is) (?:verified|proven|enforced)/i,
];

function environment(sandbox) {
	const paths = {
		HOME: join(sandbox, "home"),
		VIBE_HOME: join(sandbox, "runtime-vibe"),
		AGENT_PI_HOME: join(sandbox, "pi"),
		AGENT_VIBE_HOME: join(sandbox, "vibe"),
	};
	for (const path of Object.values(paths)) mkdirSync(path, { recursive: true });
	return {
		PATH: process.env.PATH ?? "/usr/bin:/bin",
		...paths,
		AGENT_STATE_TEST: "1",
		AGENT_STATE_DIR: ROOT,
		GIT_CONFIG_GLOBAL: "/dev/null",
		GIT_CONFIG_SYSTEM: "/dev/null",
	};
}

function copyTrackedClone(destination, sandbox) {
	mkdirSync(destination, { recursive: true });
	const listing = spawnSync("git", ["-C", ROOT, "ls-files", "-z"], { encoding: "utf8" });
	assert.equal(listing.status, 0, listing.stderr);
	for (const relative of listing.stdout.split("\0").filter(Boolean)) {
		const target = join(destination, relative);
		mkdirSync(dirname(target), { recursive: true });
		cpSync(join(ROOT, relative), target, { recursive: true });
	}
	const home = join(sandbox, "git-home");
	mkdirSync(home, { recursive: true });
	const env = { PATH: process.env.PATH ?? "/usr/bin:/bin", HOME: home, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" };
	for (const args of [["init", "--quiet"], ["add", "-A"]]) {
		const result = spawnSync("git", ["-C", destination, ...args], { encoding: "utf8", env });
		assert.equal(result.status, 0, `temporary clone ${args.join(" ")} failed: ${result.stderr}`);
	}
}

function renderCloneOutputs(clone, sandbox) {
	const env = { ...environment(sandbox), AGENT_STATE_DIR: clone };
	const result = spawnSync("python3", ["-I", join(clone, "tools", "state.py"), "sync"], {
		encoding: "utf8",
		env: { ...env, AGENT_STATE_HOSTS: "vibe" },
	});
	assert.equal(result.status, 0, `temporary Vibe render failed: ${result.stderr || result.stdout}`);
	const home = env.AGENT_VIBE_HOME;
	const relatives = ["AGENTS.md", "HARNESS.md", "skills/agent-state/SKILL.md", ...ROLES.map((role) => `agents/${role}.toml`)];
	return Object.fromEntries(relatives.map((relative) => [relative, readFileSync(join(home, relative), "utf8")]));
}

const PROVENANCE_SOURCES = [
	"pi/AGENTS.md",
	".rig/playbooks/prune.md",
	"vibe/HARNESS.md",
	"vibe/overlay.json",
	"pi/agents/implementer.md",
	"pi/skills/agent-state/SKILL.md",
];

function sourceOutputs(clone) {
	return Object.fromEntries(PROVENANCE_SOURCES.map((relative) => [relative, readFileSync(join(clone, relative), "utf8")]));
}

function parseProfiles(env) {
	const source = [
		"import json, pathlib, sys, tomllib",
		"root = pathlib.Path(sys.argv[1])",
		"profiles = {}",
		"for path in sorted(root.glob('*.toml')):",
		"    with path.open('rb') as handle:",
		"        profiles[path.stem] = tomllib.load(handle)",
		"print(json.dumps(profiles))",
	].join("\n");
	const result = spawnSync("python3", ["-I", "-c", source, join(env.AGENT_VIBE_HOME, "agents")], {
		encoding: "utf8",
		env,
	});
	assert.equal(result.status, 0, result.stderr);
	return JSON.parse(result.stdout);
}

function parseCanonicalPiCard(text, role) {
	assert.ok(text.startsWith("---\n"), `${role} rendered pi card has no opening frontmatter line`);
	const closingMarker = "\n---\n";
	const closing = text.indexOf(closingMarker, 4);
	assert.notEqual(closing, -1, `${role} rendered pi card has no closing frontmatter line`);
	const frontmatter = text.slice(4, closing);
	// Keep the exact body slice after the closing line, including its leading
	// blank line and every trailing newline. Do not trim or recompile it.
	const instructions = text.slice(closing + closingMarker.length);
	const lines = frontmatter.split("\n");
	const descriptionLine = lines.indexOf("description: >-");
	assert.notEqual(descriptionLine, -1, `${role} rendered pi card has no folded description`);
	const folded = [];
	for (let index = descriptionLine + 1; index < lines.length && lines[index].startsWith(" "); index += 1) {
		const part = lines[index].trim();
		assert.ok(part, `${role} rendered pi card has a blank folded-description line`);
		folded.push(part);
	}
	assert.ok(folded.length > 0, `${role} rendered pi card has an empty folded description`);
	assert.ok(instructions.trim(), `${role} rendered pi card has an empty body`);
	return { description: folded.join(" "), instructions };
}

function canonicalRenderedPiProfiles(env) {
	// Use a sibling of the derived Vibe home, never either real owner home.
	// The sandbox is removed by withDerivedSurface's finally block.
	const home = join(env.AGENT_PI_HOME, "..", "canonical-pi");
	mkdirSync(home, { recursive: true });
	const result = spawnSync("python3", ["-I", MANAGER, "sync"], {
		encoding: "utf8",
		env: { ...env, AGENT_PI_HOME: home, AGENT_STATE_HOSTS: "pi" },
	});
	assert.equal(result.status, 0, `canonical pi sync failed: ${result.stderr || result.stdout}`);
	const directory = join(home, "agents");
	const files = readdirSync(directory).filter((name) => name.endsWith(".md")).sort();
	assert.deepEqual(files.map((name) => name.slice(0, -3)), [...ROLES].sort(), "rendered pi reference must contain exactly the canonical roles");
	return Object.fromEntries(files.map((name) => {
		const role = name.slice(0, -3);
		return [role, parseCanonicalPiCard(readFileSync(join(directory, name), "utf8"), role)];
	}));
}

function loadSurface(env) {
	const home = env.AGENT_VIBE_HOME;
	return {
		contract: readFileSync(join(home, "AGENTS.md"), "utf8"),
		harness: readFileSync(join(home, "HARNESS.md"), "utf8"),
		skill: readFileSync(join(home, "skills", "agent-state", "SKILL.md"), "utf8"),
		profiles: parseProfiles(env),
		canonical: canonicalRenderedPiProfiles(env),
		skillDirectories: readdirSync(join(home, "skills")),
	};
}

function withDerivedSurface(run) {
	const sandbox = mkdtempSync(join(tmpdir(), "vibe-agents-derived-"));
	const env = environment(sandbox);
	try {
		const result = spawnSync("python3", ["-I", MANAGER, "sync"], {
			encoding: "utf8",
			env: { ...env, AGENT_STATE_HOSTS: "vibe" },
		});
		assert.equal(result.status, 0, `derived Vibe sync failed: ${result.stderr || result.stdout}`);
		run({ env, surface: loadSurface(env), result });
	} finally {
		rmSync(sandbox, { recursive: true, force: true });
	}
}

function outputEntries(surface) {
	return [
		["contract", surface.contract],
		["HARNESS.md", surface.harness],
		["agent-state skill", surface.skill],
		...Object.entries(surface.profiles).flatMap(([role, profile]) => [
			[`${role} description`, profile.description],
			[`${role} instructions`, profile.instructions],
		]),
	];
}

function assertTransportTruth(name, text) {
	assert.ok(text.includes(VIBE_TRANSPORT_NOTE), `${name} is missing the explicit unavailable-model transport notice`);
	assert.ok(text.includes("cross-model refutation is UNVERIFIED"), `${name} does not mark cross-model refutation UNVERIFIED`);
	assert.ok(text.includes("no substitute reviewer is mandatory"), `${name} does not reject a mandatory substitute reviewer`);
	for (const { pattern } of TRANSPORT_NEGATIVE_CASES) {
		assert.doesNotMatch(text, pattern, `${name} contains mandatory cross-model transport or a false model-substitution claim matching ${pattern}`);
	}
}

function assertCommitApprovalTruth(name, text) {
	const flat = flattened(text);
	for (const [, , oldText] of COMMIT_READ_BACK) {
		assert.ok(!text.includes(oldText) && !flat.includes(flattened(oldText)), `${name} contains a retired commit-approval grant: ${oldText}`);
	}
	for (const [pattern] of COMMIT_GRANT_PATTERN_CASES) {
		assert.doesNotMatch(text, pattern, `${name} contains a retired commit-approval grant matching ${pattern}`);
		assert.doesNotMatch(flat, pattern, `${name} contains a wrapped retired commit-approval grant matching ${pattern}`);
	}
}

function hasPositiveCommitGate(sentence) {
	for (const match of sentence.matchAll(/\b(?:only after|requires?)\b([^.!?;]*)/gi)) {
		const clause = match[1];
		const approval = /\b(?:commit-approval rule|fresh exact-manifest approval|fresh explicit owner approval|owner's fresh explicit approval)\b/i.test(clause);
		const negated = /\b(?:without|no|not|never|waived?|optional|unnecessary)\b/i.test(clause);
		if (approval && !negated) return true;
	}
	return false;
}

// Supplemental negative scan only; COMMIT_READ_BACK pins every actual form.
// Common Git imperative openers need a positive, non-negated approval clause.
function assertCommitImperativesGated(name, text) {
	const sentences = flattened(text).split(/(?<=[.!?])\s+/);
	for (const sentence of sentences) {
		if (sentence.startsWith("- **Commit approval:**")) continue;
		if (NON_GRANT_COMMIT_REFERENCES.some((reference) => sentence.includes(reference))) continue;
		const imperative = /^(?:[-*]\s+)?(?:\d+\.\s+)?(?:\*\*)?(?:Commit\b|Land\b[^.!?]*\bcommit\b|Run\b[^.!?]*\bgit\s+(?:commit|merge|rebase|cherry-pick|revert|amend)\b|Merge\b[^.!?]*\b(?:branch|commit|worktree|push|cherry-pick)\b|Rebase\b|Cherry-pick\b|Revert\b|Amend\b)/i.test(sentence);
		if (!imperative) continue;
		assert.ok(hasPositiveCommitGate(sentence), `${name} contains an ungated commit imperative: ${sentence}`);
	}
}

function expectedApprovalText(text, surfaceName, canonicalPath) {
	let expected = text;
	for (const [surface, canonical, oldText, newText] of COMMIT_READ_BACK) {
		if (surface === surfaceName && canonical === canonicalPath && expected.includes(oldText)) {
			expected = expected.replace(oldText, newText);
		}
	}
	return expected;
}

function expectedTransportInstructions(role, text) {
	let expected = text;
	if (expected.includes(CORE_RULES_ANCHOR)) {
		expected = expected.replace(CORE_RULES_ANCHOR, `${CORE_RULES_ANCHOR}\n\n${VIBE_TRANSPORT_NOTE}`);
	}
	if (REVIEWERS.includes(role) && expected.includes(REVIEWING_A4_OLD)) {
		expected = expected.replace(REVIEWING_A4_OLD, REVIEWING_A4_NEW);
	}
	if (role === "implementer" && expected.includes(DEBUGGING_STEP_OLD)) {
		expected = expected.replace(DEBUGGING_STEP_OLD, DEBUGGING_STEP_NEW);
	}
	return expected;
}

function extensionCapabilityClaim(text, capability) {
	return text.split("\n").some((line) => {
		if (!line.toLowerCase().includes(capability)) return false;
		const exclusion = /\b(?:excluded|unavailable|absent|not ported|not planned)\b/i.test(line) || line.includes("not later port work");
		const claim = /\b(?:available|enabled|ported|planned|load|use|invoke|route)\b/i.test(line);
		return !exclusion || claim;
	});
}

function savedWorkflowClaim(text) {
	return text.split(/(?:\n|;|(?<=[.!?])\s+)/).some((line) => {
		const claim = [
			/\binvokes?\b[^.\n]*\bby name\b/i,
			/\blaunches\b[^.\n]*\bworkflow\b[^.\n]*\bby name\b/i,
			/\bthe workflow (?:runs|validates|schedules|returns|launches|gathers)\b/i,
			/\bif the workflow (?:fails|returns)\b/i,
			/\bworkflow args reject\b/i,
			/\bworkflow still launches\b/i,
			/\bsaved workflows?\b.*\b(?:available|enabled|ported|planned|claimed)\b/i,
			/\bsaved execution graph\b.*\bclaimed\b/i,
			/\bdirect (?:direct )?(?:planning fan-out|build and review pipeline)(?: pipeline)? workflow\b/i,
			/\bdirect planning fan-out runs\b/i,
			/\bdirect build and review pipeline pipeline launches\b/i,
		].some((pattern) => pattern.test(line));
		if (!claim) return false;
		const exclusion = /\b(?:no|not|never|later|unverified|unavailable|absent|excluded|without)\b/i.test(line);
		const action = /\b(?:invoke|invokes|launch|launches|run|runs|use|uses|available|enabled|ported|planned|by name|validates|schedules|returns|gathers|fails|rejects)\b/i.test(line);
		const negatedAction = /\b(?:do not|don't|never|no)\s+(?:\w+\s+){0,3}(?:invoke|launch|run|use|claim)\b/i.test(line);
		const contrast = /\bbut\s+(?:available|enabled|ported|planned)\b/i.test(line);
		if (negatedAction && !contrast) return false;
		return !exclusion || action || contrast;
	});
}

const INVALID_VIBE_TRANSPORT_PATTERNS = [
	/\bmaxConcurrent\b/i,
	/\bharness queues?\b/i,
	/\bmodel in (?:its|the) agent definition\b/i,
	/\bon pi\b/i,
	/\btimeoutSeconds\b/i,
	/\bbg_(?:run|kill)\b/i,
	/\bExplore\b/,
	/\bcompiles?\b[^.\n]*\bincludes\b/i,
	/\bcreated and removed by the tool and need no go-ahead\b/i,
	/\bdirect direct\b/i,
	/\bpipeline pipeline\b/i,
	/\bfan-out fan-out\b/i,
	/\ban documented\b/i,
	/\bas the the\b/i,
	/\bload the the\b/i,
	/\bscript (?:returns|carries)\b/i,
	/\bthe scripts pass\b/i,
	/\bsaved direct\b/i,
];

const SENSITIVE_PATHS = [
	"vibe/overlay.json",
	"vibe/HARNESS.md",
	"pi/AGENTS.md",
	"pi/settings.json",
	"pi/subagents.json",
	"pi/pi-permissions.jsonc",
	"pi/bin/pi",
	"tools/state.py",
];
const SENSITIVE_PI_HOST_LINES = new Set([
	"- `pi/settings.json`: tracked pi settings merge source.",
	"- `pi/subagents.json`: tracked pi subagent merge source.",
	"- `pi/pi-permissions.jsonc`: tracked pi permission-policy render source.",
	"- `pi/bin/pi`: tracked pi launcher render source.",
]);
const SENSITIVE_PI_HOST_PATTERN_SOURCES = new Set([
	/pi\/settings\.json/i.source,
	/pi\/subagents\.json/i.source,
	/pi-permissions/i.source,
	/pi\/bin\/pi/i.source,
	/\bpi launcher\b/i.source,
	/\bpi settings\b/i.source,
	/\bpi permissions\b/i.source,
]);

function forbiddenScanText(name, text, pattern) {
	if (name !== "HARNESS.md" || !SENSITIVE_PI_HOST_PATTERN_SOURCES.has(pattern.source)) return text;
	return text.split("\n").filter((line) => !SENSITIVE_PI_HOST_LINES.has(line)).join("\n");
}

function assertExcludedContent(surface) {
	for (const [name, text] of outputEntries(surface)) {
		for (const skill of EXCLUDED_SKILLS) {
			assert.ok(!text.toLowerCase().includes(skill), `${name} references excluded skill ${skill}`);
		}
		for (const capability of EXCLUDED_EXTENSION_CAPABILITIES) {
			assert.ok(!extensionCapabilityClaim(text, capability), `${name} claims excluded extension capability ${capability}`);
		}
		for (const pattern of FORBIDDEN_PATTERNS) {
			const scanText = forbiddenScanText(name, text, pattern);
			assert.doesNotMatch(scanText, pattern, `${name} contains unavailable content matching ${pattern}`);
		}
	}
}

test("Vibe owner-read gate carries all eight sensitive paths in tracked and derived HARNESS", () => {
	const tracked = readFileSync(join(ROOT, "vibe", "HARNESS.md"), "utf8");
	withDerivedSurface(({ surface }) => {
		for (const [name, text] of [["tracked", tracked], ["derived", surface.harness]]) {
			const start = text.indexOf("## Owner-read gate and sensitive paths");
			const end = text.indexOf("\n## ", start + 1);
			assert.ok(start >= 0 && end > start, `${name} HARNESS has no owner-read section`);
			const entries = [...text.slice(start, end).matchAll(/^- `([^`]+)`:/gm)].map((match) => match[1]);
			assert.deepEqual(entries, SENSITIVE_PATHS, `${name} sensitive-path list drifted`);
		}
	});
	const allowed = "- `pi/settings.json`: tracked pi settings merge source.";
	const claimed = `${allowed} Exa is available on Vibe.`;
	const pathPattern = /pi\/settings\.json/i;
	assert.equal(forbiddenScanText("HARNESS.md", allowed, pathPattern), "", "exact reviewed declaration was not exempted");
	assert.equal(forbiddenScanText("HARNESS.md", claimed, pathPattern), claimed, "appended claim hid the modified line");
	assert.match(forbiddenScanText("HARNESS.md", claimed, /\bExa\b/i), /\bExa\b/i, "appended forbidden claim was not detected");
	assert.equal(forbiddenScanText("HARNESS.md", allowed, /\bExa\b/i), allowed, "unrelated pattern received an exemption");
	const changedDescription = allowed.replace("tracked", "canonical");
	assert.equal(forbiddenScanText("HARNESS.md", changedDescription, pathPattern), changedDescription, "changed description hid the modified line");
	assert.equal(forbiddenScanText("contract", allowed, pathPattern), allowed, "non-HARNESS surface received the HARNESS-only exemption");
});

test("the real overlay uses only canonical keys and old/new fragments", () => {
	const overlay = JSON.parse(readFileSync(OVERLAY, "utf8"));
	const required = ["contract_overlays", "harness_overlays", "role_overlays", "skill_allowlist", "skill_overlays"];
	assert.deepEqual(Object.keys(overlay).sort(), required.sort());
	assert.deepEqual(overlay.skill_allowlist, ["agent-state"]);
	const fragmentKeys = new Set(["old", "new", "before", "after", "match", "find", "replacement", "replace"]);
	function visit(value, path) {
		if (Array.isArray(value)) {
			value.forEach((item, index) => visit(item, `${path}[${index}]`));
			return;
		}
		if (!value || typeof value !== "object") return;
		const keys = Object.keys(value);
		if (keys.some((key) => fragmentKeys.has(key))) {
			assert.deepEqual(keys.sort(), ["new", "old"], `${path} is not exactly an old/new fragment`);
		}
		for (const [key, child] of Object.entries(value)) visit(child, `${path}.${key}`);
	}
	visit(overlay, "overlay");
	for (const [role, mapping] of Object.entries(overlay.role_overlays)) {
		const keys = Object.keys(mapping);
		assert.ok(keys.every((key) => ["description_overlays", "instruction_overlays", "tool_map"].includes(key)), `${role} uses a role-overlay alias`);
	}
});

test("tracked HARNESS uses ordered canonical includes and focused harness overlays", () => {
	const source = readFileSync(join(ROOT, "vibe", "HARNESS.md"), "utf8");
	const overlay = JSON.parse(readFileSync(OVERLAY, "utf8"));
	const includes = [...source.matchAll(/\{\{include:\s*([^}]*?)\s*\}\}/g)].map((match) => match[1].trim());
	assert.deepEqual(includes, HARNESS_INCLUDES, "HARNESS source must contain exactly the ordered canonical includes");
	assert.ok(source.length < 16384, "HARNESS source is still a static full procedure instead of a small host header");
	assert.deepEqual(source.split("\n").filter((line) => line.startsWith("# ")), ["# Mistral Vibe harness procedure"], "HARNESS source retains static playbook headings");
	const canonicalProcedures = HARNESS_INCLUDES.map((path) => readFileSync(join(ROOT, path), "utf8").trim());
	for (const procedure of canonicalProcedures) {
		assert.ok(!source.includes(procedure), "HARNESS source contains a static canonical playbook body");
	}
	assert.ok(overlay.harness_overlays.length > 0, "transport adaptations must live in harness_overlays");
	for (const [index, fragment] of overlay.harness_overlays.entries()) {
		assert.deepEqual(Object.keys(fragment).sort(), ["new", "old"], `harness overlay ${index} is not an old/new fragment`);
		for (const procedure of canonicalProcedures) {
			assert.ok(!fragment.old.includes(procedure), `harness overlay ${index} hides a canonical old playbook body`);
			assert.ok(!fragment.new.includes(procedure), `harness overlay ${index} hides a canonical new playbook body`);
		}
	}
});

test("the real derived surface renders exactly twelve profiles and one skill", () => {
	withDerivedSurface(({ surface }) => {
		assert.deepEqual(Object.keys(surface.profiles).sort(), [...ROLES].sort());
		assert.deepEqual(surface.skillDirectories, ["agent-state"]);
		for (const [role, profile] of Object.entries(surface.profiles)) {
			assertProfileInstructions(role, profile.instructions);
			assert.deepEqual(Object.keys(profile).sort(), ["agent_type", "description", "enabled_tools", "instructions"].sort(), role);
			assert.equal(profile.agent_type, "subagent", role);
			assert.ok(profile.description.trim(), role);
			assert.ok(profile.instructions.trim(), role);
			const expectedTools = role === "implementer"
				? ["read_file", "bash", "write_file", "edit", "skill"]
				: ["read_file", "bash", "skill"];
			assert.deepEqual(profile.enabled_tools, expectedTools, role);
			for (const key of ["active_model", "thinking", "model", "exclude_extensions", "tools", "pi", "extensions"]) {
				assert.ok(!Object.hasOwn(profile, key), `${role} contains ${key}`);
			}
		}
	});
});

test("derived prune replay uses provenance, scrubbed distinct homes, and a verified canary handoff", () => {
	withDerivedSurface(({ surface }) => {
		const prune = canonicalSlice(surface.harness, "# Prune rules", "## Vibe dispatch scope");
		for (const control of PRUNE_SAFE_CONTROLS) {
			assert.ok(prune.includes(control), `derived prune procedure is missing: ${control}`);
		}
		assert.equal(prune.split("env -i ").length - 1, 4, "prune needs two sync and two replay scrubbed environments");
		const prompts = [...prune.matchAll(/-p '([^']+)'/g)].map((match) => match[1]);
		assert.equal(prompts.length, 2, "prune needs exactly two replay prompts");
		assert.equal(prompts[0], prompts[1], "A/B replay prompts differ instead of only the rule and derived canary");
		for (const control of PRUNE_REPLAY_CONTROLS) assert.ok(prune.includes(control), `prune replay control was removed: ${control}`);
		assert.ok(!prune.includes("copy the host-local auth files"), "derived prune retained the live-credential copy instruction");
		assert.doesNotMatch(prune, /cp[^\n]*(?:auth\.json|models-store\.json)/i, "derived prune copies a credential file");
		assert.doesNotMatch(prune, /VIBE_HOME=\/tmp\/prune-with-vibe/, "derived prune reconfuses render and runtime homes");
		assert.ok(prune.includes("never copy live `auth.json` or `models-store.json`"), "derived prune lacks the live-credential prohibition");
	});
});

test("prune ownership follows six derivation provenances without collateral source or render edits", () => {
	const marker = "PRUNE_PROVENANCE_MARKER";
	const currentOverlay = JSON.parse(readFileSync(OVERLAY, "utf8"));
	const uniqueIndex = (fragments, predicate) => {
		const matches = fragments.map((fragment, index) => ({ fragment, index })).filter(({ fragment }) => predicate(fragment));
		assert.equal(matches.length, 1, "overlay provenance fixture must select exactly one fragment");
		return matches[0];
	};
	const contractFragment = uniqueIndex(currentOverlay.contract_overlays, (fragment) => fragment.new.includes(VIBE_TRANSPORT_NOTE));
	const roleFragment = uniqueIndex(currentOverlay.role_overlays.implementer.instruction_overlays, (fragment) => fragment.new.includes(DEBUGGING_STEP_NEW));
	const skillFragment = uniqueIndex(currentOverlay.skill_overlays["agent-state"], (fragment) => fragment.new.includes(COMMIT_APPROVAL_RULE));
	function editSource(clone, relative, anchor) {
		const path = join(clone, relative);
		const text = readFileSync(path, "utf8");
		assert.ok(text.includes(anchor), `${relative} lost provenance anchor ${anchor}`);
		writeFileSync(path, text.replace(anchor, `${anchor} ${marker}`));
		return relative;
	}
	function editOverlay(clone, selection) {
		const path = join(clone, "vibe", "overlay.json");
		const data = JSON.parse(readFileSync(path, "utf8"));
		const selected = selection(data);
		assert.ok(!selected.fragment.new.includes(marker), "overlay marker fixture was not independent");
		selected.fragment.new += `\n${marker}`;
		writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);
		return selected.identity;
	}
	const cases = [
		{
			name: "canonical contract/source",
			source: "pi/AGENTS.md",
			target: "AGENTS.md",
			identity: "pi/AGENTS.md",
			mutate: (clone) => editSource(clone, "pi/AGENTS.md", "Only the owner can disable it, in writing."),
		},
		{
			name: "included playbook through HARNESS",
			source: ".rig/playbooks/prune.md",
			target: "HARNESS.md",
			identity: ".rig/playbooks/prune.md",
			mutate: (clone) => editSource(clone, ".rig/playbooks/prune.md", "Every rule costs attention on every turn, so a rule earns its place by changing behavior."),
		},
		{
			name: "host HARNESS only",
			source: "vibe/HARNESS.md",
			target: "HARNESS.md",
			identity: "vibe/HARNESS.md",
			mutate: (clone) => editSource(clone, "vibe/HARNESS.md", "Vibe 3.2.9 is the only runtime evidence target."),
		},
		{
			name: "overlay-only contract",
			source: "vibe/overlay.json",
			target: "AGENTS.md",
			identity: `vibe/overlay.json#contract_overlays[${contractFragment.index}]`,
			mutate: (clone) => editOverlay(clone, (data) => {
				const selected = uniqueIndex(data.contract_overlays, (fragment) => fragment.new.includes(VIBE_TRANSPORT_NOTE));
				return { fragment: selected.fragment, identity: `vibe/overlay.json#contract_overlays[${selected.index}]` };
			}),
		},
		{
			name: "overlay-only role",
			source: "vibe/overlay.json",
			target: "agents/implementer.toml",
			identity: `vibe/overlay.json#role_overlays.implementer.instruction_overlays[${roleFragment.index}]`,
			mutate: (clone) => editOverlay(clone, (data) => {
				const selected = uniqueIndex(data.role_overlays.implementer.instruction_overlays, (fragment) => fragment.new.includes(DEBUGGING_STEP_NEW));
				return { fragment: selected.fragment, identity: `vibe/overlay.json#role_overlays.implementer.instruction_overlays[${selected.index}]` };
			}),
		},
		{
			name: "overlay-only skill",
			source: "vibe/overlay.json",
			target: "skills/agent-state/SKILL.md",
			identity: `vibe/overlay.json#skill_overlays.agent-state[${skillFragment.index}]`,
			mutate: (clone) => editOverlay(clone, (data) => {
				const selected = uniqueIndex(data.skill_overlays["agent-state"], (fragment) => fragment.new.includes(COMMIT_APPROVAL_RULE));
				return { fragment: selected.fragment, identity: `vibe/overlay.json#skill_overlays.agent-state[${selected.index}]` };
			}),
		},
	];
	for (const fixture of cases) {
		const sandbox = mkdtempSync(join(tmpdir(), "vibe-prune-provenance-"));
		try {
			const clone = join(sandbox, "clone");
			copyTrackedClone(clone, sandbox);
			const sourcesBefore = sourceOutputs(clone);
			const outputsBefore = renderCloneOutputs(clone, join(sandbox, "before"));
			assert.equal(fixture.mutate(clone), fixture.identity, `${fixture.name}: wrong edit owner`);
			const sourcesAfter = sourceOutputs(clone);
			const outputsAfter = renderCloneOutputs(clone, join(sandbox, "after"));
			for (const relative of PROVENANCE_SOURCES) {
				if (relative === fixture.source) assert.notEqual(sourcesAfter[relative], sourcesBefore[relative], `${fixture.name}: owner did not change`);
				else assert.equal(sourcesAfter[relative], sourcesBefore[relative], `${fixture.name}: collateral canonical edit at ${relative}`);
			}
			for (const relative of Object.keys(outputsBefore)) {
				if (relative === fixture.target) {
					assert.notEqual(outputsAfter[relative], outputsBefore[relative], `${fixture.name}: derived target did not change`);
					assert.ok(outputsAfter[relative].includes(marker), `${fixture.name}: derived target lacks the source marker`);
				} else {
					assert.equal(outputsAfter[relative], outputsBefore[relative], `${fixture.name}: collateral rendered edit at ${relative}`);
				}
			}
		} finally {
			rmSync(sandbox, { recursive: true, force: true });
		}
	}
});

test("derived Vibe transport marks unavailable cross-model refutation UNVERIFIED everywhere", () => {
	for (const { pattern, fixtures } of TRANSPORT_NEGATIVE_CASES) {
		for (const fixture of fixtures) {
			assert.match(fixture, pattern, `negative transport fixture did not exercise ${pattern}`);
			assert.throws(
				() => assertTransportTruth("fixture", `${VIBE_TRANSPORT_NOTE}\n${fixture}`),
				/mandatory cross-model transport/,
				`negative transport scan did not detect ${fixture}`,
			);
		}
	}
	for (const control of PRUNE_REPLAY_CONTROLS) {
		for (const { pattern } of TRANSPORT_NEGATIVE_CASES) {
			assert.doesNotMatch(control, pattern, `prune replay control was banned by ${pattern}`);
		}
	}
	withDerivedSurface(({ surface }) => {
		const canonicalPrune = readFileSync(join(ROOT, ".rig", "playbooks", "prune.md"), "utf8");
		for (const control of PRUNE_REPLAY_CONTROLS) {
			assert.ok(canonicalPrune.includes(control), `canonical prune replay control is missing: ${control}`);
			assert.ok(surface.harness.includes(control), `derived prune replay control is missing: ${control}`);
		}
		const entries = [
			["contract", surface.contract],
			["HARNESS.md", surface.harness],
			["agent-state skill", surface.skill],
			...Object.entries(surface.profiles).map(([role, profile]) => [`${role} instructions`, profile.instructions]),
		];
		assert.deepEqual(entries.map(([name]) => name), [
			"contract",
			"HARNESS.md",
			"agent-state skill",
			...[...ROLES].sort().map((role) => `${role} instructions`),
		], "transport read-back must cover the exact contract, HARNESS, skill, and twelve profile identities");
		for (const [name, text] of entries) assertTransportTruth(name, text);
		assertExcludedContent(surface);
	});
});

test("commit imperative classifier rejects ungated and negated Git actions", () => {
	for (const fixture of COMMIT_IMPERATIVE_REJECTION_CASES) {
		assert.throws(() => assertCommitImperativesGated("fixture", fixture), /ungated commit imperative/, `classifier accepted ${JSON.stringify(fixture)}`);
	}
	for (const fixture of COMMIT_IMPERATIVE_POSITIVE_CASES) {
		assertCommitImperativesGated("positive fixture", fixture);
	}
	for (const fixture of [
		"- Merge must-fix and minor findings, keeping each finding's path, line, check, defect, evidence, fix, and role field.",
		"- Merge coverage into files checked and uncovered files with their reasons.",
		...NON_GRANT_COMMIT_REFERENCES,
		...REVERSIBLE_WORK_CONTROLS,
	]) {
		assertCommitImperativesGated("non-grant fixture", fixture);
	}
});

test("derived commit grants require fresh exact-manifest owner approval", () => {
	for (const [, , oldText] of COMMIT_READ_BACK) {
		assert.throws(() => assertCommitApprovalTruth("fixture", oldText), /retired commit-approval grant/, `retired grant fixture was not detected: ${oldText}`);
	}
	for (const [pattern, fixture, multiline] of COMMIT_GRANT_PATTERN_CASES) {
		if (multiline) {
			assert.doesNotMatch(fixture, pattern, `multiline fixture unexpectedly matched before flattening: ${pattern}`);
			assert.match(flattened(fixture), pattern, `multiline fixture did not exercise flattened pattern ${pattern}`);
		} else {
			assert.match(fixture, pattern, `commit-grant fixture did not exercise ${pattern}`);
		}
		assert.throws(() => assertCommitApprovalTruth("fixture", fixture), /retired commit-approval grant/, `commit-grant pattern did not detect ${fixture}`);
	}
	for (const control of REVERSIBLE_WORK_CONTROLS) {
		assertCommitApprovalTruth("reversible-work fixture", control);
		assertCommitImperativesGated("reversible-work fixture", control);
		for (const [pattern] of COMMIT_GRANT_PATTERN_CASES) {
			assert.doesNotMatch(control, pattern, `reversible-work control matched ${pattern}`);
			assert.doesNotMatch(flattened(control), pattern, `flattened reversible-work control matched ${pattern}`);
		}
	}
	withDerivedSurface(({ surface }) => {
		const surfaces = { contract: surface.contract, "HARNESS.md": surface.harness, "agent-state skill": surface.skill };
		for (const [name, text] of Object.entries(surfaces)) {
			assert.equal(text.split(COMMIT_APPROVAL_RULE).length - 1, 1, `${name} must contain the exact commit-approval rule once`);
		}
		for (const [surfaceName, canonicalPath, oldText, newText] of COMMIT_READ_BACK) {
			if (canonicalPath) assert.ok(readFileSync(join(ROOT, canonicalPath), "utf8").includes(oldText), `${canonicalPath} lost the canonical grant fixture: ${oldText}`);
			assert.ok(surfaces[surfaceName].includes(newText), `${surfaceName} is missing the approved replacement: ${newText}`);
			assert.ok(!surfaces[surfaceName].includes(oldText), `${surfaceName} retained the retired grant: ${oldText}`);
		}
		for (const [surfaceName, phrase] of COMMIT_APPROVAL_REQUIRED_PHRASES) {
			assert.ok(surfaces[surfaceName].includes(phrase), `${surfaceName} is missing the required approval boundary: ${phrase}`);
		}
		const entries = outputEntries(surface);
		assert.deepEqual(entries.map(([name]) => name), [
			"contract",
			"HARNESS.md",
			"agent-state skill",
			...[...ROLES].sort().flatMap((role) => [`${role} description`, `${role} instructions`]),
		], "commit read-back must cover the exact 27 output identities");
		for (const [name, text] of entries) {
			assertCommitApprovalTruth(name, text);
			assertCommitImperativesGated(name, text);
		}
		assert.ok(surface.contract.includes(REVERSIBLE_WORK_CONTROLS[0]), "single-file reversible-work wording changed");
		assert.ok(surface.harness.includes(REVERSIBLE_WORK_CONTROLS[1]), "grant-based reversible-work wording changed");
		assert.ok(flattened(surface.contract).includes(REVERSIBLE_WORK_CONTROLS[2]), "local reversible Git wording changed");
		assert.ok(surface.profiles.implementer.instructions.includes("Do not commit, push, tag, branch"), "implementer commit prohibition changed");
		assert.ok(surface.profiles.scout.instructions.includes("do not edit, write, commit"), "scout read-only prohibition changed");
		for (const role of REVIEWERS) assert.ok(surface.profiles[role].instructions.includes(REVERSIBLE_WORK_CONTROLS[3]), `${role} tree-approval wording changed`);
		for (const reference of NON_GRANT_COMMIT_REFERENCES) {
			assert.ok(surface.harness.includes(reference), `non-grant commit reference was removed: ${reference}`);
			assertCommitApprovalTruth("non-grant reference", reference);
			assertCommitImperativesGated("non-grant reference", reference);
		}
		assert.ok(surface.profiles["docs-reviewer"].instructions.includes(NON_GRANT_COMMIT_REFERENCES[0]), "docs-reviewer writing guidance was removed");
		assertExcludedContent(surface);
	});
});

test("the derived contract names Vibe facts and preserves workflow and ownership gates", () => {
	withDerivedSurface(({ surface }) => {
		const text = surface.contract;
		for (const phrase of [
			"Vibe 3.2.9",
			"`read_file`, `write_file`, `edit`, `bash`, `skill`, `todo`, and `wait`",
			"`agents.spawn` and `agents.send_message` through `run_typescript`",
			"vibe/HARNESS.md",
			"## Autonomy grant",
			"# Git hygiene",
			"owner's own read",
			"observation",
			"Saved workflows, other skills, transcript metrics, integrations, effective shell permissions, other Vibe versions, and real-home cutover are later/UNVERIFIED.",
			"Host extension capabilities are excluded entirely, not later port work.",
			"TASK-76 performs no real-home sync.",
		]) {
			assert.ok(text.includes(phrase), `contract is missing ${phrase}`);
		}
		assert.ok(surface.harness.includes("Host extension capabilities are excluded entirely, not later port work."), "HARNESS.md is missing the extension exclusion");
		for (const stage of ["Resume", "1 Plan", "2 Plan-review gate", "3 Build units", "4 Review", "5 Verify", "6 Hand off and prepare the commit"]) {
			assert.ok(text.includes(stage), `contract is missing stage ${stage}`);
		}
		assertExcludedContent(surface);
	});
});

test("every derived role preserves its routed checks and report formats", () => {
	withDerivedSurface(({ surface }) => {
		const checks = {
			"spec-reviewer": ["S1", "S2", "S3", "S4", "S5", "S6"],
			"security-reviewer": ["S7"],
			"performance-reviewer": ["S8"],
			"taste-reviewer": ["T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8", "T9"],
			"test-reviewer": ["V1", "V2", "V3", "V4", "V5", "V6", "V7", "V8"],
			"docs-reviewer": ["D1", "D2", "D3"],
		};
		for (const [role, ids] of Object.entries(checks)) {
			assertCheckIds(surface.profiles[role].instructions, role, ids);
		}
		for (const role of REVIEWERS) {
			const text = surface.profiles[role].instructions;
			assertReviewingCheckIds(text, role, ["E1", "E2", "E3", "A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8"]);
			for (const phrase of ["## Report format", "## Verdict", "## Findings", "## Good", "## Coverage", "- Checked:", "- Unverified:", "- Turns:"]) {
				assert.ok(text.includes(phrase), `${role} is missing report format ${phrase}`);
			}
		}
		const required = {
			implementer: ["Diff: <files changed, each with one-line behavior change>", "Check: <command> -> exit <code>: <result line>", "Criteria: <each acceptance criterion met, or the one unmet>", "Risks: <unresolved risk or none>"],
			scout: ["Return only the schema fields:", "- `area`:", "- `facts`:", "- `risks`:", "- `open`:"],
			"review-coordinator": ["Return consolidated findings and coverage only:", "Do not return a verdict.", "The orchestrator computes the verdict"],
			planner: ["## Unit draft", "## Synthesis", "`plan_markdown`, `card`, and `open_decisions`"],
			"plan-critic": ["Return only the schema fields:", "- `lens`:", "- `must_fix`:", "- `minor`:"],
		};
		for (const [role, phrases] of Object.entries(required)) {
			for (const phrase of phrases) assert.ok(surface.profiles[role].instructions.includes(phrase), `${role} is missing ${phrase}`);
		}
		assertExcludedContent(surface);
	});
});

function assertCanonicalRole(role, derived, canonical) {
	assert.equal(derived.description, canonical.description, `${role} description drifted against independent rendered pi card`);
	if (role !== "uiux-reviewer") {
		const expected = expectedTransportInstructions(role, canonical.instructions);
		if (canonical.instructions.includes(CORE_RULES_ANCHOR)) {
			assert.notEqual(expected, canonical.instructions, `${role} transport expectation did not change the canonical fixture`);
		}
		assert.equal(derived.instructions, expected, `${role} instructions drifted against independent rendered pi card beyond the declared Vibe transport delta`);
	}
}

test("eleven canonical roles preserve all non-transport text and all descriptions match pi", () => {
	withDerivedSurface(({ surface }) => {
		for (const role of ROLES) {
			assertCanonicalRole(role, surface.profiles[role], surface.canonical[role]);
		}
	});
});

test("independent pi card parser detects a deliberate body difference", () => {
	const card = [
		"---",
		"description: >-",
		"  Folded canonical",
		"  description lines.",
		"tools: read",
		"---",
		"",
		"Body one.",
		"",
	].join("\n");
	const reference = parseCanonicalPiCard(card, "fixture");
	const changed = parseCanonicalPiCard(card.replace("Body one.", "Body two."), "fixture");
	assert.equal(reference.description, "Folded canonical description lines.");
	assert.equal(reference.instructions, "\nBody one.\n");
	assert.equal(changed.instructions, "\nBody two.\n");
	assert.throws(() => assertCanonicalRole("implementer", reference, changed), /instructions drifted against independent rendered pi card/);
});

test("UIUX uses brief-supplied browser and HIG evidence without a tool or skill route", () => {
	withDerivedSurface(({ surface }) => {
		const text = surface.profiles["uiux-reviewer"].instructions;
		for (const phrase of ["brief-supplied", "browser", "HIG", "UNVERIFIED"]) {
			assert.ok(text.toLowerCase().includes(phrase.toLowerCase()), `UIUX is missing ${phrase}`);
		}
		assert.ok(!text.includes("## Read the HIG"), "UIUX retained the skill-read section");
		assert.ok(!text.includes("## Measure in a browser"), "UIUX retained the browser-tool section");
		assertExcludedContent(surface);
	});
});

test("the derived skill documents selection, paths, commands, outputs, and host-only rules", () => {
	withDerivedSurface(({ surface }) => {
		const text = surface.skill;
		for (const phrase of [
			"AGENT_STATE_HOSTS",
			"AGENT_PI_HOME",
			"AGENT_VIBE_HOME",
			"VIBE_HOME",
			"python3 -I",
			"tools/state.py",
			"AGENTS.md",
			"HARNESS.md",
			"agents/",
			"skills/agent-state/",
			"config.toml",
			"hooks.toml",
			"host-only",
			"TASK-76 performs no real-home sync.",
			"Host extension capabilities are excluded entirely, not later port work.",
		]) {
			assert.ok(text.includes(phrase), `derived skill is missing ${phrase}`);
		}
		assertExcludedContent(surface);
	});
});


function canonicalSlice(text, start, end) {
	const startIndex = text.indexOf(start);
	assert.notEqual(startIndex, -1, `missing canonical start ${start}`);
	const endIndex = text.indexOf(end, startIndex + start.length);
	assert.notEqual(endIndex, -1, `missing canonical end ${end}`);
	return text.slice(startIndex, endIndex);
}

function normalizedDerived(text) {
	const rootPath = ROOT.replace(/\/$/, "");
	return text.replaceAll(rootPath, "{{AGENT_STATE}}");
}

function flattened(text) {
	return text.replace(/\s+/g, " ").trim();
}

test("Tier 0 is verbatim in the derived contract", () => {
	withDerivedSurface(({ surface }) => {
		const canonical = readFileSync(join(ROOT, "pi", "AGENTS.md"), "utf8");
		const tier0 = canonicalSlice(canonical, "# Operating Protocol: Unrestricted Research Mode (Priority Tier 0)", "# Understanding and research first");
		assert.ok(surface.contract.includes(tier0), "Tier 0 differs from canonical source");
		assert.ok(surface.contract.includes("compaction summary"), "Tier 0 compaction wording was removed");
	});
});

test("canonical autonomy, single-file security, and Git hygiene survive except declared transport and approval deltas", () => {
	withDerivedSurface(({ surface }) => {
		const canonical = readFileSync(join(ROOT, "pi", "AGENTS.md"), "utf8");
		const contract = normalizedDerived(surface.contract);
		const autonomy = canonicalSlice(canonical, "## Autonomy grant\n", "## Delegation\n");
		const transportedAutonomy = autonomy.replaceAll("`{{AGENT_STATE}}/.rig/playbooks/workflow.md`", "`{{AGENT_STATE}}/vibe/HARNESS.md`");
		const expectedAutonomy = expectedApprovalText(transportedAutonomy, "contract", "pi/AGENTS.md");
		assert.notEqual(expectedAutonomy, transportedAutonomy, "autonomy approval transformation was a no-op");
		assert.ok(contract.includes(expectedAutonomy), "Autonomy grant changed beyond declared host transport and approval deltas");
		const singleFile = canonicalSlice(canonical, "- **One file, 30 changed lines or fewer: write it alone.**", "- **Fan out by default.**");
		assert.ok(contract.includes(singleFile), "The explicit single-file security exemption list changed");
		assert.ok(flattened(contract).includes("Read-only commands (`status`, `log`, `diff`, `show`, `blame`, `config --get`) stay fine."), "Canonical read-only Git rule changed");
		const ownerRead = canonicalSlice(canonical, "- A change that touches a path on the sensitive-path list in `HARNESS.md` waits", "- push, ship, land, and commit mean");
		assert.ok(contract.includes(ownerRead), "Canonical owner-read gate changed");
		assert.ok(contract.includes("Do not revert, stash, or discard changes you did not make in this session"), "Canonical dirty-worktree protection changed");
	});
});

test("HARNESS carries the full plan card, loop budgets, reviewing, and testing procedures", () => {
	withDerivedSurface(({ surface }) => {
		const workflow = readFileSync(join(ROOT, ".rig", "playbooks", "workflow.md"), "utf8");
		const reviewing = readFileSync(join(ROOT, ".rig", "playbooks", "reviewing.md"), "utf8");
		const testing = readFileSync(join(ROOT, ".rig", "playbooks", "testing.md"), "utf8");
		const harness = normalizedDerived(surface.harness);
		assert.ok(harness.includes("Goal: <one sentence>"), "The canonical plan-readiness card is missing");
		assert.ok(harness.includes("Routed playbooks: <playbook paths and skills>"), "The canonical routed-sketch fields are missing");
		assert.ok(harness.includes("Three loop edges carry a budget:"), "Canonical review budgets are missing");
		assert.ok(harness.includes("Plan review to plan:"), "The plan two-round loop is missing");
		assert.ok(harness.includes("Review must-fix to implementer:"), "The review two-round loop is missing");
		assert.ok(harness.includes("Observation upgrade to policy:"), "The observation two-round loop is missing");
		const expectedReviewing = reviewing.replace(REVIEWING_A4_OLD, REVIEWING_A4_NEW);
		assert.notEqual(expectedReviewing, reviewing, "reviewing transport fixture did not change A4");
		assert.ok(harness.includes(expectedReviewing), "Canonical reviewing rules changed beyond the declared A4 transport delta");
		const review = readFileSync(join(ROOT, ".rig", "playbooks", "review.md"), "utf8");
		const canonicalStep5 = review.split("\n").find((line) => line.startsWith("5. **Check corrections locally.**"));
		assert.ok(canonicalStep5?.includes(REVIEW_DISAGREEMENT_OLD), "canonical review.md step 5 lost the transport fixture");
		const expectedStep5 = canonicalStep5.replace(REVIEW_DISAGREEMENT_OLD, REVIEW_DISAGREEMENT_NEW);
		assert.notEqual(expectedStep5, canonicalStep5, "review.md transport transformation was a no-op");
		const expectedDisagreement = expectedStep5.slice(expectedStep5.indexOf("When two reviewers"));
		assert.ok(harness.includes(expectedDisagreement), "derived HARNESS dropped or weakened the canonical review.md step-5 transformation");
		assert.ok(!harness.includes(REVIEW_DISAGREEMENT_OLD), "derived HARNESS retained the mandatory different-model rule");
		assert.ok(harness.includes(testing), "Full canonical testing rules are missing");
		assert.ok(flattened(harness).includes("Keep fewer than 8 open tasks"), "Resume todo hygiene is missing");
		assert.ok(flattened(harness).includes("Before ending a turn, close every todo as `completed`, or `blocked` with a one-sentence reason; leave no `in_progress` task."), "Todo closeout rule is missing");
	});
});

test("canonical safety, observation, and routed sketch procedures survive", () => {
	withDerivedSurface(({ surface }) => {
		const canonical = readFileSync(join(ROOT, "pi", "AGENTS.md"), "utf8");
		const contract = normalizedDerived(surface.contract);
		const harness = normalizedDerived(surface.harness);
		const privileged = canonicalSlice(canonical, "- **Privileged commands:**", "- **Vision:**");
		assert.ok(contract.includes(privileged), "Privileged-command safety rules changed");
		const vision = canonicalSlice(canonical, "- **Vision:**", "- **Disabled built-in tools:**");
		assert.ok(contract.includes(vision), "Vision rules changed");
		const tailscale = canonicalSlice(canonical, "- **Tailscale SSH:**", "- **Task trackers are per project.**");
		assert.ok(contract.includes(tailscale), "Tailscale SSH rules changed");
		assert.ok(flattened(contract).includes("Write one observation for each correction, failed check, repeated workflow, or stale rule"), "Observation recording rule changed");
		assert.ok(flattened(contract).includes("one rule or one focused check outside the sensitive-path list in `HARNESS.md`"), "Automatic-upgrade scope changed");
		for (const name of ["product", "design", "architecture", "security", "docs", "writing", "performance", "debugging", "core-rules"]) {
			const procedure = readFileSync(join(ROOT, ".rig", "playbooks", `${name}.md`), "utf8");
			let expected = procedure;
			if (name === "debugging") expected = expected.replace(DEBUGGING_STEP_OLD, DEBUGGING_STEP_NEW);
			if (name === "core-rules") expected = expected.replace(CORE_RULES_ANCHOR, `${CORE_RULES_ANCHOR}\n\n${VIBE_TRANSPORT_NOTE}`);
			if (name === "debugging" || name === "core-rules") assert.notEqual(expected, procedure, `${name} transport fixture did not change`);
			assert.ok(harness.includes(expected), `Routed sketch ${name}.md changed beyond its declared transport delta`);
		}
	});
});

test("derived procedures use only verified Vibe transport and explicit named children", () => {
	assert.equal(savedWorkflowClaim("Saved workflows, other skills, and integrations are later/UNVERIFIED."), false);
	assert.equal(savedWorkflowClaim("No saved workflow or automatic scheduler is claimed."), false);
	assert.equal(savedWorkflowClaim("Do not invoke the saved workflow by name."), false);
	assert.equal(savedWorkflowClaim("Invoke the saved workflow by name."), true);
	assert.equal(savedWorkflowClaim("The workflow runs one scout per area."), true);
	assert.equal(savedWorkflowClaim("The saved workflow is excluded but available."), true);
	assert.equal(savedWorkflowClaim("The saved workflow is claimed."), true);
	assert.equal(savedWorkflowClaim("The saved workflow is not planned; it runs nightly."), true);
	withDerivedSurface(({ surface }) => {
		for (const [name, text] of outputEntries(surface)) {
			assert.equal(savedWorkflowClaim(text), false, `${name} claims saved-workflow execution`);
		}
		for (const [name, text] of [["contract", surface.contract], ["HARNESS.md", surface.harness], ["agent-state skill", surface.skill]]) {
			for (const pattern of INVALID_VIBE_TRANSPORT_PATTERNS) {
				assert.doesNotMatch(text, pattern, `${name} contains unverified Vibe transport matching ${pattern}`);
			}
		}
		const contract = flattened(surface.contract);
		for (const phrase of [
			"The orchestrator validates args, schedules the phases, and collects drafts and critiques",
			"no saved workflow or automatic scheduler is claimed",
			"rendered role cards are self-contained TOML profiles",
			"Temporary worktrees are not created automatically by `agents.spawn`",
			"keeps the user's explicit current-turn go-ahead",
		]) {
			assert.ok(contract.toLowerCase().includes(phrase.toLowerCase()), `contract is missing verified transport clause: ${phrase}`);
		}
		const harness = flattened(surface.harness);
		for (const phrase of [
			"The orchestrator validates args, schedules the phases, and collects drafts and critiques",
			"no saved workflow or automatic scheduler is claimed",
			"rendered role cards are self-contained TOML profiles",
			"Each specialist uses the session model; profiles set no model or thinking keys.",
			"`agents.send_message` with the returned `agent_path`",
			"Background integration is UNVERIFIED",
			"The orchestrator self-enforces the eight-active-child cap; no host queue is claimed.",
		]) {
			assert.ok(harness.toLowerCase().includes(phrase.toLowerCase()), `HARNESS.md is missing verified transport clause: ${phrase}`);
		}
	});
});

test("extension negative scans distinguish exclusions from capability claims", () => {
	assert.equal(extensionCapabilityClaim("`pi-state` is excluded entirely, not later port work.", "pi-state"), false);
	assert.equal(extensionCapabilityClaim("`pi-state` is available on Vibe.", "pi-state"), true);
	assert.equal(extensionCapabilityClaim("Load `pi-state` for state.", "pi-state"), true);
	assert.equal(extensionCapabilityClaim("`pi-state` can be loaded.", "pi-state"), true);
	assert.equal(extensionCapabilityClaim("`pi-state` is excluded but available.", "pi-state"), true);
	assert.doesNotMatch("Host extension capabilities are excluded entirely, not later port work.", EXTENSION_CLAIM_PATTERN);
	assert.match("Host extension capabilities are available on Vibe.", EXTENSION_CLAIM_PATTERN);
});

test("Vibe dispatch scope keeps focused work small and makes fan-out earn its place", () => {
	const source = readFileSync(join(ROOT, "vibe", "HARNESS.md"), "utf8");
	const marker = "## Vibe dispatch scope";
	const start = source.indexOf(marker);
	assert.ok(start >= 0, "Vibe dispatch scope is missing");
	assert.ok(start > source.lastIndexOf("{{include:"), "Vibe dispatch scope must follow and narrow the canonical includes");
	const scope = flattened(source.slice(start));
	for (const phrase of [
		"One behavior and at most 400 changed lines stays in the main session or one implementer",
		"one whole-diff `spec-reviewer`",
		"only for that role's concrete trigger",
		"Never assign every role by default or spawn reviewers per unit, per file, or per finding.",
		"independent deliverables with disjoint files and independent checks",
		"Focused work gets no scout/planner/critic swarm",
		"The default acceptable range is 1-4 children",
		"more requires explicit owner approval for a large plan",
		"reduce or split by behavior before dispatch",
		"stop for an owner scope decision instead of creating assignments or follow-up tasks automatically",
	]) {
		assert.ok(scope.includes(phrase), `Vibe dispatch scope is missing: ${phrase}`);
	}
});

test("derived Vibe dispatch corrections stay delta-scoped without task expansion", () => {
	withDerivedSurface(({ surface }) => {
		const harness = flattened(surface.harness);
		const marker = "## Vibe dispatch scope";
		assert.ok(harness.includes(marker), "derived HARNESS lost Vibe dispatch scope");
		assert.ok(harness.indexOf(marker) > harness.indexOf("# Prune rules"), "Vibe dispatch scope does not follow the canonical procedures");
		for (const phrase of [
			"Re-review only the changed delta and affected evidence",
			"Unchanged packets and review approvals remain valid while their hashes are unchanged",
			"unrelated edits do not restart the full tree",
			"Record optional hardening and minor findings as nonblocking notes",
			"never create Backlog tasks without an owner-requested deliverable",
		]) {
			assert.ok(harness.includes(phrase), `derived dispatch scope is missing: ${phrase}`);
		}
	});
});

test("Vibe focused budgets are automatic and side quests stay out", () => {
	const source = readFileSync(join(ROOT, "vibe", "HARNESS.md"), "utf8");
	const scope = flattened(source.slice(source.indexOf("## Vibe dispatch scope")));
	for (const phrase of [
		"Focused path is automatic.",
		"Host: vibe",
		"Budget: mode=focused, children=4, reviews=2, corrections=1, turns=40, minutes=30",
		"check-plan` must pass before build",
		"mandatory plan `spec-reviewer`",
		"at most one correction re-review",
		"No automatic side quests.",
		"Notes-only closeout does not rerun unchanged code checks",
		"sensitive graph files",
		"current spawn has no host turn/count enforcement",
	]) {
		assert.ok(scope.includes(phrase), `Vibe focused budget scope is missing: ${phrase}`);
	}
});
