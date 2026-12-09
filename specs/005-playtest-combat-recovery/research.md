# Research: Root causes behind the post-merge playtest

**Feature**: [spec.md](spec.md) | **Baseline**: `fba67dea` (production v651) | **Evidence**: issue #863 and its twelve seed 13-24 fixed-step playtest comments

## Method

The investigation combined:

- source tracing at `fba67dea` through Perception, tactical contact skills, Engagement, Soldier Mind, transport, Meso publication/reconstitution, Movement Resolver, forward-progress and Loop Watch;
- 191 fixed-time bridge samples from seeds 13-24, with per-battle comments on #863;
- raw timeline exports for seeds 14-24, used to separate alert categories rather than infer causes from the total;
- existing offline harness coverage and ownership docs.

No browser benchmark or gameplay code was run as part of this design phase. No files were changed by the investigation agents.

## Decision 1: Fix target-holder role selection, not `decide()` or Perception by suspicion

**Verified chain**

1. `SquadAI.perceive()` / `findTarget()` owns `soldier.target`; `stillTracking()` does not require acquisition FOV or an immediately shootable line.
2. `BattleTacticalContactSkills.drill()` builds `canFire` from range and usable line, then 13k selects pinned/prepare/grenade/`fire` when `canFire`/suppress when assigned/watch when under fire/march.
3. A target-holder can therefore be assigned `suppress`, `watch`, or `march`; watch and march explicitly leave `engage`.
4. `Engagement.decide()` now only hands a man back after retained execution. It is not the normal controller contact path.
5. `sq.inContact` can be true from suppression/incoming fire even when no man has a personal target, so a targetless contacted squad is not by itself proof of a `findTarget()` defect.

**Decision**: pass the personal-threat-target fact into 13k and choose `fire` for eligible target-holders; let the existing fire drill handle observation and physical fire gating. Restrict the role change to the eligible states in FR-001/FR-002.

**Alternatives rejected**

- Change `decide()`: wrong owner for normal contact execution.
- Clear or share targets to make squad contact agree: violates personal knowledge ownership.
- Change `stillTracking()`/acquisition without candidate evidence: could mask the role-selection defect and alter knowledge rules.

**Remaining evidence task**: instrument rejection reasons (range, FOV, threat class, LOS) before any Perception change.

### New visual-playtest correction (seeds 101-112, v650/v651)

A later 12-battle visual playtest, posted on #863 on 2026-12-08, narrows the claim:

- `engage` is inconsistent, not globally broken. At seed 103 t=580, `ge-1` had 7 of 10 men engaged with muzzle flashes, while `us-2` was `engaged`, in contact, holding a target, with zero men in `engage`. R1 addresses the latter role-selection/ownership path; it must not claim that every target-holder can always fire.
- `cower` and `orient` can also hold men who already have targets. Those are higher-priority reaction/recognition states. Seed 101 `ge-2` had six of seven men holding targets but only one engaged, with three cowering and two orienting. R1 does not override them; a recognition-duration or stress-sensitivity change needs its own timing evidence and owner.
- Acquisition failure remains real: seed 108 at t=286 had 27 men in contact with only three targets and zero engaged. R1 does not claim to fix that acquisition gap.
- The cover sensor is working; cover behavior is missing. Seed 111 had four GE men in cover and zero US men in cover, and visual review showed men walking past a concrete barrier. This strengthens the Spec 004 S1 dependency rather than changing R1.
- Truck floating, corpse interpenetration, prop clipping, skybox seams and missing contact shadows are separate presentation/physics defects. They are recorded for follow-up and are not folded into the AI slices.

## Decision 2: Exclude terminal flee from combat contact, not from knowledge

**Verified chain**

`Engagement.updateSquad()` counts a target when its fire line is live, including a terminal fleeing man's target. `fledTick()` cannot fire. Meso's at-base and pooling paths require `!sq.inContact`, so a terminal man's target can block his own return. The raw seed-22 `ge-4-fled-96` rows are consistent with this mechanism, but do not prove his exact fled phase or position.

**Decision**: exclude terminal `fledPhase` men from target-derived contact, audit `preparingContact`, and leave incoming-fire contact independent. Do not clear his Perception target: flee still reads it.

**Alternatives rejected**

- Clear the target: changes knowledge and can break flee/trouble behavior.
- Force at-base while `inContact`: hides the false contact and changes Meso gates for genuinely fighting squads.
- Treat the five samples as proof of an infinite loop: the retained rows lack `fledPhase`, position and contact subterms.

## Decision 3: Tick condition, not the whole soldier extension chain, for passengers

**Verified chain**

`BattleSim._frame()` calls `SquadAI.updateSoldier()` for passengers, but that function returns early for `BattleSquadTransport.isPassenger()` before `EXT.run('beforeSoldier', ...)`, which is Soldier Mind's only normal tick. `isPassenger()` covers boarding, embarked and disembarking. The first later tick clamps elapsed integration, while band dwell uses that capped interval.

**Decision**: invoke a condition-only Soldier Mind entry point before the passenger return and account elapsed band time without a long integration jump. Do not enable unrelated `beforeSoldier` extensions for passengers.

**Alternatives rejected**

- Move the passenger return after all extensions: enables weapon/perception/sidearm behavior intentionally skipped for passengers.
- Only fix band-time reporting: leaves stress/recovery/events frozen and does not repair behavior.

## Decision 4: Separate controller stand-down churn from resolver order lifetime

**Verified movement facts**

- 13c `yields()` can transiently return `unconfirmed-personal-contact`, `contact-skill`, `station-claimed`, or `ambush-post`; callers finish the movement action and delete its adopted fields, then re-publish when the condition clears.
- 16's `endControllerMove()` clears matching adopted fields and resolver order. A stable stand-down is needed at this owner seam, not a new resolver timer.
- Movement Resolver can return persistent `st.order` without checking `valid()`, then update its signature during `resolve()`. It can also synthesize `squad-orders/formation` from `orderDestination` when no explicit order exists.
- 16 already has an arrival-adoption safeguard and 15h already stores per-man regroup targets; those existing mechanisms should be reused rather than duplicated.

**Decision**: two independent slices. First, preserve adopted movement identity through transient controller stand-down. Second, remove resolver signature re-stamping so an adopted order ends only on receipt/release through 16/Command Reception, and make release/fallback keys symmetric.

**Alternatives rejected**

- Add another cooldown/timer in the resolver: treats the symptom and violates the one-owner rule.
- Retune proposal priorities or tolerances: does not repair stale validity or release semantics.
- Claim all 166 handoff alerts came from `yields()`: the retained payload lacks action/writer sequences, so a focused fixture must prove the mechanism.

## Decision 5: Classify diagnostics before using them as a scorecard

**Verified accounting**

The 11 raw exports for seeds 14-24 contain 1,195 retained timeline alerts; seed 13 adds 79. In those 11 exports:

- 830 were `low-forward-progress`, 825 naming objective progress; 683 had negative net progress;
- 166 were `order-handoff-churn`;
- 105 were `position-seeking`, of which 85 had only retreat-labelled sources;
- 94 were `posture-churn`.

Module 43's efficiency is objective-distance improvement divided by centroid travel, so straight movement away from the objective approaches -100%. It is not inherently oscillation. Loop Watch resets history across retreat/regroup/flee but does not suppress retreat-only soldier detection. Module 97 collapses repeated detector output into 15-second timeline episodes.

**Decision**: fix gameplay authority separately from diagnostics; classify survival/withdrawal regression and stable retreat appropriately and retain provenance. Never reduce the score by hiding real alerts.

## Decision 6: Use existing owners for cover and condition-contract details

- Ordinary own-cover is Spec 004 S1 (`?soldierCover=0`), already specified as one Micro skill through the existing cover owner and Movement Resolver. It is not reimplemented here.
- Soldier Mind's leaderless, isolated and contagion gains do not divide by nerve although the module contract says nerve scales every gain. That is a small contract fix with its own flag, not a stress-ramp tuning pass.
- The exact permanent-floor interaction between another man's contagion and a wounded man's floor needs an owner design decision; it is not changed in this feature.

## Existing checks to reuse

| Area                | Existing check/probe                                                                                                                            |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Contact role        | `controller-gaps-check.js`, `run.js` seeded contact, `tactical-controller-owner-check.js`                                                       |
| Flee/contact        | `fled-man-check.js`, `reconstitution-check.js`, `threat-disposition-check.js`                                                                   |
| Passenger/condition | `soldier-mind-check.js`, `stress-memory-check.js`, `stress-reactions-ctx-check.js`                                                              |
| Controller movement | `tactical-march-provider-check.js`, `order-churn-population-check.js`, `movement-arrival-adoption-check.js`, `tactical-owner-adapters-check.js` |
| Resolver            | `movement-state-check.js`, `controller-goal-owner-check.js`, `controller-single-writer-check.js`, `retreat-reception-gap-check.js`              |
| Reverse/progress    | `formation-backward-check.js`, `forward-progress-check.js`, `scripts/probes/backward-orders.js`, `scripts/probes/lfp.js`                        |
| Stalls              | `scripts/probes/move-stalls.js`, `stall-onsets.js`, `stall-wakes.js`, `movement-recovery-check.js`                                              |
| Diagnostics         | `order-churn-population-check.js`, `stance-ownership-check.js`, `scripts/probes/loop-alerts.js`                                                 |

## Unknowns that must remain explicit

- No exact production-default offline replay of the 50-v-50 seed 13-24 bridge sampling protocol is checked in. Mechanism fixtures must not be represented as replaying the 57/96 statistic.
- The retained loop exports omit writer/action sequences, complete stance reasons and goal-owner state. Focused fixtures must prove each mechanism before claiming every alert is explained.
- `findTarget()` returning null while direct LOS is valid remains unproven. Candidate-level instrumentation is required before a Perception behavior slice.
