# G5a | Reports of defended fieldworks

**Status**: Active. Ivan requested the remaining G layers on 28 December. [Astra’s claim](https://github.com/APPARANYX/bound-by-glory/pull/905#issuecomment-8140123446) follows [Sol §12](https://github.com/APPARANYX/bound-by-glory/pull/905#issuecomment-8056982906) and the offline #1178 assessment. G4b at aed49e9b is the control.

### User Story 1 — Know when a position was seen defended

**Owner (layer and capability)**: Astra, Micro visual report, Meso relay and Macro assessment in their existing owners.
**Requirements**: FR-001, FR-002

- **FR-001** Match the last directly observed location to one mapped trench or foxhole within the assigned objective. Predicting a moving contact into a trench, hearing fire, or knowing the flag owner cannot establish a defender. Ambiguous sites are unknown. Never infer strength or clearance.
- **FR-002** Carry the observation with the ordinary voice contact and subsequent squad report. Require the correct side, reporting chain, battle, objective and assignment. Keep original sight, voice send, squad receipt, radio send and HQ receipt times. At HQ expire after 15 s from sight. Report each position once, independent of repeated observations or simultaneous reports. Never expose an individual enemy identity.

### User Story 2 — Inspect without changing command

**Owner (layer and capability)**: Astra, Macro brief and Lab options.
**Requirements**: FR-003

- **FR-003** Only explicit strongpointEvidence on top of G4b exposes the report. Both forces use their own delivered reports. Reset clears observations. No additional messages, decision, combat changes, route authority or implicit opt-in. An omitted or false option restores the control.

## Acceptance Evidence

SC-001. Reject malformed, expired, misrouted and out-of-epoch evidence. Exercise delayed delivery, reordering, repeat observations, both HQs, projection and changes to hidden state. Verify a real sighting traverses both hops in Strongpoint 4, five squads each, dt 0.1, 120 s, no vehicles.

SC-002. Compare gameplay, orders, trace and outcomes at intervals with and without the switch to the original G4b. Check reset, Lab and regressions. Require independent review and CI at the tested head. This step has no tactical or performance claim. The G5 bypass, containment, combined-arms procedure and outcome gates remain separate.
