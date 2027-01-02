# Tasks: BRAID Air Support
Ivan approved implementation and parallel drafts on 2026-12-27. Astra owns the work unless indicated otherwise. Kit passed the isolated A1 art reel only. Ivan approved merging [A3](https://github.com/APPARANYX/bound-by-glory/pull/1249) and [A4](https://github.com/APPARANYX/bound-by-glory/pull/1250) with the earlier [drop](https://github.com/APPARANYX/bound-by-glory/pull/1249#issuecomment-8136506159) and [fighter](https://github.com/APPARANYX/bound-by-glory/pull/1250#issuecomment-8137064136) verdicts recorded as MIXED. T006 and T008 remain open. Both remain required for full acceptance. On 2026-12-28 Ivan approved squashing #1240 with the three mission types available by default in Defold and Lab. Automatic requests remain outside #1240.

## A1
- [X] T001 [US1] [US2] Produce six aircraft sprites and detailed blast sequence plus three-layer actual-model parachute animations/manifest. Owner: Astra. FR-001 FR-003 FR-005. Implemented: #1242 (3d41e9f7e2ffc667d5a740ede7633e1e78e47c06).
- [X] T002 [EV] [US1] [US2] Validate pivots, frame bounds, alpha channels, stage order and Defold payload/art preview. Owner: Astra/Kit. Depends: T001. Art-only TEST-PASSED on #1242: https://github.com/APPARANYX/bound-by-glory/pull/1242#issuecomment-8127648572 (no in-battle native/device claim).
## A2
- [X] T003 [US1] Implement opt-in world request lifecycle/budget, world damage owner and snapshots; no general seam yet. Implemented in commit 702b88735e6ba22093bf4944d6be434ed5b92194; locally exercised by braid/air-support-check.cjs. FR-002 FR-004 FR-012 FR-013. Depends: T002.
- [X] T004 [EV] [US1] Deterministic both-side, invalid/reset, exactly-once, off equivalence checks; Kit Defold/Lab preview. Depends: T003. On 2026-12-27 Ivan accepted #1246 at 7315d4ecf5c05e50fc32d435e15a3272e7757625 for progression with [Kit’s MIXED result](https://github.com/APPARANYX/bound-by-glory/pull/1246#issuecomment-8133439404). Live mute, mid-pass reset, separate release and impact counts and help overlay interaction remain unverified.
## A3
- [X] T005 [US2] Single reinforcement reservation/landing path; sprite animation/layers, ground activation and normal squad autonomy. FR-005 FR-006 FR-007. Implemented on work/astra-braid-air-drop in d5d8b444ae9875942a90cc92dde7adb3681078d3. Depends: T004 for acceptance.
- [ ] T006 [EV] [US2] Check blocked/aborted drops, budget/receipt/epoch and no air-ground capture/fire; Kit physical check. Depends: T005.
## A4
- [X] T007 [US3] Independent strafing option and existing combat event resolver; no duplicate writer. FR-008 FR-009. Implemented on work/astra-braid-air-strafe in 5d6211f1f5701f35f61b686981669f83a25fb80f. Depends: T004 for acceptance.
- [ ] T008 [EV] [US3] Validate finite requests, both factions, disabling, impacts and presentation; Kit physical check. Depends: T007.
## A4.1
- [ ] T008a [EV] [US3] Compare the default A4.1 fighter batteries with the A4 rollback in both clients. Verify station counts, cover, cannon fragments, audio, restart and mobile frame cost. Keep automatic requests separate.
## A5

On 2026-12-28 Ivan accepted the outstanding MIXED findings on T006, T008 and [#1267](https://github.com/APPARANYX/bound-by-glory/pull/1267#issuecomment-8155051329) for an opt-in draft only. [Ownership and prediction](https://github.com/APPARANYX/bound-by-glory/issues/905#issuecomment-8156948444) cover the single support decision after #1238. T010 and T011 still need evidence. On 2026-12-28 Ivan then authorized #1274 with default HQ requests after checking all three types. [Kit’s retest](https://github.com/APPARANYX/bound-by-glory/pull/1274#issuecomment-8159607236) confirmed both HQs completed live requests on the previous opt-in head. Its MIXED presentation findings remain open.

- [X] T009 [US4] Coordinate force seam with #1238; implement optional report-only support request, one ledger, accepted/rejected acknowledgement. FR-010 FR-011 FR-012 FR-013. Draft exception above. Full acceptance depends on T006 and T008.
- [ ] T010 [EV] [US4] Negative controls for hidden truth, stale reports, replan, double spend, flag-off equivalence; Kit natural battle. Depends: T009.
## A6
- [ ] T011 [EV] [US1] [US2] [US3] [US4] Exact-head CI and Kit paired performance, payload/visual review, all acceptance evidence and convergence. Owner: Kit/Astra. Depends: T010. No frozen seeds. Record the default and rollback arms separately.

## A5 offline bearing selection
- [X] T012a [EV] [US4] Verify the report line, single-contact cover fallback, map clipping, receipts and both fighter profiles with Kit. FR-010 FR-011 FR-012. Continues the offline #1251 prototype on the #1267 flight model. [Kit passed the offline files](https://github.com/APPARANYX/bound-by-glory/pull/1269#issuecomment-8156539820) and [confirmed the identical retargeted tree](https://github.com/APPARANYX/bound-by-glory/pull/1269#issuecomment-8156912619). This evidence covers only the offline scope.
