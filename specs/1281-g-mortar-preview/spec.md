# G preview • mortar presentation

**Status**: Active

Ivan approved preview integration on 28 December 2026 following the offline air handoff. Base #1278 at b1ad5c7. Astra owns this branch only, as recorded on [#905](https://github.com/APPARANYX/bound-by-glory/pull/905#issuecomment-8163107591).

### User Story 1 — Hear and see the general's barrage

**Requirements**: FR-001, FR-002
**Owner (layer and capability)**: Astra, presentation. World owns the existing schedule.

- **FR-001** Show a wider flash, dirt and fading smoke only on marked barrage impacts in the opt-in Lab and Defold preview. Provide a descending non-directional sound before each impact and a distinct burst on Web Audio, respecting mute and restart.
- **FR-002** Preserve force decisions, charges, positions, timings, damage, RNG, ordinary grenade effects and the original presentation when disabled. No future coordinates in audio cues.

### User Story 2 — Compare three staged scenes

**Requirements**: FR-003
**Owner (layer and capability)**: Astra, preview fixtures. Claude retains the controller.

- **FR-003** Opt-in T1, T2 and T3 use the same static scenery prop and one existing demonstration request type each. The prop is absent from simulation and reports. No automatic stationary classification, live policy, G5 stack, defaults or frozen tests.

## Acceptance Evidence

- SC-001 Compare Meeting 4 through twelve seconds at dt 0.1 with presentation on and off. Four matching impact times and identical outcomes. Check cue generation, silence on rollback and finite levels.
- SC-002 Verify receipts and drawing for each scene and preserve existing air tests. Staged scenes give no evidence of automatic recognition.
- SC-003 Kit checks actual browser sound, visuals, restart, mute and playback cost on the published revision. No tactical benchmark for a presentation change. Roll back by omitting both preview switches.
