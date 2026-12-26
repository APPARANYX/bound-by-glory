# G3e foot crossing forecast

**Status**: Active

Ivan assigned G3e under #905 comments 8085962533 and 8094462611. Prediction 8095616258. Sol §10 and 8074456450 govern.

### User Story 1 - Estimate the duration of a subsequent crossing (P1)

**Requirements**: FR-001, FR-002, FR-003
**Owner (layer and capability)**: Astra, force terrain ledger, derived evidence only.

- **FR-001** Give the HQ brief and the existing shift comparison a conditional estimate for one subsequent inbound foot crossing from a distinct reported origin to an issued destination. Preserve the decision time, observation time, scope, estimated seconds from departure and evidence expiry. Use the latest accepted travel duration. Include estimates in the HQ brief even before the destination has an assault window. Never fabricate combat history. No model of mobilization delay or last man arrival.
- **FR-002** Reject missing, ambiguous, conflicting, impossible, expired, undelivered or blocked evidence. Never use private state, future arrivals, elevation or other classes. Never upgrade access, change a score, order, task, reserve or movement.
- **FR-003** Require explicit footEta and all nine prior switches. Omission or false restores #1204 exactly. Reset leaves no estimates.

## Acceptance Evidence

- SC-001 Test actual HQ brief and consideration, age boundaries, closures, permutations, hidden swaps, prerequisites, reset and order equality. Zero known blocked approvals. All comparable over-margin safer ties win.
- SC-002 Compare 32 flags-off pairs and Meeting 4 at 600 s across both truck and respawn settings against #1204. Verify exact rollback, clean static scan and Lab Meeting 7 on/off through 120 s and restart.
- SC-003 Freeze estimates before subsequent departures. Pair only distinct later crossings in the same scope while evidence is valid. Use absolute relative error against observed trip time, p90 ≤30% per class. Report misses, interrupted and open trips. Exposed-route loss rate ≤0.90×, captures ≥0.90×, whole losses and long stalls ≤1.10×. Empty denominators stay pending. No promotion or validation runs.
