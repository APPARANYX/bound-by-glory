# G5.5 | One force decision from reported evidence

**Status**: Active

Ivan approved the four G5.5 corrections on January 1, 2027 after the overlap review. The starting point is #905 at 0268124a. This experiment leaves G6, movement, radio, air purchases, the single order loop and existing default play unchanged.

### User Story 1 - Keep the general's decisions consistent

**Requirements**: FR-001, FR-002, FR-003, FR-004, FR-005
**Owner (layer and capability)**: Astra, Macro force arbitration. G4 owns reported strength, G1 owns reserve release and failure, G3 owns reported passage, G5 owns the list of joining squads.

- **FR-001** Reopening on strength uses G4's fresh eligible line power at both times. Incomplete evidence at either time cannot establish a gain or recovery by reinforcement. Independently observed weakening remains valid.
- **FR-002** The free-objective assignment cannot spend the reserve without G1 authority. Preserve emergency defence. Only after a fresh G1 exploitation trigger, with nobody else free, may the reserve occupy a top-priority neutral objective recently seen clear. Keep route and readiness checks. Do not add it to the attacking wave.
- **FR-003** When reinforcements join, fresh G3 closure or contradictory evidence vetoes a crossing even if there are no known contacts. Preserve the existing map fallback for unknown approaches and existing G2 protection.
- **FR-004** End the 90 s concession once no second-side squad can contribute. Keep the original deadline for remaining squads. A missing radio report alone cannot declare a casualty. Keep the post guard separate.
- **FR-005** Opt in with g55=1 on the advanced general in both setup paths. Absent or disabled restores the prior decision path. No new timer, private enemy read or command writer.

## Acceptance Evidence

- SC-001 Run node braid/g55-check.cjs for positive and negative decisions, G2 priority and rollback. Run inherited force checks and compare identical seeded control traces with the switch off.
- SC-002 Kit verifies the exact build in Defold, including physical arrival and the retained guard in a landing. Compare against 0268124a with trucks and respawn variants. Require inherited G1 to G5 checks, zero unapproved releases or blocked admissions and no increase in conflicting orders. Preserve losses, captures, stalls and timing evidence separately. Missing observations remain pending.
- SC-003 No default change or merge here. Roll back with g55=0.
