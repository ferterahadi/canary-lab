# Canary Lab rebuild prompt

Use the prompt below in a new Codex workspace when you want to begin the rebuild. Give the session the [product contract](product-contract.md) and [command index](agent-commands.md). If the original checkout is accessible, make it a read-only reference. The first assignment produces a working slice with evidence, so you can evaluate the rewrite before moving the rest of the product.

## Copy into the new workspace

```text
Build a fresh implementation of Canary Lab in this new workspace. Use the accompanying product contract and agent command index as the behavior baseline. Read the reference implementation and its regression tests when a contract needs clarification. Keep new files and new test data in the destination workspace. The baseline is the 2.4.0 development checkout, including identified work in progress. Keep prospective roadmap items in a separate backlog.

The user is an engineer who needs credible evidence for behavior implemented or repaired by an AI agent. They may start with an ordinary Playwright suite or with a repo and a testing goal. They need to know which requirement was checked, which source ran, what the test observed, who changed what and whether a later execution verified it. An evaluator may only have the exported report.

Treat these as product obligations across the rebuild.

1. Keep requirements, declared test coverage, assertion strength, run-backed proof and freshness individually inspectable.
2. Make runs, attempts, tests, services, worktrees, repairs and reports identifiable. Preserve the source and evidence used by each execution. Ordinary skips, pending tests, applicable exclusions and unavailable evidence have distinct meanings.
3. Let agents propose configuration, tests, requirement mappings, fixes and prose. Let the harness validate outputs and determine verdicts from execution. Repair application or service code. Any claim that a test itself is wrong needs evidence and review.
4. Keep service startup, readiness, environment application, admission, queueing, isolation and teardown under the runner's control. A boot session holds services for inspection. A deployed verification runs against explicit targets with local boot and repair disabled.
5. Allow a failed run to continue with the same identity and a new recorded attempt when eligible. Respect suite policies that require a new run. Preserve ownership during handoffs and exact review identity when tests change.
6. Support a local engineer, an external agent over MCP and an offline report reader. They must agree about the same run. Open views update on change. Reconnected readers reconcile from durable state. Use supported waits and catch-up on relevant tool calls for agents.
7. Change suite ownership for the rebuild. Each product repository owns its Playwright configuration, dependencies, fixtures and end-to-end tests. The user adds a local repository path once. Canary remembers registered paths, discovers the configured tests via each repository's own Playwright installation and presents them together, grouped by repository. A new user can do this without creating a separate Canary suite workspace or copying tests. Preserve frozen run evidence independently of the live files. Treat the product contract's central suite layout as the legacy compatibility case. A test owned by one repository can still exercise services in other repositories.
8. For English and Visual test views, derive meaning deterministically from syntax and source ranges. Use recorded Playwright events for an individual attempt. An unobserved branch has an unknown outcome.
9. Support optional, reusable groups for cross-app runs. A user saves a group by selecting registered apps, each app's startup command and readiness check, and the tests to run from their owning repositories. Standalone tests remain runnable as soon as their repo is registered. On group launch, start each required app once, wait for all required apps to be ready, then execute each selected test using its owning repo's Playwright configuration. One run ID ties each attempt to its assertions, per-app logs, Git revisions and local edits used for that attempt.

Functional parity across the full rewrite

Redesign the screens, layout, styling and navigation freely. Preserve what each user or connected client can accomplish, what evidence they can inspect, and how the system behaves on failure or interruption. For example, a failed test can open on a detail page instead of in a side panel. From that page the user must still reach the recorded assertion, source, logs and repair attempts for the selected execution. Use browser checks driven by user actions and observable outcomes. Pixel matching is unnecessary.

Before implementing the pilot, create a functional parity matrix. Start with every capability in product-contract.md and every command in agent-commands.md. Cross-check against the reference UI, CLI, MCP registry, public interfaces, persisted formats and regression tests to find omissions. Identify the exact reference revision and relevant local changes. Give each independently testable requirement an ID. Record its actor and entry point, starting conditions, action, expected result or side effect, baseline source, acceptance test, status and evidence. Include error paths, cancellation, retries, concurrent work, historical data and reconnect wherever they affect the behavior. A single smoke test for an entire feature family is insufficient.

Before replacing a workflow, exercise the reference on synthetic fixtures and capture its observable results. Run equivalent scenarios through the rebuilt product with the same starting data. Compare outcomes, valid next actions, ownership, stored evidence and recovery. Compare relationships such as “both attempts share a run ID” so generated IDs and timestamps can vary. For established CLI and agent callers, also check command names, inputs, responses and errors. If the reference cannot be exercised, record the source or test supporting the requirement and the remaining uncertainty.

Track intentional changes explicitly. Repo-owned suites and saved cross-app groups are approved changes. Verify their new acceptance scenarios and identify any affected legacy compatibility obligations. For any other behavior difference, record the impact and seek a product decision before changing the expected result. Preserve the original expectation and regression evidence as the implementation evolves.

At each milestone report verified, failing, blocked and pending requirements with links to reproducible evidence. At full-rebuild acceptance, every retained requirement and every approved changed requirement must have passing evidence through its relevant entry points. Any unresolved difference, untested behavior or missing baseline evidence stays visible with its effect on confidence. The pilot below verifies only its own rows.

First assignment: implement one local run from start through repair and evaluation.

Use three independent fixture repositories for Storefront, Orders API and Payments. Storefront owns two Playwright checkout cases: valid payment succeeds, expired card is declined. Both exercise the browser → Storefront → Orders API → Payments path and check the outcome visible to the customer. Map both paths to one requirement. Make Payments return the wrong outcome for the expired card. Keep approvals, repairs and evidence scoped to these fixtures.

Before coding, write a short table mapping the user-visible behaviors in this slice to the records, checks and baseline tests that establish them. Identify which interfaces can be simplified for the pilot. Then implement and exercise the slice, using a real local service and real Playwright execution.

Acceptance:
- Register two independent local repositories by path, each with a Playwright config and a test with the same title. Discover both in one UI, attribute each to the correct repo, and run either against its own configuration. Editing a test in one repo updates its listing and leaves both repos' historical attempts attributable to their original inputs.
- Save a Checkout group with all three apps and both Storefront tests. Reopen Canary and launch the saved group without re-entering paths or copying tests. Delay Payments readiness and verify that all three apps start once and neither test starts until Payments and its peers are ready.
- Execute both checkout tests. The UI shows one pass, one failure, full claimed coverage for the requirement and incomplete proof. From the failed attempt, inspect the assertion, logs from all three apps, and the revision and local edits each app ran with.
- Open the failure from the UI and from the agent interface. Both point to the same attempt, assertion and service evidence.
- Fix Payments without editing either test. Restart Payments and rerun eligible work under the same run ID. Both attempts remain inspectable. Show which passing results came from which attempt.
- Open two views before the rerun. Verify both receive the new result without refresh. Disconnect a reader, reconnect it, and demonstrate recovery. Exercise the corresponding agent catch-up path.
- Export an evaluation with the recorded outcome and source. Demonstrate that a later edit to the live decline test cannot change the historical report or retroactively prove the edited test.
- Exercise one early-stop case with a known test never executed. Every consumer reports it as not run. Exercise a failed terminal export as well as a healed run.

Finish with the commands executed, fixture inputs, observed counts and artifact locations, plus any acceptance check still unverified. Label simulated integrations explicitly. Show the remaining feature families from the product contract and the compatibility decisions they depend on. Stop after this first working slice for product review.
```

## GitHub tools for preparing context

| Tool | When it earns its place |
|---|---|
| [reverse-spec](https://github.com/VSreedharan/reverse-spec) | Closest match for extracting intent. Its [product prompt](https://github.com/VSreedharan/reverse-spec/blob/main/reverse-spec.md) guides a code-aware agent through observable behavior and questions for the owner. Its [architecture prompt](https://github.com/VSreedharan/reverse-spec/blob/main/reverse-arch.md) captures implementation constraints. Run them by workflow if the whole product is too broad. |
| [Repomix](https://github.com/yamadashy/repomix) | Use when the new session cannot open the old checkout. Package selected source, contracts and tests into a local file. The include filter lets you send just the evidence for the current slice. |
| [code2prompt](https://github.com/mufeedvh/code2prompt) | Use when you want a repeatable text prompt with a source tree, a custom template and a token count. The template supplies the questions about product intent. |

For the first slice, this optional Repomix invocation packs a small set of reference files from the original repo. The contract and prompt also work with direct local file access. The command below is a usage example. [Repomix CLI options](https://github.com/yamadashy/repomix#command-line-options)

```sh
npx repomix --style markdown --output /tmp/canary-run-reference.md \
  --include 'docs/rebuild-research/*.md,shared/run-counts.ts,shared/run-counts.test.ts,apps/web-server/src/features/runs/logic/runtime/run-verdict.ts,apps/web-server/src/features/runs/logic/runtime/orchestrator.heal-rerun.test.ts,apps/web-server/src/features/coverage/logic/coverage/ledger.ts,apps/web-server/src/features/coverage/logic/coverage/ledger.test.ts,apps/web-server/src/server.test-review-comparison.test.ts'
```
