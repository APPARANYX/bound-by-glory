# Tasks: Restore soldier combat ownership after the playtest

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/README.md](contracts/README.md), [quickstart.md](quickstart.md)
**Prerequisites**: spec approved by Ivan before T003 (constitution IX). One branch and PR per independent slice.

**Evidence is not optional.** Every behavior story has a regression that fails on `fba67dea`, same-seed off-flag equivalence, Muse/Kit physical validation on the exact head, and the paired benchmark gate. The diagnostics-only story gets offline checks only, never browser runs.

## Format: `- [ ] TNNN [P?] [USn] [EV?] Description (FR-NNN, ...) Owner: <agent>; Depends: TNNN; Status: <state>`

## Phase 1: Setup and ownership

- [x] T001 Link this spec and plan from tracking issue #863 and record the owner of each capability in `specs/005-playtest-combat-recovery/plan.md` (FR-001, FR-005, FR-008, FR-011, FR-014, FR-017, FR-020) Status: Done — [tracking comment](https://github.com/APPARANYX/bound-by-glory/issues/863#issuecomment-7503106463), [PR #867](https://github.com/APPARANYX/bound-by-glory/pull/867), commit `5a62046a`
- [x] T002 [P] Confirm in `tools/ai-sim-harness/fixtures/wire-map-baseline.json` that no runtime writer is added, or list each approved exception with role and reason; run `tools/ai-sim-harness/wire-map-check.js` (FR-001, FR-011, FR-014) Status: Done — `wire-map-check.js` passed in the 302-check run; baseline unchanged, [PR #867](https://github.com/APPARANYX/bound-by-glory/pull/867)

## Phase 2: User Story 1 - A target-bearing soldier fights instead of being diverted (P1, slice R1)

**Goal**: an eligible personal target leads to the existing fire/orient/engage path; targetless suppression/watch remains unchanged.
**Rollback**: `?contactTargetFire=0`

- [x] T003 [US1] [EV] Add `tools/ai-sim-harness/contact-target-fire-check.js`: seeded eligible target-holders choose `fire` and reach `orient`/`engage`; blocked lines keep physical gates; targetless controls retain suppress/watch; higher-priority states win; fails on `fba67dea` (FR-001, FR-002, FR-003) Status: Done — failed on `fba67dea` with `suppress !== fire`; 6 checks pass on R1, [PR #867](https://github.com/APPARANYX/bound-by-glory/pull/867)
- [x] T004 [US1] Pass personal-combat-threat-target-in-range facts through `battle/modules/13d-tactical-contact-skills.js` and select `fire` for eligible in-range target-holders in `battle/modules/13k-tactical-soldier-policy.js` behind `?contactTargetFire=0`; leave Perception and `decide()` unchanged Depends: T003; Status: Done — R1 implementation in [PR #867](https://github.com/APPARANYX/bound-by-glory/pull/867)
- [x] T005 [US1] [EV] Add same-seed role/state/destination equivalence snapshots for `?contactTargetFire=0` against `fba67dea` in `tools/ai-sim-harness/contact-target-fire-check.js` Depends: T004; Status: Done — SHA-256 snapshots match pristine `main` for seeds 11/23/57 across wall, open and out-of-range scenarios, [PR #867](https://github.com/APPARANYX/bound-by-glory/pull/867)
- [x] T006 [US1] Update the contact-role ownership and short-circuit entries in `docs/architecture/soldier-actions.md` (FR-001, FR-002, FR-003) Depends: T004; Status: Done — chart now distinguishes in-range personal targets from route movement, [PR #867](https://github.com/APPARANYX/bound-by-glory/pull/867)
- [x] T007 [US1] [EV] Request Muse/Kit Skills Lab and agent-bridge contact validation on the exact R1 head using the handoff fields in `docs/agents/handoffs.md`; record the verdict on R1's PR Depends: T005; Status: Done — Kit gate TEST-PASSED on head `acfd20cd`, [verdict](https://github.com/APPARANYX/bound-by-glory/pull/867#issuecomment-7506904566); [#867](https://github.com/APPARANYX/bound-by-glory/pull/867) merged `30b53fcf`
- [x] T008 [US1] [EV] Request the three-map paired benchmark gate, off vs on, plus causal-inaction and playtester probe pack on R1's exact head; record wall numbers and verdict on R1's PR Depends: T007; Status: Done — paired benchmark + causal + probe-pack in Kit [verdict](https://github.com/APPARANYX/bound-by-glory/pull/867#issuecomment-7506904566) (fire volume +2.3/+3.2/+4.8%, unexplained-fire-silence 11→3); [#867](https://github.com/APPARANYX/bound-by-glory/pull/867) merged `30b53fcf`

## Phase 3: User Story 2 - A terminal fleeing man cannot create his own return-path lockout (P1, slice R2)

**Goal**: terminal flee knowledge is not fighting contact, so at-base/reconstitution can complete.
**Rollback**: `?fleeContact=0`

- [ ] T009 [US2] [EV] Extend `tools/ai-sim-harness/fled-man-check.js` and `tools/ai-sim-harness/reconstitution-check.js`: terminal fled target does not create target-derived contact, real incoming fire still does, `preparingContact` cannot be held by that man, and at-base/rearm/pooling completes; fails on `fba67dea` (FR-005, FR-006) Status: In review — five R2 checks in `fled-man-check.js` (target adds no contact, rollback restores it, a fighting man still makes contact, no first-hand squad record from a fled sighting, at-base reached while still fled with the enemy in sight of base); fails on `fba67dea` (`his target is not combat contact`). The at-base/pooling path is covered in `fled-man-check.js` rather than `reconstitution-check.js`
- [ ] T010 [US2] Exclude terminal `fledPhase` men from target-derived contact in `battle/engagement.js`, preserve incoming-fire contact and Perception targets, and audit `preparingContact` behind `?fleeContact=0` Depends: T009; Status: In review — Engagement's contact report skips a fled man's target; Perception (`squad-ai.js`) keeps his target but he no longer refreshes the squad's first-hand record, which is what `preparingContact` reads
- [ ] T011 [US2] [EV] Add same-seed contact/reconstitution equivalence snapshots for `?fleeContact=0` against `fba67dea` in `tools/ai-sim-harness/fled-man-check.js` Depends: T010; Status: In review — seeds 11/23/57 hash `4f9295c2…` on `fba67dea` and with `?fleeContact=0`
- [ ] T012 [US2] [EV] Request Muse/Kit Skills Lab and agent-bridge fled/reconstitution validation on the exact R2 head using `docs/agents/handoffs.md`; record the verdict on R2's PR Depends: T011; Status: Planned
- [ ] T013 [US2] [EV] Request the three-map paired benchmark gate, off vs on, plus causal-inaction and playtester probe pack on R2's exact head; record wall numbers and verdict on R2's PR Depends: T012; Status: Planned

## Phase 4: User Story 3 - Transport does not freeze a soldier's condition (P2, slice R3)

**Goal**: condition and band time keep advancing for passengers without enabling unrelated passenger behaviors.
**Rollback**: `?passengerCondition=0`

- [ ] T014 [US3] [EV] Extend `tools/ai-sim-harness/soldier-mind-check.js` and `tools/ai-sim-harness/stress-memory-check.js`: passenger condition/band time advances, unrelated `beforeSoldier` extensions stay skipped, dismount has no long-gap jump; fails on `fba67dea` (FR-008, FR-009) Status: Planned
- [ ] T015 [US3] Add a condition-only Soldier Mind entry point in `battle/modules/17-soldier-mind.js` and call it before the passenger return in `battle/squad-ai.js` behind `?passengerCondition=0`; do not run the full extension chain Depends: T014; Status: Planned
- [ ] T016 [US3] [EV] Add same-seed condition/band/extension equivalence snapshots for `?passengerCondition=0` against `fba67dea` in `tools/ai-sim-harness/soldier-mind-check.js` Depends: T015; Status: Planned
- [ ] T017 [US3] [EV] Request Muse/Kit Skills Lab and agent-bridge transport/condition validation on the exact R3 head using `docs/agents/handoffs.md`; record the verdict on R3's PR Depends: T016; Status: Planned
- [ ] T018 [US3] [EV] Request the three-map paired benchmark gate, off vs on, plus causal-inaction and playtester probe pack on R3's exact head; record wall numbers and verdict on R3's PR Depends: T017; Status: Planned

## Phase 5: User Story 4 - Transient contact does not destroy movement identity (P1, slice R4)

**Goal**: transient stand-down/resume preserves adopted movement identity and stable resolver authority.
**Rollback**: `?stableStandDown=0`

- [ ] T019 [US4] [EV] Extend `tools/ai-sim-harness/tactical-march-provider-check.js` and `tools/ai-sim-harness/order-churn-population-check.js` with a contact-flap fixture: pending and adopted movement keep identity, no `squad-stability`/`squad-orders` alternation, no false handoff/destination alert; transient stand-down holds that retain the adopted key and a live order point are not order population, while release holds still count; destination changes across transient parked gaps still alert; a final-leg hold survives bare contact and still yields to a contact skill; an anchor stride keeps the same action/key until the replacement is received; fails on `fba67dea` (FR-011, FR-012) Status: Planned
- [ ] T020 [US4] Latch transient contact stand-down in `battle/modules/13c-tactical-march-provider.js` and preserve adopted movement through `battle/modules/16-squad-plan-stability.js` behind `?stableStandDown=0`; contact-skill handoff is checked before the latch so the skill's combat request is not resource-conflicted, no new movement writer or resolver timer. Keep final-leg holds through bare contact; anchor-stride updates use `controllerMovement.update` under the same action/order key, gated by `?controllerAnchorUpdate=0` and `?stableStandDown=0` Depends: T019, T026, T027; Status: Planned
- [ ] T021 [US4] Make `battle/movement-resolver.js` hold an explicit stable authority during stand-down/release instead of synthesizing `squad-orders/formation` from stale fields behind `?stableStandDown=0` Depends: T019, T026, T027; Status: Planned
- [ ] T022 [US4] [EV] Add same-seed movement/order/destination equivalence snapshots for `?stableStandDown=0` against `fba67dea` in `tools/ai-sim-harness/tactical-march-provider-check.js` Depends: T020, T021; Status: Planned
- [ ] T023 [US4] [EV] Request Muse/Kit Skills Lab and agent-bridge contact-flap validation on the exact R4 head using `docs/agents/handoffs.md`; record the verdict on R4's PR Depends: T022; Status: Planned
- [ ] T024 [US4] [EV] Request the three-map paired benchmark gate, off vs on, plus causal-inaction and playtester probe pack on R4's exact head; record wall numbers and verdict on R4's PR Depends: T023; Status: Planned

## Phase 6: User Story 5 - A stale or released movement order cannot keep driving a soldier (P1, slice R5)

**Goal**: adopted persistent orders survive until their replacement or release is received; the resolver never re-stamps on its own authority, and release/replacement keys match.
**Rollback**: `?orderLifetime=0`

- [x] T025 [US5] [EV] Add `tools/ai-sim-harness/movement-authority-lifetime-check.js`: a plan-serial change does not kill or re-sign the adopted order, a replacement ends it only on receipt, a pending replacement is not shadowed, and release/replacement keys match; fails on `fba67dea` (FR-014, FR-015) Status: Done — 12 checks, fails on `fba67dea` (`the resolver did not re-stamp it`), [PR #885](https://github.com/APPARANYX/bound-by-glory/pull/885)
- [x] T026 [US5] Remove resolver signature re-stamping and keep the adopted order until its owner delivers a replacement or release in `battle/movement-resolver.js` behind `?orderLifetime=0` Depends: T025; Status: Done — receipt contract in [PR #885](https://github.com/APPARANYX/bound-by-glory/pull/885), merged `12b78074`
- [x] T027 [US5] Make pending/adopted release and replacement keys symmetric in `battle/modules/16-squad-plan-stability.js` behind `?orderLifetime=0`; the old order drives until the replacement's receipt, then the new one replaces it Depends: T025; Status: Done — [PR #885](https://github.com/APPARANYX/bound-by-glory/pull/885)
- [x] T028 [US5] [EV] Add same-seed receipt, release, arrival-adoption and destination equivalence snapshots for `?orderLifetime=0` against `fba67dea` in `tools/ai-sim-harness/movement-authority-lifetime-check.js` Depends: T026, T027; Status: Done — `=0` hashes match `fba67dea`; `off`/`false` functional and live-equivalent, [PR #885](https://github.com/APPARANYX/bound-by-glory/pull/885)
- [x] T029 [US5] [EV] Request Muse/Kit Skills Lab and agent-bridge order-lifetime validation on the exact R5 head using `docs/agents/handoffs.md`; record the verdict on R5's PR Depends: T028; Status: Done — Kit [verdict](https://github.com/APPARANYX/bound-by-glory/pull/885#issuecomment-7560027359) TEST-PASSED on `5e1850cb`
- [x] T030 [US5] [EV] Request the three-map paired benchmark gate, off vs on, plus causal-inaction and playtester probe pack on R5's exact head; record wall numbers and verdict on R5's PR Depends: T029; Status: Done — full 60 seeds/map, all QUIET, 0/42 counters p<0.05; causal and probe-pack pass in Kit [verdict](https://github.com/APPARANYX/bound-by-glory/pull/885#issuecomment-7560027359)

**Named follow-ups (before #879, per Ivan's call on #885):** receipt-gated controller release (13a/13b instant-release gap) and orderless autonomy (Spec 004 S2/S3). R5's receipt guarantee is at the resolver/16 boundary; controller replacements still release the old action before receipt.

### Follow-up R5b: receipt-gated controller release (US5, FR-014, FR-015)

**Goal**: when the controller ends a man's movement action (finish then re-ask, a bare release, a cancel), the order he is executing lives until he hears its replacement or the release itself through Command Reception.
**Rollback**: `?receiptRelease=0` (stacked on R4; R4's and R5's own flags are unchanged)

- [ ] T048 [US5] [EV] Add `tools/ai-sim-harness/controller-receipt-release-check.js`: through the 13a/13b lifecycle, finish then re-ask keeps the old order until the replacement's receipt, a bare release is published and heard before the order ends, a replacement asked during the release supersedes it, a man who can no longer hear (player, dead, other squad) is released at once; fails on `fba67dea` and on the R4 head `a91da309` Status: In review — 6 checks; both old heads fail `his adopted order outlives its action until receipt`
- [ ] T049 [US5] Defer `endControllerMove` retirement to receipt in `battle/modules/16-squad-plan-stability.js` (release envelope through Command Reception, settled on Squad Command's tick; 13b passes the battle) behind `?receiptRelease=0`; no new movement writer, timer or soldier field. A parked stand-down order and a controller combat bound end as before Depends: T048; Status: In review
- [ ] T050 [US5] [EV] Same-seed equivalence snapshots in `tools/ai-sim-harness/controller-receipt-release-check.js`: `?receiptRelease=0` equals the R4 head `a91da309`, and with `?stableStandDown=0&controllerAnchorUpdate=0` also equals `fba67dea`, seeds 11/23/57 Depends: T049; Status: In review — `29da8418…` (R4) and `05627418…` (baseline) reproduced on both old heads
- [ ] T051 [US5] [EV] Request Muse/Kit Skills Lab and agent-bridge validation of release/re-order gaps on the exact head using `docs/agents/handoffs.md`; record the verdict on its PR Depends: T050; Status: Planned
- [ ] T052 [US5] [EV] Request the three-map paired benchmark gate, off vs on, plus causal-inaction and playtester probe pack on the exact head; record wall numbers and verdict on its PR Depends: T051; Status: Planned

## Phase 7: User Story 6 - Diagnostics distinguish regression, withdrawal and authority churn (P2, slice R6)

**Goal**: alert categories and retained provenance name the real phenomenon and owner.
**Rollback**: `?loopDiagnostics=0`; this slice is diagnostics-only and may also be reverted without gameplay impact.

- [ ] T031 [US6] [EV] Add `tools/ai-sim-harness/loop-alert-classification-check.js`: straight survival withdrawal is classified separately, stable retreat is not destination-cycling, genuine oscillation still alerts with provenance; fails on `fba67dea` (FR-017, FR-018, FR-019) Status: Planned
- [ ] T032 [US6] Classify survival/withdrawal regression in `battle/modules/43-squad-forward-progress.js` and stable retreat in `battle/modules/32-ai-loop-watch.js` behind `?loopDiagnostics=0` Depends: T031; Status: Planned
- [ ] T033 [US6] Add additive goal kind, efficiency, sequence, writer/source and stance-reason provenance in `battle/modules/97-ai-timeline-recorder.js` and `battle/modules/99z-agent-bridge.js` behind `?loopDiagnostics=0` Depends: T031; Status: Planned
- [ ] T034 [US6] [EV] Prove same-seed gameplay state is identical with `?loopDiagnostics=0` and default in `tools/ai-sim-harness/loop-alert-classification-check.js`, and that flag-off restores the prior output (FR-019) Depends: T032, T033; Status: Planned
- [ ] T035 [US6] Run `python3 scripts/run_sim_checks.py --all` and the offline diagnostics checks on R6's exact head; record results on R6's PR. No browser run is required for this diagnostics-only slice Depends: T034; Status: Planned

## Phase 8: User Story 7 - Condition-gain documentation matches implementation (P3, slice R7)

**Goal**: leaderless, isolated and contagion gains follow the documented nerve divisor.
**Rollback**: `?nerveGainContract=0`

- [ ] T036 [US7] [EV] Add `tools/ai-sim-harness/nerve-gain-contract-check.js`: leaderless, isolated and contagion gains scale with nerve as documented; fails on `fba67dea` (FR-020) Status: Planned
- [ ] T037 [US7] Apply the existing nerve divisor to leaderless, isolated and contagion gains in `battle/modules/17-soldier-mind.js` behind `?nerveGainContract=0`; do not tune flee/rally/floor weights Depends: T036; Status: Planned
- [ ] T038 [US7] [EV] Add same-seed condition equivalence snapshots for `?nerveGainContract=0` against `fba67dea` in `tools/ai-sim-harness/nerve-gain-contract-check.js` Depends: T037; Status: Planned
- [ ] T039 [US7] [EV] Request Muse/Kit Skills Lab and agent-bridge condition validation on the exact R7 head using `docs/agents/handoffs.md`; record the verdict on R7's PR Depends: T038; Status: Planned
- [ ] T040 [US7] [EV] Request the three-map paired benchmark gate, off vs on, plus causal-inaction and playtester probe pack on R7's exact head; record wall numbers and verdict on R7's PR Depends: T039; Status: Planned

## Phase 9: Cross-cutting acceptance and Spec 004 S1 dependency

- [ ] T041 [EV] Confirm Spec 004 S1 (`?soldierCover=0`) is present on the final playtest head and link its PR/evidence from `specs/005-playtest-combat-recovery/tasks.md`; do not add a second cover implementation here (SC-007) Depends: T002; Status: In progress — local R1 + #868 integration at `3f691177` passed targeted checks and 301/303 offline checks (two sandbox PHP environment failures); final combined head pending
- [ ] T042 [EV] Through Muse/Kit, replay fixed-step seeds 13-24 on the final combined head and record target-holder-to-`engage`, contact participation, useful cover with S1 present, suppression/reaction distributions, alert subtypes, writer conflicts, stalls, errors and wall time in `specs/005-playtest-combat-recovery/tasks.md` (SC-006, SC-007, SC-008) Depends: T008, T013, T018, T024, T030, T035, T040, T041; Status: Planned
- [ ] T043 [P] Run `tools/ai-sim-harness/wire-map-check.js` on every behavior head and confirm the writer list did not grow (SC-008) Depends: T002; Status: Planned
- [x] T044 [P] Open a separate follow-up issue for the seeds 101-112 presentation/physics findings (truck grounding, corpse interpenetration, prop clipping, skybox seam, contact shadows) and link it from #863; keep it out of R1-R7 rather than expanding their AI scope (SC-006) Depends: T001; Status: Done — [issue #869](https://github.com/APPARANYX/bound-by-glory/issues/869), [PR #867](https://github.com/APPARANYX/bound-by-glory/pull/867)
- [ ] T045 [EV] Add a one-seed offline trace for target-bearing men in `orient` and `cower`: measure target-acquisition-to-engage time, recognition expiry and stress band before changing recognition or reaction behavior; record the findings on #863 (FR-003, SC-006) Depends: T001; Status: Planned

## Phase 10: Convergence

- [ ] T046 Run `speckit.converge` on `main` after each merged slice and reconcile task states in `specs/005-playtest-combat-recovery/tasks.md` Depends: T042; Status: Planned
- [ ] T047 [EV] Run `python3 scripts/check_agent_docs.py` and `python3 scripts/run_sim_checks.py --all`; record final requirement-to-evidence links for FR-001..FR-020 in `specs/005-playtest-combat-recovery/tasks.md` Depends: T046; Status: Planned

## Dependencies

- T001 and T002 before implementation; Ivan's go is required after the spec/plan/tasks analysis gate.
- Each story's regression task precedes its implementation; each off-equivalence task precedes Kit and benchmark evidence.
- R1-R3 and R5-R7 are independent slices. R4 depends on R5's order-lifetime contract in practice, though their checks can be authored in parallel.
- T041 uses Spec 004 S1's own branch/PR; no cover implementation is added to this feature.
- T042 is the final combined playtest, not a substitute for each slice's exact-head physical and paired gates.
- T044-T045 run after merged slices; an unmerged implementation remains Implemented, not Accepted or Merged.

## Implementation strategy

1. Stop after the analysis gate and obtain Ivan's go. Do not start T003 before that word.
2. Ship one slice at a time in the order in `plan.md`, with its own branch, PR, off flag and exact-head evidence.
3. Prefer R1 before Spec 004 S1's physical gate because real supporting shooters can unblock more controller covered bounds.
4. Keep diagnostics changes in R6 only; do not mix alert classification with AI behavior patches.
5. Reconcile task states in the same PR that changes them, and ask Ivan for acceptance after convergence.
