# Passive AA sites in the G preview

**Status**: Active

Ivan approved Defold wiring and the 1/2/3 hit counts. [Astra ownership](https://github.com/APPARANYX/bound-by-glory/pull/905#issuecomment-8170634219) on #1281 at d1e9a95d1ff47c97f0d25296e9f147fd0133c44f.

### User Story 1 — Recognize and damage four map props

**Requirements**: FR-001, FR-002
**Owner (layer and capability)**: World owns passive sites. Armor resolves existing round contacts. Defold reads the state.

- **FR-001** With aaSites=1, place two variants per faction on available ground in each faction’s starting half. Keep the full sprite out of the middle 15% of map depth, including with swapped starts. Confirmed markers name the site owner. A warning alone has no site marker. Draw four stages per variant with a stable rotation and player visibility checks.
- **FR-002** One satchel, two tank contacts or three grenades leave a persistent wreck. Mixed events subtract 6, 3 or 2 points from six. Keep the first-hit frame for 4 or 3 points and the critical frame for 2 or 1. Ignore smoke and further hits on a wreck.

### User Story 2 — Respect local availability

**Requirements**: FR-003, FR-004
**Owner (layer and capability)**: World supplies the scenario briefing and clearance reports. Air owns admission and receipts.

- **FR-003** Block new enemy air requests inside any uncleared reported zone, including its edge. Retain prior receipts, existing flights, balances, cooldowns and squads on rejection. Clear each site separately when an opposing witness sees its wreck. Keep friendly missions unaffected.
- **FR-004** Enable passive sites and HQ memory by default in ordinary Defold battles. Set aaSites=0 to disable both. Isolated flight demos and T1–T3 require explicit aaSites=1. Staged damage requires both aaSites=1 and aaDemo=1. Keep Lab and headless defaults unchanged.

### User Story 3 — HQ remembers local air reports

[AA reporting scope on #905](https://github.com/APPARANYX/bound-by-glory/pull/905#issuecomment-8173062158)

**Requirements**: FR-005, FR-006, FR-007
**Owner (layer and capability)**: World delivers and remembers reports per HQ. The existing Macro air policy reads them. Defold shows confirmed positions to observers.

- **FR-005** With aaSites=1 and aaMemory=1, only a refusal from the AA check produces a broad possible-site report around the requested map point and a wider temporary restriction. Suppress repeat requests there across mission types. Do not spend, reserve or alter an existing receipt.
- **FR-006** Allow an active passing game aircraft or a nearby friendly witness with sight to report a smaller area. Keep each side's information private. Clear a site on a witnessed wreck, preserve other reports and reset memory for a new battle. No search orders, active AA, new targeting authority or changes to vehicle policy.
- **FR-007** Keep suspected positions and restriction areas private to HQ. On the observer map show faction symbols for confirmed AA and live tanks. Remove AA markers on confirmed clearance and tank markers on wrecking. Keep these icons out of soldier and drop views. Set aaMemory=0 to keep sites without HQ memory.

## Acceptance Evidence

- SC-001 Meeting 4 development fixtures exercise the hit paths, delayed reports, overlap and disabled equivalence. Check the sprite cells, Defold bundle draw packet and smoke.
- SC-002 Kit checks the exact deployed revision in both views, verifies timing, stage changes, overlap, rollback and frame cost and runs applicable paired development checks before adoption. A staged sequence proves presentation only. No frozen validation.
- SC-003 Meeting seed 4 should see fewer than 24 rejected requests in ordinary play. Exercise denial, confirmation, overlap, clearance, private reports, reset, independent rollback and Defold packets separately. Kit verifies both views and controller gates on the exact revision before adoption.
