# A8 continued HQ support

**Status**: Active

Ivan observed that HQ support was concentrated on the opening objective and asked for defensive and renewed requests in ongoing fights. Extend the existing choice in [A5](../1087-braid-air-support/spec.md) and the [Support Points account](../1282-support-points/spec.md). This experiment sits on #1306 above #1298.

### User Story 1 — Keep listening after the opening choice

**Requirements**: FR-001, FR-002, FR-003

**Owner (layer and capability)**: Astra, existing general air policy and World adapter.

- **FR-001** With airResponse=1, let the same HQ consider current squad reports for held objectives and ongoing assignments even if the main plan has moved on. Keep normal focus and reinforcement choices. No manual game orders or new capabilities for individual units.
- **FR-002** Keep one request per decision, independent type cooldowns, the prior receipt and observation obligations, and the existing evidence, authorization, account and game rules. Re-evaluate only with new evidence. No raw objective owners, hidden rosters, stale replays or timer-only purchases.
- **FR-003** Explicit opt-in in both clients, disabled for campaign, scripted previews and legacy accounts. Preserve defaults and seeded behavior on rollback. Identify the objective and reason in the optional spectator audit.

## Acceptance Evidence

- SC-001. Exercise defensive, repeat and ordinary choices, no evidence, duplicate calls, a change of focus, account reset, cooldown boundaries and disabled parity. Run existing HQ, recon and accounting checks.
- SC-002. Count accepted requests by reason and side on a development map. Separate controlled examples from natural findings. No claim of improved outcomes. Kit verifies the exact combined build. No merge, activation or held-out runs.
