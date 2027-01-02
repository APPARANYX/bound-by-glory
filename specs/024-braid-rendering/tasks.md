# Tasks: One map object across BRAID

[Tracker #1438](https://github.com/APPARANYX/bound-by-glory/issues/1438) · [Plan and exit criteria](plan.md) · [Protocol](quickstart.md)

**Status** [M1 #1459](https://github.com/APPARANYX/bound-by-glory/pull/1459) merged into BRAID. [M2 #1461](https://github.com/APPARANYX/bound-by-glory/pull/1461) and [M3 #1462](https://github.com/APPARANYX/bound-by-glory/pull/1462) merged into BRAID. Ivan accepted [Kit’s remaining device gaps](https://github.com/APPARANYX/bound-by-glory/pull/1462#issuecomment-8294527975) for integration. T021 remains open. [M4 #1467](https://github.com/APPARANYX/bound-by-glory/pull/1467) has green CI and a [mixed functional pass](https://github.com/APPARANYX/bound-by-glory/pull/1467#issuecomment-8297635028). [M5 #1471](https://github.com/APPARANYX/bound-by-glory/pull/1471) is stacked on M4. U1 is opt-in pending hosted validation. [R4 #1451](https://github.com/APPARANYX/bound-by-glory/pull/1451) merged with a **hold** for desktop and iPhone ([scope and prediction](https://github.com/APPARANYX/bound-by-glory/issues/1438#issuecomment-8284939918)). This is the only implementation checklist. Owners below are proposed until assignment on a slice branch. Each slice has a pre-change check, one implementation and an evidence decision. The source path is the starting point. New check paths are proposed where needed. Cite a PR or commit when ticking an implementation task. Keep validation and acceptance distinct.

## Setup and ownership

Ivan approved #1439 and authorized R1, then R2 on the [R1 draft](https://github.com/APPARANYX/bound-by-glory/pull/1440) at `0b736c2fc44acd9110918f1d2bd70a8d70bb0378`. Ivan authorized the remaining renderer drafts, including Kit requests, on [#1443](https://github.com/APPARANYX/bound-by-glory/pull/1443) at `442448a8`. T003, T006 and T009 stay open. [R3 #1449](https://github.com/APPARANYX/bound-by-glory/pull/1449) is pinned at `fb66171e`. #905 was rechecked at `de4764a2`. The restacked comparison uses the release-first publisher from #1453 on #905 at `de4764a21c66daef752a0d9bada75e7b2ee853f8` plus the documentation in #1439. Evidence recorded before this restack applies only to its original revision. Fresh CI and Kit results are tracked on each PR and #1438. Pin the current #905 base and check overlapping branches first. Each slice depends on the previous evidence decision. A documented R4 hold retains WebGL and permits M1. Reconcile the #1418 stack before using its code. No deployment or merge authority transfers through this list.

## User Story 1 · Graphics comparison

### R1 · Compare WebGPU and WebGL 2

- [X] T001 [US1] [EV] Distinguish requested from active adapter, missing WebGPU, failed automatic initialization and unchanged ordinary exports in `tools/defold/backend-test.cjs`. FR-001 · Owner: Astra · Depends: Ivan's go · Status: Implemented · [67169b75](https://github.com/APPARANYX/bound-by-glory/commit/67169b75ad6d14e429d475a5d01267bc7dbf80dc)
- [X] T002 [US1] Add an opt-in comparison export with both backends. Start at `tools/defold/project.cjs` and `.github/workflows/braid-defold-web.yml`. Apply the full [R1 contract](plan.md#r1--compare-webgpu-and-webgl-2). FR-001 · Owner: Astra · Depends: T001 · Status: Implemented · [67169b75](https://github.com/APPARANYX/bound-by-glory/commit/67169b75ad6d14e429d475a5d01267bc7dbf80dc)
- [ ] T003 [US1] [EV] Run the [R1 matrix](quickstart.md) including a supported device, an unavailable adapter and a failed initialization. Prove both real backends can draw a first frame. A forced-backend error is distinct from automatic fallback. Record exact-head browser evidence and exceptions on the slice PR. FR-001 · Owner: Muse/Kit · Depends: T002 · Status: Assigned · Mixed. [WebGL 2 parity](https://github.com/APPARANYX/bound-by-glory/pull/1440#issuecomment-8270697091) and [software WebGPU draw](https://github.com/APPARANYX/bound-by-glory/pull/1440#issuecomment-8273355470) recorded. Hardware confirmation and automatic initialization failure remain open.

### R2 · Select compressed textures safely

- [X] T004 [US1] [EV] Detect corrupt indices, unsupported formats, wrong crop bounds and a GL-only capability check on the candidate path in `tools/defold/ktx2/check.py`. FR-002 · Owner: Astra · Depends: T003 · Status: Implemented · [82acd8fe](https://github.com/APPARANYX/bound-by-glory/commit/82acd8feb0d44cbf230262212f19509b0819f79b)
- [X] T005 [US1] Resolve the active backend before checking format support. Start at `tools/defold/ktx2/ktx.lua` and `tools/defold/ktx2/pack.py`. Apply the full [R2 contract](plan.md#r2--select-compressed-textures-safely). FR-002 · Owner: Astra · Depends: T004 · Status: Implemented · [82acd8fe](https://github.com/APPARANYX/bound-by-glory/commit/82acd8feb0d44cbf230262212f19509b0819f79b)
- [ ] T006 [US1] [EV] For each backend verify supported, unsupported, absent and corrupt entries, alpha edges, crop dimensions, orientation, upload evidence and decoded fallback. Include a real compressed upload where advertised. Record exact-head browser evidence and exceptions on the slice PR. FR-002 · Owner: Muse/Kit · Depends: T005 · Status: Assigned · Exact-head browser and supported-device evidence pending.

### R3 · Account for resources and recover the view

- [X] T007 [US1] [EV] Detect unknown memory recorded as zero, leaked resource handles and stale uploads after recovery in `tools/defold/fieldworks/memory-test.cjs`. FR-003 · Owner: Astra · Depends: T006 · Status: Implemented · [#1449](https://github.com/APPARANYX/bound-by-glory/pull/1449) offline checks
- [X] T008 [US1] Record per-backend live and peak texture estimates, resident tiles, bytes pending disposal and recovery count. Start at `tools/defold/fieldworks/memory.js` and `tools/defold/perf.lua`. Apply the full [R3 contract](plan.md#r3--account-for-resources-and-recover-the-view). FR-003 · Owner: Astra · Depends: T007 · Status: Implemented · [#1449](https://github.com/APPARANYX/bound-by-glory/pull/1449) runtime evidence pending
- [ ] T009 [US1] [EV] Exercise pause, rotation, repeated map switches, simulated loss and real resume. Verify the same view, no lost edits, no duplicate frame loop and bounded retained resources. Compare instrumented observations separately from frame timings. Record exact-head browser evidence and exceptions on the slice PR. FR-003 · Owner: Muse/Kit · Depends: T008 · Status: Assigned · [Kit](https://github.com/APPARANYX/bound-by-glory/pull/1449#issuecomment-8285023355)

### R4 · Decide backend eligibility

- [X] T010 [US1] [EV] Reject mismatched builds, short capture windows, missing adapter identity and unpaired samples in `tools/defold/phone-perf-check.cjs`. FR-004 · Owner: Astra · Depends: T009 · Status: Implemented · [b6bdbdb2](https://github.com/APPARANYX/bound-by-glory/commit/b6bdbdb29ce025b57bfe94c4e79a5415dbaffa4b) synthetic checks only
- [ ] T011 [US1] Compare the two verified paths on desktop and physical iPhone. Start at `tools/defold/perf-summary.cjs` and `tools/defold/phone-perf-check.cjs`. Apply the full [R4 contract](plan.md#r4--decide-backend-eligibility). FR-004 · Owner: Astra · Depends: T010 · Status: Hold, no matched device records
- [ ] T012 [US1] [EV] Apply the [device protocol](quickstart.md). Record pass, hold or unsupported per cell with raw evidence. A documented hold completes evaluation while WebGL remains the control. Record exact-head browser evidence and exceptions on the slice PR. FR-004 · Owner: Muse/Kit · Depends: T011 · Status: Assigned, pending physical evidence

**Evidence decision** · Hold on desktop cold and warm, and physical iPhone Safari cold and warm. No qualified R4 pairs or accepted device memory ceilings are on record. [R2 phone observations](https://github.com/APPARANYX/bound-by-glory/issues/1438) are useful smoke evidence. They cannot supply R4 raw frame times. T009, T011 and T012 remain open. WebGL stays the control.

## User Story 2 · Shared definitions

### M1 · Inventory every object source

- [X] T013 [US2] [EV] Capture unresolved sources and reject duplicate picker entries, cyclic aliases and missing ownership in `braid/scenery/inventory-check.cjs`. FR-005 · Owner: Astra · Depends: T012 · Status: Merged into BRAID [#1459](https://github.com/APPARANYX/bound-by-glory/pull/1459) · [4bc6ce1e](https://github.com/APPARANYX/bound-by-glory/commit/4bc6ce1ed3096ebb19a1a258a2828a954b4c71e9)
- [X] T014 [US2] Inventory all object references and reconcile #905 with #1418. Start at `braid/terrain.js` and `tools/defold/mission/scenery-library.js`. Apply the full [M1 contract](plan.md#m1--inventory-every-object-source). FR-005 · Owner: Astra · Depends: T013 · Status: Merged into BRAID [#1459](https://github.com/APPARANYX/bound-by-glory/pull/1459) · [4bc6ce1e](https://github.com/APPARANYX/bound-by-glory/commit/4bc6ce1ed3096ebb19a1a258a2828a954b4c71e9)
- [X] T015 [US2] [EV] Produce source-to-ID counts and an unresolved list. Fail duplicate IDs, alias cycles, collisions and unclassified source entries. Verify oak, ash and spruce produce one Tree picker entry. Record offline results on the slice PR. FR-005 · Owner: Astra · Depends: T014 · Status: Merged into BRAID [#1459](https://github.com/APPARANYX/bound-by-glory/pull/1459) · [4bc6ce1e](https://github.com/APPARANYX/bound-by-glory/commit/4bc6ce1ed3096ebb19a1a258a2828a954b4c71e9)

**M1 offline evidence** · On [#905 at f2fea949](https://github.com/APPARANYX/bound-by-glory/commit/f2fea94952bdb725272bb87f8843d33d7311cdd1) and the separate [#1418 snapshot](https://github.com/APPARANYX/bound-by-glory/commit/8308aafefe9eb7ad2ba4b723b079eb83034738a0), `node braid/scenery-check.cjs --json` reported 751 mapped source/key pairs, 100 owned exclusions and zero unresolved pairs. The 76 IDs include seven non-placeable references. Oak, ash and spruce yield one Tree. Adding `--hinterland /path/to/pinned-checkout` produced identical output. See the slice PR for the matrix, limitations and CI. The R4 hold permits this offline step. [Software WebGPU](https://github.com/APPARANYX/bound-by-glory/pull/1451#issuecomment-8292071253) adds functional evidence only. WebGL remains the default.

### M2 · Unify artwork and transforms

- [X] T016 [US2] [EV] Compare pivot, visual dimensions, source and packed rectangles, orientation and immutable physical IDs in `braid/scenery/art-check.cjs`. FR-006 · Owner: Astra · Depends: T015 · Status: Implemented · [79275d13](https://github.com/APPARANYX/bound-by-glory/commit/79275d138f52b82457a373bdbb847a3dca7b2ebc)
- [X] T017 [US2] Define the [versioned object manifest](data-model.md) under `braid/scenery/` and resolve existing art metadata. Start at `tools/defold/mission/scenery-library.js` and `tools/defold/mission/export.cjs`. Apply the full [M2 contract](plan.md#m2--unify-artwork-and-transforms). FR-006 · Owner: Astra · Depends: T016 · Status: Implemented · [79275d13](https://github.com/APPARANYX/bound-by-glory/commit/79275d138f52b82457a373bdbb847a3dca7b2ebc)
- [X] T018 [US2] [EV] Check each referenced rectangle against its actual sheet. Test an asymmetric rotated object, faction truck parts, a multicomponent bridge and a seasonal tree. Reject invalid transforms and absent frames. Record offline results on the slice PR. FR-006 · Owner: Astra · Depends: T017 · Status: Implemented · [79275d13](https://github.com/APPARANYX/bound-by-glory/commit/79275d138f52b82457a373bdbb847a3dca7b2ebc)

**M2 offline evidence** · Based on #905 at `6da4a9fd` after [M1](https://github.com/APPARANYX/bound-by-glory/commit/f5568d2c2fc95ab86545ec630564e2f89002467f) and #1450. Run `node braid/scenery-art-check.cjs` with optional `--hinterland /path/to/8308aafe`. The check covers 251 placeable keys, 162 frame keys, 22 decoded sheets, the retained fieldworks atlas and the half-scale truck export. It checks placement round trips and rejects unsupported input. Of 69 placeable families, 23 reference their existing visual producers for procedural or stateful drawings. This is an offline contract. No consumer migration, visual acceptance, physics change or renderer switch. The default reader remains unchanged.

### M3 · Match layers, occlusion and depth

- [X] T019 [US2] [EV] Shuffle tile arrival and placement order and detect an inverted canopy, duplicated shadow and incorrect roof occlusion in `tools/defold/scenery-order-test.cjs`. FR-007 · Owner: Astra · Depends: T018 · Status: Implemented · [d4373553](https://github.com/APPARANYX/bound-by-glory/commit/d4373553ddbab22c2d09bf04782e155692c1a363)
- [X] T020 [US2] Resolve named passes, stable ties, multipart ordering, depth policy and occlusion using the current Defold render path. Start at `tools/defold/fx/braid.render_script` and `tools/defold/mission/terrain-plan.js`. Apply the full [M3 contract](plan.md#m3--match-layers-occlusion-and-depth). FR-007 · Owner: Astra · Depends: T019 · Status: Implemented · [d4373553](https://github.com/APPARANYX/bound-by-glory/commit/d4373553ddbab22c2d09bf04782e155692c1a363)
- [ ] T021 [US2] [EV] Compare ordered draw records and device captures for crowns over fences and fields, deck and water, roof visibility, contact shadows and overlays. Shuffle placements and stream tiles in reverse order. Record exact-head browser evidence and exceptions on the slice PR. FR-007 · Owner: Muse/Kit · Depends: T020 · Status: Assigned · [Meeting 7 ran on both modes](https://github.com/APPARANYX/bound-by-glory/pull/1462#issuecomment-8294527975). Other scenes, exact pixel comparisons, live blast events and physical device checks remain open.

**M3 offline evidence** · From `tools/defold`, run `node scenery-order-test.cjs --records` for 30 ordered records, nine permutations at three zoom levels, a four-tile seam and negative controls. `node ground-tiles-test.cjs` checks reverse replies, sprite positions, occupancy, collapse and rollback. The M2 record projection stays offline until the consumer migrations. Live `sceneDepth=1` uses the policy for terrain layers, roofs, campaign pages and retained vegetation. Omit the flag or set it to zero to restore existing ordering. Device comparisons remain open.

**Player-view add-on** · [a9170ca3](https://github.com/APPARANYX/bound-by-glory/commit/a9170ca343efb4647a238637a9537755836393d4) adds distance-scaled shake and a cool wash for nearby explosions. `node blast-feel-test.cjs` checks four profiles, muted play, recovery and 120 ticks of packet parity outside the optional feedback value. `blastFeel=0` restores the previous feedback independently of scene depth. Kit checks this separately.

### M4 · Match collision and cover maps

- [X] T022 [US2] [EV] Compare rotated footprints, entry gaps, state changes, offscreen queries and explicitly decorative objects in `braid/scenery/geometry-check.cjs`. FR-008 · Owner: Astra · Depends: T021 · Status: Implemented · [28acf82c](https://github.com/APPARANYX/bound-by-glory/commit/28acf82c1d904394bed5d0de10e570053c181925)
- [X] T023 [US2] Bind manifest profiles to the existing terrain compiler and query owners. Start at `braid/terrain.js` and `tools/defold/road/field/studio/engine.js`. Apply the full [M4 contract](plan.md#m4--match-collision-and-cover-maps). FR-008 · Owner: Astra · Depends: T022 · Status: Implemented · [28acf82c](https://github.com/APPARANYX/bound-by-glory/commit/28acf82c1d904394bed5d0de10e570053c181925)
- [X] T024 [US2] [EV] Compare entry, edge, interior, gap and exit samples for movement, visibility and cover against current terrain results. Include rotated houses, trunks, bridges, damaged objects, unloaded art and a decorative prop. A mismatch blocks migration. Record offline results on the slice PR. FR-008 · Owner: Astra · Depends: T023 · Status: Implemented · [28acf82c](https://github.com/APPARANYX/bound-by-glory/commit/28acf82c1d904394bed5d0de10e570053c181925)

**M4 offline evidence** · Based on #905 after #1464. Run `node braid/scenery-geometry-check.cjs`. The profile table covers 76 definitions. On representative fixtures 119 probe locations matched original movement, visibility and cover results in three damage states with and without visual parts. The opt-in offline reader uses the existing mission compiler, terrain queries and watercourse. Stateful and generator-owned carriers require their source geometry. Missing or stale bindings are rejected. Omit `sceneGeometry` or pass 0 to keep the original terrain. No live migration or device acceptance.

**M4 presentation changes** · [a15b2660](https://github.com/APPARANYX/bound-by-glory/commit/a15b266094ed9752e8d6df1b1218462baad66722) scales just the sustained hiss to 25% linear gain. [0d92cee5](https://github.com/APPARANYX/bound-by-glory/commit/0d92cee5673569085e14596fdbbce54905fd252b) staggers Defold drop animations without changing roster time. Compare `dropStagger=0` and 1. Run `node tools/defold/sound-test.cjs` and `node braid/air-stagger-check.cjs`. Hosted listening and animation checks belong to Kit.

### M5 · Gate all consumers on parity

- [X] T025 [US2] [EV] Exercise six independent corruptions of the shared scene alongside a clean reference in `tools/defold/mission/scene-parity-test.cjs`. FR-009 · Owner: Astra · Depends: T024 · Status: Implemented · [eb0a2a53](https://github.com/APPARANYX/bound-by-glory/commit/eb0a2a537a3e72e6ccd3bfc026df90d7fc9f7800)
- [X] T026 [US2] Add a common fixture and CI checks for all four source adapters, normalized placements, declared art parts, terrain profiles, legacy saves and package provenance. Start at `tools/defold/mission/project-test.cjs` and `tools/defold/package.json`. Apply the full [M5 contract](plan.md#m5--gate-all-consumers-on-parity). FR-009 · Owner: Astra · Depends: T025 · Status: Implemented · [eb0a2a53](https://github.com/APPARANYX/bound-by-glory/commit/eb0a2a537a3e72e6ccd3bfc026df90d7fc9f7800)
- [X] T027 [US2] [EV] Deliberately alter an ID, atlas crop, pivot, ordering key, footprint and cover association separately. Require six targeted failures and a passing clean control. Use adapter checks until each U slice adds live captures. Record offline results on the slice PR. FR-009 · Owner: Astra · Depends: T026 · Status: Implemented · [eb0a2a53](https://github.com/APPARANYX/bound-by-glory/commit/eb0a2a537a3e72e6ccd3bfc026df90d7fc9f7800)

**M5 offline evidence** · Run `npm run test:scene -- /path/to/pinned/hinterland.js` in `tools/defold`. CI checks out only the #1418 reader at `8308aafe` and verifies its Git blob before use. On M4 at `e4eabeeb`, all four adapters passed three reference cases each with 27 ordered parts per case. Each rejected the six independent faults. A zero heading in north-west space now survives a JSON round trip without a signed-zero mismatch. The gate checked v1/v2 mission data, all six campaign packages and v1–v5 landscape saves. Shapes absent from a legacy palette use explicit fixture overlays. This verifies offline projections only. Live captures and migration remain with U1–U3.

## User Story 3 · Presentation migration

### U1 · Move existing maps and missions

- [X] T028 [US3] [EV] Pin same-seed current map and campaign outputs with interval and final-state comparisons in `tools/defold/mission/project-test.cjs`. FR-010 · Owner: Astra · Depends: T027 · Status: Implemented · [bdd74729](https://github.com/APPARANYX/bound-by-glory/commit/bdd747293a72ecaba947a8bd0dd2471d3ae32002)
- [X] T029 [US3] Route existing map and campaign scenery through the shared resolver in shadow comparison first. Start at `braid/landscapes.js` and `tools/defold/road/field/render.js`. Apply the full [U1 contract](plan.md#u1--move-existing-maps-and-missions). FR-010 · Owner: Astra · Depends: T028 · Status: Implemented · [37cba615](https://github.com/APPARANYX/bound-by-glory/commit/37cba61596d636cb73f05a821cf61a87e00f0a60)
- [ ] T030 [US3] [EV] Compare Meeting, an existing metropolitan seed, countryside and The Shingle against accepted control snapshots. Verify world equivalence and the common reference scene in each supported game path. Record exact-head browser evidence and exceptions on the slice PR. FR-010 · Owner: Muse/Kit · Depends: T029 · Status: Pending hosted validation

**U1 offline evidence** · Run `node mission/project-test.cjs --game-view` in `tools/defold`. Meeting 7, Metropolitan 107, Countryside 0 and The Shingle 60710 matched the M5 control at ticks 0, 10, 20 and 30 with logisticsFlow disabled for the control. Ordinary, off, shadow and selected packet streams matched. All 16 paired PNGs matched exactly. Both factories checked the eight game atlas crops in the reference scene. Nine altered tables and a missing named roof restored the old reader. Use `sharedGameView=shadow` to compare, `1` to select after comparison and `0` or omission for rollback. Live overlays, longer battles and device captures remain unverified. T030 stays open.

### U2 · Move Mission Builder

- [ ] T031 [US3] [EV] Pin Builder thumbnail, undo, draft, order and selection behavior across old and new saves in `tools/defold/mission/editor-test.cjs`. FR-011 · Owner: Astra · Depends: T030 · Status: Planned
- [ ] T032 [US3] Render draft terrain, object previews and thumbnails through Defold. Start at `tools/defold/mission/export.cjs` and `tools/defold/mission/viewport.js`. Apply the full [U2 contract](plan.md#u2--move-mission-builder). FR-011 · Owner: Astra · Depends: T031 · Status: Planned
- [ ] T033 [US3] [EV] Open existing templates, place and transform an object, undo and redo, save, reload, export, import and play. Check invalid drafts, touch picking, hidden layers and a return from play with no data loss. Record exact-head browser evidence and exceptions on the slice PR. FR-011 · Owner: Muse/Kit · Depends: T032 · Status: Planned

### U3 · Move Hinterland Explorer

- [ ] T034 [US3] [EV] Pin v1–v5 landscape round trips, climate, camera, interrupted loads and temporary-link draft protection in `tools/defold/mission/hinterland-test.cjs`. FR-012 · Owner: Astra · Depends: T033 · Status: Planned
- [ ] T035 [US3] Migrate Explorer to the shared scene using an accepted Hinterland revision. Start at `tools/defold/mission/hinterland.js` and `tools/defold/mission/hinterland-preview.js`. Apply the full [U3 contract](plan.md#u3--move-hinterland-explorer). FR-012 · Owner: Astra · Depends: T034 · Status: Planned
- [ ] T036 [US3] [EV] Reopen v1–v5 fixtures. Exercise five layouts and sizes, change appearance, compare the reference scene, retry a failed asset and protect a temporary view. Verify mobile gestures and drawer editing on hardware. Record exact-head browser evidence and exceptions on the slice PR. FR-012 · Owner: Muse/Kit · Depends: T035 · Status: Planned

### U4 · Retire duplicate world painters

- [ ] T037 [US3] [EV] Fail an emitted package that still calls the retired painter or loses a required shared dependency in `tools/defold/mission/retirement-test.cjs`. FR-013 · Owner: Astra · Depends: T036 · Status: Planned
- [ ] T038 [US3] Reconcile #1320 and spec 016, then remove redundant drawing paths. Start at `tools/defold/mission/paint.js` and `tools/defold/mission/hinterland-paint.js`. Apply the full [U4 contract](plan.md#u4--retire-duplicate-world-painters). FR-013 · Owner: Astra · Depends: T037 · Status: Planned
- [ ] T039 [US3] [EV] Build from a clean checkout without retired world painters. Exercise both web backends where supported, all four entry paths, thumbnails and old drafts. Audit package contents and rehearse restoring the pinned pre-removal revision. Record exact-head browser evidence and exceptions on the slice PR. FR-013 · Owner: Muse/Kit · Depends: T038 · Status: Planned

## User Story 4 · Playable landscapes

### P1 · Admit one playable 1 km landscape

- [ ] T040 [US4] [EV] Pin v1 rejection boundaries and require an explicit 1 km conversion preserving twelve objective IDs and both sites in `tools/defold/mission/worker-test.cjs`. FR-014 · Owner: Astra · Depends: T039 · Status: Planned
- [ ] T041 [US4] Introduce a versioned opt-in playable reference for a 1 km countryside fixture. Start at `tools/defold/road/field/studio/engine.js` and `tools/defold/mission/adapter.cjs`. Apply the full [P1 contract](plan.md#p1--admit-one-playable-1-km-landscape). FR-014 · Owner: Astra · Depends: T040 · Status: Planned
- [ ] T042 [US4] [EV] Load seed 107 with twelve objectives and two selected spawn sites, validate, play, save and reopen. Confirm stable world coordinates and objective IDs beyond F. Reject incompatible versions and excess costs with the original draft recoverable. Record exact-head browser evidence and exceptions on the slice PR. FR-014 · Owner: Muse/Kit · Depends: T041 · Status: Planned

### P2 · Stream and qualify 2–5 km

- [ ] T043 [US4] [EV] Vary stream order and budget pressure and detect duplicated placements, seams, lost physics and late writes in `tools/defold/ground-tiles-test.cjs`. FR-015 · Owner: Astra · Depends: T042 · Status: Planned
- [ ] T044 [US4] Use bounded camera-driven streaming, overlap margins, cancellation, versioned tile keys and one stable placement owner across cells. Start at `tools/defold/ground.lua` and `tools/defold/ground-tiles-test.cjs`. Apply the full [P2 contract](plan.md#p2--stream-and-qualify-25-km). FR-015 · Owner: Astra · Depends: T043 · Status: Planned
- [ ] T045 [US4] [EV] Cross borders and reverse direction at multiple zooms, revisit objects after eviction, change seeds mid-load and repeat 1→5→2→1 where admitted. Verify no seams, ghost draws or state changes. Test all five layouts and flags before claiming a combination. Record exact-head browser evidence and exceptions on the slice PR. FR-015 · Owner: Muse/Kit · Depends: T044 · Status: Planned

### P3 · Complete release and rollback evidence

- [ ] T046 [US4] [EV] Reject a support matrix missing a required control, platform, save version or rollback result in `tools/defold/render-recovery-test.cjs`. FR-016 · Owner: Astra · Depends: T045 · Status: Planned
- [ ] T047 [US4] Assemble a pinned release candidate and publish support by device, graphics path, map family, size and save version. Start at `tools/defold/mission/project-test.cjs` and `tools/defold/render-recovery-test.cjs`. Apply the full [P3 contract](plan.md#p3--complete-release-and-rollback-evidence). FR-016 · Owner: Astra · Depends: T046 · Status: Planned
- [ ] T048 [US4] [EV] Run the full [acceptance protocol](quickstart.md), exact-head CI, cold and warm loads, interruption and long-session checks. Rehearse downgrade with backup fixtures. Record a release or hold recommendation for Ivan. Record exact-head browser evidence and exceptions on the slice PR. FR-016 · Owner: Muse/Kit · Depends: T047 · Status: Planned

## Convergence

After each accepted slice, reconcile the actual branch, source SHA, exact CI and evidence URLs, rollback proof and residual gaps here. For P3, run the repository documentation checker again, map each requirement to evidence, and ask Ivan for acceptance. A missing control, unexplained difference or unavailable physical check remains open.
