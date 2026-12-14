# Promptimize (omp)

`/promptimize [text]` or `alt+u` opens the pi-style popup. Type a rough prompt,
pick small / medium / large, and generate: the model interviews you when the
prompt leaves real gaps, then shows the optimized prompt for review. `Enter`
puts it in the editor, `r` regenerates, `e` edits the rough prompt, `1`-`3` or
`←`/`→` switch size without repeating the interview.

omp binds `alt+p` to its temporary-model selector and `alt+o`, `alt+r` and
`alt+shift+p` are taken, so the shortcut is `alt+u`. The command always works.

The recent session context is **on by default**: the branch's last 10 messages,
serialized, capped at 16,000 characters. `Space` on the Context field toggles
it. The model, size and toggle are remembered for the process; the popup starts
with the session model.

## Source

Port of [`@scriptdude/pi-promptimize`](https://pi.dev/packages/@scriptdude/pi-promptimize)
1.2.0 (MIT): `core.ts` and `LICENSE` are copied, `index.ts` is the omp port.
omp replaced pi-tui's imperative `Editor`/`SelectList` with reactive nodes and
removed overlay positioning, so the popup is a rows object: it renders the
rounded panel itself and handles raw input.

## Install

omp loads the source from this clone. The only pointer outside the repository is
the host-only `~/.omp/agent/config.yml`:

```yaml
extensions:
  - /path/to/agent-state/extensions/promptimize
```

No copy lives in `~/.omp/agent/extensions/`. A new machine clones agent-state,
adds that line, and starts a new omp session.
