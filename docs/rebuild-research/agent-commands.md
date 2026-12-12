# Agent command intentions

Source inventory for the local 2.4.0 working tree. Each name links to the registration that defines its inputs and behavior. The default compact profile dispatches these names through `exec`. Its three additional discovery operations are `list_tools`, `search_tools` and `describe_tool`. Focused profiles expose subsets. [Profiles](../../apps/web-server/src/mcp/tool-profiles.ts) · [Registry parity test](../../apps/web-server/src/mcp/tool-registry.test.ts)

## Connection, discovery and attention

| Command | User or agent intention |
|---|---|
| [get_workflow_guide](../../apps/web-server/src/mcp/tool-groups/guides.ts) | Read the full workflow instructions for the selected task. |
| [wait_for_approval](../../apps/web-server/src/mcp/tool-groups/approvals.ts) | Wait for the answer to an existing human decision. |
| [wait_for_feature_change](../../apps/web-server/src/mcp/tool-groups/coverage-changes.ts) | Resume from known revisions and receive changes to suite evidence and attention. |

## Suites, inputs and branches

| Command | User or agent intention |
|---|---|
| [list_features](../../apps/web-server/src/mcp/tool-groups/reads.ts) | Discover available suites, their environments and repositories. |
| [create_feature](../../apps/web-server/src/mcp/tool-groups/authoring-features.ts) | Create a suite scaffold in the selected workspace. |
| [delete_feature](../../apps/web-server/src/mcp/tool-groups/authoring-env.ts) | Remove the named suite and its Flight history after confirmation. |
| [get_feature_envset_summary](../../apps/web-server/src/mcp/tool-groups/authoring-env.ts) | Inspect available environments, slot targets and redacted keys. |
| [capture_feature_env_files](../../apps/web-server/src/mcp/tool-groups/authoring-env.ts) | Copy genuine file inputs into suite-owned environment slots. |
| [write_envset](../../apps/web-server/src/mcp/tool-groups/authoring-env.ts) | Replace a slot's contents with supplied values. |
| [get_feature_repo_status](../../apps/web-server/src/mcp/tool-groups/authoring-env.ts) | Identify the revision, branch, local edits and upstream relation of a declared repo. |
| [checkout_feature_repo_branch](../../apps/web-server/src/mcp/tool-groups/authoring-env.ts) | Switch a declared repo to a chosen branch subject to active-work checks. |
| [update_feature_repo_branch](../../apps/web-server/src/mcp/tool-groups/authoring-env.ts) | Fast-forward an eligible checkout to its upstream revision. |

## Documents, requirements and tests

| Command | User or agent intention |
|---|---|
| [write_feature_doc](../../apps/web-server/src/mcp/tool-groups/authoring-features.ts) | Supply a requirement source as content or a link. |
| [delete_feature_doc](../../apps/web-server/src/mcp/tool-groups/authoring-features.ts) | Remove a suite document through the governed workspace operation. |
| [list_feature_docs](../../apps/web-server/src/mcp/tool-groups/authoring-features.ts) | Inspect source documents and generated summary inputs. |
| [clear_prd_summary](../../apps/web-server/src/mcp/tool-groups/authoring-features.ts) | Clear derived requirements so they can be regenerated. |
| [start_external_summary](../../apps/web-server/src/mcp/tool-groups/authoring-coverage.ts) | Get the source material for a client-authored requirements summary. |
| [submit_external_summary](../../apps/web-server/src/mcp/tool-groups/authoring-coverage.ts) | Submit structured requirements for Canary to validate and store. |
| [start_external_coverage](../../apps/web-server/src/mcp/tool-groups/authoring-coverage.ts) | Get the roster and requirements to map. |
| [submit_external_coverage](../../apps/web-server/src/mcp/tool-groups/authoring-coverage.ts) | Submit mappings for Canary to validate, apply and recompute. |
| [get_feature_coverage](../../apps/web-server/src/mcp/tool-groups/authoring-features.ts) | Inspect gaps, paths, variants, strength and available run proof. |
| [start_external_draft](../../apps/web-server/src/mcp/tool-groups/authoring-drafts.ts) | Create a client-owned test-authoring job. |
| [update_external_draft_stage](../../apps/web-server/src/mcp/tool-groups/authoring-drafts.ts) | Publish authoring progress or a diagnostic. |
| [apply_external_draft](../../apps/web-server/src/mcp/tool-groups/authoring-drafts.ts) | Validate and install the proposed test files. |
| [start_discovery_repair](../../apps/web-server/src/mcp/tool-groups/discovery-repair.ts) | Start or attach to a job that fixes suite loading. |
| [get_discovery_repair](../../apps/web-server/src/mcp/tool-groups/discovery-repair.ts) | Recover the repair's ownership, prompt readiness, progress and outcome. |
| [update_discovery_repair](../../apps/web-server/src/mcp/tool-groups/discovery-repair.ts) | Let the owner report progress, release blocked work or request a fresh discovery check. |
| [get_test_review](../../apps/web-server/src/mcp/tool-groups/test-review.ts) | Retrieve the exact suite comparison and what requires human review. |
| [review_test_changes](../../apps/web-server/src/mcp/tool-groups/test-review.ts) | Ask for or await the human decision on the exact comparison, preserving the original request owner. |

## Flight orchestration

| Command | User or agent intention |
|---|---|
| [start_flight](../../apps/web-server/src/mcp/tool-groups/flight.ts) | Start, resume or explicitly re-enter the suite pipeline. |
| [get_flight](../../apps/web-server/src/mcp/tool-groups/flight.ts) | Locate its evidence, current stage, checkpoint and producer. |
| [respond_flight_checkpoint](../../apps/web-server/src/mcp/tool-groups/flight.ts) | Supply the pending decision, missing input or external stage output. |
| [pause_flight](../../apps/web-server/src/mcp/tool-groups/flight.ts) | Park the Flight and interrupt its owned work. |
| [abort_flight](../../apps/web-server/src/mcp/tool-groups/flight.ts) | End the Flight explicitly. |
| [stop_flight_agent](../../apps/web-server/src/mcp/tool-groups/flight.ts) | Stop the current stage agent and record the failed attempt for later resumption. |

## Run execution and repair

| Command | User or agent intention |
|---|---|
| [list_runs](../../apps/web-server/src/mcp/tool-groups/reads.ts) | Find current or historical runs, optionally for one suite. |
| [get_run](../../apps/web-server/src/mcp/tool-groups/reads.ts) | Read a run's manifest, summary and artifact location. |
| [get_run_snapshot](../../apps/web-server/src/mcp/tool-groups/reads.ts) | Inspect a fuller diagnostic record and locate journal and repair files. |
| [get_run_actions](../../apps/web-server/src/mcp/tool-groups/reads.ts) | Discover which actions are currently valid for this run. |
| [start_run](../../apps/web-server/src/mcp/tool-groups/run-lifecycle.ts) | Start or continue a suite run through the shared admission path. |
| [boot_services](../../apps/web-server/src/mcp/tool-groups/run-lifecycle.ts) | Start and hold services for inspection. |
| [pause_run](../../apps/web-server/src/mcp/tool-groups/run-lifecycle.ts) | Pause an active run and enter heal mode. |
| [abort_run](../../apps/web-server/src/mcp/tool-groups/run-lifecycle.ts) | End the run and retain the aborted outcome. |
| [cancel_heal](../../apps/web-server/src/mcp/tool-groups/run-lifecycle.ts) | Stop the repair loop with the unresolved failure recorded. |
| [claim_heal](../../apps/web-server/src/mcp/tool-groups/heal-flow.ts) | Acquire external repair ownership for the run. |
| [release_heal](../../apps/web-server/src/mcp/tool-groups/heal-flow.ts) | Relinquish the matching claim. |
| [heartbeat](../../apps/web-server/src/mcp/tool-groups/heal-flow.ts) | Renew the owner's liveness record. |
| [wait_for_heal_task](../../apps/web-server/src/mcp/tool-groups/heal-flow.ts) | Block until the agent has work, a terminal result or a boot-session response. |
| [get_heal_context](../../apps/web-server/src/mcp/tool-groups/portify.ts) | Get the compact evidence packet needed to begin a repair. |
| [get_failure_detail](../../apps/web-server/src/mcp/tool-groups/portify.ts) | Drill into evidence for one failing test. |
| [signal_run](../../apps/web-server/src/mcp/tool-groups/heal-flow.ts) | Tell the harness how to continue after an investigation or repair. |
| [handoff_heal](../../apps/web-server/src/mcp/tool-groups/heal-flow.ts) | Transfer repair responsibility through the supported handoff. |

## Deployed verification

| Command | User or agent intention |
|---|---|
| [list_verification_configs](../../apps/web-server/src/mcp/tool-groups/reads.ts) | Find reusable deployed-target configurations for a suite. |
| [get_verification_config](../../apps/web-server/src/mcp/tool-groups/reads.ts) | Inspect one saved target configuration. |
| [create_verification_config](../../apps/web-server/src/mcp/tool-groups/reads.ts) | Save the targets and settings for repeatable checks. |
| [update_verification_config](../../apps/web-server/src/mcp/tool-groups/reads.ts) | Change an existing verification configuration. |
| [execute_verification](../../apps/web-server/src/mcp/tool-groups/reads.ts) | Execute against the configured targets without local boot or healing. |
| [get_verification_result](../../apps/web-server/src/mcp/tool-groups/reads.ts) | Read the observed result of that verification. |

## Parallel readiness

| Command | User or agent intention |
|---|---|
| [start_external_portify](../../apps/web-server/src/mcp/tool-groups/portify.ts) | Open a client-driven workflow or begin verification when existing setup permits. |
| [submit_external_portify](../../apps/web-server/src/mcp/tool-groups/portify.ts) | Hand the candidate changes to Canary for double-boot verification. |
| [revise_external_portify](../../apps/web-server/src/mcp/tool-groups/portify.ts) | Reopen an existing workflow with feedback for another attempt. |
| [get_portify](../../apps/web-server/src/mcp/tool-groups/portify.ts) | Inspect current state, diagnostics and next action. |
| [review_portify](../../apps/web-server/src/mcp/tool-groups/portify-review.ts) | Ask the user to save, revise or discard a verified standalone overlay and return the chosen next command. |
| [save_portify](../../apps/web-server/src/mcp/tool-groups/portify.ts) | Persist the verified overlay for the suite. |
| [cancel_portify](../../apps/web-server/src/mcp/tool-groups/portify.ts) | Discard the pending workflow changes. |
| [remove_portification](../../apps/web-server/src/mcp/tool-groups/portify.ts) | Remove the saved overlay and restore the associated suite settings. |
| [list_portify_status](../../apps/web-server/src/mcp/tool-groups/portify.ts) | Discover which suites have a saved parallel setup. |

## Report archives

| Command | User or agent intention |
|---|---|
| [start_external_evaluation_export](../../apps/web-server/src/mcp/tool-groups/authoring-export.ts) | Obtain terminal-run evidence for a client-authored report. |
| [submit_external_evaluation_export](../../apps/web-server/src/mcp/tool-groups/authoring-export.ts) | Supply wording for Canary to render against recorded cases. |
| [list_evaluation_exports](../../apps/web-server/src/mcp/tool-groups/authoring-export.ts) | List saved export tasks and reports. |
| [get_evaluation_export](../../apps/web-server/src/mcp/tool-groups/authoring-export.ts) | Inspect the task status and archive metadata. |
| [download_evaluation_export](../../apps/web-server/src/mcp/tool-groups/authoring-export.ts) | Retrieve the generated report archive. |
| [delete_evaluation_export](../../apps/web-server/src/mcp/tool-groups/authoring-export.ts) | Explicitly remove a saved export. |
