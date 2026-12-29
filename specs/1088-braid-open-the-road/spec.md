# Open the Road

**Status**: Active
**Feature Branch**: `work/braid-open-the-road`
**Created**: 2026-12-27

Bring the approved six-mission campaign to the Defold web title in #1244. It follows Company B, 121st Engineer Combat Battalion, 29th Infantry Division, from Omaha Beach to the hedgerows outside Saint-Lô. Only Campaign changes from the two reserved modes. The campaign offers turn-based orders and real-time deployments through the existing Defold field. Quick Play defaults, AI policy, multiplayer and the Lab keep their existing behavior.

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

- **FR-005** Offer a female narrator and a male veteran in English, with separate U.S. Army and German preferences. The preset follows the roster faction on a side change. Let players preview and switch at the map's current step. Keep mute and pause intact. Both voices cover all six missions. Follow the selected recording’s map and sentence timings, including when playback stalls, and advance captions without sound if playback fails.
- **FR-006** Watch story plays a briefing, opening and ending without awarding progress. A playable win saves before the eight-second closing scene. A loss goes straight to the debrief. Keep the briefing and both scenes independently skippable.

### User Story 4 - Work on the battlefield

**Owner** Astra, campaign maps, Defold deployment and web controls.
**Requirements** FR-007, FR-008, FR-009, FR-010

- **FR-007** Open a real-time battlefield from any chapter. Use the same surveyed landmarks for the animated briefing and the battle, with authored unit positions, collision and indoor visibility. Preserve the turn-based mode and its scores.
- **FR-008** Require a U.S. non-medic on foot to reach and face a marked worksite. Hold E or the touch action. Reuse treatment poses for wire, rubble and marking, and placement poses for demolition. Moving, firing, a fresh hit, release or changing soldiers interrupts work. A finished charge remains where the hands released it and opens the obstacle after three seconds.
- **FR-009** Require completed work and simultaneous control of the flags on missions 1, 2, 4, 5 and 6. Keep mission 3 as a timed defense. Record only a field victory in field progress. Preserve authored clocks, rosters and weapon values. Difficulty tuning is deferred.

- **FR-010** Run the six real-time maps through the existing Defold camera, ground painter and tile cache. Preserve higher-resolution detail as the view closes in, damage refreshes, overlay ordering and the standard Quick Play defaults. Use the existing terrain materials and soldiers. Load the additional coastal art and seated poses where needed.

## Acceptance Evidence

- SC-001. Offline checks cover the exported script, all 18 cues, six scene transitions, a win and timeout for each mission, invalid orders, the reserve and mission-specific hazards.
- SC-002. Kit verifies the pinned release on desktop and phone, listens to all six openings, checks caption timing and blocked playback, wins and loses, then reloads and deploys through Quick Play.
- SC-003. Compare the title and live deployment with `?campaign=0` and the field-menu parent. Confirm the campaign menu script is lazy, that its battle factory runs only for a field mission and that returning to Quick Play starts the stock factory without mission options. `?menus=0` retains direct launch. No live controller changes, so no paired AI benchmark.

- SC-004. Preview both voices, save different preferences for each faction, change a voice during step two, check caption and audio alignment and reload. Verify both voices on mission 05 and the saved preference on 06. Confirm the map and caption freeze while a playing track buffers and that a failed track continues in captions. Watch story must leave scores untouched. A real win must survive skipping the ending.

- SC-005. Exercise all nine pieces of work from both sides, interruption, blocked reach, obstruction removal, control and timeout. In the web preview verify a field win, a loss, the saved chapter on return, held work on touch and keyboard and an ordinary Quick Play start. Compare with `?battlefields=0` for the original turn-based route.
- SC-006. On Mission 5 inspect the wheat, track and trench south of the bank at two zoom levels. Pan away and back while tiles load. Check for holes, seams, a locked low-resolution layer and stale worksite art. Verify that Quick Play after a campaign restores its regular ground settings.
