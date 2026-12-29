# Competing Support Point purchases

**Status**: Active

Development draft for Ivan’s requested sequence on [#905](https://github.com/APPARANYX/bound-by-glory/pull/905). Astra owns this proposed change.

Protect a ready high-priority purchase while leaving any surplus available to the general. Keep the Reinforcements gauge separate.

### User Story 1 — Protect urgent purchases

**Requirements**: FR-001, FR-002
**Owner (layer and capability)**: Astra, World Support Points account

- **FR-001** Protect a due replacement backed by a fresh armor report first, then a due reinforcement truck. Retain the existing HQ choice between air and mortar requests. Ordinary replacements use the remaining balance in the existing world tick.
- **FR-002** An unavailable parking space, a retry delay or expired evidence must release the corresponding reservation. Check exact balances, duplicate receipts, rejected requests and both sides. Never charge for a reservation.

## Acceptance

With vehicleDemand=1 and supportBudget=1, a funded lower priority request should wait only if it would consume protected points. A different affordable request can proceed. Verify with `node braid/support-budget-check.cjs` and the Defold guards. Independent review and ordinary hosted play remain separate checks.
