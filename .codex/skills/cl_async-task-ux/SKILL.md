---
name: cl_async-task-ux
description: Design a durable Canary background job. Use for start, single-flight admission, progress, reopen, and restart recovery.
---

<!-- GENERATED FROM .claude/skills — DO NOT EDIT.
     Run `npm run gen:skills` after editing the source skill (the build does this too). -->

# Canary Lab Async-Task UX

Long-running work (agent runs, multi-second generation, double-boot verification)
must NOT block a REST handler or freeze the UI. Canary models it as a **background
job**: start returns immediately, the job persists to disk, connected consumers observe it, and
a server restart recovers it. Get this contract right by copying an existing impl —
don't invent a new lifecycle.

## Reference implementations

| Subsystem | Store | Runner / lifecycle |
| --- | --- | --- |
| Verified Coverage jobs | `apps/web-server/src/features/coverage/logic/coverage/jobs/store.ts` | `…/jobs/runner.ts` (`startCoverageJob`) |
| Port-ification | `apps/web-server/src/features/portify/logic/runtime/store.ts` | `…/portify/*` + `src/features/portify/routes/portify.ts` |

Coverage jobs are the smallest complete example — read those two files first.

## The five-part contract

1. **Non-blocking.** The start endpoint validates input, creates a `running`
   manifest, kicks off the work *detached* (no `await` on the driver), and returns
   promptly with the manifest. Coverage returns `202`; Portify currently returns
   `200`. The driver streams progress into the manifest and
   flips it to `done` / `failed` when it settles.
2. **Persistent.** State lives in a file-backed store (`<logs>/<kind>/<id>/…json`
   + an `index.json`), never only in memory. The coverage store uses the shared
   `FileBackedTaskStore`; its `save()` writes atomically (tmp + rename) then
   emits a `changed` event (the WS/poll push point). Reads come
   straight off disk so a fresh process sees history.
3. **Recoverable.** On server boot, call `store.reconcileInterrupted(now)` to flip
   any job left `running` by the dead process to `aborted` — otherwise it shows as
   live forever AND wedges the single-flight lock. Wire this next to the other
   store reconciles in `server.ts`.
4. **Re-openable.** Status is a pure read of the manifest by id plus a list
   endpoint (`GET /api/coverage/jobs/:jobId` and
   `GET /api/features/:name/coverage/jobs` for coverage; `GET /api/portify/:workflowId`
   and `GET /api/portify` for Portify). The dialog/pill re-attaches to a
   running job by polling that id — closing the UI never kills the work.
5. **Server-side single-flight.** The guard is on the START path, keyed on the
   real identity (e.g. `feature + kind`): `store.activeFor(...)` → throw a typed
   conflict (`409`). **UI disabling is cosmetic, never the guard** — two tabs, an
   agent, and the UI all hit the same on-disk index, so the server must be the lock.

## Dual-surface parity

Every async capability ships on BOTH the UI (REST) and MCP, against the same store
(see `cl_add-mcp-tool`). Start + poll + list at minimum; accept/reject-style
follow-ups if the job parks for human input. MCP tools may construct a fresh store
for reads over the same `logsDir`. Route writes through the owning store or shared writer so connected consumers receive its events. An atomic file rename alone does not serialize competing admission decisions.

Exercise two competing starts, close/reopen the view, and restart mid-job. Verify the retained outcome, ownership, and a subsequent eligible start. Use `cl_live-state-sync` for missed updates.
