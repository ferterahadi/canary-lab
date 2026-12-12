---
name: cl_live-state-sync
description: Repair stale open views or connected agents. Verify automatic delivery, derived state, and recovery after missed updates.
metadata:
  internal: true
---

<!-- GENERATED FROM .claude/skills — DO NOT EDIT.
     Run `npm run gen:skills` after editing the source skill (the build does this too). -->

# Live State Sync — keep every consumer current

Read `cl_ws-driven-state` for the producer and event wiring. This skill covers
the consumers and their recovery. These are acceptance requirements; they do not
claim that every existing surface already satisfies them.

## 2026-09-17 — Every affected open view updates without user action

- **Rule:** Canary must display the current authoritative state while the view
  stays open. Never require a browser refresh, closing/reopening a dialog,
  restarting Canary, or a new user command to reveal a change. This applies to
  every state change, not only the feature's main happy path.
- **Why:** The user relies on Canary to notice changes. Making the user discover
  stale information or remind each agent about reactivity breaks that promise.
- **How to apply:** Trace each changed fact from its producer through every
  dependent view and agent consumer. Correct persistence and one refreshed panel
  do not establish that the feature is live. Treat a missing dependency as a
  defect, not an acceptable workaround or a low-value exception.

Account for all writers: GUI actions, MCP tools, internal/external agents, direct
file saves/additions/deletions, linked-source edits, and standalone run results.
File-backed inputs need change detection for the actual source, including linked
targets. If a connection or read fails, show disconnected/stale/error state and
recover automatically; do not silently present old data as current.

Derived data has its own dependencies. For coverage, inspect at least:

| Changed fact | Consumers that must update |
| --- | --- |
| Selected source document or linked target | Source text, summary/mapping freshness, affected requirements, actionable stale-state notice |
| Test added/deleted, body or tags edited | Test roster/count, expanded source, mapping/path gaps, depth, proof freshness |
| Run summary or lifecycle changes | Latest result, path pass/fail/not-run cells, proof provenance, requirement detail and headline |
| Summary/mapping job or external workflow changes | Job progress, generated documents, ledger, Flight stage evidence, connected workflow |

Automatic detection/refetch does not itself regenerate requirements, infer new
tags, or rerun tests. When recovery needs such work, show a clear action routed to
the earliest invalid stage: changed documents need requirements then mapping;
stale mappings need mapping. Honour existing workflow ownership and launch policy,
reuse valid earlier stages, and avoid duplicate Flights. Do not report a
notification/action as implemented until its source and click path are verified.

## 2026-09-17 — Connected agents receive relevant changes

- **Rule:** A connected Claude/Codex workflow must have a supported way to learn
  that relevant documents, tests, coverage, run outcomes, or required actions
  changed, without the user copying updates into chat or reconnecting the client.
- **Why:** The agent makes decisions from the same changing workspace as the UI;
  stale context can send it down the wrong workflow or report obsolete evidence.
- **How to apply:** Identify the target client and its actual delivery capability.
  Use supported MCP notifications/subscriptions or a bounded wait/change read
  with a cursor; provide missed changes in the next relevant tool response when
  unsolicited delivery is unavailable. Keep a recoverable revision/snapshot so
  reconnects and missed signals catch up. Expose suite/run identity, what changed,
  freshness and the supported next action; coalesce duplicate/no-op updates.

UI WebSocket delivery does not prove agent delivery. A transport notification
also does not prove that Claude/Codex received it in model context or can wake an
idle turn. Verify the actual client-visible response/wait path, name unsupported
capabilities honestly, and document the fallback. Receiving new state does not
authorize the agent to start unrelated work or an unrequested rerun.

## Recover a missed update

When a manual refresh fixes the view, trace the derived reader as well as the write. Workspace broadcasts have no replay. Use the owning task stream or a revisioned snapshot for catch-up on reconnect. If a task stream signals activity before a needed field appears, refetch while waiting for that field and stop once it arrives. Preserve newer responses, selections, and pending edits.

## Verify the transition, not just the persistence

The trap that let this ship: claiming "it'll swap live" after only confirming the
state was *persisted* (and that a refresh showed it). Those prove the write path, not
the live path. The live transition is a separate behaviour and must be observed
separately — watch it flip *while the job runs*, without reloading.

For each changed producer/consumer, keep the view or agent session open, change
the authoritative input from another writer, and assert the dependent values
update without remounting, navigating, refreshing, or a compensating manual read.
Exercise missed-event/reconnect recovery and a late response that must not
overwrite newer state. For coverage, include direct docs/tests edits and a new
standalone run result, not only a coverage-job completion. A test asserting only
that `publishWorkspaceEvent` was called cannot prove any of these transitions.

Keep evidence labels precise during updates: mapped/covered is separate from
latest-run pass/fail/not-run. Historical proof must name its source run and must
not masquerade as the latest result. Do not display guessed success while waiting
for authoritative evidence.

If you genuinely can't observe the live path locally (the wire needs the
`canary-apply` cycle — see [[cl_verify-changes]] Tier 3), **say it's unverified**
rather than asserting it works. "Persisted + works on refresh; the live swap I
couldn't exercise here" is the honest report.

For publishing through the owning store or a file watcher, use `cl_ws-driven-state`. For the scope and live verification environment, use `cl_verify-changes`.
