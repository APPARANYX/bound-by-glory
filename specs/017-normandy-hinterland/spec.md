# Feature Specification: Normandy Hinterland

**Feature Branch**: `spec/017-normandy-hinterland`

**Created**: 2026-12-30

**Status**: Active

**Input**: Ivan requested a much larger seeded procedural map in the style of the campaign landscapes: a 5 km by 5 km fictional Norman countryside, dense bocage and foliage, interconnected winding roads, fields, populated places and roughly twelve scattered game objective markers, not one at every town.

## User Scenarios & Testing

### User Story 1 - Explore a new fictional countryside (Priority: P1)

A player selects Normandy Hinterland and a seed, and sees a continuous 25 km² landscape with the visual density and period-inspired rural character of the campaign maps. Varied fields, woodland, hedgerows, orchards, farmyards, hamlets and villages form a coherent landscape rather than uniform repeated blocks.

**Why this priority**: This is the core new map experience.

**Requirements**: FR-001, FR-002, FR-003, FR-004, FR-008

**Owner (layer and capability)**: BRAID terrain generation owns immutable authored geometry; Defold presentation owns its visual representation. Not a Macro, Meso or Micro behavior change.

**Independent Test**: Generate and inspect a map-only preview, comparing repeated output for the same seed and visibly different layouts from distinct seeds.

**Acceptance Scenarios**:

1. Given a valid seed, when Normandy Hinterland is generated, then its world bounds are 5,000 by 5,000 metres and all features lie within them.
2. Given the same generation version and seed, when generated twice, then the authored geography and ordering match exactly.
3. Given distinct seeds, when viewed from fit-to-map and close-up views, then the arrangement changes while retaining the rural style and existing campaign art.

### User Story 2 - Customize and save a landscape (Priority: P2)

A creator selects the new landscape in Mission Builder, sets a seed, sees twelve individually named editable map markers (A–L), and can adjust scenery and markers independently, leaving some settlements unmarked. Edits survive save, reopen, export and import.

**Why this priority**: A reusable generator is more useful than a single static map.

**Requirements**: FR-001, FR-002, FR-005, FR-006, FR-007, FR-008

**Owner (layer and capability)**: Existing Mission Builder terrain authoring and mission serialization own creation, editing and persistence. No new order or simulation writer.

**Independent Test**: Create, edit, save, reopen and export/reimport a generated map; compare authored data and marker labels.

**Acceptance Scenarios**:

1. Given the new preset, when a creator generates a map, then exactly twelve unique neutral map markers are visible across the landscape and not all settlements are marked.
2. Given a generated map with manual edits, when it is saved and reopened, then its seed, size, version, scenery and edits are retained. Regeneration requires an intentional action and confirmation before replacing edits.
3. Given a small legacy mission, when it is opened through the same builder, then the original content and limits for that format remain supported without silent reinterpretation.

### User Story 3 - View a large map comfortably (Priority: P3)

A player opens the countryside on desktop or phone and can inspect both the overall geography and detailed scenery without obvious texture repetition, seams, missing scenery, or unbounded texture allocation.

**Why this priority**: A large map must preserve the current mobile workflow and art quality.

**Requirements**: FR-003, FR-004, FR-007, FR-008, FR-009

**Owner (layer and capability)**: Retained Defold presentation and existing Mission Builder viewport; no replacement renderer.

**Independent Test**: Kit reviews the exact-head preview on desktop and mobile, recording generation/load times, frame-time observations and screenshots at fit, intermediate and close zoom levels.

**Acceptance Scenarios**:

1. Given a generated 5 km map, when panning and zooming across multiple sections, then the camera remains within map bounds, scenery stays in place and existing assets look consistent.
2. Given repeated preview creation and closure, when measured, then cached resources and data remain bounded and no errors occur; any regressions are documented before acceptance.

### Edge Cases

- Seeds at both supported ends, invalid input, repeated regeneration and canceled regeneration.
- Border features, repeated object IDs and missing marker names; invalid data must not silently truncate or corrupt the map.
- A mixed village/field/woodland region, a settlement without a marker, and markers in rural areas.
- Older files, large exports and phone storage errors must receive clear feedback.
- Rendered terrain is fictional and original, not an attempted reconstruction of real-world geography.

## Requirements

### Functional Requirements

- **FR-001**: Provide a distinct, opt-in Normandy Hinterland landscape preset, exactly 5,000 × 5,000 m, independent of existing scenario presets.
- **FR-002**: Support an explicit seed using an isolated deterministic generation stream and a versioned format; equal seed/version/settings produce the same authored data.
- **FR-003**: Produce irregular, interconnected winding rural roads, varied field patterns, hedgerows, orchards and woodland, with scattered farmsteads, settlements and environmental props. Use original fictional layouts.
- **FR-004**: Reuse campaign-style terrain, house, foliage and ground-detail assets; use the existing Defold/KTX2 presentation pipeline, preserving its fallback paths. Visual depth is an art goal; new elevation physics are not part of this feature.
- **FR-005**: Generate twelve unique editable game map markers, labeled A–L by default; some populated places remain unmarked and some markers are not town centers.
- **FR-006**: Expose the seed and preset through Mission Builder; preserve existing manual editing, save/load and portable export/import operations; require confirmation before replacing edited terrain.
- **FR-007**: Validate generated and imported map data without truncation, clearly reject unsupported/invalid input, preserve existing mission files and other maps.
- **FR-008**: Keep map generation and editing free of changes to combat, unit behavior, tactics, weapons, victory logic, or campaign mission scripting. No new movement or command owner.
- **FR-009**: Bound terrain resource allocation and generation/preview workload; assess map load and visual consistency on desktop and mobile before accepting it. No renderer replacement or eager full-map high-resolution texture.

### Key Entities

- **Landscape preset**: stable ID, name, generator version, seed, fixed map dimensions, authored scenery.
- **Landscape features**: winding road strips, field parcels, decorative hedge and tree elements, woodland, buildings and farmyard scenery.
- **Game map markers**: stable IDs and editable names, independent from scenery and settlements.
- **Saved landscape**: the seed/version/settings plus the authored geography and creator edits, compatible with the existing persistence flow.

## Success Criteria

- **SC-001**: Every tested generated map has exact 5,000 m square bounds, finite in-bounds coordinates and valid unique identifiers.
- **SC-002**: Repeated generation with identical input matches exactly; selected differing seeds produce differing geography. Test map geometry only, not battle runs.
- **SC-003**: Each new preset has exactly twelve distinct, legible markers; at least one settlement is unmarked.
- **SC-004**: Saved and exported edited landscapes re-open with identical authored geometry and metadata; legacy fixtures still round-trip.
- **SC-005**: Kit's exact-head desktop and mobile visual checks show continuous countryside art across fit, mid and close zoom views, with no missing terrain or obvious repeated grid; report measured generation/loading time, resource use and frame-time observations before acceptance.
- **SC-006**: No existing map, campaign chapter, command path or renderer default is changed; opting out simply selects the preexisting maps.

## Acceptance Evidence

- **Regression**: Seed determinism, coordinate/bounds/schema checks, marker uniqueness and count, legacy format fixtures, edit/save/import round-trip, and bounded view allocation checks. Existing tests remain green on the exact head.
- **Deterministic equivalence**: Existing preset outputs and legacy mission fixtures unchanged under the same seed; the new opt-in layout is intentionally different.
- **Physical validation**: Muse/Kit exact-head visual/editor QA; not a tactical or combat behavior change.
- **Paired benchmark**: Not applicable to map-only authoring and visual generation. If later work needs simulation behavior changes, scope and acceptance must be separately approved.
- **Rollback**: Opt-in preset; existing presets remain available. Disable its menu entry or revert its isolated slice without changing existing maps.

## Assumptions and current constraints

- Inspected BRAID integration base `f7d925ff07499c838050d38fd3548b9399967f5a` (PR #905, not Main).
- Current Mission Builder `tools/defold/road/field/studio/engine.js` supports 250–800 m, at most 1,200 objects and six markers. `tools/defold/mission/editor.js` uses A–F, a small-map size selector and a 1 MB import ceiling. These are explicit product/format constraints rather than a reason to scale an existing small map blindly.
- Current `braid/countryside.js` and `braid/landscapes.js` own seeded layout generation, and the current editor/presentation system already has seed handling and campaign art. Reuse their conventions where suitable. A dedicated generator and a versioned large-landscape authoring contract may be appropriate; planning must verify resource limits and backward compatibility before implementation.
- Prioritize a terrain-only/editor preview first so the owner can judge visual density and scale. No larger unit counts, scripted orders, AI tuning, real geography or actual conflict modeling are part of this request.
- Map density and town names are design choices; the default of exactly twelve markers and opt-in preset are proposed for owner confirmation.
- A 5 km map is approximately 17.4 times the area of Twin Valleys. Large-map renderer and editor budgets need evidence, not extrapolation.
- Ivan approved specification PR #1413 and explicitly authorized building the first map-only preview. Full Mission Builder integration and executable scenario support remain separate validation work. Merges still require exact-head green CI and explicit owner approval.


### User Story 4 - Explore landscape settings (Priority: P1)

**Requirements**: FR-010, FR-011, FR-012
**Owner (layer and capability)**: Astra, landscape authoring preview. Ivan approved this extension on 2026-12-31 for #1418.

Generate a fictional region at a chosen size, then inspect the same location under different conditions. The original 5 km Normandy case remains the reference for FR-005. The following options extend it for configurable previews.

- **FR-010**: Offer 1–5 km square maps in kilometre steps with adjustable settlement, woodland, water and marker counts. Preserve metre-scale objects and connected roads. Keep edited markers across save and import, including legacy landscapes.
- **FR-011**: Switch among four seasons, five lighting presets and six weather types at the current camera without re-rolling the terrain. Respect motion controls.
- **FR-012**: Offer Normandy, Ardennes, Italian, Dutch and North African landscapes with distinct field, vegetation, water and settlement patterns. Use the shared art library. No real location import.

**Acceptance Evidence**: Compare seed 107 with the previous default, check bounded geometry, dry markers and reproducible JSON at each size, inspect visual changes at a fixed camera and exercise draft protection. Kit verifies phone and desktop interactions. No simulation, physics or benchmark changes. Revert the preview extension together, retaining older saves.
