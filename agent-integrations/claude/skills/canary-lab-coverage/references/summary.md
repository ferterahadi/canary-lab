**Step 1 — PRD summary** (only when stale/absent; author it YOURSELF; no local agent):

Choose one stable `session_id` before the first start call and reuse it for
both externally driven jobs in this conversation.

1. `start_external_summary(feature, session_id)` → first follow any
   `needs-document-discovery` result, including for linked or changed documents.
   Once sources are resolved, it returns a `jobId`, selected source-doc paths,
   the previous requirement ids to PRESERVE, and a `prompt`.
2. Read each doc in the returned paths; extract the testable requirements.
3. `submit_external_summary(jobId, requirements[, variantDimension])`.

- Follow the returned `prompt`'s schema exactly: every requirement needs
  `title`, `text`, and `pathTypes` (`kind`, `happyPath`, `unhappyPath`,
  `variants`, `variantsNA`, `strictnessLadder` are optional; echo a prior
  requirement `id` to PRESERVE it, omit for a new one).
- If the feature has ONE cross-cutting dimension a requirement must hold
  across (channel/tenant/region/…), also pass `variantDimension {name,
  values}` and set each spanning requirement's `variants` — a requirement
  that claims "all 4 channels" but is tested on one is `variant-incomplete`,
  not covered.
- Canary reconciles ids against the prior summary (surviving ids preserved;
  new ones get fresh ids; dropped ones marked deprecated) and writes
  `docs/_prd-summary.{json,md}` — it never re-derives the requirements.
- The job is async + single-flight per feature and shows live in the GUI:
  the suite's Flight page carries it on the matching stage (the summary on
  Requirements, the mapping on Test authoring & coverage) — that view is
  read-only while this client drives; the user monitors there, you act here.
- If `start_external_summary` or `start_external_coverage` returns
  `type: "getting_started_busy"`, a Getting Started demo already owns the
  workspace — follow the active target it returns; do not start another
  workflow.
- Re-run whenever the ledger's `state` reports the summary `stale`
  (`state.drift.changedDocs` names which docs moved) — ids are preserved, so
  existing tags keep resolving.
- `list_feature_docs(feature)` shows what feeds the PRD; `write_feature_doc`
  adds a source doc and `delete_feature_doc(feature, relPath)` removes one.
  Source docs are `.txt`/`.pdf`/`.docx` extracted to markdown on import.
- `clear_prd_summary(feature)` resets coverage to a blank slate — removes the
  generated summary **and** strips the `@req-*`/`@path-*`/`@variant-*` tags
  from the specs (other tags kept; an emptied tag list reverts the test to
  its pre-coverage shape), so a re-map starts clean instead of inheriting
  stale tags (the UI "Redo from the start" does the same).
- If your client supports subagents, give each a subset of docs to read and
  merge their extracted requirements; otherwise read serially. Either way
  call `submit_external_summary` exactly once.
