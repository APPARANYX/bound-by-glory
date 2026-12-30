# BRAID multiplayer tasks

- [ ] T001 [US1] Extend opt-in possession in braid/braid.js and world.js. Owner: Astra. Depends: none.
- [ ] T002 [US1] [EV] Exercise concurrent input, death and rollback in runtime-check.cjs. Owner: Astra. Depends: T001.
- [ ] T003 [US1] Wire the worker, snapshot codec and field client in braid/multiplayer. Owner: Astra. Depends: T001.
- [ ] T004 [US2] Route opt-in proximity and squad voice over the seated connection. Owner: Astra. Depends: T003.
- [ ] T005 [US2] [EV] Exercise frame, talk and audience limits with voice-check.cjs. Owner: Astra. Depends: T004.
- [ ] T006 [US3] Add local and TLS launch configuration, join and static route checks. Owner: Astra. Depends: T003.
- [ ] T007 [US3] [EV] Exercise a single 400-seat room with real connections and report timings. Owner: Astra. Depends: T004, T006.
- [ ] T008 [US1] [EV] Validate the client and voice between browsers on the published head (FR-004, FR-005). Owner: Kit. Depends: T007.
- [ ] T009 [US3] Package the host and document npm, the HTTPS setup and squad selection (FR-008). Owner: Astra. Depends: T006.
- [ ] T010 [US3] [EV] Verify the extracted npm application, HTTPS, WSS, join code and squad admission (FR-008). Owner: Astra. Depends: T009.
