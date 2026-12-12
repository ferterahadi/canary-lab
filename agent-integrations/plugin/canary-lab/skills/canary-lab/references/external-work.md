## Doing the stage work yourself

Only relevant when the flight was started with `stage_producer: "external"`
(sticky per record, like `agent`; a GUI-started flight is always internal
because there is no client to hand work to). Six steps then park on an
`external-work` checkpoint instead of spawning Canary's own CLI: **scout**
(survey the repos, draft the feature config), **docs** (gather or infer the
requirement docs — resolve authorized sources first; see the docs bullet below), **prd-summary** (distill the docs into testable
requirements), **specs↔coverage** (author the spec files, then map them
onto the requirements — authoring followed by mapping of changed or previously unexamined tests: the
mapping park asks for `{ mappings[], unmappable[] }` and every test in its
pinned roster must appear in one of them, exactly like
`submit_external_coverage`), **run/heal** (the flight
starts the run in external-heal mode UNCLAIMED and parks: `claim_heal` with
your OWN session id, loop `wait_for_heal_task`, fix APP code — never weaken a
test — `signal_run` after each fix, and respond `submit` once the run is
terminal; a failed run is a valid terminal answer and Canary reads the verdict
from the run record itself — never `abort_run` to escape), and
**evaluation-export**
(only when the mode is `localized` — the default for an external flight;
answer with `{ slots: [...] }` or the full `{ cases: [...] }` envelope the
prompt describes, and Canary renders the final evaluation.html itself, status
preserved).

- Boot verification overlaps docs and requirement preparation after scaffold. Tests
  wait for both. Only one checkpoint is answerable; pause and abort stop both owners.
- A docs collector also returns `{ requirements[], variantDimension? }` in that
  handoff, as its prompt specifies. Canary pins this draft to the accepted docs
  and validates it in the summary stage; a separate summary handoff is needed
  only when the draft is missing, invalid, or stale.
- Mapping reuses previously examined test/requirement pairs, including unmappable
  answers, while their source, helpers, configuration and requirements stay
  unchanged. Account for every test in the supplied roster; do not add omitted
  tests. Coverage is still recomputed from real tags and test evidence.

- `checkpoint.data.prompt` is the task, rendered exactly as Canary's own agent
  would have received it — fan-out rule included. Split the reading across your
  own subagents where the prompt says to. If the payload was oversized, `Read`
  `checkpoint.data.promptPath` instead.
- A Flight created before Parallel setup became server-owned may still expose
  `external-work` with `checkpoint.data.stage: "portify"` after its Report
  exists. Do not perform that legacy hand-off. Release it immediately with
  `choice: "run-internally"`, tell the user where `links.evaluationZip` is,
  and end your turn while Canary continues it in the background.
- **The `docs` hand-off: discover authorized documents before asking.** Search the
  flight's repositories and explicit user references, using the frozen intent as
  the relevance filter. Read contents; use clearly relevant, compatible sources
  automatically and preserve prior source choices. Never choose by a confidence
  percentage or infer requirements from code/tests without authorization.
  `respond_flight_checkpoint(flightId)` returns discovery instructions when no
  documents exist. Return `document_resolution: {status: "resolved", searched,
  sources: [{path, sha256, reason}]}` to validate/import selected sources.
  Missing material uses `{status: "missing", searched, reason}`; ambiguity/conflicts
  use that status plus `searched`, `question`, and `candidates: [{label, sources}]`
  (1–5 for ambiguity, 2–5 for conflicts).
  Pass this without `choice` to elicit only the unresolved issue through MCP 2.0.
  A collector's recorded empty search already establishes that discovery ran.
  Follow `document_source: "form"` or `"upload"` when the user chooses to supply
  material. Only unsupported clients ask the focused question in chat.
  Use only the selected documents, write the current handoff's required output,
  and submit with its `handOffId`. Never start a separate coverage job. If the
  user already chose `infer-from-diff`, follow that authorized handoff directly.
- Do the work with your own tools, writing to the real paths the prompt names.
  Then release it: `respond_flight_checkpoint(flightId, choice: "submit", data: <the shape the prompt asks for>, token: checkpoint.data.handOffId)`.
- **Pass `token`, and re-check before you submit.** `checkpoint.data.handOffId`
  identifies the hand-off you were given. These steps run for many minutes and
  nothing can interrupt you mid-turn, so re-call `get_flight(flightId)` between
  fan-out rounds, roughly every 10 minutes, and **always immediately before
  submitting**. If the status is no longer `waiting-for-approval`, or the
  `handOffId` has changed, the user stopped or re-asked this step: discard your
  result, do not submit, and tell them. A submit carrying a superseded id is
  discarded server-side and the step re-parks with
  `data.lastRejection: "stale_submission"` — work you did after that point was
  never going to count.
- **A takeover request means stop and release, never submit.** If a re-check
  carries `checkpoint.data.takeoverRequestedAt`, or a submit returns
  `type: "takeover_requested"`, stop this work plus any subagents/processes you
  started. Tell the user which files you already changed if they need to review
  them, then acknowledge with
  `respond_flight_checkpoint(flightId, choice: "run-internally")`. Canary starts
  its local agent only after that acknowledgement. The UI can force takeover if
  this session is gone; a later response from you is then rejected.
- **A parked hand-off has no deadline — so do NOT end your turn while one is open unless elicitation returned `needs-input`.** The flight advances only when you submit: nothing polls it, no timeout rescues it, and a status update to the user is not progress. Keep working through the submit, then follow the flight to its next stage. A read that finds a hand-off with no client contact for 45+ minutes carries `handOffIdle` — that is a step somebody took and abandoned; it is still answerable against the same `handOffId`, so pick it up or tell the user the flight is stalled. If you must stop, say so in the same breath and tell them the flight stays parked until they re-invoke this skill.
- A `type: "flight_stopped"` result means the flight is no longer waiting on you.
  Discard what you were about to submit, do not retry it, and do not resume the
  flight yourself — say it was stopped and let the user decide. Files you already
  wrote stay on disk; if they resume, a fresh hand-off arrives with a new id.
- **Canary re-validates independently, and its check is the verdict** — the
  drafted config must parse, the requirement doc must exist on disk, the
  submitted requirements are reconciled and re-read from the written summary, the specs
  must compile, and a mapping must account for every roster test before Canary's own
  tag-writer writes the tags and recomputes the ledger. Reporting success for work
  that did not land on disk re-parks or fails the stage; it never passes. This is
  the same bar Canary's own agent is held to, so there is nothing extra asked of
  you here.
- Can't do a step — no file tools, permission refused, wrong machine? Answer
  `choice: "run-internally"` and Canary's local agent takes **that one step**.
  The flight continues either way; nothing is lost.
- The server-owned stages (similarity, scaffold, env, the run's own Playwright
  execution, a `raw` export, Parallel setup) stay Canary's. Under an
  external flight only the heal loop is driven with the `canary-lab-run` tools
  FROM the flight's own hand-off checkpoint.
