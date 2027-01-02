# Feature Specification: One map object across BRAID

**Status**: Active
**Created**: 2026-12-31
**Owner**: Astra for specification and proposed integration, Ivan for acceptance
**Tracking**: [#1438](https://github.com/APPARANYX/bound-by-glory/issues/1438) under #905
**Scope**: R1–R4, M1–M5, U1–U4, P1–P3. [Slice contracts](plan.md) · [Evidence and tasks](tasks.md)

A tree selected in Mission Builder must be the same object someone encounters in a current map, campaign mission or seeded landscape. Its branches can sway over a fence while the trunk stays fixed. Loading a cheaper image on a phone cannot move the trunk or change the result of a terrain query.

## User Scenarios & Testing

### User Story 1 - Try a graphics upgrade without losing the working game (Priority: P1)

**Requirements**: FR-001, FR-002, FR-003, FR-004

**Owner (layer and capability)**: Presentation owns device selection, texture lifetime and display telemetry. The existing game clock and world remain authoritative.

**Independent test**: Open the same saved scene on a supported device and on a browser without the candidate graphics capability. Identify the renderer actually used, compare the view and recover after interruption.

1. Given the comparison build, when a device lacks support, the existing graphics path reaches the same scene or the build reports an actionable failure. A blank view fails.
2. Given a capable device, when the graphics upgrade works but compression does not, the artwork still displays and the diagnostic record names the fallback.
3. Given inconclusive phone measurements, when the team reviews the results, ordinary players retain the existing default.

### User Story 2 - Author one object with consistent physical and visual properties (Priority: P1)

**Requirements**: FR-005, FR-006, FR-007, FR-008, FR-009

**Owner (layer and capability)**: Content owns immutable definitions. The map compiler owns placement conversion. The existing terrain system owns collision and cover queries. Defold owns display.

**Independent test**: Place a tree, fence, house, wall and bridge in a reference scene. Change season, zoom, variant and camera position. Compare anchors, depth, dimensions and terrain query results across all four map paths.

1. Given three cosmetic tree variants, the creator sees one Tree entry. Selecting another crown keeps the same physical footprint and saved identity.
2. Given overlapping layers, a canopy crosses a field and fence without clipping. A bridge deck remains above water and its shadow stays underneath. Objects occluded by a roof follow the game's existing visibility rule.
3. Given a missing definition or invalid shape, publishing reports the source object and reason. The original draft survives. Decorations cannot become hidden obstacles.

### User Story 3 - See the same scene in the editor, preview and game (Priority: P2)

**Requirements**: FR-010, FR-011, FR-012, FR-013

**Owner (layer and capability)**: Defold owns world drawing. Builder owns edits and undo. Explorer owns seed controls and draft storage. Current map and campaign owners retain scenario state.

**Independent test**: Save an incomplete draft, complete it, play it and reopen it. Compare a matching camera view against the game. Repeat through the procedural viewer with art variants and weather.

1. A pre-existing map or mission retains its object positions, order, save identity and physical behavior through migration.
2. Selecting or dragging a draft object changes the intended placement exactly once. Selection handles and planning overlays remain outside the world.
3. A temporary link or failed load never overwrites an unrelated draft. A clean build opens each entry point after redundant world drawing code is removed.

### User Story 4 - Play increasingly large seeded maps (Priority: P3)

**Requirements**: FR-014, FR-015, FR-016

**Owner (layer and capability)**: The generator owns deterministic layout. The mission compiler admits validated playable maps. The world owns their state. Display streaming owns only visible resources.

**Independent test**: Start with an explicitly converted 1 km landscape. Play, save and reopen. At each subsequent size revisit the same edge, crossing and settlement from multiple zoom levels on desktop and phone.

1. An incompatible or oversized draft gets an itemized validation report before play. Its original and every named marker remain recoverable.
2. A supported map can be traversed, saved and revisited without missing ground, wrong layers, duplicate objects or changed terrain answers.
3. A size that fails its device budget stays unavailable for play on that device. Previously accepted sizes still open.

### Edge Cases

- A renderer may be advertised but fail to open. A texture may be supported in principle but absent on the selected device. A suspended tab may lose its drawing surface mid-load.
- One image may cover several cells. A single logical bridge may have multiple visual parts. Adjacent fields can meet under the same crown. A road and a watercourse can overlap in plan view.
- Rotated asymmetric objects, mirrored sprites, clipped edge parcels, old aliases, missing sheets, edited markers, damaged scenery and incomplete saves must have explicit outcomes.
- Bulk placement, undo, quick seed changes and changing weather while an old request completes must leave only the newest successful view active.

## Requirements

### Functional Requirements

- **FR-001** R1 provides an isolated comparison build, an unchanged control, proof of the selected graphics path and a tested fallback on unsupported devices.
- **FR-002** R2 selects compatible textures for the active device, preserves authored crops and reports any fallback without a blank sprite.
- **FR-003** R3 reports comparable resource use and recovers from interrupted rendering without changing game or draft state.
- **FR-004** R4 records a device-by-device adoption decision from matched tests, retaining the current default wherever evidence is missing or worse.
- **FR-005** M1 inventories every reachable object source, maps aliases to stable IDs and records explicit handling for legacy, decorative and composite entries.
- **FR-006** M2 gives each object one artwork definition with physical scale, anchor, orientation, animation, shadow and allowed cosmetic variants.
- **FR-007** M3 defines one draw order and depth policy for surfaces, shadows, bodies, foreground parts, occlusion and overlays. Equal-depth ordering must be deterministic.
- **FR-008** M4 associates each definition with explicit collision and cover geometry or explicit absence. Preserve existing distinctions between movement, visibility and cover.
- **FR-009** M5 rejects duplicate identity, missing art, invalid geometry, unclassified objects and unapproved differences between consumers before release.
- **FR-010** U1 migrates existing maps and campaign missions without changing seeded output, authored state, routes, objectives or accepted gameplay.
- **FR-011** U2 displays Builder drafts and thumbnails through the common presentation path while preserving editing, validation and save compatibility.
- **FR-012** U3 displays Explorer landscapes through that path while retaining 1–5 km previews, seed, climate, region, map types, optional group visibility and saved edits.
- **FR-013** U4 retires duplicate map painters after their final readers move, with a clean-build proof and a tested recovery revision.
- **FR-014** P1 adds a separate, validated 1 km playable import. Preserve every marker, placement and side selection or reject conversion explicitly. Legacy limits remain in force for legacy files.
- **FR-015** P2 admits 2, 3, 4 and 5 km separately with bounded presentation memory, stable identities and continuous physical state across view boundaries.
- **FR-016** P3 publishes a supported combination matrix and evidence for release, downgrade and recovery on real devices.

### Key Entities

An **object definition** describes a reusable kind. A **variant** selects appearance. A **placement** adds an identity, position and orientation. A **physical profile** describes terrain query inputs. A **scene** combines placements with environmental settings. An **evidence record** ties a result to an exact revision, device and scene.

## Success Criteria

### Measurable Outcomes

- **SC-001** Both graphics paths are identified in actual runs, with successful fallback on the negative case. Every candidate adoption cell has a matched control and no unresolved regression.
- **SC-002** All discovered references resolve once or have an explicit, reviewed exclusion. No duplicate picker identities, silent defaults or missing required assets pass validation.
- **SC-003** The four consumers agree on the reference scene's world anchors, visible order and physical queries. Every required negative fixture fails for its intended reason.
- **SC-004** Existing save fixtures reopen and preserve canonical content. Same-seed simulation comparisons produce zero unexpected differences. Migration cannot silently drop data.
- **SC-005** Every admitted size passes its published device budget, repeat-load and recovery suite with zero missing tiles or stale placements. Untested combinations stay visibly unverified.

## Acceptance Evidence

- **Regression** — Offline contract and persistence checks precede hosted comparison. [Quickstart](quickstart.md) defines captures and stop conditions.
- **Equivalence** — Pin control and candidate, seed, environment and inputs. Compare normalized scenes, per-interval and final world state, counters and receipts. Explain any intended visual change separately.
- **Physical validation** — Muse/Kit records exact-build desktop and physical phone evidence, including touch, recovery and image comparisons. Emulation is supplemental.
- **Paired benchmark** — Use matched uninstrumented renderer runs for performance claims. No controller behavior changes are proposed. Any behavior drift blocks the slice pending separate review and applicable project gates.
- **Rollback** — Verify each fallback in [the plan](plan.md) on disposable data before promotion. Retain readable saves and a pinned control.

## Assumptions

This review covers the experiment under #905. It grants no production release, merge, default graphics change, new art or gameplay rebalance. Existing Macro, Meso and Micro owners, timers and knowledge boundaries remain unchanged. Native mobile backend work is outside this HTML5 comparison. The new format must stay usable independently of the graphics API. Each implementation slice needs the preceding evidence specified in the plan.
