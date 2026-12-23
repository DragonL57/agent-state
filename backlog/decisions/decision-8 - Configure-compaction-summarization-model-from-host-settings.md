---
id: decision-8
title: Configure compaction summarization model from host settings
date: '2026-12-23T03:20:00Z'
status: accepted
---
## Context

`pi-compact-at` decides when pi compacts; when pi fires its native threshold, `@lll9p/pi-better-compaction` handles summarizing through the `session_before_compact` hook and selects the summarization path by API type. The extension already reads `compactionModel`, `compactionThinkingLevel`, and `responsesCompactApis` from the host-local `~/.pi/agent/extensions/pi-better-compaction/config.json`. After this host's local config was dropped, compaction used the current chat model. The owner wants compaction to summarize with `commandcode/deepseek/deepseek-v4.1-flash-fast` at `high` thinking and configured from settings without editing the installed package source.

## Decision

- **Config path.** `~/.pi/agent/extensions/pi-better-compaction/config.json` holds the host-local settings; the package never creates the file, and a missing file uses package defaults. `compactionModel` takes `"provider/model-id"` or `null` to use the current chat model. `compactionThinkingLevel` takes one of `off`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`. `responsesCompactApis` lists which Responses APIs use native compaction and can only narrow the built-in set.
- **This host's values.**

```json
{
  "compactionModel": "commandcode/deepseek/deepseek-v4.1-flash-fast",
  "compactionThinkingLevel": "high",
  "responsesCompactApis": []
}
```

- **Empty `responsesCompactApis`.** Native OpenAI Responses compaction ignores `compactionModel` and `compactionThinkingLevel`, so leaving `openai-responses` enabled would bypass the selected model. `[]` routes Responses APIs to the configured fallback model (pi's built-in `compact()` with that model). The tradeoff is that compacting gives up opaque native checkpoint continuity; when the configured compaction fails, the package warns and falls open to pi's default compaction.
- **No source edit.** The installed package source stays unchanged; configuration belongs in the host-local file. The file stays host-local and untracked, and `tools/state.py sync` neither creates nor prunes it.
- **Per-host choice.** Each host chooses its own compaction model, thinking level, and native Responses setting; the values above are this host's selection and must be recreated on each host.
- **Rejected alternatives.** Editing the installed extension source is overwritten on upgrade and couples the repo to a package's internals. Tracking the config in agent-state imposes one host's model choice on every host.

## Consequences

- Compaction summarization on this host uses `commandcode/deepseek/deepseek-v4.1-flash-fast` with `high` thinking instead of the current chat model.
- Native Responses checkpoint continuity is given up on this host, so Responses compaction produces text summaries through the configured fallback model. A failed configured compaction warns and pi's default compaction runs.
- The config must be recreated per host after setup because `sync` does not create or prune it; package upgrades may change the config schema or location, and malformed JSON or invalid fields are ignored and fall back to package defaults (warnings appear only when `debug` is true).
