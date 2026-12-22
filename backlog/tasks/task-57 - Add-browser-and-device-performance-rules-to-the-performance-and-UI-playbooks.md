---
id: TASK-57
title: Add browser and device performance rules to the performance and UI playbooks
status: Done
assignee: []
created_date: '2026-12-22T07:19:00Z'
updated_date: '2026-12-22T07:46:00Z'
labels: []
dependencies: []
priority: high
ordinal: 56000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The performance playbook covers backend and benchmark practice, but misses browser and device performance: main-thread long tasks, client request waterfalls, layout shift, media payload, retained resources, background work, and default p75 web budgets. The UI states rules also lack immediate control feedback, stable skeleton layout, and optimistic-update rollback. Add these principles without duplicating existing generic rules.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 .rig/playbooks/performance.md adds a Browser and device section with the measured-device rule, the 75th-percentile web targets (LCP 2.5 s, INP 200 ms, CLS 0.1), the 100 ms feedback, 50 ms task, and 16.7 ms frame budgets, and the native start-to-first-frame target; tests/rig-performance-rules.test.mjs pins the section and all five new red flags.
- [x] #2 .rig/playbooks/ui.md adds immediate busy feedback, skeleton layout reservation, and optimistic rollback to the States rules; tests/rig-ui-rules.test.mjs pins all three.
- [x] #3 npm run check and python3 -I tools/state.py check exit 0, and CHANGELOG.md has the TASK-57 entry under Unreleased.
- [x] #4 backlog/decisions/decision-6 records the browser and device default budgets, override rule, and source names beside the benchmark defaults.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Files
  .rig/playbooks/performance.md          add `## Browser and device` with device measurement, default web p75 budgets, main-thread/frame/feedback budgets, native start target, and five red flags with checks
  tests/rig-performance-rules.test.mjs   pin the added section inside its heading slice and the five new red flags inside the Red flags heading slice
  .rig/playbooks/ui.md                   add immediate busy feedback, layout-reserving skeleton, and optimistic rollback rules under `## States`
  tests/rig-ui-rules.test.mjs            pin the three added UI state rules inside the States heading slice
  CHANGELOG.md                           add the TASK-57 entry under Unreleased
  backlog/decisions/decision-6 ...md     record the browser and device defaults, override rule, and source names beside the benchmark defaults

Slices
  P performance playbook and pinning test   .rig/playbooks/performance.md, tests/rig-performance-rules.test.mjs   check: node --test tests/rig-performance-rules.test.mjs (must fail before the playbook edit, pass after)
  U UI playbook and pinning test             .rig/playbooks/ui.md, tests/rig-ui-rules.test.mjs                       check: node --test tests/rig-ui-rules.test.mjs (must fail before the playbook edit, pass after)
  D changelog and decision                   CHANGELOG.md, backlog/decisions/decision-6 ...md                    check: npm run check   waits: P and U

Slices: P, U in parallel; D after P and U.

Steps
  P1 Update tests/rig-performance-rules.test.mjs with the `## Browser and device` heading, its four bullets, and the five new red flags as literal expected strings. Slice the playbook text from each target `##` heading to the next `##` heading and assert the new strings inside that slice, so placement is pinned. Run `node --test tests/rig-performance-rules.test.mjs` and confirm it fails on the missing section and flags, not a typo.
  P2 Add the `## Browser and device` section and the five red flags to .rig/playbooks/performance.md with the literal drafts below, then rerun `node --test tests/rig-performance-rules.test.mjs` and confirm it passes.
  U1 Update tests/rig-ui-rules.test.mjs with the three new `## States` rules as literal expected strings, slicing from `## States` to the next `##` heading and asserting the strings inside that slice. Run `node --test tests/rig-ui-rules.test.mjs` and confirm it fails on the missing fragments.
  U2 Add the three rules to the `## States` section of .rig/playbooks/ui.md with the literal drafts below, then rerun `node --test tests/rig-ui-rules.test.mjs` and confirm it passes.
  D1 Add the TASK-57 entry under `[Unreleased]` in CHANGELOG.md and extend decision-6 with the browser and device defaults, override rule, and source names. Then run `npm run check` and `python3 -I tools/state.py check`.

Literal draft: .rig/playbooks/performance.md, new section after `## Measure, change, verify`
## Browser and device

When the product runs in a browser or on a device:
- measure the interaction the user performs on the slowest supported device class and network profile, and record both in the plan's baseline; a server or desktop request time does not prove interaction speed;
- when the plan sets no target, use the 75th percentile of page loads: Largest Contentful Paint at or under 2.5 s, Interaction to Next Paint at or under 200 ms, and Cumulative Layout Shift at or under 0.1, and override these in the plan with the reason;
- show visible feedback for an action within 100 ms, keep one main-thread task under 50 ms, and keep a 60 Hz frame under 16.7 ms;
- for a native app, set cold and warm start targets in the plan and measure to first frame on the slowest supported device.

Literal draft: five appended red flags in .rig/playbooks/performance.md
- **Main-thread long task or row dump**: a synchronous task that blocks input, a read-then-write layout loop, work on the UI thread that a worker or yield point could split or move, or every row of a long list or table mounted at once. Check: browser trace or device profiler showing long tasks, dropped frames, or interaction latency before and after, and the worker, yield, batched layout, or visible-window path that replaced it.
- **Client request waterfall or render-blocking load**: first content waiting on a script chain and then sequential data requests, a render-blocking script, style, or font, the same resource fetched by several components on one view, or an immutable asset served without a long cache header. Check: browser network trace with request start and finish times, the response cache header before and after, and the removed hop, parallelized fetch, preloaded critical asset, or deduplicated request.
- **Unsized media or async content**: an image, video, embed, ad, web font, or async panel without reserved dimensions or fallback metrics. Check: layout shift measurement on the target viewport and network profile before and after, with the reserved dimensions or font fallback metrics named.
- **Oversized or eager media**: a full-size image rendered small, a legacy or oversized image or video format, or offscreen media loaded eagerly. Check: transfer bytes, pixel dimensions, and lazy-loading before and after.
- **Retained resource or hidden work**: an event listener, observer, subscription, timer, interval, worker, object URL, or connection not disposed on unmount or close, or polling, animation, or network work that continues while the interface is hidden or backgrounded. Check: a memory profile across repeated open and close cycles and a trace while hidden or backgrounded showing the disposed resource or stopped work.

Literal draft: three appended rules in .rig/playbooks/ui.md `## States`
- A control shows its busy or pressed state in the next frame; an action waiting on the network never leaves the screen untouched.
- A skeleton reserves the layout the loaded content will occupy.
- An optimistic update reconciles with the server and rolls back visibly on failure; no false success.

Literal draft: CHANGELOG.md entry
### TASK-57 Add browser and device performance rules to the performance and UI playbooks

- `.rig/playbooks/performance.md` adds browser and device budgets (75th-percentile page loads with LCP 2.5 s, INP 200 ms, CLS 0.1; 100 ms feedback, 50 ms main-thread task, 16.7 ms frame; native cold and warm start to first frame) and five red flags for main-thread stalls, client request waterfalls, layout shift, eager media, and retained or hidden work.
- `.rig/playbooks/ui.md` adds immediate busy feedback, layout-reserving skeletons, and optimistic rollback to the States rules.
- `backlog/decisions/decision-6` records the added defaults, override rule, and source names.
- Tests `tests/rig-performance-rules.test.mjs` and `tests/rig-ui-rules.test.mjs` pin the added rules inside their sections.

Literal draft: decision-6 additions
  Context: append a sentence naming the browser and device gap: main-thread stalls, request waterfalls, layout shift, media payload, retained resources, background work, and device/network measurement.
  Decision: add that the web defaults are the 75th percentile of page loads with LCP at or under 2.5 s, INP at or under 200 ms, and CLS at or under 0.1, plus 100 ms action feedback, 50 ms main-thread task, and 16.7 ms 60 Hz frame budgets, all overridden in the plan with the reason; native apps set cold and warm start targets to first frame on the slowest supported device.
  Consequences: add that these defaults join the benchmark defaults in the same playbook and decision, with `tests/rig-performance-rules.test.mjs` and `tests/rig-ui-rules.test.mjs` pinning the added rules.
  Sources: Core Web Vitals thresholds and RAIL/long-task/layout-shift practice (web.dev), Android vitals (slow, frozen, wakeup metrics).

Routed sketches
  docs.md: extend decision-6 with the new defaults and sources, matching TASK-56's benchmark-default decision; the decision is the durable rationale home.
  writing.md: playbook mode, imperative rules, condition first, no citations or links in the playbooks, exact numbers.
  instruction-craft: constraint wording, one action per rule, one home per rule, no placeholder or duplicate lines.
  testing.md: update literal pinning tests first, confirm they fail on missing behavior, then pass; slice target headings so placement is pinned.
  agentic-system-design: keep the existing S8/V8 and uiux routes; no new reviewer, no new agent, no new playbook.

Checks
  node --test tests/rig-performance-rules.test.mjs
  node --test tests/rig-ui-rules.test.mjs
  npm run check
  python3 -I tools/state.py check
Done when: npm run check exits 0, state.py check exits 0, a read-back shows `## Browser and device` plus five new red flags in performance.md and the three new States rules in ui.md, decision-6 records the added defaults and sources, and CHANGELOG.md has the TASK-57 entry under `[Unreleased]`.

Decisions and defaults
  - Keep architecture.md unchanged; premature distribution and cache rules already cover structural performance.
  - Add no reviewer, agent, playbook, or route; S8, V8, and uiux-reviewer already read performance.md and ui.md.
  - Extend decision-6 with the web/device defaults and sources, because TASK-56 put the benchmark defaults and override pattern there.
  - Move the immutable cache-header clause into the client request waterfall flag, so media payload and client caching each stay in their own flag.
  - Use the web p75 page-load targets and interaction/frame budgets as defaults the plan may override, matching the existing 3% / 15% override pattern.
  - Keep citations out of the playbooks; the verified sources are web.dev Core Web Vitals, RAIL, long tasks, and layout shift plus Android vitals.
  - Record the slowest supported device class and network profile in the plan's baseline so the browser/device measurement is checkable.

Sketch
  trigger: the user asks for web-app and app performance principles and playbook updates.
  actors: orchestrator writes the plan and either writes the slices directly or delegates disjoint P and U slices; spec-reviewer reviews the plan; baseline reviewers, test-reviewer, and docs-reviewer review the change.
  artifacts: plan in TASK-57, updated performance.md and ui.md, pinning tests, decision-6, CHANGELOG entry.
  flow: plan -> spec-reviewer -> P and U -> D -> review round -> checks -> commit.
  check: npm run check and state.py check.
  on failure: a missing rule or failing check is fixed before review or reported at a stop condition; no unmeasured performance claim is made.

Review fixes applied: UI busy rule aligns to action start so performance owns the 100 ms timing; performance bullet 3 adds the plan override so decision-6 matches; test helper renamed levelTwoSection with exact heading-line matching; decision-6 splits web/native sentences and Android vitals wording; context splits web and app sources and names Android start-up time.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Plan review spec-reviewer: clean, 6 of 12 turns, 583s. Applied minor fixes: baseline records device class and network profile; Core Web Vitals p75 is page loads; skeleton clause removed from the performance flag so ui.md owns it; tests slice target headings; Done when includes CHANGELOG and decision-6. Applied user-decision defaults: extend decision-6 with the browser/device defaults and sources; move the cache-header clause into the client request waterfall flag. No must-fix.

Implemented P and U with fail-first evidence: node --test tests/rig-performance-rules.test.mjs failed 2/4 before performance.md edit and passed 4/4 after; node --test tests/rig-ui-rules.test.mjs failed 4/5 before ui.md edit and passed 5/5 after.

D1 complete: added the TASK-57 CHANGELOG entry and extended decision-6 with the browser/device defaults, override rule, sources, and rejected alternatives. npm run check passed 227 tests, tsc --noEmit clean, 0 observations; python3 -I tools/state.py check exited 0; git diff --check clean.

Review round: spec-reviewer clean (0 must-fix, 0 minor; 7 of 20 turns, 188.7s); taste-reviewer clean (0 must-fix, 4 minor; 6 of 20 turns, 292.0s); test-reviewer clean (0 must-fix, 2 minor; 9 of 20 turns, 234.5s); docs-reviewer clean (0 must-fix, 2 minor; 11 of 20 turns, 247.6s). All 8 minor findings fixed: UI busy rule aligned to action start so performance owns the 100 ms timing; test helper renamed levelTwoSection with exact heading-line matching; decision-6 web/native sentences split and Android vitals wording parallel; bullet 3 adds the plan override so decision-6 matches; context splits web and app sources and names Android start-up time; task note fail-first count corrected below. Correction to the earlier fail-first note: before the ui.md edit, tests/rig-ui-rules.test.mjs had 4 passing / 1 failing of 5, and tests/rig-performance-rules.test.mjs had 2 failing / 2 passing of 4. Post-fix checks: node --test on both files 9/9 pass, npm run check 227 tests pass with tsc clean and 0 observations, state.py check exit 0, git diff --check clean.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added browser and device performance rules to the performance and UI playbooks. `.rig/playbooks/performance.md` now sets the device/network baseline, the 75th-percentile page-load targets (LCP 2.5 s, INP 200 ms, CLS 0.1), the 100 ms feedback, 50 ms main-thread task, and 16.7 ms frame budgets with plan override, the native cold/warm start-to-first-frame rule, and five red flags for main-thread stalls, client request waterfalls and render blocking, layout shift, media payload, and retained or hidden work. `.rig/playbooks/ui.md` adds immediate busy state, layout-reserving skeletons, and optimistic rollback to the States rules. Extended `decision-6` with the defaults, override rule, source names, and rejected alternatives, added the TASK-57 CHANGELOG entry, and pinned the rules inside their sections in `tests/rig-performance-rules.test.mjs` and `tests/rig-ui-rules.test.mjs`. Verification: both test files 9/9 pass; `npm run check` passed 227 tests with `tsc --noEmit` clean and 0 observations; `state.py check` exit 0; `git diff --check` clean. Review: spec, taste, test, and docs reviewers clean after fixing all minor findings. Risks: none; the added thresholds are defaults the plan may override, and no rendered agent sources changed.
<!-- SECTION:FINAL_SUMMARY:END -->
