# G4b one assault objective

**Status**: Active

Ivan authorized the sequential integration in #905 under 8085962533 and 8094462611. Sol 8063157550 retires the G1 support exception at G4. Prediction 8100373261 applies.

### User Story 1 - Preserve one main effort when the general has a spare squad (P1)

**Requirements**: FR-001, FR-002, FR-003
**Owner (layer and capability)**: Astra, force allocation in axisElse

- **FR-001** A squad outside the main effort cannot start a secondary assault, even with a strong attacking main or captured ground. A free squad may defend an objective believed held or hold its ground.
- **FR-002** Keep the existing reports, command path, local autonomy, protected missions, consolidation and reserve rules. No changes to the scorer, G4a denominator, tactical thresholds or judge.
- **FR-003** Require explicit singleAssault with all thirteen predecessors. Omitted or false restores #1209. No new state on reset.

## Acceptance Evidence

- SC-001 Require zero off-focus assault directives or support starts. Exercise holding gains, no held ground, mission protection, hidden swaps, prerequisites and reset.
- SC-002 Require 32 exact predecessor pairs, static checks, full regressions and both arms of Meeting 7 Lab to 120 seconds with restart.
- SC-003 Meeting 4, 600 seconds trucks 0/2 and respawn off/on. Captures ≥0.90×, losses, E/D/L and long-stall time ≤1.10×, no untraced reversal and A→B→A at most prior +2. Preserve all remaining bars in 8100373261. Unknown denominators pending.
