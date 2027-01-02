# G4b11 — Measured proximity

**Status**: Active. Kit delegated this bounded correction on #905 (8116818897). Astra claimed the work and testing before edits (8117137229). Predecessor #1223 failed the G4b10 outcome gate. The accepted comparison remains #1209.

### User Story 1 — Use one group of squads for the near-and-gaining exception (P1)

**Requirements**: FR-001, FR-002, FR-003
**Owner (layer and capability)**: Astra, force axis ledger

- **FR-001** Retain the closest fresh fix for reporting. When measuredProximity is enabled, also record the closest fix among the squads contributing to measured cost and progress. Use that second value only for the existing near-and-gaining exception.
- **FR-002** Retain the 60 s window, 50 s minimum history, 40 m proximity, 5 m progress, rounding, assignment epochs, transit exclusion, contact and cost rules. Continue to measure progress for the group. No individual gain test, new order path or change to the authority of soldiers.
- **FR-003** Require explicit measuredProximity and the complete openingCommitment chain. Omission and false restore #1223. Keep current reset and report boundaries, original commitment, reserve and all other vetoes intact.

## Acceptance Evidence

SC-001. Compare a newly dismounted and a qualified nearby squad. Test deadline and distance boundaries, preserved raw fix, report continuity, real force decisions, hidden swaps and reset.
SC-002. Execute the 8117137229 gate. Identify changes to engagement duration in both truck cells and report foot and truck capture and cost figures separately. Apply the original #1209 limits in every cell. Keep held-out tests and judge untouched.
