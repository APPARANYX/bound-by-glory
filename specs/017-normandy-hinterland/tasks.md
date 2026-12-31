# Tasks — Normandy Hinterland

## US1: Seeded fictional landscape
- [ ] T001 [US1] Owner: Astra; FR-001 FR-002 FR-003 FR-008. Add the isolated deterministic 5,000 m landscape generator and geometry schema in tools/defold/mission/hinterland.js.
- [ ] T002 [US1] [EV] Owner: Astra; Depends: T001. Add seed equivalence, in-bounds geometry, unique data IDs, parcel coverage and decorative road connectivity checks in tools/defold/mission/hinterland-test.cjs.
- [ ] T003 [US1] Owner: Astra; Depends: T001. FR-004: campaign-art viewport painter in tools/defold/mission/hinterland-paint.js.
- [ ] T004 [US1] [EV] Owner: Astra; Depends: T003. Confirm map raster samples at overview and close scale using the existing artwork and non-browser native canvas.

## US2: Seed, markers and persistence
- [ ] T005 [US2] Owner: Astra; Depends: T001. FR-005 FR-006 FR-007: versioned seed/marker document, exactly twelve markers, rename/move, intentional regeneration, local save/reopen and validated JSON import/export in the dedicated preview.
- [ ] T006 [US2] [EV] Owner: Astra; Depends: T005. Verify version/seed/input validation, distinct labels, unmarked towns and data round-trip without silent truncation.
- [ ] T007 [US2] Owner: Astra; Depends: T005. FR-001 FR-006 FR-008: opt-in Mission Builder link and Defold web bundle packaging, while retaining current mission formats.
- [ ] T008 [US2] Owner: Astra; Depends: T007, T010. FR-006 FR-007: subsequent slice for large landscape terrain editing, full Mission Builder round-trip and format compatibility; requires tested resource budgets. Do not imply executable support in first slice.

## US3: View large geography
- [ ] T009 [US3] Owner: Astra; Depends: T003. FR-009: bounded overview cache, responsive preview and redraw of the viewport at detail scale, not a whole-map high-resolution texture.
- [ ] T010 [US3] [EV] Owner: Muse/Kit; Depends: T007, T009. FR-004 FR-007 FR-009. Exact-head desktop and mobile visual/editor QA, assess art load, close-up quality, pan/zoom, seed regeneration, marker operations, load timings and bounded allocations, plus existing mission compatibility. Capture screenshots and report limitations.
- [ ] T011 [US3] [EV] Owner: Astra; Depends: T010. FR-008 FR-009: record exact-head CI results, QA and owner feedback. No tactical behavior benchmark for map-only changes; no unsupported FPS claim.

All checkbox completions require pushed head evidence. First-slice status and exact results are in its PR; later tasks remain open.
