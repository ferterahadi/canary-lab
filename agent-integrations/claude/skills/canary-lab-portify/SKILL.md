---
name: canary-lab-portify
description: Make a Canary Lab suite safe to run concurrently using injectable ports. Inspect, revise, save, or remove its verified port overlay.
type: skill
---

# Canary Lab — Portify (Concurrency-Readiness)

## Arguments

An invocation argument (`/canary-lab-portify <suite>` — the Getting Started
guide's "Enable Parallel Runs" card emits exactly this shape) is a suite
(feature) name in the connected workspace — start the loop on it directly.
The demo's "start two copies / confirm both work" step IS the double-boot
Canary runs automatically for declared injection, or on submit after edits — do not try to boot two copies yourself (those tools
are not in this profile); your job is the edits, then relaying the proof.

## Workspace Bootstrap

Once per connection, match the intended workspace to `projectRoot` in `~/.canary-lab/active-servers.json` and confirm it at `GET /mcp/health` on the recorded port. Recheck after a reconnect or workspace change. If no live entry matches, consult `~/.canary-lab/workspaces.json`; resolve ambiguity with the user. Use a temporary workspace only when explicitly named. For a registered but stopped workspace, start `npx canary-lab ui` there (do not pass `--port`), then verify the root. An empty registry needs `npx canary-lab setup`.

In the setup-installed compact profile, only `exec` is public (`mcp__Canary_Lab__exec`). Use the exact `command` value and replace the example suite, run or session with the real one. Example for this workflow:

```json
{"command":"start_external_portify","arguments":{"feature":"checkout","session_id":"<session>"}}
```

On invalid arguments call `describe_tool` with `{"command":"<tool-name>"}` and correct the call. Use the native connector; health is the only direct HTTP request. If `exec` itself is missing on a compact connection, reconnect after `npx canary-lab setup --force`. Explicit focused/full profiles expose individual tools.

Use native elicitation for unresolved human choices. On `needs-input` with `approvalId`, show `reviewUrl` and call `wait_for_approval(approvalId)`, repeating on `still_waiting`. Without an ID, decline/cancel or stale input leaves the choice pending. Never answer the form yourself or repeat it in chat. Use the returned UI for secrets.

## Portify Loop

1. Port-ify it YOURSELF (no local agent): `start_external_portify(feature, session_id)` sets up scratch worktree(s) and returns `targets[]` (edit paths) + `configPath` + instructions. If status is `verifying`, POLL `get_portify` before editing or submitting: Canary is checking declared injection. Otherwise edit the listeners IN PLACE to read an injected port, declare the matching `ports` slots in the config, then `submit_external_portify(workflowId)` — Canary boots the stack twice concurrently to verify. After submit, poll `get_portify(workflowId)` every ~15s until status is `ready-to-save` or `editing`. On `editing` the double-boot FAILED and `get_portify` carries a `prompt` — the retry playbook — next to `verification.failureDetail`: follow it (a `baseline-boot-failed` verdict means the app's own SOLO boot is broken, so ports are NOT the blocker; `concurrency-failure` means some listener still binds a hardcoded port — very often a NON-HTTP one: gRPC, WebSocket, raw TCP, a metrics/admin port — or the two boots race on a shared build dir), fix the worktree, and `submit_external_portify` again; re-edit + re-submit is unbounded. On `failed` or `aborted` report the terminal result and stop polling. On `ready-to-save` with save already authorized call `save_portify(workflowId, confirm: true)` — UNLESS the human wants a CHANGE first, in which case call `revise_external_portify(workflowId, feedback)`: it reopens the SAME verified worktree at `editing` and returns a `prompt` restating the constraints, so your prior edits survive. Never `cancel_portify` to make a change — that discards verified work and you start from scratch. `get_portify(workflowId)` also re-reads status + the verification result on demand (diff omitted by default; `includeDiff: true` inlines it). `cancel_portify(workflowId, confirm: true)` discards it. **After saving, relay the proof**: the `verification` on `get_portify` records the concurrent double-boot that passed — tell the user both copies booted concurrently (that is the "confirm both work" evidence), not just that an overlay was saved.
2. One workflow PER FEATURE (a second start on the same feature is a 409). A 409 saying a verified review is **"parked awaiting save/cancel"** means an earlier workflow (a GUI session, or one that survived a server restart) already verified this feature and is waiting for its save/cancel decision — the error names its `workflowId`: `get_portify` it, show the user its diff/verification, then call `review_portify(workflowId)` to elicit save, revise, or discard; follow its chosen command. Only ask in chat when elicitation is unavailable; never start a second workflow around it. DIFFERENT features port-ify concurrently up to a resource cap, so to portify several features at once, if your client supports subagents, fan out a subagent per feature — otherwise portify features one at a time. At capacity `start_external_portify` returns a 429 — poll `get_portify` on an in-flight workflow (or `list_portify_status`) until one saves/cancels, then retry. The GUI shows each live on the suite's Flight page (Parallel readiness stage) — that view is read-only while this client drives; the user monitors there, you act here. `list_portify_status` shows which features are portified. If `start_external_portify` returns `type: "getting_started_busy"`, a Getting Started demo already owns the workspace — follow the active target it returns; do not start another workflow. Within ONE feature that has multiple repos, FAN OUT the per-repo edits: **one subagent per repo in a single parallel round** (up to 5 at once), each editing only its own worktree path. Then do the SHARED files yourself, once — the feature config and the envsets are single files every repo's slots land in, so concurrent writers clobber each other — and submit once. Treat a subagent that reports nothing as unfinished, not as a repo with no listeners: the double-boot catches a missed listener only when it binds eagerly and dies loudly on the clash.
3. Already env-driven? If the repo ALREADY reads injected ports (e.g. it was portified for another feature, or the listeners are committed env-driven), no source edit is needed — if the matching `ports` slots already declare injection, Canary starts verification immediately; POLL `get_portify`. Otherwise declare the slots and `submit_external_portify`. The double-boot still verifies the concurrent boot, and save records an EMPTY overlay (a no-op at run time). An empty diff is only rejected when the boot also fails (the listeners genuinely don't read the injected ports yet).
4. Borrowed start: if ANOTHER feature already saved an overlay for the same app, Canary pre-applies that patch into your scratch worktree at setup, and the returned `instructions` list the exact `ports` slots that feature declared. START from that list rather than re-deriving it from the diff — then check it against the start command(s) THIS feature boots and add a slot for any listener they expose that the list misses (a differently-booted stack can bind a port the other feature never did). If this feature ALREADY declares every listed slot there is nothing to edit at all: Canary starts the double-boot itself, the instructions say so, and you POLL `get_portify` instead of submitting (submit 409s while that boot is in flight). Otherwise review the edits, declare the slots, then submit. The borrowed lines are captured into THIS feature's own overlay, so it stays self-contained.
5. Saving captures the verified edits as an EPHEMERAL OVERLAY under `features/<feature>/portify/` — nothing committed or merged, so the product repo stays pristine; each run applies the overlay into a fresh per-run worktree (disjoint ports) before boot and reverse-applies at teardown. If the overlay later stops applying (the repo moved under it), the run fails loudly asking you to re-portify (`start_external_portify`, or the GUI).
6. Undo it: `remove_portification(feature, confirm: true)` reverts the feature config (the declared `ports` slots + `${port.x}` health-check rewrites, restored from the snapshot saved with the overlay) and deletes the overlay, so the feature is no longer portified. Re-run `start_external_portify` (or the GUI) to redo.

## Guardrails

- If a full Flight starts while this standalone workflow is active, the Flight adopts this same workflow when it reaches Parallel setup; do not start a replacement.
- Keep the same `session_id` for the whole conversation.
- Edit only inside the returned scratch worktree paths — never the user's checked-out product repo.
- Parallel setup belongs to Canary during a Flight. On a legacy `external-work` portify checkpoint, release it with `respond_flight_checkpoint(flightId, choice: "run-internally")` and surface the Report. Never edit, submit, save, or cancel that workflow yourself.
- Use `review_portify` only when a standalone review needs a user decision; do not ask again when the user already authorized the action. Flight-owned reviews use `respond_flight_checkpoint` instead.
- Save/cancel/remove are confirm-gated; pass the confirmation only when the user asked for that action.
