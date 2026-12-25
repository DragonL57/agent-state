# Mistral Vibe harness procedure

Vibe 3.2.9 is the only runtime evidence target. Other Vibe versions are UNVERIFIED.

## Host transport

- Use `read_file`, `write_file`, `edit`, `bash`, `skill`, `todo`, and `wait` for their named host operations. Role profiles statically narrow `enabled_tools`; effective shell permissions are UNVERIFIED.
- Call `agents.spawn` and `agents.send_message` through `run_typescript`. Named profiles use `config_name`; generic children need explicit instructions. Follow-up input uses the returned `agent_path`.
- Current spawn has no turn, model, or isolation argument. Set budgets in the brief and any workspace isolation in an explicit current-brief procedure, self-enforce them, and report actual turns and substitutions. No saved workflow, automatic scheduler, host queue, or automatic spawn isolation is claimed. Background integration is UNVERIFIED.
- The canonical procedures below are carried in full. Only host transport is adapted. Host-neutral rules, review gates, budgets, autonomy, Git hygiene, and observation gates are not shortened. The current brief may narrow them further.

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
