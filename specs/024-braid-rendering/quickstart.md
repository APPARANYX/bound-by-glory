# Validation protocol and R1 handoff

All commands and flags below describe future implementation checks. This document does not claim a renderer run.

## R1 comparison

**Owner** Astra for packaging and offline checks. Muse/Kit for browser and device checks. Proposed branch `work/braid-024-r1-backends` from a verified current #905 revision after Ivan approves. First inspect existing build and preview controls for overlapping work.

**Prediction** A dual-adapter HTML5 build can display an existing scene through WebGPU on supporting hardware and still start through WebGL 2 where WebGPU is unavailable. R1 measures feasibility. Deciding which to ship belongs to R4.

1. Record the control SHA, candidate SHA, Defold 1.14.2 toolchain and project manifest. Preserve audio entries, gameplay flags, shader settings and ordinary build output. Use separate private preview slugs for a WebGL-only control and a dual-backend candidate built from the same scene source. Do not overwrite #905 or #1418 previews.
2. Add offline checks for generated manifest entries, installed engine artifacts, snapshot identity, supported shader variants and unchanged ordinary output. Run the repository Defold suite from `tools/defold` with its pinned dependencies. Verify release and debug build identities. Log actual compression in each arm. For R1 keep the two arms identical in texture mode, using the existing uncompressed path if necessary.
3. Include requested adapter, available adapters, actual selected adapter, texture mode, first-frame success, build SHA, variant and fallback reason in the diagnostic record. Require engine initialization evidence. A browser API probe or the presence of a canvas is insufficient.
4. Request exact-head browser validation in the implementation PR. Supply both hosted URLs, identifiers, control, seeds and artifact locations. Have Kit check release and debug identities before each test. Use Meeting seed 7 and the existing metropolitan map seed 107, with the same camera and options. Capture first frame, pan, zoom, resize, background and resume, return to menu, then reopen.

| Case | Expected evidence |
|---|---|
| Control on the test device | WebGL 2 active, scene visible and input responsive |
| Dual build on supported hardware | WebGPU active on a real run, scene visible and matching control |
| Dual build where WebGPU is unavailable | Automatic WebGL 2 selection with a recorded reason and no blank frame |
| Candidate initialization failure | Demonstrated recovery to the included supported path or a blocked R1 verdict |
| Explicit diagnostic selection | Report the requested path and actual result. A forced failure cannot stand in for the automatic fallback case. |
| Neither path usable | Visible support message, no retry loop and no changes to saved data |

**Stop conditions** Any unidentified adapter, wrong SHA, unproven WebGPU path, frozen controls, missing scene, repeated failure loop, lost draft, gameplay mismatch or ordinary-build change blocks R1 acceptance. Keep the control available. A real-device gap is recorded as unverified.

## R2–R4 device protocol

Before collecting results, pin browser, OS, hardware, viewport, pixel ratio, power mode, scene, camera sequence, seed, texture mode, cache state, duration, time step and both builds. Separate cold and warm starts. Use the same device for each pair. Alternate run order for at least three matched pairs per cell. Use a 10 s warm-up and 60 s measured traversal, with a separate 10 min soak and three suspend/resume cycles. Record raw samples. Repetitions measure variability, not independent map seeds.

Use uninstrumented comparisons for frame cadence and startup. Record median and p95 frame time, slowest 1% frame time, frames per second, time to usable scene and simulation pace. Collect instrumented results separately for live and peak resource estimates, upload counts, queue depth, cache size, pending disposal and device loss. JS heap alone cannot establish graphics memory. State which measurements were unavailable.

Before testing, establish control repeatability and declare numeric budgets for frame pacing, loading, retained bytes and peak allocations per device class in the PR. Bound memory by the last accepted safe configuration and the fixed cache limits. Require no regression beyond the declared control noise band, no unbounded retained growth on repeated identical traversals and no unresolved corruption or crash. Do not relax thresholds after seeing candidate results. An inconclusive cell stays on the accepted backend. Physical iPhone Safari and desktop browser evidence are required for a default change. Report emulation separately.

## M, U and P verification

- Use #905 fixtures and the reconciled #1418 authoring inputs. Compare the same orientation, resolution, time and seed across all four consumers. Use independent reference captures and numerical probes. Compare IDs and ordering exactly and use documented source rounding for coordinates. Pixel tolerance must be declared before capture. Any missing part, changed physical answer or reversed occlusion fails regardless of aggregate image score.
- Include tree and fence, bridge and bank, rotated house and opening, courtyard, trench, parked truck, vegetation over a field, shadow edge and an intentionally nonphysical prop. Test alias migration, missing assets, stale caches and invalid input. Keep damaged-state and offscreen probes.
- Run existing editor, orders, emitted-project, terrain-plan, terrain-tile and recovery checks where applicable. Include Explorer save v1–v5, Builder named saves, incomplete drafts, undo, reload, protected links and mobile drawer edits. Validate game state at fixed intervals and final tick with identical inputs and counters.
- Use seeds 0, 107 and 4294967295 for reproducibility. Cover countryside, city, port, beach and no man's land at each admitted size. Include all-off, each faction and both group selections, wet and dry weather, night, winter, Tuscany and Oasis. Log the matrix and any untested combinations explicitly.
- For P1 exercise twelve objective identities, two spawn selections and a legacy six-objective save. For P2 compare the same visible area at increasing sizes. Track generation cost and resident scene data separately from visible GPU tiles. Revisit crossings and chunk corners, then unload and reopen. A larger map may require more world data but must not allocate a full-resolution map texture.
- Publish every verdict with PR, full SHA, build identity, device, settings, raw logs, captures, tested limits, exclusions, reset steps and rollback proof. A browser request is pending until the verdict is posted. P3 requires Ivan's separate release decision.
