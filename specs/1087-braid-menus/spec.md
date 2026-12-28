# Bound by Glory menus for the Defold web game

**Status**: Active
**Feature Branch**: `work/braid-field-menu`
**Created**: 2026-12-27

Ivan requested working Quick Play, customization, settings and in-match AI takeover, with Campaign and Multiplayer reserved. Local play pauses while choosing. The player's squad is a named preference over a formation already fielded by the chosen faction. No spawning, roster balancing, campaign state, network sessions, character stat or uniform changes. The native client and Lab retain their controls.

### User Story 1 - Set up a character and enter Quick Play (P1)

**Owner (layer and capability)**: Astra, Defold web presentation and local preferences.
**Requirements**: FR-001, FR-002, FR-003

- **FR-001** Start at a title screen. Identify Campaign and Multiplayer as unavailable. Quick Play opens deployment with a choice of scenario and faction.
- **FR-002** Let the player save a callsign, insignia, squad name, squad selection and preferred issued role locally. Support blocked storage and formations without the saved slot.
- **FR-003** Apply sound, aim guides and display settings to this game. Preserve direct diagnostic launches and opt-out.

### User Story 2 - Read the field and take over a soldier (P1)

**Owner (layer and capability)**: Astra, Defold input and presentation. Runtime owns possession and World owns all simulation state. No Macro, Meso or Micro decision changes.
**Requirements**: FR-004, FR-005, FR-006

- **FR-004** On wide displays place an oriented, side-limited map on the left and the live squad and role roster on the right. Distinguish reports from observations and unknown ownership. Support narrow screens.
- **FR-005** Show issued kit, availability, human or AI and system icons. Take the selected eligible soldier only. Return the previous one to AI. Reject stale, invalid, hostile and incapacitated selections without a random substitute.
- **FR-006** Pause for selection, resume or switch, confirm leaving, and offer a choice after a casualty. Keep observer data hidden, including during transitions. Support keyboard, controller and touch.

## Acceptance Evidence

- SC-001. Exercise both sides of Meeting 7. Check role, preference and human ownership across a switch, rejects, loss and match end.
- SC-002. Change unseen opponent truth and verify the same menu output. Check dated contacts and unknown objectives. Menu reads must not step the clock or consume the next render packet.
- SC-003. Run the offline suite and CI. Kit verifies the exact web build on desktop and mobile, including controller focus, input isolation, settings, reload and the disabled modes.
- SC-004. Roll back with `?menus=0` or revert this slice. Compare normal packets with and without menu reads. No tactical changes or paired tactical benchmark.
