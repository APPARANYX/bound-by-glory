# Tasks: Phase E, retire the legacy tactical decision paths

**Input**: [spec.md](spec.md) (Draft). No plan.md yet: it follows the owner's review of the spec (Spec Kit step 2).

**Evidence is not optional.** Every story has an `[EV]` task. Browser and benchmark tasks are Muse/Kit's; the implementing agent prepares the request on the PR.

## Format: `- [ ] TNNN [P?] [USn] [EV?] Description (FR-NNN, ...) Owner: <agent>; Depends: TNNN; Status: <state>`

## Phase 1: Readiness tooling (diagnostics only, no battle change)

- [X] T001 [P] [US1] Probe `writer-conflict-sites` and its Node check (FR-001) Owner: Claude Code; Status: Implemented, #840 `9c9fdc1d`
- [X] T002 [P] [US4] Probe `s1-skill-episodes` and its Node check (FR-009) Owner: Claude Code; Status: Implemented, #840 `9c9fdc1d`
- [X] T004 [P] [US3] Hot-path profiler controller rows and the profile workflow `query` input (FR-006) Owner: Claude Code; Status: Implemented, #840 `9c9fdc1d`
- [X] T003 [US5] Node check listing every `controller*` URL flag with its module and class (legacy-selecting or controller-variant) and failing on an unclassified one (FR-013) Owner: Claude Code; Status: Implemented, #843 (`tools/ai-sim-harness/controller-flag-classes-check.js`)

## Phase 2: User Story 1 - One writer per field on the defense maps (P1)

**Rollback**: the fix's own off flag.

- [X] T010 [US1] [EV] Muse/Kit runs `writer-conflict-sites` on the six seeds (FR-001) Owner: Muse/Kit; Depends: T001; Status: TEST-PASSED on `cf696f6b` (#840 verdict 2026-11-29): 6 conflicts, one shape, us-defend -0008/-0010/-0018
- [X] T011 [US1] [EV] Node regression replaying the traced writer sequence; fails on `main` (FR-003) Owner: Claude Code; Depends: T010; Status: `tactical-squad-skills-check.js` (four #840 cases)
- [X] T012 [US1] Fix at the owning layer behind its own flag (FR-002) Owner: Claude Code; Depends: T011; Status: 13c takes a new squad at creation (`controllerTakeNew`) and asks again for an interrupted retreat order (`controllerRetreatReask`), #840
- [X] T013 [US1] [EV] Exact-head Skills Lab, the six seeds paired, then the standard 60-seed paired gate (FR-002) Owner: Muse/Kit; Depends: T012; Status: Physically validated on `11b4214` ([Kit](https://github.com/APPARANYX/bound-by-glory/pull/840#issuecomment-7273984123): Skills Lab green, probe 0 conflicts, 60 seeds/map writer conflicts 18 -> 0 on both defend maps). `11b4214` and `main` `96f90b0` have no difference under `battle/**`, so it holds for `main` (evidence reuse rule)

## Phase 3: User Story 2 - Ownership audit (P1)

- [X] T005 [US2] [EV] Confirm the audit's runtime column from the #840 profiles: no legacy decision row under the controller arm beyond retained services (FR-004, FR-005) Owner: Claude Code; Depends: T014; Status: verified on the `11b4214` profiles (runs 46366064407, 46366073778): the controller arms show only `controller.dispatch.*` points, the shared callers (`squad.updateSquad`, `engagement.update*`, `commander.update`) and retained services (`tactical-position.*`, `commander-routes.ensureAssignments`, hooks). 15j returns right after `dispatch('fireAndMovement')`, so its legacy body is not reached. Granularity is the dispatch point: work inside a dispatch is not split further
- [X] T006 [US2] Record each confirmed duplicate as a waste item for US 3, or mark the audit row verified (FR-005) Owner: Claude Code; Depends: T005; Status: no duplicate decider found in the `11b4214` profiles (runs 46366064407, 46366073778); rows verified at dispatch granularity, #843. Known cost, not a duplicate: `dispatch.squadCommand` 3.0 s self on US defense (S1 defense re-planning every dispatch), filed under T015

## Phase 4: User Story 3 - Speed (P2)

- [X] T014 [US3] [EV] Muse/Kit hot-path profiles, legacy and controller arms, US defense `-0008` and meeting `-0001`, 600 s (FR-006) Owner: Muse/Kit; Depends: T004; Status: done on `cf696f6b` (runs 46235124684, 46235127042, 46235129221, 46235131593)
- [ ] T015 [US3] Attribute the wall gap to the FR-006 classes and file each waste fix as its own PR (FR-006, FR-007) Owner: Claude Code; Depends: T014; Status: Deferred (owner 2026-11-30: speed is recorded, never a blocker; tuning after Phase E). Not an E0 gate
- [ ] T016 [US3] [EV] Same-seed identity and wall for each behavior-preserving fix (FR-007) Owner: Muse/Kit; Depends: T015; Status: Deferred with T015
- [X] T017 [US3] Record the deciding wall numbers per map (ratio, controller share, savings per fix); no gate (FR-008, owner 2026-11-30) Owner: Claude Code; Status: recorded once, in this spec's `11b4214` Measured table (legacy and controller wall, controller self share); no fixes yet (T015 deferred)
- [X] T018 [US3] Standard benchmark off-arm ref so each slice is recorded against `baseline/pre-phase-e` (FR-008) Owner: Claude Code; Status: Implemented, #843 (`ref_off` input)

## Phase 5: User Story 4 - Physical acceptance (P2)

- [X] T020 [US4] [EV] Muse/Kit runs `s1-skill-episodes` on the ten #840 battles (FR-009) Owner: Muse/Kit; Depends: T002; Status: done on `cf696f6b`: defense 299, regroup 74, recon 412, retreat 236, structure 0 (structure drill under way 2026-11-30)
- [X] T021 [US4] [EV] Staged drill for each S1 kind absent from natural battles (FR-009) Depends: T020; Status: structure is the only absent kind; building drill 7/7 stages on both arms on `11b4214` ([Kit](https://github.com/APPARANYX/bound-by-glory/pull/840#issuecomment-7273984123)), valid for `main`. Natural structure episodes need squads routed into buildings: [spec 003](../003-building-legs/spec.md), deferred until Phase E is done
- [X] T022 [US4] [EV] Pinned-head campaign: lab and reset, drills incl. post-#810 cancellation, 5 km transport with a possessed passenger, retreat/rally/reconstitution, 900 s, fire-silence, K1 (FR-010) Owner: Muse/Kit; Depends: T013; Status: Physically validated on `93c55de` ([Kit](https://github.com/APPARANYX/bound-by-glory/pull/843#issuecomment-7294063997)): all 8 items 0 errors. Recorded: the possessed passenger is code-verified only; `routeIndex` never passes 0 in natural battles (contact stands the march down); 1 stable fire-silence unknown (meeting 0001 ge:92); fled remnants with menMoved 0 stay on #841
- [X] T023 [US4] [EV] Rollback identity: `?tacticalController=legacy` full off and each slice flag (FR-011) Owner: Muse/Kit; Depends: T013; Status: Accepted by the owner 2026-12-01 ([Kit](https://github.com/APPARANYX/bound-by-glory/pull/843#issuecomment-7294063997)). Full off byte-identical to `main`. Flags one at a time on us-defend 0008: 13 of 15 clean, 11 of them inert on that seed. `controllerDefensivePosts=0` (8) and `controllerRecon=0` (2) raise writer conflicts (legacy `prepared-defense` vs `squad-stability`). Ivan accepted these as known-broken rollbacks that E1 deletes; Phase E rollback is full legacy mode or a revert
- [X] T024 [US4] Triage #812 and roadmap section 9 against the pinned head (FR-012) Owner: Claude Code; Depends: T022; Status: triaged 2026-12-16, none before-E. #812's three items (retreat out-and-back, player vehicle boarding, cleared objective abandoned/objective retargeting) are behavior or player-control defects, not a safety, authority or liveness fault on any slice gate; #812 closed 2026-12-07 and they now live on #863 ([audit](https://github.com/APPARANYX/bound-by-glory/issues/858#issuecomment-7534704047)). Separately, #858 is Kit's 2026-12-06 playtest baseline (cover-seeking, stress/flee absorption, ge-defend attacker fire), open as the SC-001/SC-002 reference for cover tuning (#879); also tuning, not before-E. Roadmap section 9: the one authority item, us-defend `writer-ping-pong`, is fixed (module 16 `controllerReleaseFinal`) and every gate since reads 0 writer conflicts (T013, T036); liveness items (four causal stalls, map-edge stranded squads, contact/march flip) did not reproduce as stalls on any slice gate (0 stalls on T032, T034, T036). The Phase E controller gaps are recorded `H.controllerGap` tests the owner ruled fix-after-Phase-E (2026-12-01)

## Phase 6: User Story 5 - Retirement slices (P3, each needs the owner's word)

- [X] T030 [US5] Tag `baseline/pre-phase-e` on the accepted `main` (FR-014) Depends: T013, T017, T020, T021, T022, T023 (the recorded speed numbers and the S1 evidence are E0 gates; T031 inherits them); Status: `baseline/pre-phase-e` -> `a712b5a` (#843 merge)
- [X] T031 [US5] E1 Meso retirement PR (FR-013, FR-015) Depends: T030, T018, T003; Status: #844 merged 2026-12-02 (`0fdd286`); controller gaps recorded per the owner's 2026-12-01 call
- [X] T032 [US5] [EV] E1 gates on its exact head (FR-015) Owner: Muse/Kit; Depends: T031; Status: Kit TEST-PASSED `3c7479d` (#844)
- [X] T033 [US5] E2 Macro retirement PR (FR-013, FR-015) Depends: T032; Status: #846 merged 2026-12-02 as `86fce121` (owner authorized E2 2026-12-02 13:25 UTC, [confirmation](https://github.com/APPARANYX/bound-by-glory/pull/846#issuecomment-7347654099))
- [X] T034 [US5] [EV] E2 gates incl. 5 km transport and 900 s (FR-015) Owner: Muse/Kit; Depends: T033; Status: Kit TEST-PASSED on `fdda0f8` (#846 verdict 2026-12-02: Skills Lab, strategic 5 km, 900 s, paired gates); the later `db55cf9` restart-fix rerun was MIXED/diagnostic only and did not re-test the verdict's acceptance. Merged as `86fce121` on the owner's word
- [X] T035 [US5] E3 Micro retirement and the switch (FR-013, FR-015) Depends: T034; Status: owner authorized E3 2026-12-02 18:55 UTC; E3a #849 merged `0de06f4a`, E3c #850 merged `1dac0f07`, E3b #851 merged `718c144`. Final E3b follow-up #862 (merged 2026-12-07 as `4ec0c3c9`): removed 15o (tactical postures) and every live reference, trimmed 15n to the structure-clearance chain the controller calls (structure orders, entry/survey/watch/continuity, handback), removed the dead 15n arbitration/resources/degradation and 15d local-validity path, removed module 11's ordered-cover/`assault-rush` transit branches, retired `probe_phase_c_natural` and its two Phase C workflows plus `local-plan-check`/`local-resources-check`, and dropped the dead `tacticalController` flag from the remaining probes. `probe_tactical_postures` and `probe_covered_maneuver` were already retired in #851. Evidence: `python3 scripts/run_sim_checks.py --all --write-map` 300/300 green on this head; `python3 scripts/check_agent_docs.py` 0 problems; changed `.js` files Prettier-clean with the locally available Prettier 3.9.10 (the pinned 3.3.3 could not be installed: npm registry 403). T036 passed (below)
- [X] T036 [US5] [EV] E3 gates (FR-015) Owner: Muse/Kit; Depends: T035; Status: Kit TEST-PASSED on #862 head `407db089` ([verdict](https://github.com/APPARANYX/bound-by-glory/pull/862#issuecomment-7498212312)): same-seed identity vs `main` `af12086c` 20/20 identical on meeting, us-defend and ge-defend (600 s, `?strategicInterception=0`), 0 errors, 0 conflicts, 0 stalls; Tactical Observation QA green (run 47931859189). #862 merged on the owner's word 2026-12-07

## Convergence

- [X] T040 Run `speckit.converge` on `main` after each merged slice and reconcile task states; Status: waived 2026-12-16 (owner chose to close out Phase E). The converge prerequisite needs a `plan.md` this spec never had, so the states were reconciled by hand after each slice (2026-12-07 and 2026-12-16, #1034) against the merged PRs and Kit verdicts
- [X] T041 [EV] `python3 scripts/check_agent_docs.py` and the final evidence per FR; Status: `check_agent_docs.py` 0 problems (2026-12-16, #1034). FR evidence: FR-001 to FR-003 T010-T013; FR-004/FR-005 T005/T006; FR-006/FR-007 deferred by the owner (T015/T016, speed recorded, tuning after Phase E); FR-008 T017; FR-009/FR-010 T020-T022; FR-011 T023; FR-012 T024; FR-013 to FR-015 T030-T036
