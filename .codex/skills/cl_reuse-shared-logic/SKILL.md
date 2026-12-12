---
name: cl_reuse-shared-logic
description: Locate the owner of a Canary change, choose a module boundary, or find an existing implementation to extend.
---

<!-- GENERATED FROM .claude/skills — DO NOT EDIT.
     Run `npm run gen:skills` after editing the source skill (the build does this too). -->

# Find the owner of a change

Start with the surface the user operates. Follow one real caller to the code that makes the decision, then read its closest behavior test. When those identify the owner and the supported input, start there. Use the [primitive index](references/primitives.md) for a specific helper, or the [feature boundary rationale](../../../docs/ARCHITECTURE.md#feature-boundaries-and-per-feature-layout) for a subsystem's rationale.

| Decision | Where to start and why |
| --- | --- |
| Add a server entry point | `apps/web-server/src/server.ts` composes feature registrars. Open the feature's `index.ts` to see its dependencies and returned handle. For runs, `features/runs/run-scheduling.ts` creates the scheduler. MCP's `mcp/rest-adapters.ts` injects the existing HTTP start route, preserving its admission and queue policy. For queue admission and promotion, see `features/runs/runs-route-deps.test.ts`. Server paths in this row are under `apps/web-server/src/`. |
| Share code across web features | If the code is web-only and independent of a feature, look in `apps/web/src/shared/` (imported as `@/shared/`). If it belongs to a feature, import its defining file directly through the `PUBLIC` map in `tools/check-feature-boundaries.mjs`. Feature barrels fail `npm run check:boundaries`. Repo-root `shared/` (`@shared/` in the web app) holds code used across runtimes. Node builds use relative imports. |
| Change a test explanation shared by web and exports | Start at `apps/web-server/src/shared/readable-tests/translator.ts` for what a step means. The shared English labels and spans live in `shared/readable-tests/story-presentation.ts`, aligned source rows in `shared/test-view/render-model.ts`, and visual layout in `shared/test-view/flow-layout.ts`. Follow the relevant import into the web reader and evaluation export. For row alignment, the paired examples are `TestPresentation.aligned.test.tsx` and `test-review-export.shared-rows.test.ts`. |
| Run agent work from the server | For a headless CLI process, compose `runAgentProcess` in `apps/web-server/src/features/agent-sessions/logic/agent-process.ts`. It owns stream teeing, cancellation and idle detection including transcript growth. Use its `buildClaudeAgenticArgs` for Claude. For a read-only structured answer, start one layer up at `runReadOnlyAnswerAgent` in the adjacent `agent-completion.ts`. Interactive terminals have a separate PTY lifecycle. |

Keep caller-specific policy in the caller. Extend the owner when consumers need the same behavior. If they share only a shape, keep their implementations separate. For a claim that a capability is missing, use `cl_verify-the-premise` before adding it.
