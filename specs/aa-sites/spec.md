# Passive AA sites in the G preview

**Status**: Active

Ivan approved Defold wiring and the 1/2/3 hit counts. [Astra ownership](https://github.com/APPARANYX/bound-by-glory/pull/905#issuecomment-8170634219) on #1281 at d1e9a95d1ff47c97f0d25296e9f147fd0133c44f.

### User Story 1 — Recognize and damage four map props

**Requirements**: FR-001, FR-002
**Owner (layer and capability)**: World owns passive sites. Armor resolves existing round contacts. Defold reads the state.

- **FR-001** With aaSites=1, place two variants per faction on available ground around the middle objective. Draw four stages per variant with a stable rotation and player visibility checks.
- **FR-002** One satchel, two tank contacts or three grenades leave a persistent wreck. Mixed events subtract 6, 3 or 2 points from six. Keep the first-hit frame for 4 or 3 points and the critical frame for 2 or 1. Ignore smoke and further hits on a wreck.

### User Story 2 — Respect local availability

**Requirements**: FR-003, FR-004
**Owner (layer and capability)**: World supplies the scenario briefing and clearance reports. Air owns admission and receipts.

- **FR-003** Block new enemy air requests inside any uncleared reported zone, including its edge. Retain prior receipts, existing flights, balances, cooldowns and squads on rejection. Clear each site separately when an opposing witness sees its wreck. Keep friendly missions unaffected.
- **FR-004** Leave defaults unchanged. Allow aaDemo=1 only with aaSites=1 for a scripted visual comparison. No active firing, new soldier orders, targeting policy, fleet change, activation or merge.

## Acceptance Evidence

- SC-001 Meeting 4 development fixtures exercise the hit paths, delayed reports, overlap and disabled equivalence. Check the sprite cells, Defold bundle draw packet and smoke.
- SC-002 Kit checks the exact deployed revision in both views, verifies timing, stage changes, overlap, rollback and frame cost and runs applicable paired development checks before adoption. A staged sequence proves presentation only. No frozen validation.
