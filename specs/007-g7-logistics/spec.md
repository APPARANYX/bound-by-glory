# G7 reported logistics

**Status**: Active

Ivan requested G7 after the G6 default landed in #1460. Follow [the January ownership decision](https://github.com/APPARANYX/bound-by-glory/pull/905#issuecomment-8282406111), [Astra 6/8](https://github.com/APPARANYX/bound-by-glory/pull/905#issuecomment-8074530888) and the [integration scope](https://github.com/APPARANYX/bound-by-glory/pull/905#issuecomment-8295696893). The offline studies #1173 and #1179 remain independent references. Live work replaces their replayed balances with World reports and preserves the requirement IDs. No activation or frozen validation is implied.

### User Story 1 — Account for replacements
**Requirements**: FR-001, FR-002

**Owner (layer and capability)**: World owns reinforcement balances, release and arrivals. Astra integrates the read-only report.

**FR-001** Report one side and epoch. Separate the spendable pool, men already held for airborne delivery, conditional pending replacement and next income tick. Pending is a delay, not a debit. Never add future power. Preserve World’s income cap, account for waste, identify cancellations and count only actual arrivals once. Disabled respawn reports zero.

**FR-002** Report own built posts, loss and cooldown, plus the actual arrival area even when a post was lost or bypassed. Keep private proximity checks, enemy supplies and the global sequence of post creation out of the report. Do not infer a reason for fallback.

### User Story 2 — Evaluate proposed assignments
**Requirements**: FR-003, FR-004

**Owner (layer and capability)**: The existing general owns assignments. G3 owns access. Local controllers retain execution and refusal.

**FR-003** Scope reinforcement evidence to one side, epoch and squad. Preserve G2 protection, G4 power, G5 drop ownership, G6 readiness, reserve authority and existing garrisons. Distinguish arrival age from travel time. A late assignment remains visible and can still be useful. Do not reinforce a stalled or culminated effort. Keep men and time as separate constraints.

**FR-004** Use reported passage and timing for an existing proposal. A valid comparison with lift requires reported capacity, safe pickup, transit, dismount and foot finish from the mobility owner. Unknown or interrupted transport cannot imply arrival. No new dispatch loop or authority over boarding.

## Acceptance Evidence

- SC-001. Check the 16-man hold, cancellation, partial and complete delivery, ordinary replacements, post loss, cap, reset and hidden-side swaps. Compare reports on, omitted and explicitly off for unchanged orders and RNG, crossing respawn off/on with trucks 0/2.
- SC-002. Retain the offline feasibility controls in #1179. Separately test the live proposal path, protected roles, missing or stale evidence, timing boundaries and rollback. A synthetic case cannot establish physical arrival or prove field benefit.
- SC-003. Before promotion Kit verifies the served Defold build, effective options and field outcomes under the G7 criteria. Require at least 90% of confirmed arrivals legally tasked within 30 s, no feeding culminated efforts, stalled reinforcement at most half the baseline, and no unjustified abandonment of imminent income. Keep deaths before assignment and censored or missing outcomes visible. Preserve all inherited procedure, losses, time and transport gates. Missing denominators stay pending.
