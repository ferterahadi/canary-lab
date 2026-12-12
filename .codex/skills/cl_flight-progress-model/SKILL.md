---
name: cl_flight-progress-model
description: Determine whether a suite has flown or render Flight stage progress, including work completed outside the conductor.
---

<!-- GENERATED FROM .claude/skills — DO NOT EDIT.
     Run `npm run gen:skills` after editing the source skill (the build does this too). -->

# Flight progress

Use `FLIGHT_STAGE_KEYS` in `shared/flights/types.ts` and `deriveFeatureStages` in `apps/web/src/features/flights/lib/derived-stages.ts`. The flight record identifies a conducted job. Standalone docs, specs, coverage, runs, exports and port verification can satisfy stages without that record.

Use the adjacent `derived-stages.test.ts` for the evidence rules and `derived-stages.hook.test.tsx` for changes to their inputs. Check both a suite with standalone evidence and a suite without evidence. Render completed stages equally regardless of producer. Selecting a row with evidence opens its progress. Reserve the start-from-scratch affordance for a suite with no progress.
