---
name: cl_ws-driven-state
description: Wire a Canary state producer to its consumers through the owning store, shared events, or file watches. Pair with cl_live-state-sync for recovery.
metadata:
  internal: true
---

<!-- GENERATED FROM .claude/skills — DO NOT EDIT.
     Run `npm run gen:skills` after editing the source skill (the build does this too). -->

# WS-Driven State — Every Mutation Emits an Event

If the server already emits the event and only the client fails to react →
`cl_live-state-sync`.

The product requirement is **no manual refresh**. Push is the fast path, backed by
automatic recovery in `cl_live-state-sync`. When an authoritative fact changes,
publish through its owning store/event bridge or the shared writer, then refresh
every dependent consumer. A listener that updates only test source does not update
the coverage ledger derived from those tests.

Forgetting this is the primary cause of "I had to refresh to see X."

## The full event chain

```
Authoritative change (route / job / MCP tool / watched file / run result)
  → owning store bridge or shared writer publishes the change
      ├─ Browser: WorkspaceEventBus (apps/web-server/src/shared/workspace-events.ts)
      │   → apps/web-server/src/shared/ws/workspace-stream.ts broadcasts JSON
      │   → apps/web/src/shared/api/workspace-socket.ts parses the frame
      │   → apps/web/src/shared/state/use-workspace-data.ts invalidates affected topics
      │   → every dependent reader refetches → component renders current state
      └─ Agent: supported notification / wait / change-read path
          → connected workflow receives relevant changes with missed-change recovery
```

Trace agent delivery separately from the browser WebSocket. Reuse existing task
streams/store bridges where they own the state; do not add duplicate publishers.
For direct filesystem or linked-source edits, cover the actual observed path and
recover missed events. Reconnect/resync and bounded reconciliation are required
where a dropped signal could otherwise leave a consumer stale indefinitely.

## Wire and verify

1. Identify the authoritative write and the affected open readers, including derived coverage, freshness and the active agent. Include REST, MCP, jobs, standalone runs, filesystem saves and linked targets where applicable.
2. Inspect the shared `WorkspaceEvent` union in `shared/workspace-events.ts`. Both server and browser import it. Prefer an existing scoped event or task stream. Add a new type to the shared contract only when necessary.
3. Publish after persistence through the owning store bridge or shared writer. Check existing bridges in `server.ts` before adding a publisher. A persisted failure is also a state change. A failed write cannot announce success.
4. Follow the event through `workspace-socket.ts` and the actual invalidation subscriber to every affected reader. Preserve selection and uncommitted form input. For agents trace the revisioned tool response or bounded wait independently.
5. Verify through a second writer with the original view and agent workflow already open, then disconnect and reconnect. Use `cl_live-state-sync` for consumer recovery and acceptance. A passing publish spy alone covers only step 3.
