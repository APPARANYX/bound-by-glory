# Open the Road

**Status**: Active
**Feature Branch**: `work/braid-open-the-road`
**Created**: 2026-12-27

Bring the approved six-mission campaign to the Defold web title in #1244. It follows Company B, 121st Engineer Combat Battalion, 29th Infantry Division, from Omaha Beach to the hedgerows outside Saint-Lô. Only Campaign changes from the two reserved modes. The campaign uses turn-based engineer orders. Live combat, deployments, AI, the native game, multiplayer and the Lab are outside this slice.

### User Story 1 - Follow a company briefing

**Owner (layer and capability)**: Astra, Defold web presentation and timed media.
**Requirements**: FR-001, FR-002

- **FR-001** Select any of six dated missions. Hear three steps, see the corresponding map marks and captions, then watch a skippable two-shot opening. Support pause, replay and silent play.
- **FR-002** Keep the historical account and links beside the dramatization. Identify the schematic maps, invented orders, game parameters and AI narration.

### User Story 2 - Issue orders and return to the field menu

**Owner (layer and capability)**: Astra, local campaign progress and turn resolution.
**Requirements**: FR-003, FR-004

- **FR-003** Assign crews at map sites, preview hazards, spend a single reserve, issue orders and reach a timed win or loss. Allow retry and replay. Keep best turns on this device and show an epilogue after six wins.
- **FR-004** Leave the campaign without sending orders to the live simulation. Recover from missing media or blocked storage. Keep the original title, Quick Play and direct-launch route available.

### User Story 3 - Choose the narrator and watch the story

**Owner (layer and capability)**: Astra, Defold web menu and private audio overlay.
**Requirements**: FR-005, FR-006

- **FR-005** Offer a female narrator and a male veteran in English, with separate U.S. Army and German preferences. The preset follows the roster faction on a side change. Let players preview and switch at the map's current step. Keep mute and pause intact. The Bank offers the original recording only and announces this on both screens. Resume the saved voice on Six Hedgerows.
- **FR-006** Watch story plays a briefing, opening and ending without awarding progress. A playable win saves before the eight-second closing scene. A loss goes straight to the debrief. Keep the briefing and both scenes independently skippable.

## Acceptance Evidence

- SC-001. Offline checks cover the exported script, all 18 cues, six scene transitions, a win and timeout for each mission, invalid orders, the reserve and mission-specific hazards.
- SC-002. Kit verifies the pinned release on desktop and phone, listens to all six openings, checks caption timing and blocked playback, wins and loses, then reloads and deploys through Quick Play.
- SC-003. Compare the title and live deployment with `?campaign=0` and the field-menu parent. Confirm no campaign payload before selection and no battle requests in Campaign. `?menus=0` retains direct launch. No tactical or movement behavior changes, so no paired AI benchmark.

- SC-004. Preview both voices, save different preferences for each faction, change a voice during step two, check caption and audio alignment and reload. Check the single recording on mission 05 and the restored preference on 06. Watch story must leave scores untouched. A real win must survive skipping the ending.
