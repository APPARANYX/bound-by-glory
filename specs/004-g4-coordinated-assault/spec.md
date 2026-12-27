# G4 coordinated main assault

**Status**: Active. Kit assigned the correction on #905 (8118679728). Astra claimed implementation and testing in 8118721823. Experimental parent #1227 failed. Accepted reference #1209 stays fixed. G5 concerns defended obstacles and provides no general synchronization signal.

### User Story 1 — Assemble before committing to the main attack (P1)

**Requirements**: FR-001, FR-002
**Owner (layer and capability)**: Astra, force intent

- **FR-001** Preserve the sole selected objective, commitment and reserve. Give the main effort a common departure area on its approach, without prescribing soldier positions. Hold one element there to observe the objective. Require a distinct moving group with at least 60% of reported available power. Never count the observer as a mover.
- **FR-002** Commit the group together on fresh positive squad reports for the same area, objective and roster. A timer, a missing report, a rider, contact or a stale acknowledgment cannot license departure. No additional attack, recovery rule or new order channel.

### User Story 2 — Retain local control and verify execution (P1)

**Requirements**: FR-003, FR-004
**Owner (layer and capability)**: Astra, squad execution and reporting

- **FR-003** Squad leaders observe and report their own readiness, may refuse or halt under fire, and retain control of movement and protection. Separate HQ intent, order delivery, local step-off and individual action evidence.
- **FR-004** Enable only with coordinatedAssault and the complete parent stack. Omission and false restore #1227. Reset clears all readiness. Lab and worker use the same decision code.

## Acceptance Evidence

SC-001. Exercise readiness, wrong epochs, stale and incomplete evidence, power, contact, observer and roster changes, local interruption and deterministic rollback. No hidden inputs, forced movement, reserve diversion or off-focus assault.
SC-002. Run the existing regressions, compare all four fixed 600 s Meeting 4 cells with #1227 and #1209, check Lab reset and repeat across the flag chain, both HQs and worker parity. Retain the fixed concentration, cost, captures, response and adverse-window tests. A delay with no authorized assault is not success. Independent review and required CI on the same SHA remain mandatory. No held-out validation or promotion.
