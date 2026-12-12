# Canary Lab skill review

Compared with commit `7970e8d7`. The inventory covers 20 contributor skills, eight installed workflows, three internal benchmark recipes and one gitignored machine-local override. Claude, Codex and plugin copies count once per workflow. The legacy migration fixture is test data.

## What changed for agents

The same six tasks went from **three valid first calls to six**. The installed workflows now show real compact MCP calls with the fields each command accepts. A Flight status question can no longer fall through to a resume instruction. An agent that owns a repair or draft learns when to publish progress, when to yield to another owner, and what evidence permits it to report completion.

All public skill names and install destinations remain available. The workflow boundaries follow distinct owners and outcomes: Flight conducts a pipeline, Run repairs local code, Verify checks a target, and discovery repair restores the test list. Merging these would put incompatible actions under the same trigger. Long checkpoint, summary, heal and test-review procedures now load on the branch that needs them.

## Initial workflow review measurements

| Measurement | Before | After |
| --- | ---: | ---: |
| Valid first calls from independent agents, six cases | 3/6 | 6/6 |
| Correct skill selected, five common requests | 5/5 | 5/5 |
| Discovery-description tokens across 28 distinct agent skills | 1,792 | 708 |
| Entry-file tokens across eight shipped workflows | 32,362 | 17,376 |
| Entry-file tokens across 20 contributor skills | 31,274 | 22,254 |
| Skill text for the five routed cases combined | 17,541 | 7,824 |
| Contributor entry files with parseable YAML frontmatter | 19/20 | 20/20 |
| Shipped Codex picker files using the documented `interface` structure | 0/8 | 8/8 |

Counts use tiktoken's `o200k_base` on the actual files. The entry-file totals include frontmatter and count each file once. Optional references add 4,421 tokens for shipped workflows and 2,220 for contributors if every reference is opened. The five routed cases each needed one entry file, with no additional reference read. These are input-text measurements. Total model usage, reasoning time, and wall-clock savings were unmeasured.

## Workflow decisions and implementation evidence

The handler names below are the registration points under the web server's MCP tool groups.

| Skill | Finding and decision | Implementation checked |
| --- | --- | --- |
| Flight | Replaced conflicting pause/restart instructions with state precedence. Status reads preserve user stops. Legacy Portify handoffs return to Canary before the Report is surfaced. External work still checks the token and owner before submit. | `flight.ts`, Flight stand-down and pipeline tests |
| Run | Removed a redundant named-suite lookup. Separated an unfixable failure from an editable fix on a spent single attempt. Moved admission, failure packets and test review behind explicit triggers. | `run-lifecycle.ts`, `heal-flow.ts`, repair guardrails |
| Verify | The former “optional” filter is required and spelled `featureId`. Added a working staging call, unresolved-suite handling, and the distinction between a confirmed Verify choice and a pending decision. | `reads.ts`, verification transport tests |
| Author | Start the visible draft before writing a spec. A busy response now reaches the agent before it edits the suite. Preserved envset ownership, the declared roster and server validation. | `authoring-drafts.ts`, `authoring-env.ts`, spec-selection guardrails |
| Coverage | Read-only questions report ledger freshness. Explicit invocations run mapping even on a fresh ledger. Summary work loads on demand. A failed reader cannot classify an unexamined test as unmappable. | `authoring-coverage.ts`, coverage change and document discovery tests |
| Export | Preserve the exact run on timeout, reuse its snapshot, and include the required session in the start call. Corrected the certificate location and treatment of older exports. | `reads.ts`, `authoring-export.ts`, evaluation export store |
| Portify | Standalone work uses its session and verified scratch workflow. A legacy Flight checkpoint releases to Canary. Terminal failures stop polling. | `portify.ts`, `portify-review.ts`, Flight checkpoints |
| Repair discovery | Use the returned state immediately. Terminal or verifying states take precedence over prompt readiness. Publish progress before inspecting the diagnostic and verify through Canary. | `discovery-repair.ts` routes/tool group, `DiscoveryRepairActivity.tsx` |

## Contributor and internal skill decisions

| Skills | Evidence and decision |
| --- | --- |
| `cl_scope-the-ask`, `cl_verify-the-premise` | Retained the short, distinct procedures. Unclear goals require user input; uncertain implementation claims require evidence. The ambiguous Tests-column exercise reached one focused question. |
| `cl_code-conventions`, `cl_reuse-shared-logic` | Kept the judgment rules alongside the mechanical convention gate. Moved the catalog of shared primitives to a lookup reference; the agent-process runner remains explicit. |
| `cl_add-mcp-tool`, `cl_sync-agent-surfaces` | Checked profile unions, smoke mirrors, registration and result steering. Replaced manual copying across three channels with source edits and checked generation, including linked Markdown. |
| `cl_manage-prompts`, `cl_run-evidence-invariants` | Traced prompt loading, heal modes, reported counts and the export roster. Kept repair, status and assertion-strength rules; removed repeated mistake lists and corrected the repair prompt location. |
| `cl_ws-driven-state`, `cl_live-state-sync`, `cl_async-task-ux` | The server and browser already import one shared event union. Removed instructions to add two types. Distinguished persistence and writer-side publication from open-view, reconnect and agent-cursor recovery. |
| `cl_surfacing-agent-work`, `cl_locate-agent-session-logs` | Verified the Tests-column viewer consumes external task milestones. Removed advice that ruled out the viewer for external clients. Local transcript lookup and task event history have separate owners. |
| `cl_ui-design-philosophy`, `cl_design-feedback` | Fixed invalid YAML in the UI skill, preserved source-grounded critique and included the external progress viewer. The web TypeScript project covers TSX checks. |
| `cl_route-every-surface`, `cl_flight-progress-model` | Replaced a stale URL catalog with the serializer and round-trip tests. Kept cold-load, cross-tab and standalone stage-evidence behavior. |
| `cl_add-sample-feature`, `cl_verify-changes` | Checked scaffold templates, packaging and TypeScript project boundaries. Added installed skills to the tarball check and distinguished Vite visual evidence from installed-server evidence. |
| `cl_release` | Traced publish and tag scripts. The skill discloses remote tagging and GitHub release effects, preserves explicit invocation, and identifies where to resume after a partial release. No release was performed. |
| Local `cl_apply-local` | Replaced selection of registry entry zero with selection by workspace root and verification of listener ownership. Tested a matching second entry and an absent entry. The override stays gitignored and outside generated skills. |
| Three benchmark recipes | Reviewed `off-by-one`, `broken-delete-contract` and `multi-failure-cascade` against the benchmark loader. The picker uses metadata and the Description section; the agent receives the recipe through its Constraints section. Kept their existing boundaries and format. |

## Validation and limits

- **First-call experiment.** Independent agents received the original or revised skills, a confirmed workspace, and the same six tasks: find a staging config, start standalone Portify, export an already-resolved run in English, release a legacy Flight Portify checkpoint, start a named local run, and start an existing-suite draft. Their literal JSON was replayed through the actual compact dispatcher and registered input schemas with inert operation handlers. The original staging call omitted `featureId`; two schema lookups used `name` in place of `command`. All six revised calls reached the intended command on the first attempt. A preliminary revised agent used a valid schema lookup for export; adding an English export example eliminated that extra call in the final trial.
- **State and ownership exercises.** Independent readers agreed on five routed outcomes: deployed Verify, a user-paused Flight, a timed-out run lookup, discovery repair, and an explicit fresh-ledger mapping. Additional cases covered a busy draft, missing suite identity, a legacy takeover, a verifying discovery job, and a spent run. Seven contributor scenarios exercised clarification, linked-file invalidation, live progress, evidence reporting, dialog routing, web verification, and local workspace selection.
- **Product checks.** Scoped CLI, MCP transport, workflow, discovery and benchmark-loader tests passed. The packaging check builds and installs the tarball in disposable workspaces. A separate upgrade test started with both complete pre-change skill trees and no install receipts, verified the new files, then observed zero changes on a second refresh. The migration catalog retains all 221 prior fingerprints. An intentionally changed plugin reference failed the mirror check; regeneration restored it.
- **Remaining limits.** The agent trials were small and offline. They establish first-action correctness and routing for the supplied cases. End-to-end completion rates, human interventions, live picker rendering and performance across model families remain unmeasured. Long-running repairs and human approval checkpoints are the next cases worth benchmarking with instrumented disposable workspaces.

## Contributor navigation follow-up

The baseline here is the working tree **after the initial review above**. Contributors still had to infer module ownership from an inventory of helpers. The default project notes repeated the catalog, and the linked architecture section had an obsolete feature list and import-exemption count.

The default index now routes all 20 contributor skills by task. The existing `cl_reuse-shared-logic` skill explains where shared code belongs, how HTTP and MCP reuse the run scheduler, how the web reader and export share test presentation, and when to use the headless agent runner. The detailed helper index loads separately. The premise-check skill follows the real caller before declaring a gap. The Flight skill links directly to its evidence model and tests. The conventions skill retains the error, fixture and coverage rules in 585 tokens, down from 1,626.

| Measure | Earlier guidance | Revised guidance |
| --- | ---: | ---: |
| Contributor tickets resolved with source evidence | 3/3 | 3/3 |
| Shell command submissions for those three tickets | 29 | 17 |
| Distinct files inspected, including guidance | 34 | 26 |
| Default contributor instructions, tokens | 2,569 | 1,805 |
| All 20 contributor entry files, tokens | 22,254 | 21,230 |

**Method.** Two independent agents received the same three read-only tickets and the same product source. One used a saved copy of the earlier instructions. They traced a cross-feature formatter, shared Playwright wording and source rows, and HTTP/MCP admission. Both identified the import checker, both reader/report consumers, and the shared scheduler with a queue-and-promotion test. Command and file counts come from the agents' execution records. Token counts use `o200k_base` on the instruction files. One paired trial cannot establish a general speedup or a change in reasoning-token consumption.

**Other scenarios.** A third reader used the revised guidance to disprove an assumed gap in standalone Flight progress, ask one focused question about an ambiguous Tests screenshot, and identify the correct generator when a Codex skill was stale. The empty-index and zero-evidence Flight picker cases passed. The reported suite itself was unspecified. Across eight selected test files, 194 tests passed for row presentation, export parity, run admission, MCP adapters and derived Flight evidence. Both generated mirrors, documentation links, feature boundaries and conventions also passed their checks.
