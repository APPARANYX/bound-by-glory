# Renderer retirement tasks

Astra owns presentation and tooling throughout. Dependencies are local to this list. See [validation](quickstart.md) for the commands and [the plan](plan.md) for each boundary.

## First milestone

- [X] T001 [US1] Record the baseline in specs/016-retire-braid-renderers and inventory direct source dependencies in braid/renderer-check.cjs (R0). Owner: Astra. Depends: none. FR-001. Implemented in 2c75f185eaea5f1b2601f3ff59a5a0d6228d7f9d.
- [X] T002 [US1] Keep the Lab out of .github/workflows/deploy-50webs-preview.yml and preview.php (R1). Owner: hosting. Depends: none. FR-002. Inherited from #1301, mirrored on main in #1302.
- [X] T003 [US1] [EV] Exercise current and regressed staging, launcher and Defold inputs in braid/renderer-check.cjs. Owner: Astra. Depends: T001, T002. FR-001, FR-002. Implemented in 2c75f185eaea5f1b2601f3ff59a5a0d6228d7f9d.
- [X] T004 [US2] [EV] Detect host reads and compare clean and instrumented starts in tools/defold/live-test.cjs. Owner: Astra. Depends: T003. FR-003. Implemented in 6af44ff9fe9fb75582a995f26520bb7dcef92bdd.
- [X] T005 [US2] Isolate the generated factory in tools/defold/live.cjs (R2a). Owner: Astra. Depends: T004. FR-003. Implemented in 6af44ff9fe9fb75582a995f26520bb7dcef92bdd.
- [X] T006 [US2] Retire braid/gl-layer.js, its library, tools, UI and dedicated checks together while preserving local review and shared code (R2b). Owner: Astra. Depends: T005. FR-004. Implemented in 312ad594f37413ef07d9035334db66394424cfeb.
- [ ] T007 [US2] [EV] Check asset loading, roof release and live equivalence, then compare local Lab and Defold views per quickstart.md. Owner: Astra offline, Kit visual. Depends: T006. FR-003, FR-004. Hosted smoke checks passed. Matched browser captures, instrumentation and local Lab checks remain open on #1322 and #1323.

## Remaining Canvas and Lab migration

- [ ] T008 [US3] Extract shared settings and helpers from braid/lab.js and compare all options in tools/defold/export.cjs and live.cjs (R3). Owner: Astra. Depends: T007 for acceptance. FR-005. Draft implementation splits setup (5b9421f8f525f146aa76052049f462aeb6b2f13d), daylight (8b77fceee7858dd8292aa4c2c378435a70ef817a) and player view (d6953536f5b2fe676841d5b93902df485b9b5688).
- [ ] T009 [US3] Replace image processing and fixtures in tools/defold including package and lockfile, preserving the final KTX2 path and fallback (R4). Owner: Astra. Depends: T008 for acceptance. FR-006. R4a (cc1e399232797bb6e53f8a635443924617fbe6a1) separates offline battle and fog checks from native Canvas and writes mask, difference and blank pixels directly. R4b runs the dust, pollen and smoke comparisons without native Canvas and reads climate choices without a DOM. R4c decodes opaque RGB8 and RGBA8 screenshot PNGs directly. R4d checks exported terrain, sprite cells and crew sheets from decoded pixels. R4e places non-overlapping breakable stamps into a raw atlas. R4f emits both small project textures without drawing surfaces. R4g validates the final texture index and ASTC layout against the assembled PNG set. R4h matches translucent PNG readback in screenshot and vehicle fixtures. R4i converts full-size terrain and aircraft sheets with the existing Pillow toolchain when available. R4j measures source alpha bounds before packing role sheets. Other image formats, scaled art conversion, compositing, resampling and other fixtures remain.
- [ ] T010 [US3] Validate retained coverage in tools/defold/fieldworks then replace remaining terrain paths in ground.lua, battle.js and page-paint.js (R5, R6). Owner: Astra. Depends: T009. FR-007. R5a checks the installed layer depths, stamp geometry and retained texture lifecycle. No fallback is removed.
- [ ] T011 [US3] Replace tools/defold/fx.js recording and field, road and mission UI drawing in separate changes (R7). Owner: Astra. Depends: T010. FR-007
- [ ] T012 [US3] Remove unused tools/defold/canvas* hosts, native sources and vendor code, then obsolete braid/lab* consumers and checks (R8, R9). Owner: Astra. Depends: T011. FR-008
- [ ] T013 [US3] [EV] Apply quickstart.md to each affected slice and record comparisons, rollback reference, clean desktop and web builds and final dependency audit. Owner: Astra offline, Kit visual. Depends: T008 through T012 for final acceptance. FR-005, FR-006, FR-007, FR-008, FR-009
