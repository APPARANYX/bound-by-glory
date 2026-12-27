# G4b10 — Opening commitment

**Status**: Active. Kit approved this correction on #905 (8116295582). Astra claimed implementation and testing before edits (8116337889). Stack on #1221, measure against accepted #1209. Keep all features opt-in.

### User Story 1 — Commit enough line squads to the original objective (P1)

**Requirements**: FR-001, FR-002, FR-003
**Owner (layer and capability)**: Astra, force intent and initial roster

- **FR-001** At the original assault only, preserve the selected objective, the ordinary ordering of line squads and a distinct held reserve. Account for temporary riding and one protected withdrawal before allocating. Never commandeer a vehicle or issue a second attack.
- **FR-002** Distinguish planned slots from reported strength. Use only issued lift capacity, never read vehicle occupants. Count actual riders out of foot strength and retain protected line power in the denominator. Preserve all subsequent gates, including concentration, passage, dwell and protective fallback.
- **FR-003** Require openingCommitment and the full boundedProbe stack. Show the original decision separately from current allocation. Preserve omission and false rollback, including the existing no-reserve policy.

### User Story 2 — Preserve evidence and withdrawal authority (P1)

**Requirements**: FR-004, FR-005
**Owner (layer and capability)**: Astra, runtime message delivery and local safety

- **FR-004** Keep fresher status when radio delay reorders reports. Preserve delayed geography and separately checked acknowledgements. Check the intended recipient, directed leg and physical departure chronology.
- **FR-005** Soldiers retain withdrawal decisions. Probe movement and observation must respect current withdrawal duties, isolation and observed fallback. Local squad leaders may refuse or halt.

## Acceptance Evidence

SC-001. Test original assignments, equal eligible line cases across transport settings, combined infeasibility, unknown power, independent reserve, hidden swaps, no reallocation on rebrief, first orders and reset.
SC-002. Test delivery reordering and malformed directives, individual fallback cues and real movement, interruption and radio return.
SC-003. Execute the original 8116337889 cumulative gate. Fixed four Meeting 4 calibration cells against #1209, individual orders, 32 identities, 72 rollback comparisons, static and regression checks, nine Meeting 7 settings with both briefs and repeat, review and required CI. No deployment, activation or changes to judge or thresholds.
