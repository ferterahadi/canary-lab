<!-- GENERATED FROM CLAUDE.md — DO NOT EDIT.
     Run `npm run gen:agents` after editing CLAUDE.md (the build does this too). -->

# Canary Lab — Agent Notes

Canary Lab is one published CLI (`canary-lab`): the AI repair loop for Playwright.
Internals ship compiled in `dist/`; scaffold templates in `templates/project/` are
copied to `dist/templates/` during build.

## Commands

- Build: `npm run build`
- Test: `npx vitest run` (co-located `*.test.ts`; component tests use happy-dom)
- Typecheck: `npx tsc -p tsconfig.build.json --noEmit`
- Tarball smoke test: `npm run smoke:pack`
- Coverage: `npm run test:coverage` — known `coverage/.tmp` race; recover with
  `rm -rf coverage && npx vitest run --coverage --no-file-parallelism`
- Publish: `npm run publish:package` (use the `cl_release` skill)

## Hard rules

- **Live state is part of completion.** Every change to documents, tests, runs,
  jobs, or configuration must reach all affected open views without a browser
  refresh, reopening the view, or restarting Canary. Read `cl_live-state-sync`
  and `cl_ws-driven-state` before changing a producer or consumer of that state.
  Include direct file edits, linked sources, MCP writes, and standalone runs;
  update derived counts, freshness, and evidence as well as the source viewer.
  Relevant changes must also reach connected Claude/Codex workflows through a
  supported agent delivery path with recovery for missed changes. An emitted
  event or a correct response after reload is insufficient: verify the already
  open UI and agent consumer, and identify any unverified client limitation.
- **Keep workspace data in the workspace.** Feature suites, their fixtures, and
  original run artifacts belong in the selected Canary workspace, never this
  package's source tree. Repository unit/regression fixtures stay beside their
  tests so a fresh checkout works: use synthetic data or anonymized recordings,
  preserve the behavior and result relationships, and replace personal paths,
  project names, and identifying content with neutral placeholders. Never load
  or symlink a contributor's live workspace from a repository test.
  `npm run check:conventions` rejects personal home paths and symlinks in fixture
  directories under `apps/`, `shared/`, and `tools/`; `npm run smoke:pack` runs
  that gate too. This is a repository check, not a filesystem sandbox.
- **Envset sources and targets have different ownership.** Durable values belong
  in the selected workspace under `features/<feature>/envsets/<env>/<slot>`.
  Trace source → target → consumer before changing a mapping. A suite that reads
  `.env` normally targets `$CANARY_LAB_PROJECT_ROOT/features/<feature>/.env`;
  the runner materializes it and restores the prior state at teardown. Never
  invent pointer-only envsets, target `.runtime/envsets`, or choose a personal
  source checkout just because an old env variable points there. Preserve genuine
  file inputs and update their consumers together. The full migration contract
  lives in `apps/web-server/prompts/mcp-author-instructions.md`.
- **Never run the canary-apply rebuild/restart cycle** — the user runs it themselves
  (see the `cl_verify-changes` skill for the hand-off). Sole exception: a checkout
  that carries a gitignored `cl_apply-local` skill has opted in locally — follow that
  skill instead of handing off.
- **Don't reach for a `/* v8 ignore */` pragma.** Write a real test, or delete the
  arm, or make the state unrepresentable in the type. A pragma is allowed for one
  case only: a defence-in-depth guard that an earlier validator makes unreachable,
  where deleting it would weaken a security property and testing it would mean
  proving that validator broken. It must carry a `-- reason`, and the file stays in
  the coverage gate. `npm run check:conventions` holds the line — new pragma files
  need a deliberate allowlist entry.
- **The repair rule is load-bearing: agents fix the app, not the test.** Never
  weaken, delete, skip, or loosen a test to make a run green, and never soften the
  prose that tells an agent so (`REPAIR_INSTRUCTIONS`, the heal `MODE_COPY`, the
  shipped `canary-lab-run` skills). Pinned by
  `apps/web-server/src/mcp/repair-guardrail.test.ts` + `auto-heal.test.ts`; rationale in
  the `cl_run-evidence-invariants` skill.
- Touching `apps/web-server/src/mcp/` tools or any run-loop semantics (collision,
  queue, boot sessions, heal claims, pass counts) → use the `cl_add-mcp-tool` /
  `cl_sync-agent-surfaces` skills. The sync invariants are easy to miss by hand.
- Changes under `templates/` only ship via the build — finish with
  `npm run smoke:pack` (see the `cl_add-sample-feature` skill).
- All LLM prompts live under `apps/web-server/prompts/` as `.md` templates,
  loaded via `shared/prompts.ts` — never inline a prompt string in a `.ts` file
  (see the `cl_manage-prompts` skill). Also ships via the build.

## Where things are documented

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — module map, run lifecycle,
  concurrency, heal system, MCP layer, and the canonical keep-in-sync invariants
  table.
- [docs/PRD.md](docs/PRD.md) — product intent, non-goals, and quality bars
  (reverse-engineered; the tie-breaker for product-questionable changes).
- [docs/DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md) — the `apps/web` token catalog,
  status-hue vocabulary, CSS/React primitives, and layout patterns. The *what
  exists* reference; the `cl_ui-design-philosophy` skill is the *how to decide*.
- [docs/GUIDE.md](docs/GUIDE.md) / [docs/FEATURES.md](docs/FEATURES.md) /
  [docs/COMMANDS.md](docs/COMMANDS.md) — user-facing docs (env switching incl.
  remote-URL testing, run output, CLI reference).

## Contributor skills — `.codex/skills/cl_*`

Use the matching skill before changing its area. If the owner is unclear, start with `cl_reuse-shared-logic`. It maps requests to implementation owners, reusable primitives and tests.

| When contributing | Skill |
| --- | --- |
| Write or review code, tests, or coverage exclusions | `cl_code-conventions` |
| Locate an implementation or decide where shared code belongs | `cl_reuse-shared-logic` |
| Check a reported gap or proposed fix against the current code | `cl_verify-the-premise` |
| Resolve an unclear user outcome | `cl_scope-the-ask` |
| Choose checks or verify the installed build | `cl_verify-changes` |
| Change an agent prompt or output schema | `cl_manage-prompts` |
| Publish a package release | `cl_release` |
| Change a verdict, artifact, repair rule or coverage calculation | `cl_run-evidence-invariants` |
| Add, change or resize an MCP tool | `cl_add-mcp-tool` |
| Propagate a run-loop change to agent instructions and installed skills | `cl_sync-agent-surfaces` |
| Derive Flight progress, including stages completed independently | `cl_flight-progress-model` |
| Change a sample suite installed by init | `cl_add-sample-feature` |
| Add a durable background job that can reopen or recover | `cl_async-task-ux` |
| Build or restyle a web view | `cl_ui-design-philosophy` |
| Review an existing screen or screenshot | `cl_design-feedback` |
| Deep-link a view or restore a dialog on reload | `cl_route-every-surface` |
| Publish a state change through its owning store and event stream | `cl_ws-driven-state` |
| Verify open views and connected agents stay current or recover | `cl_live-state-sync` |
| Display live or historical agent work | `cl_surfacing-agent-work` |
| Resolve a Claude or Codex transcript path or diagnose an empty viewer | `cl_locate-agent-session-logs` |
