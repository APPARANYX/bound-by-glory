# G4a reported combat power before comparison

**Status**: Active

Ivan authorized sequential implementation in #905 under 8085962533 and 8094462611. Prediction 8099685494 follows Sol §11 and 8074488153.

### User Story 1 - Know what force was available before proposing a main effort (P1)

**Requirements**: FR-001, FR-002, FR-003
**Owner (layer and capability)**: Astra, force commitment and brief

- **FR-001** At each plan comparison record each squad of the command roster once. Use only fresh delivered reports of size and strength, with both clocks. Never infer strength from establishment, soldiers or an unreported transfer.
- **FR-002** Exclude unreleased reserve, garrison and riding squads. Disclose unknowns and never treat a partial sum as a complete denominator. Keep mission protection and contact separate from the power count. No scoring, allocation or orders change in this input slice.
- **FR-003** Require reportedPower plus twelve predecessors. The immutable snapshot belongs only to that commitment. Reset clears it. Absent or false restores #1208.

## Acceptance Evidence

- SC-001 Exact controlled sums, exclusions, malformed and stale reports, hidden swaps, immutable snapshots and restart.
- SC-002 Require 32 predecessor pairs, regressions, static checks, Meeting 4 calibration 600 seconds with trucks 0/2 and respawn off/on and Meeting 7 Lab both arms to 120 seconds and restart.
- SC-003 Preserve all outcome bars in 8099685494. One main at least 60%, support sunset, shift response and productivity require later G4 work. No inference of combat efficacy from accounting.
