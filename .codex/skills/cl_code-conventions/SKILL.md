---
name: cl_code-conventions
description: Write or review Canary code. Covers error handling, types, tests, and coverage decisions beyond check:conventions.
---

<!-- GENERATED FROM .claude/skills — DO NOT EDIT.
     Run `npm run gen:skills` after editing the source skill (the build does this too). -->

# Canary Lab — Code Conventions

Run `npm run check:conventions` for mechanical rules. Use the following for decisions the checker cannot make.

## Comments and types

- Explain invariants a reader cannot infer locally, especially why a fixture must keep a particular shape or why a plausible alternative was rejected.
- Express guarantees in the type. If every caller supplies a value, make it required. If only one variant carries a session ID, pair the discriminator and ID so an invalid combination cannot compile.

## Errors

- For an HTTP-facing failure, attach `statusCode` to the error (e.g. `Object.assign(new Error(message), { statusCode: 409 })`). The route layer reads it.
- Give detached promises an explicit `.catch()`. Cleanup in a `finally` can reject even when the main operation handled its errors.
- A caller unable to act on best-effort I/O can continue. Explain the reason at the catch site.

## Tests

- Use a real temporary directory or Git repo for file behavior. Fake subprocess, PTY and network boundaries. The [shared fixture index](../cl_reuse-shared-logic/references/primitives.md#test-fixtures-and-harnesses) lists reusable setups.
- Keep tests by the owner. Use `<module>.<variant>.test.ts` when different module-level mocks require separate Vitest files.
- For OS-timed events, poll the observable result. When timing determines whether a callback runs, capture and drive it. For example, assert that a debounce recomputes once across the full window.
- Preserve existing assertions when moving code. Never weaken, skip or delete a test to make a failing run pass.

## Coverage and checks

- Coverage requires 100% on the gated set **and** a floor on the files included. Measure uncovered statements, branches and functions in `coverage-final.json`. Recheck per-arm exclusion rationales against the current source. Extracting covered logic from an excluded file brings that logic into the gate.
- Prefer a reachable test, deleting a dead arm, or a type that rules it out. The sole `/* v8 ignore */` exception is a defense-in-depth guard made unreachable by an earlier validator, where removal weakens security and testing would require breaking the validator. Include `-- reason`, retain the file in the gate, and use the deliberate allowlist in `tools/check-conventions.mjs`. File-level exclusion requires a per-arm rationale.
- Run `npm run check:conventions` and `npm run check:boundaries`. When changing a checker, prove a violating example fails and the corresponding legal example passes. Use `cl_verify-changes` for checks specific to the changed surface.
