---
name: canary-lab
description: Start, follow, stop, or resume a Canary Lab Flight. Use for /canary-lab or end-to-end evaluation of a repo or configured suite, through a downloadable Report.
type: skill
---

# Canary Lab — Flight

Use Flight for an end-to-end request, including an explicit `/canary-lab` targeting coverage. Follow an existing flight with `get_flight(flightId)`. A status question is read-only.

## Workspace Bootstrap

Once per connection, match the intended workspace to `projectRoot` in `~/.canary-lab/active-servers.json` and confirm it at `GET /mcp/health` on the recorded port. Recheck after a reconnect or workspace change. If no live entry matches, consult `~/.canary-lab/workspaces.json`; resolve ambiguity with the user. Use a temporary workspace only when explicitly named. For a registered but stopped workspace, start `npx canary-lab ui` there (do not pass `--port`), then verify the root. An empty registry needs `npx canary-lab setup`.

In the setup-installed compact profile, only `exec` is public (`mcp__Canary_Lab__exec`). Use the exact `command` value and replace the example suite, run or session with the real one. Example for an existing suite:

```json
{"command":"start_flight","arguments":{"feature":"checkout"}}
```

On invalid arguments call `describe_tool` with `{"command":"<tool-name>"}` and correct the call. Use the native connector; health is the only direct HTTP request. If `exec` itself is missing on a compact connection, reconnect after `npx canary-lab setup --force`. Explicit focused/full profiles expose individual tools.

Use native elicitation for unresolved human choices. On `needs-input` with `approvalId`, show `reviewUrl` and call `wait_for_approval(approvalId)`, repeating on `still_waiting`. Without an ID, decline/cancel or stale input leaves the choice pending. Never answer the form yourself or repeat it in chat. Use the returned UI for secrets.

## Start or resume

- Configured suite: `start_flight` with `feature` and optional `coverage_target` (0–100). Canary reuses durable evidence.
- New repo(s): pass absolute `repoPaths` and the user's `description`. In `/canary-lab flight-app "checkout"` the bare directory resolves under the selected workspace. If missing, clarify; never substitute a different checkout.
- Use stable `session_id` and `conversation_name` on start/resume; supply `external_session_url` only for this actual chat. Omit `client_kind`. MCP defaults to external stage production; choose `internal` for an explicitly hands-off Flight. Canary validates every stage.
- Resume by `feature` with no new repos or description. For a requested stage restart, `from_stage` resets dependent artifacts; `redo: true` resets all stages and can replace repos, intent and agent. Explain the affected evidence before a destructive restart. Re-entering Tests & coverage or Test run keeps Parallel setup; re-entering Parallel setup keeps the run and Report. Report re-entry keeps completed archives. Pass `feedback` on a rejected attempt. Use non-destructive resume when sufficient.
- Autopilot answers safe defaults. Use `autopilot: false` to supply conversation requirements at the document checkpoint. Write them with `write_feature_doc` before answering `continue`. After an empty collection, supply sources or concrete new feedback.
- On `getting_started_busy` follow the returned owner. Do not start a separate coverage, portify, or run workflow alongside a Flight.

## Follow the returned state

Read `get_flight(flightId)` and its `next`. Apply the first matching case. For a status-only request, report what you found and stop.

| State | Action |
| --- | --- |
| User asks to stop | `pause_flight(flightId)` for a resumable stop. `abort_flight(flightId, confirm: true)` abandons the attempt. `stop_flight_agent` stops only the current agent and parks the failed stage. |
| User-paused or aborted | Discard pending external results. Explain the stop. Resume a user-paused Flight only on request; an aborted attempt requires an explicitly requested redo. |
| Legacy external portify checkpoint | Release with `respond_flight_checkpoint(flightId, choice: "run-internally")`; return the Report. Server owns Parallel setup. |
| `links.evaluationZip` available | Surface the downloadable Report and its recorded verdict. Parallel setup can continue in the background. |
| `external-work` checkpoint | Read [external work](references/external-work.md) before acting. Complete the pinned task and recheck ownership/token immediately before submit. On takeover stop writers and release. |
| Human checkpoint | Request elicitation with `respond_flight_checkpoint(flightId)`. Use a supplied choice only if already authorized and offered. For broken source links use the returned relink flow, then retry the same command. |
| Running or queued | Follow with `get_flight` about every 20 seconds. Queued work starts automatically; do not resume it early. |
| Stage failure or server restart | Read the reason and current attention. Resolved means previous failure is historical; unavailable means re-read before recovery. Fix an actionable cause within scope, preserve uncommitted work, then resume when requested or already driving recovery. |
| Done or failed without a Report | Report the final state and the missing artifact or failure. |

During active monitoring, read `coverageUpdate` or catch up with `wait_for_feature_change` using the suite and last revision. Keep stale measurements labelled. The UI monitors external work; act through the driving connector.
