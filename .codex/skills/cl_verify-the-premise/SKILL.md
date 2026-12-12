---
name: cl_verify-the-premise
description: Check whether a reported bug, missing capability, or proposed fix matches the current implementation.
---

<!-- GENERATED FROM .claude/skills — DO NOT EDIT.
     Run `npm run gen:skills` after editing the source skill (the build does this too). -->

# Establish what already works

1. State the observable claim for a concrete entry point and input. A roadmap or a failing screenshot identifies the question. The current caller, implementation and observed result establish the answer.
2. Trace the entry point to the decision. If the owner is unclear, use `cl_reuse-shared-logic`. Search within that feature for the route, event or stored field the caller uses. A missing name alone leaves the question open.
3. Exercise the closest behavior test or reproduce the reported case. Compare the requested path with the supported one, including the relevant lifecycle (e.g. already open versus reloaded, or current versus recorded source). For a claim about multiple callers, check each affected path.

If the existing path satisfies the request, point to the caller and evidence and stop. If the helper works but the caller bypasses it, fix that link. If a supported input reaches an explicit rejection or a path with no handler for that case, name the exact limit before extending it. When the failure remains unreproduced, report the input and surface checked, and what evidence is still missing. Use `cl_verify-changes` for validation after an edit.
