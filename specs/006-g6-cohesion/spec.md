# Reported cohesion in BRAID

**Status**: Active
Ivan authorized offline work first. **Authorization (live wiring)**: Ivan 2026-12-31 17:47Z, card "Yes, wire G6 live next", and 18:04Z, card "Wire it under G5's switches" (thread "Review battle and soldier logic for gaps"). The [January 1 ownership decision](https://github.com/APPARANYX/bound-by-glory/pull/905#issuecomment-8282406111) carries this forward to the current G5 general. See the live wiring in plan.md. #905 comments 8056982906 (Sol), Astra 5/8 and 8076148893 govern. Art of War preservation operates within legal historical procedures. No nationality modifiers.

**Default decision (2027-01-01)** Ivan requested G6 as part of the ordinary general after #1448 and #1450. Both reporting and the readiness hold default on for eligible battles. The separate rollback switches and the outcome criteria below remain in force. Paired results are still pending.

### User Story 1 — Preserve local choice
**Requirements**: FR-001
**Owner (layer and capability)**: Soldier and squad reporting owners, simulated here by Lyra.

**FR-001** A fleeing soldier contributes no sighting until local recovery, return or pickup. Offer reunion to a cut-off lone soldier without assigning movement. Sample only distinct voluntary local status reports from the current poll. Keep absent men unknown.

### User Story 2 — Recognize distress
**Requirements**: FR-002
**Owner (layer and capability)**: Lyra, offline belief reduction.

**FR-002** Distinguish strained, distressed, collapse risk and recovery from delivered aggregates. Preserve urgent G2 protection. Never convert silence into recovery or rout.

### User Story 3 — Preserve combat power
**Requirements**: FR-003
**Owner (layer and capability)**: Opus owns arbitration. Lyra supplies offline inputs only.

**FR-003** Exclude protected and exhausted forces from new assaults. Preserve the predecision denominator. Compare local relief or reinforcement without consuming a reserve or issuing an order.

## Acceptance Evidence

SC-001 Zero flight sightings and three release paths. SC-002 All controlled sustained and urgent collapses request protection, no transient false collapse. SC-003 Hidden swaps, reset and disabled identity exact. Run node --test braid/g6-offline/*.test.cjs at each head.

Use `?cohesionReports=0` for full rollback. With reports alone (`?cohesionHold=0`), require the same directives and battle summary as the control. Test `cohesionHold=1` separately after reporting passes. Kit comparison against accepted G5 requires exact off identity, fresh protected decisions in 100% of controlled cases, high-stress new assaults ≤0.50×, 90 s destruction ≤0.80×, panic repeats no increase in count or per exposed man-minute. Captures ≥0.90×, losses and all-axis stall seconds ≤1.10×, all inherited procedure, churn and G2 gates stand. Separate respawn and trucks 0/2. Missing denominators pending.
