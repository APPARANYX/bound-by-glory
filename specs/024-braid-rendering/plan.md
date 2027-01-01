# Implementation Plan: Shared map rendering and objects

**Tracking** [#1438](https://github.com/APPARANYX/bound-by-glory/issues/1438) · [Requirements](spec.md) · [Task ledger](tasks.md)

## Summary

A player should see the same placed object in all four views. First isolate the graphics comparison. Make object identity independent of its result. Migrate readers before retiring redundant painters. Qualify playable sizes only after smaller cases have credible evidence. These are sixteen separately reviewable slices. Scope and rollback for each appear below.

## Technical Context

The control is #905 on `experiment/braid-solid-world`, inspected at `32a27decbf2882874c47fb8ff5585efddf15f506`. The separately stacked [Hinterland authoring work](https://github.com/APPARANYX/bound-by-glory/pull/1418) was inspected at `8308aafefe9eb7ad2ba4b723b079eb83034738a0`. Its files are conditional inputs, not assumed present on #905. Reconfirm integration and source hashes before every slice. [Research](research.md) records build dependencies.

- Target Defold 1.14.2 HTML5, desktop and mobile browsers. Compare WebGPU with WebGL 2. Keep native builds working without changing their backend policy.
- Use the existing JS terrain compiler, Defold Lua and materials, Node packaging, versioned JSON and existing tests. Introduce no parallel world, editor simulation or renderer-specific map format.
- New switches below are proposals. Default to the previously accepted path. Record the effective option, source and build identity before each comparison.
- Treat the sequence as review order. R4 may conclude “hold WebGPU” and still unblock M1. A missed platform budget blocks promotion on that platform. An incomplete migration blocks U4.

### Proposed controls

These names describe new build options and configuration until implemented, except the existing `ktx2=0` override. Ordinary exports keep their accepted defaults.

| Scope | Control and safe state |
|---|---|
| R1–R4 | `graphicsPreset=webgl` for control and `graphicsPreset=dual` for isolated evaluation. `graphicsStats=0` disables extra instrumentation. Verify any automatic selection in the actual engine. |
| M1–M5 | M1 and M5 run offline. `sceneCatalog=0`, `sceneDepth=0` and `sceneProfiles=0` select previous readers until promotion. Reject a partial combination if definitions and geometry revisions disagree. |
| U1–U3 | `sharedGameView=0`, `sharedBuilderView=0` and `sharedExplorerView=0` restore prior views during migration. U4 removes superseded switches with their retired readers. |
| P1–P3 | `playLandscape=0` restores authoring only. `maxPlayableKm` caps the new format at the last accepted size per device. These controls never change legacy mission limits. |

## Constitution Check

Astra owns implementation within each assigned branch and its offline tests. Muse/Kit owns browser QA and benchmark launches. Ivan reviews scope and release decisions. Macro, Meso and Micro owners, the world clock, physical queries and gameplay random streams remain untouched by presentation. No new tactical writer, order, knowledge path or controller change is authorized.

For each code slice, record a prediction and acceptance case before editing. Use a separate branch and draft PR against the reviewed experiment base, with its own commit, control, CI, applicable exact-head Kit request, evidence and rollback. Reconcile [tasks](tasks.md) in the changing PR. A green launcher, a screenshot or a previous commit cannot establish acceptance. Check current project gates again before promotion. Never merge by implication.

## Project Structure

### Documentation

[Requirements](spec.md), [data model](data-model.md), [contracts](contracts/scene.md), [validation protocol](quickstart.md), [research](research.md) and [task ledger](tasks.md) share one feature directory. #1438 tracks status and decisions without duplicating checkboxes.

### Source code

`braid/` retains current world and terrain ownership. `tools/defold/` owns the Defold project, texture packaging and rendering. `tools/defold/mission/` owns authoring adapters and draft storage. The proposed shared definitions belong under `braid/scenery/`, with generated read-only exports for the consumers. File pairs below identify initial inspection and edit points, not mandatory edits to every file.

## Phase 1 · Renderer standard

### R1 · Compare WebGPU and WebGL 2

**FR-001** · Requires owner approval of the draft · Start at `tools/defold/project.cjs` and `.github/workflows/braid-defold-web.yml`.

Add an opt-in comparison export with both backends. Keep a WebGL-only control from the same source and preserve the existing Opus entries. Give each variant its own preview folder and build identity. Record the adapter Defold actually created.

**Exit test** — Run the [R1 matrix](quickstart.md) including a supported device, an unavailable adapter and a failed initialization. Prove both real backends can draw a first frame. A forced-backend error is distinct from automatic fallback.

**Rollback** — Build the unchanged WebGL-only preset. No default switch.

### R2 · Select compressed textures safely

**FR-002** · Depends on R1 · Start at `tools/defold/ktx2/ktx.lua` and `tools/defold/ktx2/pack.py`.

Resolve the active backend before checking format support. Reuse the final cropped KTX2 index, ASTC 4×4 and existing decoded fallback. Package the same candidates in both test arms. Never ask a WebGPU canvas for a GL context.

**Exit test** — For each backend verify supported, unsupported, absent and corrupt entries, alpha edges, crop dimensions, orientation, upload evidence and decoded fallback. Include a real compressed upload where advertised.

**Rollback** — Select the existing ktx2=0 path and verify identical placement.

### R3 · Account for resources and recover the view

**FR-003** · Depends on R2 · Start at `tools/defold/fieldworks/memory.js` and `tools/defold/perf.lua`.

Record per-backend live and peak texture estimates, resident tiles, bytes pending disposal and recovery count. Label unavailable measurements. Reset counters on device recreation and ignore stale uploads.

**Exit test** — Exercise pause, rotation, repeated map switches, simulated loss and real resume. Verify the same view, no lost edits, no duplicate frame loop and bounded retained resources. Compare instrumented observations separately from frame timings.

**Rollback** — Disable the proposed diagnostics switch. Restore the R2 build if recovery changes regress.

### R4 · Decide backend eligibility

**FR-004** · Depends on R3 · Start at `tools/defold/perf-summary.cjs` and `tools/defold/phone-perf-check.cjs`.

Compare the two verified paths on desktop and physical iPhone. Record compatibility, performance, thermal observations, image quality and failure behavior. Decide eligibility separately per platform.

**Exit test** — Apply the [device protocol](quickstart.md). Record pass, hold or unsupported per cell with raw evidence. A documented hold completes evaluation while WebGL remains the control.

**Rollback** — Keep WebGL as default. Enabling another default requires a separate explicit decision.

## Phase 2 · Unified object manifest

### M1 · Inventory every object source

**FR-005** · Depends on R4 · Start at `braid/terrain.js` and `tools/defold/mission/scenery-library.js`.

Reconcile #905 with #1418. Enumerate existing maps, campaign placements, Builder types, generated objects, prop groups, transient references and emitted packages. Map legacy IDs to stable families. Give excluded entries an owner and reason.

**Exit test** — Produce source-to-ID counts and an unresolved list. Fail duplicate IDs, alias cycles, collisions and unclassified source entries. Verify oak, ash and spruce produce one Tree picker entry.

**Rollback** — Keep inventory read-only and remove the report hook.

### M2 · Unify artwork and transforms

**FR-006** · Depends on M1 · Start at `tools/defold/mission/scenery-library.js` and `tools/defold/mission/export.cjs`.

Author the versioned object manifest described in [the data model](data-model.md). Reference approved atlas metadata, pivots, metre dimensions, animation and shadows. Resolve source and packed rectangles separately. Preserve cosmetic overrides through save and load.

**Exit test** — Check each referenced rectangle against its actual sheet. Test an asymmetric rotated object, faction truck parts, a multicomponent bridge and a seasonal tree. Reject invalid transforms and absent frames.

**Rollback** — Select the original catalog reader. Keep old saved references intact.

### M3 · Match layers, occlusion and depth

**FR-007** · Depends on M2 · Start at `tools/defold/fx/braid.render_script` and `tools/defold/mission/terrain-plan.js`.

Resolve named passes, stable ties, multipart ordering, depth policy and occlusion using the current Defold render path. Keep core depth independent of atlas order, tile load order, zoom and animation phase.

**Exit test** — Compare ordered draw records and device captures for crowns over fences and fields, deck and water, roof visibility, contact shadows and overlays. Shuffle placements and stream tiles in reverse order.

**Rollback** — Select the pre-M3 draw resolver through the proposed scene switch.

### M4 · Match collision and cover maps

**FR-008** · Depends on M3 · Start at `braid/terrain.js` and `tools/defold/road/field/studio/engine.js`.

Bind manifest profiles to the existing terrain compiler and query owners. Compile geometry in world metres. Distinguish empty, decorative and interactive profiles. Represent openings, rotated bounds and state changes explicitly.

**Exit test** — Compare entry, edge, interior, gap and exit samples for movement, visibility and cover against current terrain results. Include rotated houses, trunks, bridges, damaged objects, unloaded art and a decorative prop. A mismatch blocks migration.

**Rollback** — Disable the proposed profile reader. Retain the previous compiler and source geometry.

### M5 · Gate all consumers on parity

**FR-009** · Depends on M4 · Start at `tools/defold/mission/project-test.cjs` and `tools/defold/package.json`.

Add a common fixture and CI checks for all four source adapters, normalized placements, declared art parts, terrain profiles, legacy saves and package provenance. Keep expected values independent of the code under test.

**Exit test** — Deliberately alter an ID, atlas crop, pivot, ordering key, footprint and cover association separately. Require six targeted failures and a passing clean control. Use adapter checks until each U slice adds live captures.

**Rollback** — Revert only the broken check and pause promotion until equivalent protection is restored.

## Phase 3 · Shared Defold presentation

### U1 · Move existing maps and missions

**FR-010** · Depends on M5 · Start at `braid/landscapes.js` and `tools/defold/road/field/render.js`.

Route existing map and campaign scenery through the shared resolver in shadow comparison first. Match any mission-specific overrides to named variants. Retain current generators, simulation state and random streams.

**Exit test** — Compare Meeting, an existing metropolitan seed, countryside and The Shingle against accepted control snapshots. Verify world equivalence and the common reference scene in each supported game path.

**Rollback** — Disable shared scene selection for current maps and missions.

### U2 · Move Mission Builder

**FR-011** · Depends on U1 · Start at `tools/defold/mission/export.cjs` and `tools/defold/mission/viewport.js`.

Render draft terrain, object previews and thumbnails through Defold. Keep existing HTML controls, tools, selection, undo, validation and storage. Render incomplete drafts without admitting them to play.

**Exit test** — Open existing templates, place and transform an object, undo and redo, save, reload, export, import and play. Check invalid drafts, touch picking, hidden layers and a return from play with no data loss.

**Rollback** — Disable the Builder scene switch and reopen the intact draft in the previous view.

### U3 · Move Hinterland Explorer

**FR-012** · Depends on U2 · Start at `tools/defold/mission/hinterland.js` and `tools/defold/mission/hinterland-preview.js`.

Pin an accepted Hinterland revision before integration. Use the same resolved scene, camera and Defold world renderer. Preserve generation, climate, animation, markers, optional groups, region, finder and recoverable drafts.

**Exit test** — Reopen v1–v5 fixtures. Exercise five layouts and sizes, change appearance, compare the reference scene, retry a failed asset and protect a temporary view. Verify mobile gestures and drawer editing on hardware.

**Rollback** — Disable the Explorer scene switch and keep the existing landscape reader.

### U4 · Retire duplicate world painters

**FR-013** · Depends on U3 · Start at `tools/defold/mission/paint.js` and `tools/defold/mission/hinterland-paint.js`.

Reconcile #1320 and spec 016 first. Remove only verified redundant world drawing code, build references and stale flags once all four paths pass. Keep non-rendering tools, input, accessibility, save readers and game data owners.

**Exit test** — Build from a clean checkout without retired world painters. Exercise both web backends where supported, all four entry paths, thumbnails and old drafts. Audit package contents and rehearse restoring the pinned pre-removal revision.

**Rollback** — Revert the isolated removal commit to the recorded U3 control.

## Phase 4 · Playable landscapes

### P1 · Admit one playable 1 km landscape

**FR-014** · Depends on U4 · Start at `tools/defold/road/field/studio/engine.js` and `tools/defold/mission/adapter.cjs`.

Introduce a versioned opt-in playable reference for a 1 km countryside fixture. Pin generator and manifest versions, placements, edits, objective mapping and spawn metadata. Enforce explicit conversion and dry-run validation. Preserve legacy limits and never silently truncate.

**Exit test** — Load seed 107 with twelve objectives and two selected spawn sites, validate, play, save and reopen. Confirm stable world coordinates and objective IDs beyond F. Reject incompatible versions and excess costs with the original draft recoverable.

**Rollback** — Disable playable import. Preserve landscape export and existing mission saves.

### P2 · Stream and qualify 2–5 km

**FR-015** · Depends on P1 · Start at `tools/defold/ground.lua` and `tools/defold/ground-tiles-test.cjs`.

Use bounded camera-driven streaming, overlap margins, cancellation, versioned tile keys and one stable placement owner across cells. Evict display data only. Qualify 2, 3, 4 and 5 km in order, with separate per-size device budgets.

**Exit test** — Cross borders and reverse direction at multiple zooms, revisit objects after eviction, change seeds mid-load and repeat 1→5→2→1 where admitted. Verify no seams, ghost draws or state changes. Test all five layouts and flags before claiming a combination.

**Rollback** — Lower the admitted size ceiling to the last qualified value. Preserve larger drafts for preview.

### P3 · Complete release and rollback evidence

**FR-016** · Depends on P2 · Start at `tools/defold/mission/project-test.cjs` and `tools/defold/render-recovery-test.cjs`.

Assemble a pinned release candidate and publish support by device, graphics path, map family, size and save version. Record gaps, rollback build and saved-data recovery. Keep unqualified combinations blocked.

**Exit test** — Run the full [acceptance protocol](quickstart.md), exact-head CI, cold and warm loads, interruption and long-session checks. Rehearse downgrade with backup fixtures. Record a release or hold recommendation for Ivan.

**Rollback** — Restore the recorded prior build and limits. Do not overwrite newer saves.

## Complexity Tracking

Four independently selectable transitions are required because a graphics change, a data migration, a renderer retirement and a larger simulation each fail differently. Scope expansions, newly required behavior and unsupported engine combinations return to Ivan for a decision. No slice authorizes production deployment.
