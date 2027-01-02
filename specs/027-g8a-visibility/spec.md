# G8a · Shared visibility for people and AI

**Status**: Active

**Integration branches**: `experiment/braid-solid-world` for solo and `experiment/astra-g8a-multiplayer` for the private room

**Created**: 2027-01-01

**Parent**: [BRAID #905](https://github.com/APPARANYX/bound-by-glory/pull/905)

A player watches a rival leave an open patch and disappear into wheat. The moving figure, name and map dot disappear together. A faint marker stays where the observer last saw the rival. It cannot follow them through the field. A second player may still have a clear view. Swapping either player for AI should leave the same two views.

This feature covers solo player versus AI, AI versus AI, player versus player and mixed human/AI rooms. Ivan approved implementation in [ordered slices](https://github.com/APPARANYX/bound-by-glory/pull/905#issuecomment-8299463600). The two integration branches stay separate. Enabling the feature by default requires an independent decision.

## User scenarios and requirements

### User Story 1 — Play by the same rules on either side (P1)

**Owner (layer and capability)**: World owns each soldier's direct observations. Micro owns the soldier's actual pose and choices. The map owner supplies terrain facts.

**Requirements**: FR-001, FR-002, FR-003

- **FR-001** For the same soldier, game tick, scene and observation history, changing controller type, faction labels, input device or camera must yield the same direct contact state. Compare mirrored sides in identical conditions. Two soldiers on the same team may have different information.
- **FR-002** Use the same authored terrain meaning across built-in, mission, editor and generated maps. Include open ground, woods, standing wheat and hedgerows. In the approved game fixtures, woods and wheat provide more concealment than equivalent open ground. A crouching or prone character in that vegetation must be no more visible than the same standing character. Each vegetation type needs a fixture showing a meaningful difference. Preserve existing solid boundaries. Decorative art, zoom, quality settings and tile loading must never change the result.
- **FR-003** Read the current simulated pose and terrain state. A changed pose or changed terrain takes effect on the next authoritative observation update. The general cannot force an individual to crouch, reveal anyone or assign an ambush through this feature. Concealment never grants invulnerability or removes a character from the simulation.

**Independent test** — Replay a recorded scene with the same inputs and controller ownership exchanged. Check the full sequence for each observer in both directions. Repeat at a map seam, after terrain changes, and with different camera settings.

### User Story 2 — Know what is current and what is remembered (P1)

**Owner (layer and capability)**: The existing perception and memory owners maintain direct observations and history. Meso and Macro retain their existing delivered-report boundaries. The interface presents permitted information.

**Requirements**: FR-004, FR-005, FR-006

| State for this observer | Player view | AI use |
| --- | --- | --- |
| **Visible** | Current figure and permitted live cues. Existing identification rules still apply. | Current direct observation. |
| **Last known** | One fading, clearly historical map mark at the last confirmed point. No live figure, heading, animation or nameplate. | Dated evidence only. No current position or live identity updates. |
| **Unknown** | No actor, shadow, highlight, selection target, minimap dot or historical mark. | No direct contact or retained personal position. Independently delivered reports keep their own age and scope. |

- **FR-004** On loss of visibility, remove live data at the first authoritative update and freeze only information already disclosed. Never extrapolate. Use the existing personal memory expiry, with a proposed display ceiling of **five simulation seconds** after the last direct sighting. Expire at the earlier boundary. If there is no valid memory, go straight to unknown. Reacquisition replaces the mark without drawing a path across the gap.
- **FR-005** A teammate's view does not automatically become the observer's view. A permitted report may create a separate, dated indication. It cannot reveal the current actor, refresh an old direct sighting, or turn silence into confirmation. A hidden move, pose change, casualty or recovery cannot update the observer's marker. Apply this to standing, downed, carried and recovering characters.
- **FR-006** Enforce the same result in the world view, HUD, map, overlays, selection, labels, shadows, attachments and cached draws. A separately permitted environmental effect or sound may remain. It grants no private actor details or moving marker. Preserve existing voice and accessibility choices. A historical mark must be distinguishable without color.

**Independent test** — Observe one rival at point A, lose sight, change the unseen position to B, then C. Both branches must show only A until expiry. Pause simulation, change zoom, reopen the map and resume. Check immediately before and at expiry, then reacquire. Repeat with a delayed teammate report.

### User Story 3 — Join a multiplayer room without sharing private views (P1)

**Owner (layer and capability)**: The dedicated host owns authoritative play and per-seat disclosure. The room owns seat changes. Each client owns presentation only.

**Requirements**: FR-007, FR-008, FR-009

- **FR-007** The host sends each participant only their permitted view. No shared enemy roster for clients to hide. No current enemy coordinates, private identifiers, ownership, squad, pose, activity or linked events may accompany a historical or unknown contact. Keep existing public match totals, objective announcements and friendly rules explicit. A player cannot request a different observer by moving the camera.
- **FR-008** Bind the view to the current round, controlled soldier and seat assignment. Reject stale, duplicate or reordered updates. On disconnect, death, seat transfer, AI takeover, reconnect or round reset, clear prior presentation and interpolation before drawing a new view. A new occupant receives only the new soldier's permitted view. While waiting for one, draw no opponents. A stalled connection cannot keep a live figure moving.
- **FR-009** Keep unrestricted inspection in an explicitly authorized, separate observer context. Ordinary participants, including unassigned or downed players, cannot enter it through a view toggle. Never reuse unrestricted history for play. Player-perspective replay follows the recorded view. No new spectator service is required.

**Independent test** — Two real clients observe the same scene with different permissions. Compare both received frames, both screens and the matching AI views. Transfer one seat, deliver an old frame, reconnect and restart. Include a downed observer and an authorized offline observer. Require zero cross-seat disclosures.

### User Story 4 — Keep large matches playable (P1)

**Owner (layer and capability)**: World owns simulation cost. The host owns distribution. Each renderer owns its frame budget. Kit owns hosted comparisons.

**Requirements**: FR-010, FR-011

- **FR-010** Cover 2 km and 5 km maps, sparse and crowded scenes, and the 200 versus 200 goal. Actor, effect and marker positions must survive a round trip on both axes to within one centimetre over the full map, including coordinates beyond 655.35 metres. Preserve the same visibility transitions under load. An overloaded or incompatible client must never receive a more permissive view.
- **FR-011** Make rollout reversible. Preserve the previous solo path and existing per-seat multiplayer filtering when disabled. A host chooses one policy for a round. A client preference cannot weaken it. The multiplayer draft stays separate from the integrated game.

**Independent test** — Compare identical scene recordings with the change off and on, including simultaneous ownership changes. Record missed updates, transmitted data, frame times, simulation speed and retained memory. Check the same recording again after rollback.

## Acceptance evidence

| Criterion | Required result and evidence |
| --- | --- |
| **SC-001** · Regression | All four play modes agree for identical observers. Zero controller-dependent differences across the terrain and posture matrix in the [plan](plan.md). Keep a case where two observers legitimately disagree. |
| **SC-002** · Equivalence | Zero unauthorized live rows, marks or actor-linked cues. Changing only undisclosed state with public events held fixed leaves each observer's view, AI input and encoded game payload unchanged. Validate both state transitions and absence of extra updates. |
| **SC-003** · Physical validation | Kit records synchronized host ticks, two clients, an AI trace and a solo replay. Verify the last visible frame, first hidden frame, expiry, reacquisition, stale update and handoff. Include actual terrain and pose transitions. An isolated screenshot cannot prove absence over time. |
| **SC-004** · Paired benchmark | Compare the same builds, inputs and device settings with the switch off/on. Meet the proposed budgets in the plan independently for both map sizes and participant mixes. Report denominators, missing runs and differences separately. Zero coordinate wraparounds. A smaller match cannot certify 400 seats. |
| **SC-005** · Rollback | Disabled solo matches the prior orders, random streams and summaries. Disabled multiplayer matches the prior seat-filtered frames. No previous-round information survives. No change to the G7 configuration, order path or G8 study result. |

## Assumptions and boundaries

- A historical marker is a proposed map aid. Five seconds is a reviewable maximum, independent of existing AI memory and identification timers. Shorter memory wins. It never adds information.
- Preserve the existing distinction between personal sight, delivered reports and public events. Without an authorized source, disclose nothing.
- This slice defines visibility and presentation only. New movement, ambush behavior, deception, general orders, voice routing, weather rules and multiplayer hosting are outside scope. [#1175](https://github.com/APPARANYX/bound-by-glory/pull/1175) and [#1182](https://github.com/APPARANYX/bound-by-glory/pull/1182) remain independent offline G8 studies.
