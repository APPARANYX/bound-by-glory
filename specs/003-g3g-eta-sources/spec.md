# G3g sources for foot travel estimates

**Status**: Active

Ivan authorized sequential slices in #905 under 8085962533 and 8094462611. See prediction 8099011566, G3 contract 8074456450 and the G4 input boundary in #1177.

### User Story 1 - Trace a duration to the crossing and positions known at issue (P1)

**Requirements**: FR-001, FR-002, FR-003
**Owner (layer and capability)**: Astra, force terrain ledger projection

- **FR-001** An enabled foot ETA in the brief or a shift comparison names the original delivered crossing and the fix for each contributing squad. Preserve observation and receipt times, oldest observation and latest required receipt. An equivalent relay cannot refresh the crossing.
- **FR-002** Reuse the existing assessment and age limits. No forecast on a disputed duration, closure or ambiguous origin. No access, scoring, order, movement or judge changes. Vehicle predictions and G4 are outside this slice.
- **FR-003** Require explicit etaSources with all eleven predecessors. False or absent reproduces #1207. Retain no state through reset.

## Acceptance Evidence

- SC-001 All eligible controlled estimates have matching sources through relay, permutation, hidden swap and restart checks. Zero blocked approvals.
- SC-002 Require 32 exact predecessor pairs, static scan, regressions, Meeting 7 Lab on and off through 120 seconds and restart.
- SC-003 Compare Meeting 4 600 seconds trucks 0/2 and respawn off/on. No change to orders or outcomes. Keep p90 error ≤30%, exposed loss rate ≤0.90×, captures ≥0.90× and losses and long stalls ≤1.10×. Retain universal bars. Missing denominators pending.
