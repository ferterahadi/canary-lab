---
name: canary-lab-verify
description: Check a deployed, staging, or already-running target with Canary Lab, or run a saved Verify configuration. Reports the result without a repair loop.
type: skill
---

# Canary Lab — Environment Verification

## Arguments

An invocation argument (`/canary-lab-verify <suite>`) is a suite (feature) name
in the connected workspace. Use it directly, then choose the **Local app** or
**Deployed environment** flow below from the target the user named. If the suite is unspecified, use `list_features` when needed to identify candidates. Ask which suite only when the intended target remains ambiguous.

## When to choose Verify

Choose Verify, not `start_run`, whenever the target is a deployed, staging or
live host the suite does not boot. A run boots the suite's services from its
repos and its repair cycle edits that local code; a remote deployment never
reads it, so a run there can only "pass" by changing the test. If `start_run`
returned `type: "verify_instead"`, its `targetOrigins` identify the deployed hosts. If Run returned `remote_target_requires_choice` instead, resolve the human choice there first. Use a saved config, or
create one and take the target URLs from the user — never copy them in from the
envset on your own.

## Workspace Bootstrap

Once per connection, match the intended workspace to `projectRoot` in `~/.canary-lab/active-servers.json` and confirm it at `GET /mcp/health` on the recorded port. Recheck after a reconnect or workspace change. If no live entry matches, consult `~/.canary-lab/workspaces.json`; resolve ambiguity with the user. Use a temporary workspace only when explicitly named. For a registered but stopped workspace, start `npx canary-lab ui` there (do not pass `--port`), then verify the root. An empty registry needs `npx canary-lab setup`.

In the setup-installed compact profile, only `exec` is public (`mcp__Canary_Lab__exec`). Use the exact `command` value and replace the example suite, run or session with the real one. Example for a deployed target:

```json
{"command":"list_verification_configs","arguments":{"featureId":"checkout"}}
```

On invalid arguments call `describe_tool` with `{"command":"<tool-name>"}` and correct the call. Use the native connector; health is the only direct HTTP request. If `exec` itself is missing on a compact connection, reconnect after `npx canary-lab setup --force`. Explicit focused/full profiles expose individual tools.

Use native elicitation for unresolved human choices. On `needs-input` with `approvalId`, show `reviewUrl` and call `wait_for_approval(approvalId)`, repeating on `still_waiting`. Without an ID, decline/cancel or stale input leaves the choice pending. Never answer the form yourself or repeat it in chat. Use the returned UI for secrets.

## Verification Loop

**Local app** ("verify a running app" — the target is this workspace's own app, not a remote URL):

1. `boot_services(feature)` boots the app's services and HOLDS them (no tests yet). Note the returned `runId` — it is the `bootRunId` everything below needs.
2. Poll `get_run(bootRunId)` until every `manifest.services[]` entry is `status: "ready"` (a `failed`/`timeout` service means the app itself won't start — report it; `abort_run` tears the boot down). Build `targetUrls` from the services: one entry per service, keyed by service name, valued with the **origin** of its `healthUrl` (scheme + host + port, no path).
3. `execute_verification` with `featureId`, `targetUrls`, `playwrightEnvsetId: "local"` and `bootRunId`. Passing `bootRunId` is required — without it the held boot session itself trips the active-run collision check (409 "Another execution is running"); with it, Canary tears the boot down as the verification starts. Then continue at the polling step below.

**Deployed environment** (staging/production URLs):

1. `list_verification_configs` requires `{"featureId":"<suite>"}`. Inspect the matching saved target with `get_verification_config(featureId, configId)` if needed. In the UI, "Playwright" names which env file the specs run with and "Services" names the health-check targets — keep those domain labels when relaying. A config whose URLs contain `replace.invalid` is a scaffolded placeholder — never execute it as-is; update it with real URLs first (or use the Local app flow above).
2. Create or adjust a config with `create_verification_config` / `update_verification_config` — a config binds a feature to a target environment (base URLs, env set, health-check expectations). If target URLs are missing, omit `targetUrls` from the create/update call: it requests them through elicitation before saving. Only ask in chat when the tool reports elicitation unavailable. Never invent target URLs.
3. `execute_verification` starts the verification run. `featureId` is required; pass either a saved `configId`, or ad-hoc `targetUrls` + `playwrightEnvsetId`. It returns an `executionId`.

**Both flows**: if `execute_verification` returns `type: "getting_started_busy"`, a Getting Started demo already owns the workspace — follow the active target it returns; do not start another workflow. While the verification runs, the user can watch it live in the Canary Lab UI on the suite's Flight page (Test Run stage, in verify mode) — that view is read-only while this client drives.

**Both flows end the same way**: poll `get_verification_result(executionId)` for the outcome; if it is still running, wait ~10s and call it again — stop once it reaches a terminal status. Report the result's `status`, and on failure the pass/fail counts in the result (`diagnostics.summary` / `diagnostics.failedTests` — there is no `counts` field on a verify result). There is no heal claim here — a failure is a finding to report (and possibly a `canary-lab-run` follow-up locally), not something to fix against the target environment. Only request `abort_run` for a held boot session when the user asks; its human confirmation form must be accepted (without forms, use Stop in the Run panel) (the `bootRunId` hand-off above tears it down automatically).

## Guardrails

- Keep the same `session_id` for the whole conversation.
- Never point a verification at production endpoints the user didn't name explicitly.
- Verification results are evidence about the deployed environment; don't edit app code or tests in response — hand findings to the user (or switch to `canary-lab-run` for a local repair loop if they ask).
