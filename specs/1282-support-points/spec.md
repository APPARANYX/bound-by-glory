# Objective income and Support Points

**Status**: Active

Ivan authorized the preview and then requested default-on play and merge of #1282 on 28 December 2026. Astra owns this delta on [#1281](https://github.com/APPARANYX/bound-by-glory/pull/1281) at 58b365b per [#905](https://github.com/APPARANYX/bound-by-glory/pull/905#issuecomment-8165545295).

### User Story 1 — Read the two team gauges

**Requirements**: FR-001, FR-002
**Owner (layer and capability)**: World owns team balances. Presentation reads snapshots.

- **FR-001** Keep the existing soldier pool and earn two Support Points per held objective every 20 game seconds, starting at 80 with a cap of 100. Neutral objectives pay neither team. Respect disabled troop replacements.
- **FR-002** Show separate Reinforcements and Support Points bars, balances and active timers on the Defold observer map. Keep them out of soldier views. Enable Support Points by default in Defold and the Lab. Set supportPoints=0 for the original behavior.

### User Story 2 — Fund independent missions and replacement vehicles

**Requirements**: FR-003, FR-004, FR-005
**Owner (layer and capability)**: World owns payment. The existing force arbiter owns mission requests and receipts. Vehicle modules own spawning.

- **FR-003** Allow concurrent different air types when funded. Each side has independent 180 game second timers for bombing (35), strafing (20), transport (25) and the existing mortar barrage (15). Transport also reserves the existing squad. Accepted flights pay once even if later aborted. Failed requests and idempotent retries cost nothing.
- **FR-004** Keep report validation, observation and pending barrage rules. Follow receipts separately through replans. Allow another mission of the same type after cooldown with new evidence and its previous receipt resolved.
- **FR-005** Charge 10 for a replacement truck and 30 for a replacement tank. Keep initial vehicles free. Use existing truck delay and 60 seconds per lost tank, retry when funded and space is available. Retain wrecks.

## Acceptance Evidence

- SC-001 Meeting 4 fixtures compare default play with explicit enablement and check rollback, ownership changes, caps, reset and observer data.
- SC-002 Exercise overlapping orders, new and repeated IDs, exhaustion, failed reservation, exact expiry, vehicle retries and disabled clients. Confirm unchanged existing air and mortar fixtures.
- SC-003 Kit verifies the actual Defold HUD, time progression, overlap, replacement lifecycle and rollback, plus paired development evidence before adoption. Synthetic scenes establish mechanics only. No frozen validation. The parent drafts remain separate.
