# Tasks: Soldier Skill Tuning Lab

**Input**: Design documents from `specs/006-soldier-skill-tuning-lab/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/skills-lab-tuning.md

**Evidence is not optional.** Every user story gets at least one `[EV]` task. Lab-only tooling requires offline checks and Kit physical validation where it exercises native tactical behavior; no production benchmark is required while defaults remain unchanged.

## Format: `- [ ] TNNN [P?] [USn] [EV?] Description (FR-NNN, ...) Owner: <agent>; Depends: TNNN; Status: <state>`

## Phase 1: Setup and ownership

- [x] T001 Open a GitHub tracking issue for spec 006 and record the owner of Skills Lab config, each tuning adapter, agent transport and MCP schema (FR-001, FR-008) Status: Done — [issue #876](https://github.com/APPARANYX/bound-by-glory/issues/876), owners in plan.md, [PR #877](https://github.com/APPARANYX/bound-by-glory/pull/877)
- [ ] T002 [P] Confirm no new soldier/squad/order/destination writer is introduced; record that the wire-map baseline stays unchanged (FR-006, FR-012) Status: Planned

## Phase 2: User Story 1 - Tune a skill and retry without reloading (Priority: P1)

**Goal**: owner-backed tunables and an in-place same-seed reset, including the 100 m cover case.
**Rollback**: `?skillLabTuning=0`

- [x] T003 [US1] [EV] Add `tools/ai-sim-harness/soldier-skill-tuning-check.js` covering drill config validation, default equivalence, atomic rejection, fast reset equality, 100 m cover range, and no page navigation (FR-001, FR-002, FR-003, FR-004, FR-011, FR-012) Status: Done — `soldier-skill-tuning-check.js` on main, PASS in [#878](https://github.com/APPARANYX/bound-by-glory/pull/878) merged `9f73c927`; Kit gate TEST-PASSED [verdict](https://github.com/APPARANYX/bound-by-glory/pull/878#issuecomment-7534070962)
- [ ] T004 [US1] Add the versioned tuning registry and explicit owner get/apply adapters for take-cover, urgency, posture, fire stance, stress and ammunition parameters (FR-004, FR-011) Depends: T003; Status: Partial — the take-cover-only descriptor registry and adapter (`coverTuning`) landed in [#878](https://github.com/APPARANYX/bound-by-glory/pull/878) merged `9f73c927`; Kit gate TEST-PASSED [verdict](https://github.com/APPARANYX/bound-by-glory/pull/878#issuecomment-7534070962); registry generalization and urgency/posture/fire-stance/stress/ammunition adapters remain (US2 T012). T012 completes this outstanding scope; don't require the full T004 checkbox before starting US2 or US3. Leave unchecked pending that evidence
- [x] T005 [US1] Add `BattleSkillsLab.configure`, `applyTunables` and `reset` with actor-reset versus geometry-rebuild modes and complete cleanup (FR-002, FR-003) Depends: T004 (MVP portion only); Status: Done — `BattleSkillsLab.configure`/`applyTunables`/`reset` in [#878](https://github.com/APPARANYX/bound-by-glory/pull/878) merged `9f73c927`; Kit gate TEST-PASSED [verdict](https://github.com/APPARANYX/bound-by-glory/pull/878#issuecomment-7534070962)
- [x] T006 [US1] Add Skills Lab controls for drill config, cover distance/offset, skill tunables, Apply and Reset, effective-config export, and `?skillLabTuning=0` (FR-001, FR-002, FR-013, FR-014) Depends: T005; Status: Done — lab controls + effective-config export + rollback verified in [#878](https://github.com/APPARANYX/bound-by-glory/pull/878) merged `9f73c927`; Kit gate TEST-PASSED [verdict](https://github.com/APPARANYX/bound-by-glory/pull/878#issuecomment-7534070962)
- [x] T007 [US1] Add the 100 m cover fixture and take-cover range regression; preserve the 35 m wall/open defaults (FR-001, FR-004, FR-011, FR-013) Depends: T005; Status: Done — 100 m cover refused at 26 m default, candidate at 120 m, defaults preserved, in [#878](https://github.com/APPARANYX/bound-by-glory/pull/878) merged `9f73c927`; Kit gate TEST-PASSED [verdict](https://github.com/APPARANYX/bound-by-glory/pull/878#issuecomment-7534070962)
- [x] T008 [US1] [EV] Verify repeated same-seed reset/replay equality for numeric and geometry changes, including no RNG or wire-map growth (FR-003, FR-012) Depends: T006, T007; Status: Done — Apply+Reset twice identical config/timeline in [#878](https://github.com/APPARANYX/bound-by-glory/pull/878) merged `9f73c927`; Kit gate TEST-PASSED [verdict](https://github.com/APPARANYX/bound-by-glory/pull/878#issuecomment-7534070962) (wire-map growth not separately evidenced; see T002)
- [x] T009 [US1] [EV] Muse/Kit: exact-head Skills Lab validation of fast tune/reset, 100 m cover, default controls and rollback (FR-001, FR-002, FR-003, FR-014) Depends: T008; Status: Done — [#878](https://github.com/APPARANYX/bound-by-glory/pull/878) merged `9f73c927`; Kit gate TEST-PASSED [verdict](https://github.com/APPARANYX/bound-by-glory/pull/878#issuecomment-7534070962)

## Phase 3: User Story 3 - Drive the same tuning loop as an agent (Priority: P2)

**Goal**: allowlisted lab-only bridge/MCP methods for snapshot, configure, tune, reset and advance.
**Rollback**: `?skillLabTuning=0` disables mutation methods while leaving read-only snapshot available

- [ ] T014 [US3] [EV] Extend `tools/ai-sim-harness/agent-bridge-check.js` with Skills Lab method schemas, atomic rejection, lab-only gating and raw-restart separation (FR-008, FR-009, FR-010, FR-012) Depends: T005, T002; Status: Planned
- [ ] T015 [US3] Add bridge and MCP methods for Skills Lab snapshot/configure/tune/reset with validation and audit events (FR-008, FR-009, FR-010) Depends: T014; Status: Planned
- [ ] T016 [US3] Document agent/operator usage, security boundaries and rollback in `docs/agents/` and the feature quickstart (FR-010, FR-013) Depends: T015; Status: Planned
- [ ] T017 [US3] [EV] Muse/Kit: exact-head agent configure → reset → advance → snapshot loop and invalid-patch checks (FR-008, FR-009, FR-010) Depends: T015; Status: Planned

## Phase 4: User Story 2 - Exercise and tune every soldier skill (Priority: P1)

**Goal**: all seven manifest skills have natural stimuli, owner-backed tunables and native trigger/refusal/effect evidence.
**Rollback**: `?skillLabTuning=0`; existing per-skill flags remain unchanged

- [ ] T010 [US2] [EV] Add drill-matrix checks for take-cover, urgent-cover, return-fire, pinned, stress-reaction, reload and go-prone, including class restrictions and no direct state writes (FR-005, FR-006, FR-007, FR-011, FR-012) Depends: T005, T002; Status: Planned
- [ ] T011 [US2] Add native drill stimuli and SkillObservation timeline fields for every manifest skill and owner adapter (FR-005, FR-006, FR-007, FR-011) Depends: T010; Status: Planned
- [ ] T012 [US2] Add remaining per-skill owner adapters and class-aware drill descriptors without changing shipped defaults (FR-004, FR-011) Depends: T011, T005; Status: Planned — complete and reconcile the outstanding T004 registry/adapter scope here
- [ ] T013 [US2] [EV] Muse/Kit: exact-head all-skill drill matrix, native stimuli, class restrictions and exported observations (FR-005, FR-006, FR-007) Depends: T012; Status: Planned

## Phase 5: User Story 4 - Place the soldier and author cover geometry (Priority: P1)

**Goal**: drag/drop soldier placement and editable physical wall/hedge features with deterministic same-seed replay.
**Rollback**: `?skillLabTuning=0` disables layout mutation methods and hides layout controls

- [x] T021 [US4] [EV] Extend `soldier-skill-tuning-check.js` with soldierStart/coverFeatures validation, default-wall preservation, physical geometry/disposal and deterministic replay (FR-003, FR-012, FR-013, FR-015, FR-017, FR-018) Depends: T005; Status: Done — tuning check covers placement/features/replay in [#878](https://github.com/APPARANYX/bound-by-glory/pull/878) merged `9f73c927`; Kit gate TEST-PASSED [verdict](https://github.com/APPARANYX/bound-by-glory/pull/878#issuecomment-7534070962)
- [x] T022 [US4] Add `soldierStart` to drill config, apply it through the scenario spawn owner, and add the paused-at-zero drag marker plus `moveSoldierStart` (FR-015, FR-016) Depends: T021; Status: Done — drag placement + lock-after-advance verified in [#878](https://github.com/APPARANYX/bound-by-glory/pull/878) merged `9f73c927`; Kit gate TEST-PASSED [verdict](https://github.com/APPARANYX/bound-by-glory/pull/878#issuecomment-7534070962)
- [x] T023 [US4] Add `addCoverFeature`, `removeCoverFeature` and clear controls with physical geometry, default-wall preservation and mesh disposal (FR-015, FR-017) Depends: T021; Status: Done — add/remove/clear cover features verified in [#878](https://github.com/APPARANYX/bound-by-glory/pull/878) merged `9f73c927`; Kit gate TEST-PASSED [verdict](https://github.com/APPARANYX/bound-by-glory/pull/878#issuecomment-7534070962)
- [x] T024 [US4] [EV] Muse/Kit: exact-head drag/drop placement, cover feature add/remove/clear, reset replay and rollback (FR-016, FR-017, FR-018) Depends: T022, T023; Status: Done — [#878](https://github.com/APPARANYX/bound-by-glory/pull/878) merged `9f73c927`; Kit gate TEST-PASSED [verdict](https://github.com/APPARANYX/bound-by-glory/pull/878#issuecomment-7534070962)

## Phase 6: Convergence

- [ ] T018 Update `docs/architecture/soldier-actions.md` and manifest/contract checks for the tuning registry and drill coverage (FR-007, FR-013) Depends: T012, T016; Status: Planned
- [ ] T019 [EV] Run the full offline suite and `python3 scripts/check_agent_docs.py`; record exact-head evidence for every FR and confirm only the known environment failures remain (FR-012, FR-014) Depends: T002, T004, T009, T013, T017, T018, T024; Status: Planned
- [ ] T020 Run `speckit.converge` on `main` after each merged slice and reconcile task states Depends: T019; Status: Planned

## Dependencies

- T001 before all implementation; T002 is the outstanding ownership/wire-map evidence check and should be completed before opening the next lab implementation slice. T003 precedes the MVP registry; T005 precedes UI/agent work.
- US1's shipped MVP (T003, T004's take-cover-only portion, T005–T009) and US4 (T021–T024) are on main via [#878](https://github.com/APPARANYX/bound-by-glory/pull/878). US4 does not depend on US2/US3. Preserve existing completion evidence; T004 remains partial.
- **US3 first:** T014–T017 can use the existing validated configuration/reset and take-cover descriptor contract. They do not need the remaining owner adapters. The allowlist must reject unknown keys; add only the controls already specified, scoped to the lab. Later US2 work must verify the expanded descriptor set through the same interface.
- **US2 next:** T010–T013 provide the specified native observations, descriptors and remaining adapters for the original seven skills. T012 completes T004's outstanding scope; requiring the full T004 checkbox beforehand would make that dependency circular. Preserve the separate exact-head evidence gate for each slice.
- **Cross-feature sequencing (owner punch list [#863](https://github.com/APPARANYX/bound-by-glory/issues/863)):** finish Spec 005 R4 and R2, receipt-gated release follow-up, and Spec 004 S2/S3 before the focused Spec 006 US3/US2 tooling and evidence above. Recheck interfaces against the merged S2/S3 head; any newly introduced skills are a separately scoped follow-up, not new acceptance criteria for this seven-skill spec. Run the applicable convergence tasks. This scheduling change does not authorize production default changes or alter R4/R2 gates.
- Pull forward compatible, independently accepted diagnostics/test tasks from [#891](https://github.com/APPARANYX/bound-by-glory/issues/891) alongside the lab work (compact observation exports, cross-skill handoff/rollback checks); reuse existing tooling. Keep additional integration and animation work in that backlog and its own PRs.
- Finish [#414](https://github.com/APPARANYX/bound-by-glory/issues/414) placement authority and the existing #856/#869 quick wins before starting the [#879](https://github.com/APPARANYX/bound-by-glory/issues/879) cover programme. #414 is a prerequisite for new world cover placement, not for the existing lab controls. The lab sequence is therefore a preparation step for #879, not a change to #879's scope.
- Physical and benchmark evidence follows the exact implementation head. No production benchmark is required while defaults are unchanged. Do not mark a task complete on scheduling evidence alone.

## MVP Scope

US1: take-cover tuning and fast reset. It proves the ownership, validation, reset and 100 m cover cases before expanding to all skills and agent controls. US4 adds the editable geometry needed to ask realistic distance/cover questions.