---
name: canary-lab-coverage
description: Read or refresh requirement coverage, map existing tests, or update requirement documents and their summary. An explicit /canary-lab-coverage runs the mapping workflow.
type: skill
---

# Canary Lab — Semantic Coverage Ledger

## Workspace Bootstrap

Once per connection, match the intended workspace to `projectRoot` in `~/.canary-lab/active-servers.json` and confirm it at `GET /mcp/health` on the recorded port. Recheck after a reconnect or workspace change. If no live entry matches, consult `~/.canary-lab/workspaces.json`; resolve ambiguity with the user. Use a temporary workspace only when explicitly named. For a registered but stopped workspace, start `npx canary-lab ui` there (do not pass `--port`), then verify the root. An empty registry needs `npx canary-lab setup`.

In the setup-installed compact profile, only `exec` is public (`mcp__Canary_Lab__exec`). Use the exact `command` value and replace the example suite, run or session with the real one. Example for this workflow:

```json
{"command":"get_feature_coverage","arguments":{"feature":"checkout"}}
```

On invalid arguments call `describe_tool` with `{"command":"<tool-name>"}` and correct the call. Use the native connector; health is the only direct HTTP request. If `exec` itself is missing on a compact connection, reconnect after `npx canary-lab setup --force`. Explicit focused/full profiles expose individual tools.

Use native elicitation for unresolved human choices. On `needs-input` with `approvalId`, show `reviewUrl` and call `wait_for_approval(approvalId)`, repeating on `still_waiting`. Without an ID, decline/cancel or stale input leaves the choice pending. Never answer the form yourself or repeat it in chat. Use the returned UI for secrets.

## Arguments

An invocation argument (`/canary-lab-coverage <suite>` — the Getting Started
guide's "Measure Coverage" card emits exactly this shape) is a suite
(feature) name in the connected workspace — go straight to its ledger.

An explicit `/canary-lab-coverage <suite>` invocation is **execution mode**,
not a read-only coverage question. After reading the ledger, the turn MUST call
a start tool: when the summary is fresh, call `start_external_coverage` even
when `state.coverage` is `"fresh"`; when the summary is stale or absent, start
and submit the summary first, then start coverage mapping. Do not stop at the
cached ledger. Starting that job is what makes the external agent's ownership
and progress visible in Canary Lab. A natural-language question such as "what
is covered?" remains read-only and may report a fresh ledger without starting
a job.

## Coverage Loop

### Freshness and connected-session updates

Canary must show current state without refreshing the browser. Read `freshness`
and the `coverageUpdate` added to related tool replies before reporting numbers
or choosing the next action. Stale, updating, unavailable or missing freshness
means the displayed measurements are historical; do not call them current.
While actively monitoring this suite, use `wait_for_feature_change(feature,
afterRevision, timeout_ms:30000)` and retain its revision. Omit the revision to
catch up after reconnecting. This reaches the agent through a tool response; it
does not promise to wake an idle Claude/Codex host.

Follow `nextAction` only within the user's task and existing launch permissions.
Documents invalidate requirements then mapping; semantic test changes, including
referenced helpers and hooks, invalidate mapping. Suite configuration does not,
and remapping does not require a later verification run. Reuse valid earlier
Flight stages. Respect `activeJobId`, its owner and any active Flight: continue
owned work, never create a competing recovery. A rejected stale-input submission
releases its job; obtain new context instead of resubmitting an obsolete answer.
After recovery, re-read the ledger. Mapping completeness, latest-run outcomes and
historical enforcement proof are separate; an old pass cannot conceal a newer
failure. Do not clear summaries, weaken tests or launch paid work just to remove
a freshness warning.

For a read-only question, report the measured state and label stale or unavailable evidence. Start jobs only for execution requests.

**Start by reading the ledger, not by regenerating it**: call
`get_feature_coverage(feature)` first and branch on `state`:

- `state.summary: "fresh"` → **skip Step 1 entirely.** The shipped/stored
  summary is current; re-running it is not just wasted work — a re-run that
  fails to echo the previous requirement ids mints fresh ones and orphans
  every existing `@req-*` tag, flipping covered requirements to untested.
  Go to Step 2. Only a read-only natural-language question may report a fresh
  mapping directly; an explicit invocation still starts Step 2.
- `state.summary` `stale`/`absent` → run Step 1 (echo the previous ids!).
- `state.coverage: "blocked"` → read the ledger's `next:` field and follow
  it — don't present a menu. When `next` reports no source doc ("Setup
  needed", `sourceDocCount: 0`), call `start_external_summary` with the
  feature and your stable `session_id`. `needs-document-discovery` means search
  the task's repositories, existing docs, and user-provided references first.
  Read contents, honor source precedence, and use clearly relevant, authorized
  documents automatically. Return `document_resolution` with `status: "resolved"`,
  `searched`, and `sources: [{path, sha256, reason}]`; hashes identify the bytes read.
  For missing material return `status: "missing"`, `searched`, `reason`; for
  ambiguous/conflicting material return that status, `searched`, `question`, and
  `candidates: [{label, sources}]` (1–5 for ambiguity, 2–5 for conflicts). Only these unresolved cases elicit input.
  Use the selected documents from the result; rejected originals remain on disk.
  When the user chooses to supply material, follow `document_source: "form"` or
  `"upload"`. Only an unsupported client asks the focused question in chat.
  Preserve previous user choices. Never invent requirements or infer them from
  code/tests without authorization. A confidence percentage is not source evidence.

For Step 1, follow [requirements summary](references/summary.md), then continue with mapping.

**Step 2 — coverage mapping** (map it YOURSELF; no local agent), after the
PRD summary exists:

1. `start_external_coverage(feature, session_id)` → returns the active requirements, the
   feature's tests (each with the spec `file` to read), and a `prompt`.
2. **Fan out the reading.** Group the tests by their `file` — never split one
   spec file across two readers, since a file's tests share fixtures that
   only make sense read together. If that leaves more than one group and more
   than a handful of tests, dispatch **one read-only subagent per group in a
   single parallel round** (up to 5 at once), each reading only its own
   files; below that, read them yourself. Give every subagent the FULL
   requirement list unchanged — the tests divide, the requirements do not,
   because a mapping judged against a subset of them is wrong rather than
   partial. Merge their answers.
3. `submit_external_coverage(jobId, mappings, unmappable)`.

- One mapping entry per test: `{testName, requirements: [ids], pathTypes:
  ['happy'|'sad'|'edge'], variants: […]}` (`file`, `rationale`, and
  `confidence` are optional).
- **Every test must come back — in `mappings` or in `unmappable`
  (`{testName, reason}`), never neither.** A submit that leaves tests
  unaccounted for is REJECTED with their names. A dropped test is
  indistinguishable from one you read and found no requirement for, so the
  ledger would score it uncovered on your silence instead of on evidence. If
  a subagent fails to return, say so in `unmappable` rather than omitting
  its tests.
- Link each `test()` to its requirement with **Playwright tags on the
  test**: `test('…', { tag: ['@req-R3', '@path-happy', '@variant-email'] },
  …)` — `@req-<id>` (repeatable), `@path-happy|sad|edge`, and
  `@variant-<value>` (which of the feature's variant-dimension values the
  test actually exercises). Tags are greppable and survive renames. (Legacy
  `// @requirement` / `// @path` comments above the test still parse as a
  migration fallback.)
- Canary writes the `@req-*`/`@variant-*` tags through its canonical
  tag-writer and recomputes the ledger (unknown ids/test names/variants
  dropped). It writes the *tag* (mapping) — never the test body — and there
  is **no** accept/reject review gate.
- No PRD summary yet → `status: "needs-summary"` (run `start_external_summary`
  first); single-flight per feature.
- Split by spec file, never by test count, and call
  `submit_external_coverage` exactly once with the merged answer.

**Step 3 — read the ledger.** After `submit_external_coverage`, you MUST call
`get_feature_coverage(feature)` before reporting; the submit response is not
the final ledger. The ledger reports per
requirement → covering tests → `gapType` (`untested` / `path-incomplete` /
`variant-incomplete` / `covered`) + coarse `coverageStatus`
(covered/partial/uncovered), a `Mapped N%` headline from `coveragePct` (fully
mapped requirements ÷ total — every declared path and variant claimed) and a
linked breadth in `mappedPct` (requirements with ≥1 test), per-test `strength`
(`strong` / `solid` / `basic` / `shallow`, graded
from each test's assertion tiers — independent of runs), `orphanTestNames`
(tests with no requirement), and the derived `state` (summary × coverage
axes + headline).

**Step 4 — act on gaps.** `untested` means no test maps to the requirement
(write one, or run the coverage engine to map an existing test);
`path-incomplete` means a declared sad/edge path has no mapped test;
`variant-incomplete` means the requirement spans variant values no mapped
test exercises (test the missing variant, or add the `@variant-*` tag to a
test that already does); a `shallow` test only reaches a weak assertion tier
(write a stronger check — e.g. a browser confirming the real external effect
rather than an app log); an orphan test needs a `@req-*` tag. The UI's
full-screen Coverage dialog shows the same data — both surfaces read the
same computation.

## Guardrails

- Generate one `session_id` before the first external start call and pass that
  same value to `start_external_summary` and `start_external_coverage` for the
  whole conversation. The submit calls take their `jobId`, not `session_id`.
- New tests belong to the `canary-lab-author` skill/profile; this profile maps and measures.
- Proving coverage takes a run — `canary-lab-run` (or a flight) records the run the `proven` axis reads.
- The time axis reads run records, never a stored opinion: a `proof-stale` requirement is cleared by a green run, a `wording-ahead` one by matching tests passing after the wording change, a `tests-weakened` one by restoring the assertion.

Broken document links are repaired before source discovery: the owning command elicits the moved file's new path on the Canary server. On `document-relinked`, retry that command with the same arguments. Keep the symlink and existing baseline; never omit the missing source or create recovery copies. Cancel/decline leaves work pending. Unsupported clients use Relink in the returned Canary UI.

For run-backed evidence, report `provenPct` with its `provenRunId` when available. The latest-run failed or unexecuted cells and historical `enforcement` states answer different questions; name the source run and report the returned values.
