# Vehicle demand

**Status**: Active

Development draft for Ivan’s requested sequence on [#905](https://github.com/APPARANYX/bound-by-glory/pull/905). Astra owns this proposed change.

The general can save Support Points after a vehicle loss. Vehicle owners still control placement, cooldowns and the original slot limits.

### User Story 1 — Replace a vehicle only when needed

**Requirements**: FR-001, FR-002
**Owner (layer and capability)**: Astra, Macro and world vehicle replacement

- **FR-001** Decide whether an eligible slot is needed from delivered reports, issued terrain, the friendly fleet and the reinforcement queue. Preserve squad and order autonomy. Reserve one available truck when all are gone. A truck already carrying the squad satisfies its transfer need.
- **FR-002** Pass a timestamp up the existing voice and squad report path. Reject stale, cross-team, wrong-parent and prior-battle information. A report cannot expose opposing coordinates or identity. Pay the existing price just once after successful placement.

## Acceptance

With vehicleDemand=1 and Support Points, Meeting 4 should save when no need is known and buy once after a timely report. The normal purchase delay and starting balances stay unchanged. Verify with `node braid/vehicle-demand-check.cjs` and the Defold guards. Independent review and ordinary hosted play remain separate checks.
