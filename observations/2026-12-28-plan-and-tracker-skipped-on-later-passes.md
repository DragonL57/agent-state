+++
title = "Plan node and tracker skipped on later harness revision passes"
date = 2026-12-28
targets = ["framework/workflow.md", "framework/design.md"]
kind = "correction"
status = "open"
+++

## What happened

On the first playbook implementation pass, the session wrote a short plan in chat before the first edit and used the `todo` tracker. On the later harness-design revision, human writing revision, host skill install, and holistic deduplication passes, edits started without writing a plan naming files, changes, checks, defaults, and stop conditions, and without creating or updating the tracker. The owner called this out directly.

## The generalizable rule

Every code or contract change run starts at the Plan node with a written plan and an active tracker before the first edit, even when it continues work already in progress in the same session. Treat a new request or a new subsystem pass as a new run through Resume and Plan. Do not rely on an earlier plan to cover later edits.

## Proposed change

The rule already has canonical homes in `framework/workflow.md` → Plan, `framework/design.md` → "Model the flow first", and `/home/thelong/.pi/agent/AGENTS.md` → Workflow → Plan. No wording change is needed. A runtime check that detects the first edit of a code-work run with no active plan or tracker would enforce this at the tool boundary; that is a proposed extension change, not landed here. Record pending harness work in `~/.pi/agent/HARNESS.md` → Open and active run steps in the `todo` tracker.

## Evidence

- Owner correction: "please track this properly but why did you dont create a plan and tracker before executing?"
- Existing rule: `/home/thelong/.pi/agent/AGENTS.md` → Workflow → Plan says to write one short plan naming files, change in each, check, defaults, and stop conditions before the first edit.
- No task code exists in the project tracker for this session, so this entry does not invent one.
