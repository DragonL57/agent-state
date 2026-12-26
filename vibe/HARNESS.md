# Mistral Vibe harness procedure

Vibe 3.2.9 is the only runtime evidence target. Other Vibe versions are UNVERIFIED.

## Host transport

- Use `read_file`, `write_file`, `edit`, `bash`, `skill`, `todo`, and `wait` for their named host operations. Role profiles statically narrow `enabled_tools`; effective shell permissions are UNVERIFIED.
- Call `agents.spawn` and `agents.send_message` through `run_typescript`. Named profiles use `config_name`; generic children need explicit instructions. Follow-up input uses the returned `agent_path`.
- Current spawn has no turn, model, or isolation argument. Set budgets in the brief and any workspace isolation in an explicit current-brief procedure, self-enforce them, and report actual turns and substitutions. No saved workflow, automatic scheduler, host queue, or automatic spawn isolation is claimed. Background integration is UNVERIFIED.
- The canonical procedures below are carried in full. Host transport and the focused `Vibe dispatch scope` section adapt them for direct Vibe orchestration; that section takes precedence for Vibe sessions. The current brief may narrow them further.

## Owner-read gate and sensitive paths

A change touching any path below waits for the user's own read before sync or commit. A temporary-home test render with `AGENT_STATE_TEST=1` is allowed when the current brief requests it.

- `vibe/overlay.json`: derived contract, role, skill, and tool-mapping policy.
- `vibe/HARNESS.md`: this Vibe procedure and the standing sensitive-path route.
- `pi/AGENTS.md`: the canonical contract, autonomy clauses, and Git hygiene.
- `pi/settings.json`: tracked pi settings merge source.
- `pi/subagents.json`: tracked pi subagent merge source.
- `pi/pi-permissions.jsonc`: tracked pi permission-policy render source.
- `pi/bin/pi`: tracked pi launcher render source.
- `tools/state.py`: host selection, rendering, ownership, and secret-scanning policy.

TASK-76 performs no real-home sync. Real-home cutover requires a separate owner-approved change.

## Temporary-home manager procedure

```sh
tmp=$(mktemp -d)
mkdir -p "$tmp/home" "$tmp/runtime-vibe" "$tmp/pi" "$tmp/derived-vibe"
env -i PATH=/usr/local/bin:/usr/bin:/bin   HOME="$tmp/home" VIBE_HOME="$tmp/runtime-vibe"   AGENT_STATE_TEST=1 AGENT_STATE_DIR="$clone"   AGENT_PI_HOME="$tmp/pi" AGENT_VIBE_HOME="$tmp/derived-vibe"   AGENT_STATE_HOSTS=vibe   python3 -I "$clone/tools/state.py" sync
```

Use `status`, `check`, and `info` with the same isolated environment. Remove only the temporary directory created for the check.

## Verification boundary

Saved workflows, other skills, transcript metrics, integrations, effective shell permissions, other Vibe versions, and real-home cutover are later/UNVERIFIED.

Host extension capabilities are excluded entirely, not later port work.

{{include: .rig/playbooks/workflow.md}}
{{include: .rig/playbooks/review.md}}
{{include: .rig/playbooks/parallel.md}}
{{include: .rig/playbooks/reviewing.md}}
{{include: .rig/playbooks/testing.md}}
{{include: .rig/playbooks/writing.md}}
{{include: .rig/playbooks/product.md}}
{{include: .rig/playbooks/design.md}}
{{include: .rig/playbooks/architecture.md}}
{{include: .rig/playbooks/security.md}}
{{include: .rig/playbooks/docs.md}}
{{include: .rig/playbooks/performance.md}}
{{include: .rig/playbooks/debugging.md}}
{{include: .rig/playbooks/core-rules.md}}
{{include: .rig/playbooks/observations.md}}
{{include: .rig/playbooks/loop.md}}
{{include: .rig/playbooks/workspaces.md}}
{{include: .rig/playbooks/ui.md}}
{{include: .rig/playbooks/prune.md}}

## Vibe dispatch scope

This section narrows the canonical defaults above for direct Vibe orchestration. It takes precedence over broader fan-out and review wording in those includes for Vibe sessions.

- **Focused path is automatic.** For one non-sensitive behavior up to 400 changed lines, add `Host: vibe` and `Budget: mode=focused, children=4, reviews=2, corrections=1, turns=40, minutes=30` to the opening plan-readiness card. `check-plan` must pass before build. The single-file exemption omits Host/Budget and keeps its zero-review path.
- **Focused work stays focused.** One behavior and at most 400 changed lines stays in the main session or one implementer, with focused tests, one mandatory plan `spec-reviewer`, and one whole-diff `spec-reviewer`. Add `test-reviewer`, `docs-reviewer`, `security-reviewer`, `performance-reviewer`, `taste-reviewer`, or `uiux-reviewer` only for that role's concrete trigger; a specialist trigger moves work to standard mode. Never assign every role by default or spawn reviewers per unit, per file, or per finding.
- **Fan-out is earned.** Focused work gets no scout/planner/critic swarm. The main session writes by default and uses at most one implementer. Standard work uses multiple children only for independent deliverables with disjoint files and independent checks where parallel work shortens the critical path. The default acceptable range is 1-4 children; more requires explicit owner approval for a large plan in the current brief.
- **Scope before dispatch.** One whole-diff review covers the landed diff up to 400 changed lines. Sensitive paths, multiple behaviors, larger diffs, or budget excess use the standard canonical gates unless the owner approves a different review path in the current turn. Above 400 lines, reduce or split by behavior before dispatch; do not multiply roles to cover overflow. If the work cannot fit, stop for an owner scope decision instead of creating assignments or follow-up tasks automatically.
- **Corrections stay delta-scoped.** Re-review only the changed delta and affected evidence, with at most one correction re-review. Unchanged packets and approvals remain valid while their hashes are unchanged; unrelated edits do not restart the full tree.
- **No task expansion.** Fix valid in-scope findings in the current task. Record optional hardening and minor findings as nonblocking notes; never create Backlog tasks without an owner-requested deliverable.
- **No automatic side quests.** Capture observations without running automatic upgrades or creating tasks during focused work. Notes-only closeout does not rerun unchanged code checks; code or instruction edits rerun affected checks.
- **Enforcement boundary.** `check-plan` validates declared budgets and sensitive graph files. The orchestrator owns the one-behavior classification and actual assignment count, records both, and stops at the cap. The current spawn has no host turn/count enforcement; excess is a defect and host enforcement is UNVERIFIED.
