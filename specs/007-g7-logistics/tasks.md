# G7 integration tasks

- [x] T001 [US1] FR-001 FR-002 Offline journal reference only. Owner: Mira. #1173
- [x] T002 [EV] [US1] Offline lifecycle checks. Owner: Mira. Depends: T001. #1173
- [x] T003 [US2] FR-003 FR-004 Offline feasibility reference only. Owner: Mira. #1179
- [x] T004 [EV] [US2] Offline mode and veto fixtures. Owner: Mira. Depends: T003. #1179
- [x] T005 [US1] FR-001 FR-002 Publish authoritative reports in both launch paths. Owner: Astra. Depends: T002. #1464
- [ ] T006 [EV] [US1] Verify held and pending balances, identity, cooldown, rollback and hidden swaps. Owner: Kit. Depends: T005.
- [ ] T007 [US2] FR-003 FR-004 Evaluate reported reinforcement timing in the existing general. Owner: Astra. Depends: T004, T005.
- [ ] T008 [EV] [US2] Verify timing, missing sources, refusals and assignment protections. Owner: Kit. Depends: T007.
- [ ] T009 [US2] FR-003 FR-004 Integrate reported mobility and handover only with owner evidence. Owner: Astra. Depends: T007.
- [ ] T010 [EV] [US2] Verify paired outcomes, transport and exact rollback. Owner: Kit. Depends: T006, T008, T009.
