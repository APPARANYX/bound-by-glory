# G8a delivery and evidence

[Ivan approved implementation](https://github.com/APPARANYX/bound-by-glory/pull/905#issuecomment-8299463600). A checked implementation task records work on its designated integration branch. Evidence tasks remain open until their own checks pass. A link on an unchecked task identifies partial work or a candidate. Activation stays separate.

## Shared observation contract

- [x] T001 [US1] FR-001 FR-002 FR-003 Record the current World, AI, Lab, Defold and private-room views. Freeze controller-swap and terrain fixtures. Owner: Astra. Depends: owner approval. Controls in #1477 and #1478.
- [x] T002 [US1] FR-001 FR-003 Add a comparison-only observer result under the existing World authority. Keep input, pose, reports, orders and random streams unchanged. Owner: World. Depends: T001. World audit in #1478.
- [x] T003 [US1] FR-002 FR-003 Bind simulation profiles for the four map sources. Handle terrain revision, missing data and decorative-only objects. Owner: Scenery. Depends: T001. Profile index in #1481. The pinned #1418 coordinate check covers seed 107 on 2 km and 5 km country maps.
- [x] T004 [US1] FR-001 FR-002 FR-003 Introduce the shared result behind the disabled switch. Retain soldier autonomy and per-observer differences. Owner: World. Depends: T002, T003. Shared World path in #1482.

## Memory and presentation

- [x] T006 [US2] FR-004 FR-005 Preserve direct versus reported provenance, historical expiry and reacquisition. Owner: Perception. Depends: T002. Personal memory in #1479.
- [x] T007 [US2] FR-004 FR-006 Implement map marks and current-view removal in both solo renderers. Include UI, caches, downed poses and historical glyph accessibility. Owner: Presentation. Depends: T004, T006. Adapters in #1483. Launchers in #1485.
- [ ] T008 [EV] [US2] FR-004 FR-005 FR-006 Check SC-002 and SC-003 on loss, exact expiry, re-entry, pause, delayed reports, hidden changes and camera switches. Owner: Kit. Depends: T007. Kit handoff on #1485.

## Private multiplayer, separate from BRAID integration

- [x] T009 [US3] [US4] FR-007 FR-010 FR-011 Keep the coordinate regression and add negotiated large-map encoding on the approved private branch. Verify actor, effect and marker round trips at all five boundaries and with origin offsets. Owner: Transport. Depends: T001. Private codec and five-boundary checks in #1480.
- [x] T010 [US3] FR-007 FR-008 Scope each view to one round, seat generation and tick. Keep independent snapshots and only permitted event data. Owner: Room. Depends: T004, T006, T009. Private room in #1484.
- [x] T011 [US3] FR-008 FR-009 Reject stale views and clear interpolation, map and UI state across handoffs. Keep participant and authorized observer contexts separate. Owner: Multiplayer client. Depends: T010. Private client in #1486, with functional pass and independent review; large-map and controller coverage in #1493. Physical evidence remains T012.
- [ ] T005 [EV] [US1] FR-001 FR-002 FR-003 Verify SC-001 across 48 base cases, both sides and all four control modes. Record missing profile coverage explicitly. Owner: Kit. Depends: T004, T011. Partial matrix in #1482 and #1486. The four-source comparison remains open.
- [ ] T012 [EV] [US3] FR-007 FR-008 FR-009 Verify SC-002 and SC-003 with separate clients, AI, packet comparisons, replay, transfer and round resets. Owner: Kit. Depends: T011. Kit handoff on #1486.

## Load and rollback

- [ ] T013 [US4] FR-010 FR-011 Add timing and allocation measurements, host-owned policy selection and rollback checks on both supported paths. Owner: Astra. Depends: T007, T011. Solo checks in #1487, private accounting in #1488, large rooms in #1491 and the delivery window in #1494. Selected-input and exact-window diagnostics in #1496 and #1502; the remaining scene/mix and physical/load evidence stays open under T014.
- [ ] T014 [EV] [US4] FR-010 FR-011 Run SC-004 and SC-005. Publish matched loads, denominators, unsupported cases and exact rollback results. Owner: Kit. Depends: T005, T008, T012, T013. Kit handoff on #1491. Require the complete matched matrix. The offline load intake in the plan reports missing, unmatched and failed rows without accepting the physical gate.
- [ ] T015 [EV] [US4] FR-011 Audit evidence and report remaining gaps to Ivan before any activation decision. Owner: Independent reviewer. Depends: T014.
