# Regroup and counterattack with artillery support

**Status**: Active. Draft experiment. Ivan requested artillery or air support after a failed offensive, with a defensive regroup and an opportunity for a smaller unit to take the weakest objective. Astra owns the implementation on #905 (8118119332). #1224 is a failed experimental parent. #1209 remains the accepted reference.

### User Story 1 — Request support during recovery (P1)

**Requirements**: FR-001, FR-002, FR-003
**Owner (layer and capability)**: Astra, force course selection and orders

- **FR-001** Require an actual failed offensive followed by consolidation and the existing regroup interval. Prefer the lightest reported opposition among eligible objectives. Unknown opposition is not an opening. Use fresh reports only.
- **FR-002** At most one barrage per force in a battle. Wait for the last scheduled impact and fresh evidence before treating a barrage as an opportunity. Never grant an objective, report damage to HQ or dispatch a new squad from the artillery code.
- **FR-003** Keep the single arbiter, 60% concentration, passage, protection, reserve and local choices. Smaller elements may be the ones to take ground within the existing effort.

### User Story 2 — Resolve artillery in the simulation (P1)

**Requirements**: FR-004, FR-005
**Owner (layer and capability)**: Astra, physical world and Lab opt-in

- **FR-004** Schedule a delayed finite sequence. Reuse existing blast, cover, sound and suppression effects. Ivan clarified that artillery must be able to hit friendlies. HQ may avoid the locations reported to it before calling. Resolve each in-bounds shell against both sides with no intervention at impact. Track friendly casualties separately. A miss is possible.
- **FR-005** Require explicit recoveryBarrage with the measuredProximity chain. Omission or false restores #1224. Clear all state on reset.

## Acceptance Evidence

SC-001. Exercise real decisions and physical shell effects, stale and missing reports, hidden position swaps, friendly casualties, absence, false, reset and repeat. Require fresh observations to exploit a change.
SC-002. Run the four fixed Meeting 4 scenarios with matched #1224 and accepted #1209 comparisons, separate support from objective and cost outcomes, preserve previous limits. Request review and CI on the exact head. No held-out runs, merge or activation.
