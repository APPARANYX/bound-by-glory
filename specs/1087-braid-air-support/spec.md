# Feature Specification: BRAID Air Support and Airborne Reinforcements

**Status**: Active
**Created**: 2026-12-27
**Owner**: Astra (implementation); Ivan (approval); Kit (QA)
**Base**: `e78fe5dd258c94f2cc72c73ea9d374abb9a5cf4c` on experiment/braid-solid-world
**Authorization** Ivan approved squashing #1240 into the experimental build on 2026-12-28 with bombing, airborne reinforcement and strafing available by default. Ivan approved merging #1274 with automatic HQ requests on by default on 2026-12-28 after verifying all three mission types.

## User Scenarios & Testing

### User Story 1 — Aircraft and bombing presentation (P1)
**Requirements**: FR-001, FR-002, FR-003, FR-004
**Owner (layer and capability)**: World owns air mission execution and blast outcomes; presentation owns all aircraft/effects art.
A player watches an incoming faction-specific flight, a bomb release and an unmistakably larger, detailed impact, without a renderer changing the battle.
**Acceptance**: For each faction, aircraft pass, release, impact and exit in order. Impact has animated flash, fireball, earth, debris, smoke, dust and a persistent crater/scorch. Each finned bomb travels forward from its carrier and pitches nose-down. With audio on and clips ready, hear one pass per plane, one release per bomb and one blast per impact. Exactly one world impact per released bomb. Ground effects use the ordinary damage/cover/vehicle lifecycle; presentation cannot cause damage.

### User Story 2 — Airborne arrivals (P1)
**Requirements**: FR-005, FR-006, FR-007
**Owner (layer and capability)**: World owns the reinforcement resource and arrival; Micro owns the resulting soldier behavior; presentation owns the suspended appearance.
A player sees troops leave their transport, a canopy progressively emerge, the soldiers descend with visible straps, and land before becoming an ordinary squad.
**Acceptance**: Both faction transports work; each jumper has distinct canopy, straps and soldier layers. Above the high-altitude opacity threshold, canopy alone is 50% opaque. A jumper cannot move as infantry, shoot or capture before landing. One paid reserve squad arrives once through the existing spawn/claim path; failed or aborted arrivals do not duplicate manpower. Landing matches valid world placement, including blocked terrain and reset. With audio enabled, each transport has one pass and a shared canopy opening and cloth cue for the formation. Only successful arrivals sound a touchdown.

### User Story 3 — Strafing as an optional distinct mission (P2)
**Requirements**: FR-008, FR-009
**Owner (layer and capability)**: World owns mission execution and ordinary combat consequences; presentation owns the pass, tracers and impacts.
A separate faction fighter pass appears with visible bursts and terrain strikes; it does not pretend to be a grenade or spawn infantry.
**Acceptance**: Both factions have a finite, configurable support action; missed/blocked world impacts and friendly consequences follow existing game rules. Turning the option off prevents requests or side-effects. With audio enabled, each fighter has one pass, one dive and one firing sound per burst.

### User Story 4 — General can request air support (P1)
**Requirements**: FR-010, FR-011, FR-012, FR-013
**Owner (layer and capability)**: Macro owns requests and acknowledgement; World validates, funds and executes; Micro remains sole soldier-level owner.
General may choose an available mission among its ordinary actions when enabled and appropriate to its reported situation. Air support is not another order writer.
**Acceptance**: Both sides can request a supported mission from their own allowed reports, receive acceptance/rejection, and later a non-omniscient acknowledgement; no hidden enemy truth or direct soldier orders. No duplicate request after replan, no double-spend with artillery/respawn, no additional combat RNG draws with flag off.

## Requirements
- **FR-001**: Distinct realistic overhead C-47, B-26, P-47 and Ju 52, Ju 88, Fw 190 aircraft assets; orientation and scale manifest.
- **FR-002**: Aircraft flight, altitude, separate shadow and high-altitude visibility are presentation-only; no permanent flight actors or flight player controls.
- **FR-003**: Detailed multi-stage bomb effects: release/fall, flash, fire, expansion, smoke, dust, residual ground mark; bounded effects and reduced distant detail.
- **FR-004**: All gameplay impact consequences use existing world authority (blast, terrain damage, vehicles, suppression, deaths). Single-shot deterministic receipts; seed separate from combat RNG.
- **FR-005**: Both faction-specific airborne appearance sets: separate round canopy, strap/line and actual repo soldier layers, animation for aircraft exit, unspool/inflate, looping descent, touchdown/collapse; canopy alpha 0.5 at high altitude only.
- **FR-006**: Airborne arrival consumes existing reinforcement resource once; airborne passengers are not active ground agents until legal touchdown via one spawn path; no resource minted by new mission.
- **FR-007**: Safe reset, cancellation, out-of-bounds and blocked landing; bounded queue and no duplicated participants; existing squads receive ordinary autonomy on arrival.
- **FR-008**: Separate fighter strafing option and animation/ground impact effects.
- **FR-009**: Strafing shares existing combat/terrain resolution; limited game-only support tokens rather than unlimited attacks, no separate damage writer.
- **FR-010**: General may optionally request bombing, airborne or strafing through the existing scoped force adapter/order architecture.
- **FR-011**: General chooses based solely on own-belief reports, own published resources and static scenario availability, never hidden live truth. Support outcomes observed via existing reports; request acknowledgement not hit counts.
- **FR-012**: One force ledger and one authoritative world mission queue, per-side budget, no double-charge, no replenishment from plan rebuild, no duplicate order path, reserve remains reserve.
- **FR-013** Defold and Lab enable airSupport, airBombing, airDrop and airStrafe by default. Drops require reinforcements. The airSupport master switch disables all three. Ivan approved the upgraded fighter profile as the playable default after #1274. Use `airBattery=0` for the original pass. Automatic general requests default on in both playable clients with the report-enabled general. Set `airGeneral=0` to disable them. The demo and airborne player control stay off by default. Preserve disabled world and AI behavior, Lab parity and payload budgets.

## Key Entities
Air support request (side, type, id, epoch, reported objective/request point, provenance); mission receipt (accepted/rejected, lifecycle, reserved budget); presentation snapshot (aircraft, altitude, heading, jump phase, effect events); reinforcement ledger and support budget (world-owned).

## Success Criteria
- SC-001: Each of six aircraft and three mission types is distinguishable in the game; aircraft/characters align with BRAID overhead art.
- SC-002: Every animated drop renders three independently controlled layers; fully deployed high canopy renders at 50% opacity and straps/figure retain their own alpha.
- SC-003: Each accepted simulated mission resolves exactly once, abort/reset leaves zero orphaned resources/actors, no negative counts; both sides covered.
- SC-004: General decision passes report-only and no-duplicate/no-overdraw checks; ordinary ground autonomy untouched.
- SC-005: Flag-off deterministic equivalence and green exact-head CI; enabled physical validation, paired performance evidence and payload accounting before acceptance.

## Acceptance Evidence
Regression: deterministic Node world/adapter probes for each slice (valid/invalid/disabled/reset/both sides), art manifest checks and engine export checks.
Equivalence: master off and per-feature off versus immutable base; no behavior/RNG changes with disabled features.
Physical: Kit exact-head Defold browser preview and Lab parity; visually inspect all layers, large impact chronology, ground activation, shadow, fog and camera/zoom; mobile atlas budget.
Paired benchmark: Kit-run sanctioned enabled/disabled scenario comparison; report frame, script, busy, payload and simulation speed; no local multi-seed arms, no frozen generals validation or held-out tuning.
Rollback: flags above plus revert; no merge or default-on without Ivan's explicit PR approval.

## Assumptions and boundaries
Aircraft selection is proposed period-inspired artwork; validate individual silhouette details before final art acceptance. Availability is scenario-configurable, including the German airborne option, rather than assuming equal historical deployment. Ground damage and timing are game-balance values, not real-world tactical guidance. Ivan approved the finned bombing presentation and air sound set in chat on 2026-12-27. A2 connects bomber, release and impact audio only. A3 adds transport and parachute sounds. A4 adds fighter and burst sounds. The HQ radio cues remain reserved for live integration. No flyable aircraft, air-to-air combat, AA, economy redesign, or change to experimental generals default status in this feature. The active G4b investigation (#1238) is not ours to edit; coordinate the final seam once that work settles.
