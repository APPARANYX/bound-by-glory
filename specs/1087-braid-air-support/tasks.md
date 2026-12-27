# Tasks: BRAID Air Support
Ivan approved implementation on 2026-12-27. A1 was implemented and the isolated art reel passed Kit; downstream runtime gates remain pending. Owner Astra unless indicated. Ivan authorized parallel drafts on 2026-12-27. T004 remains necessary for A3 and A4 acceptance. T006 and T008 remain necessary for live A5 integration.

## A1
- [X] T001 [US1] [US2] Produce six aircraft sprites and detailed blast sequence plus three-layer actual-model parachute animations/manifest. Owner: Astra. FR-001 FR-003 FR-005. Implemented: #1242 (3d41e9f7e2ffc667d5a740ede7633e1e78e47c06).
- [X] T002 [EV] [US1] [US2] Validate pivots, frame bounds, alpha channels, stage order and Defold payload/art preview. Owner: Astra/Kit. Depends: T001. Art-only TEST-PASSED on #1242: https://github.com/APPARANYX/bound-by-glory/pull/1242#issuecomment-8127648572 (no in-battle native/device claim).
## A2
- [X] T003 [US1] Implement opt-in world request lifecycle/budget, world damage owner and snapshots; no general seam yet. Implemented in commit 702b88735e6ba22093bf4944d6be434ed5b92194; locally exercised by braid/air-support-check.cjs. FR-002 FR-004 FR-012 FR-013. Depends: T002.
- [ ] T004 [EV] [US1] Deterministic both-side, invalid/reset, exactly-once, off equivalence checks; Kit Defold/Lab preview. Depends: T003.
## A3
- [X] T005 [US2] Single reinforcement reservation/landing path; sprite animation/layers, ground activation and normal squad autonomy. FR-005 FR-006 FR-007. Implemented on work/astra-braid-air-drop in d5d8b444ae9875942a90cc92dde7adb3681078d3. Depends: T004 for acceptance.
- [ ] T006 [EV] [US2] Check blocked/aborted drops, budget/receipt/epoch and no air-ground capture/fire; Kit physical check. Depends: T005.
## A4
- [X] T007 [US3] Independent strafing option and existing combat event resolver; no duplicate writer. FR-008 FR-009. Implemented on work/astra-braid-air-strafe in 5d6211f1f5701f35f61b686981669f83a25fb80f. Depends: T004 for acceptance.
- [ ] T008 [EV] [US3] Validate finite requests, both factions, disabling, impacts and presentation; Kit physical check. Depends: T007.
## A5
- [X] T012 [US4] Offline request prototype and controlled evidence only, implemented in 084048b652ea179dd676a5fbed46176ecdb6796b on work/astra-braid-air-general-offline. FR-010 FR-011 FR-012 FR-013. Depends: T005 T007. Does not satisfy T009 or T010.
- [ ] T009 [US4] Coordinate force seam with #1238; implement optional report-only support request, one ledger, accepted/rejected acknowledgement. FR-010 FR-011 FR-012 FR-013. Depends: T006 T008.
- [ ] T010 [EV] [US4] Negative controls for hidden truth, stale reports, replan, double spend, flag-off equivalence; Kit natural battle. Depends: T009.
## A6
- [ ] T011 [EV] [US1] [US2] [US3] [US4] Exact-head CI and Kit paired performance, payload/visual review, all acceptance evidence and convergence. Owner: Kit/Astra. Depends: T010. No frozen seeds or default activation.
