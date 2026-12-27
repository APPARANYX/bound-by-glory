# BRAID multiplayer field test

**Status**: Active
**Feature Branch**: `work/braid-multiplayer`
**Created**: 2026-12-27

Ivan requested a multiplayer environment for BRAID with 200 v 200 as the target and both radio and proximity voice. This slice is one private infantry battle, accessed through a browser. Operating a public service, billing, and changes to the solo launchers or Defold export are outside this slice.

### User Story 1 - Share a live battle (P1)

**Owner (layer and capability)**: Astra. The room allocates seats. BRAID Runtime owns intent and World resolves every move, hit and objective. The client draws only.
**Requirements**: FR-001, FR-002, FR-003

- **FR-001** Start the meeting battle with 25 squads of eight per side. Each connection can take one living soldier. AI controls unclaimed seats. Keep command entities separate from these 400 seats.
- **FR-002** Support concurrent independent movement, posture, aim and fire using the same combat rules as a local player. Reject stale or invalid input, stop on silence and release on disconnect. A casualty may take an available ally. No extra lives are created.
- **FR-003** Show objectives, friendly context, personal health and ammunition. Disclose opponents only through the controlled soldier's perception. Finish on BRAID's result and offer another round.

### User Story 2 - Speak to the right people (P1)

**Owner (layer and capability)**: Astra. The local audio client controls capture. The server routes frames using only current seat state.
**Requirements**: FR-004, FR-005

- **FR-004** Offer listen-only entry, explicit mic permission, separate hold-to-talk controls and receive mute. Stop transmitting on key release, lost focus, incapacitation or disconnect.
- **FR-005** Radio reaches living members of the same squad regardless of distance. Local voice fades to silence at 35 m and can be overheard by either faction. Exclude self and inactive listeners. Bound the frame rate and number of simultaneous speakers. Store no voice recordings.

### User Story 3 - Host and measure a private game (P1)

**Owner (layer and capability)**: Astra, dedicated host and transport.
**Requirements**: FR-006, FR-007, FR-008

- **FR-006** Default to loopback. For remote multiplayer require a join code and a trusted HTTPS origin. Reject foreign browser origins. Keep the static asset allowlist narrow.
- **FR-007** Exercise a real room using 400 separate client connections. Report admitted seats per side, snapshot delivery, observed simulation rate and voice routing separately from browser, human and WAN testing.

- **FR-008** Install from a standalone ZIP or the Git checkout with npm. Generate a private join code at setup. Support direct TLS or a same-host HTTPS reverse proxy. Allow friends to select the same squad.

## Acceptance Evidence

- **SC-001** Deterministic runtime and socket checks cover independent controls, loss of control, replacement, invisible contacts, excessive capacity and round reset. Confirm identical solo results on a single control seed with multiplayer omitted and disabled.
- **SC-002** Test encoded sound, permission lifecycle, both channels, distance, wrong squad and death. A separate multi-browser headset check by Kit must cover actual sound, controls and visual play on the published head.
- **SC-003** At full occupancy target 200 distinct seats on each side and ten simulation steps per second with bounded queues. Report achieved rate and delays, also with AI filling seats. A short socket exercise cannot certify sustained capacity.
- **SC-004** Install the exported archive in a clean folder, run the package checks and start a locked TLS server. Confirm a client can request a specific squad.
- **SC-005** Roll back by stopping the host. Multiplayer possession requires explicit multiplayer mode. No default tactical or generals policy change, so no paired tactical benchmark is proposed. Follow the repository gates if any solo behavior changes.
