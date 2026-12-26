# G3c historical cover on reported foot approaches

**Status**: Active

Ivan's sequential integration under #905 rulings 8076434674 and 8085962533. Sol 8056982906 section 10, terrain contract 8074456450, prediction 8091390566.

### User Story 1 - Distinguish sampled shelter from unknown exposure (P1)

**Requirements**: FR-001, FR-002, FR-003

**Owner (layer and capability)**: Astra, world foot observations and the existing read-only terrain assessment.

- **FR-001** On an uninterrupted G3a foot crossing, sample local shelter at departure and every step through arrival against one fixed directly observed threat. A gap or changed reference voids the cover estimate. Unknown exposure cannot mean zero.
- **FR-002** Convey only the historical summary and reference point through the same sitrep. Expire shelter on the oldest supporting observation after 30 seconds, independently of passage. No force access to live geometry, enemy positions or individual tracks.
- **FR-003** Require explicit footExposure and active terrainIntel. Absence or false restores #1200 exactly. Discard samples at reset. No change to actions, autonomy, RNG or orders.

## Acceptance Evidence

- SC-001 Stage open, partly sheltered, fully sheltered and missing evidence. Verify delivery, source expiry, interrupted trips and hidden swaps.
- SC-002 Verify reset and exact predecessor rollback in Node and Lab. Kit owns browser and paired calibration.
- SC-003 Keep route choice, ETA, exposure losses and battle outcomes pending independent evidence. No scoring, activation, judge changes or frozen validation.
