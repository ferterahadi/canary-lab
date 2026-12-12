---
name: canary-lab-export
description: Export a terminal Canary Lab run as an evaluation archive. Accepts a suite name or exact run ID, including failed or aborted runs.
type: skill
---

# Canary Lab — Evaluation Export

## Workspace Bootstrap

Once per connection, match the intended workspace to `projectRoot` in `~/.canary-lab/active-servers.json` and confirm it at `GET /mcp/health` on the recorded port. Recheck after a reconnect or workspace change. If no live entry matches, consult `~/.canary-lab/workspaces.json`; resolve ambiguity with the user. Use a temporary workspace only when explicitly named. For a registered but stopped workspace, start `npx canary-lab ui` there (do not pass `--port`), then verify the root. An empty registry needs `npx canary-lab setup`.

In the setup-installed compact profile, only `exec` is public (`mcp__Canary_Lab__exec`). Use the exact `command` value and replace the example suite, run or session with the real one. Example after resolving the terminal run:

```json
{"command":"start_external_evaluation_export","arguments":{"runId":"<run-id>","session_id":"<session>","language":"English"}}
```

On invalid arguments call `describe_tool` with `{"command":"<tool-name>"}` and correct the call. Use the native connector; health is the only direct HTTP request. If `exec` itself is missing on a compact connection, reconnect after `npx canary-lab setup --force`. Explicit focused/full profiles expose individual tools.

## Arguments

An invocation argument (`/canary-lab-export <suite-or-run-id>`) is either a suite
(feature) name or an exact run ID. The Getting Started guide supplies a suite;
`canary-lab-run` hands off the terminal run's ID. Try `get_run(argument)` first:
if it finds a run, export that exact run. Only a `run not found` result means the
argument should be treated as a suite and resolved with `list_runs(feature)`. On a transport timeout retry the same read after connection recovery; preserve the requested ID. If it still times out, report the connection blocker and stop before creating an export.

## Export Loop

1. After resolving a terminal run (passed, failed, or aborted), call `start_external_evaluation_export` with `runId`, a stable `session_id` and the requested language. If the user asks to export a failed or aborted run as-is, preserve that status in the report instead of trying to heal first. When the argument is a feature instead of a run, `list_runs(feature)` finds the candidates: pick the **newest terminal run that actually ran tests** — `executionType` `run` (or `verify`), never `boot` or `benchmark` (a fresh workspace ships one aborted boot session, which has no test results; the server rejects exporting it). If the feature has no such run yet, do NOT export anything — tell the user the suite has to run first (`canary-lab-run` / `start_run`), or offer to run it.
2. `start_external_evaluation_export` does not embed the run snapshot — reuse the exact run lookup from resolution, or call `get_run(runId)` if you only have a list entry. Use the returned `reportSchema` to write the evaluation report/archive wording in this client. If it returns `type: "getting_started_busy"`, a Getting Started demo already owns the workspace — follow the active target it returns; do not start another workflow. While you author, the user can watch the export live in the Canary Lab UI on the suite's Flight page (Evaluation report stage) — that view is read-only while this client drives.
3. Call `submit_external_evaluation_export` with the `taskId` returned by `start_external_evaluation_export` (`task.taskId`), plus either `textSlots[]` or `rewrite`. If you submit a `rewrite`, `rewrite.cases` must keep the **exact count and order** of the template's `cases[]` — one case per run entry; **never merge, dedupe, or drop** skipped or duplicate run entries (prefer editing `textSlots[]`, which keeps the count correct automatically). The result includes an `evaluation` digest (featureTitle, summary, per-case title + confidence) — **relay it to the user in chat**; don't just say it's available in the UI.
4. A completed `submit_external_evaluation_export` returns `archivePath`, the exact absolute path of the zip Canary Lab already wrote. Relay that path directly. Use `get_evaluation_export` or `list_evaluation_exports` to recover status and the same path. Do **not** end with `npx canary-lab export download` or ask the user to fetch the file when `archivePath` is present. Call `download_evaluation_export` only when the client cannot access the server filesystem and the user explicitly needs the archive bytes. Canary Lab stores the artifact, but it does not rewrite, translate, or generate the report with an internal agent for external exports.
5. Completed tasks may include `certificate` (a digest) and `certificatePath`. Older exports can lack both; report only the available evidence. This internal behavior certificate is stored separately from the downloadable archive. Relay `certificate.statement` and every line of `certificate.notProven` as written: the recorded test copy, assertion strength, and run verdict have limits, including that absence of weakening is not proven. `get_evaluation_export` returns the digest and path; `download_evaluation_export` can return the full sidecar through MCP.
6. End with the exact `archivePath` and say that the ZIP contains `evaluation.html` and captured videos where available. Opening the report is the review step the export exists for.

## Guardrails

- Keep the same `session_id` for the whole conversation.
- Never heal or re-run just to make an export look better — export the run the user named, status preserved.
