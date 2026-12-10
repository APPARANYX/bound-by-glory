# Feature Specification: Restore soldier combat ownership after the playtest

**Feature Branch**: `work/playtest-root-cause-fixes`

**Created**: 2026-12-08

**Status**: Active

**Input**: User description: "okay, for all the issues you found, make a fix pr, dig deep to the root of the issues please" (Ivan, 2026-12-08). Evidence: the twelve fixed-step battles on issue #863 and the consolidated realism playtest comment.

**Authorization**: approved by Ivan on 2026-12-08 ("go ahead and make the pr"). R1 is authorized for implementation in PR #867; each later slice still ships as its own PR, and every merge separately needs Ivan's word naming that PR.

## Current state (verified 2026-12-08 on `main` `fba67dea`, production v651)

| Finding                                           | Verified owning-layer chain and current gap                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contacted men rarely enter `engage`               | Perception owns `soldier.target`. The tactical contact-role chooser only selects `fire` when the target is immediately shootable; a target-holder can instead be assigned `suppress`, `watch`, or `march`. `watch` returns him to `alert`, `march` to `advance`. `Engagement.decide()` is only a post-execution handoff and is not the normal contact path. |
| Contacted men rarely use useful cover             | Ordinary own-cover has no executor after Phase E E3b. The surviving routes are controller covered bounds (13e), retained urgent cover (44), and firing stations. Spec 004 S1 already owns the replacement `take-cover` soldier skill; this feature must not create a second cover owner.                                                                    |
| Suppressed men have no target                     | `sq.inContact` also comes from suppression and incoming fire, not only personal targets. That part is intentional. There is not yet candidate-level evidence for a broad `findTarget()`/LOS defect, so Perception acquisition must not be changed on suspicion.                                                                                             |
| Fled singleton stays in contact and cannot return | A terminal `fledPhase` man still acquires targets; his target counts toward `sq.inContact` even though `fledTick()` cannot fight. Meso requires `!inContact` for at-base and reconstitution, so the man can block his own return path.                                                                                                                      |
| Transport distorts condition history              | `SquadAI.updateSoldier()` returns early for passengers before the `beforeSoldier` extension that ticks Soldier Mind. Stress, recovery, events and band dwell freeze, then the next tick is capped, under-reporting elapsed band time.                                                                                                                       |
| Orders and stances churn                          | Tactical march yields finish a man's movement action on transient contact/skill conditions, then re-publish it when the condition clears. The resolver can also return a persistent order without a validity gate and re-stamp its signature during resolution. These are separate owners.                                                                  |
| Alert totals mix unlike phenomena                 | 830 of 1,195 retained alerts in seeds 14-24 were `low-forward-progress`; most were distance from the objective increasing during withdrawal/flight, not path oscillation. 85 of 105 `position-seeking` alerts had only retreat-labelled sources. Loop Watch deliberately retains retreat-only soldier detection.                                            |
| Outcome/readability                               | Survivor count does not always predict the objective winner, and reinforcement/fled squads make `side.squads.length` a historical entity count rather than an active-squad count. These are diagnostics/presentation concerns, not permission to tune combat outcomes.                                                                                      |

## Clarifications

### Session 2026-12-08

- Q: Should this feature reimplement own cover? -> A: No. Spec 004 S1 remains its sole implementation. This feature fixes the independent contact, condition, order-lifetime and diagnostics defects, and its final playtest gate runs after S1 when environment realism is being scored.
- Q: Should the alert counts be reduced by loosening Loop Watch? -> A: No. Classify unlike phenomena honestly and fix real authority churn; do not hide alerts.
- Q: Should winners, casualties or stress be tuned to match the old simulation? -> A: No. Acceptance targets ownership, legal transitions, stable authority and physical behavior, not legacy outcome equality.
- Q: The later seeds 101-112 visual playtest shows some squads fighting properly; does that change R1? -> A: It narrows the claim. R1 fixes eligible in-range target-holders diverted by contact-role selection. It does not override `cower`/`orient`, prove every acquisition failure is fixed, or address the newly observed truck, corpse, prop, skybox and shadow defects. Those need separate evidence and PRs.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - A target-bearing soldier fights instead of being diverted (Priority: P1)

A soldier who has his own combat-threat target and is not under a higher-priority reaction or movement task chooses the contact fire role even when his instantaneous shot is temporarily blocked. He can orient/observe through the existing fire drill. A man without a personal target remains available for suppression/watch as before.

**Why this priority**: targets without `engage` were present throughout the playtests and prevent the rest of the combat behavior from appearing.

**Requirements**: FR-001, FR-002, FR-003, FR-004

**Owner (layer and capability)**: Micro. Tactical contact skills (13d) supply role facts; the pure soldier policy (13k) chooses the contact role; Engagement executes the existing fire/orient/engage path. Perception keeps sole ownership of `soldier.target`; no movement writer changes.

**Independent Test**: a seeded controller fixture with a non-reacting target-holder who is not pinned, preparing, retreating or moving selects `fire`, progresses through the existing drill, and reaches `engage` when his line opens. A targetless man can still select suppression/watch. Off restores the old choices.

**Acceptance Scenarios**:

1. **Given** a non-reacting man with a personal combat-threat target inside his engagement range and no higher-priority moving task, **When** the contact role is selected, **Then** the role is `fire` rather than `suppress`, `watch`, or `march` solely because his line is momentarily blocked.
2. **Given** that man's line is blocked, **When** the fire drill executes, **Then** he uses the existing observing/blocked-line behavior and physical fire permission remains authoritative.
3. **Given** a man with no personal combat-threat target, **When** the contact role is selected, **Then** suppression/watch remains available exactly as before.
4. **Given** `?contactTargetFire=0`, **Then** same-seed behavior equals current `main`.

---

### User Story 2 - A terminal fleeing man cannot create his own return-path lockout (Priority: P1)

A man in terminal flee may still know where an enemy is, but that knowledge is not combat capability. His target must not keep his squad in contact and prevent at-base/reconstitution. Real incoming fire remains contact evidence.

**Why this priority**: one non-fighting man can otherwise hold the whole squad in the contact state required to release him.

**Requirements**: FR-005, FR-006, FR-007

**Owner (layer and capability)**: Micro. Engagement owns the squad contact report and terminal flee execution. Meso reconstitution (15k/22) keeps its at-base and pooling gates; Perception keeps the man's target knowledge.

**Independent Test**: a terminal fled man with an active enemy target does not contribute target-derived contact; after rearm, his at-base and reconstitution path can complete. A control man actually under fire still produces contact.

**Acceptance Scenarios**:

1. **Given** a terminal `fledPhase` man holding a target, **When** Engagement builds the squad contact report, **Then** his target does not increment combat contact and `inContact` is not held by that term.
2. **Given** the same man at base with an enemy still visible, **When** assembly/reconstitution evaluates him, **Then** he can reach at-base and enter the existing pooling/rearm/hand-back path.
3. **Given** any man actually under fire, **When** contact is reported, **Then** incoming fire still counts independently of target ownership.
4. **Given** `?fleeContact=0`, **Then** same-seed behavior equals current `main`.

---

### User Story 3 - Transport does not freeze a soldier's condition (Priority: P2)

A passenger's condition continues to integrate through boarding, travel and disembarking, but passenger status does not accidentally enable unrelated weapon or sidearm behaviors.

**Why this priority**: stress and band history determine later reactions; the current passenger early return makes that history wrong and invalidates stress-ramp conclusions.

**Requirements**: FR-008, FR-009, FR-010

**Owner (layer and capability)**: Micro. Soldier Mind (17) owns condition integration and band dwell; `SquadAI.updateSoldier()` owns the passenger gate. Only the condition-only entry point runs for passengers.

**Independent Test**: a passenger advanced for 20 simulated seconds has 20 seconds of condition/band accounting within one soldier tick, while unrelated `beforeSoldier` extensions are not called. Dismount does not apply a long elapsed interval.

**Acceptance Scenarios**:

1. **Given** a passenger, **When** soldier updates run, **Then** Soldier Mind receives its condition tick before the passenger return.
2. **Given** that passenger, **When** the rest of the soldier update is skipped, **Then** no weapon-cycle or other unrelated extension starts running merely because condition now ticks.
3. **Given** a passenger who dismounts, **When** his next condition tick runs, **Then** elapsed time is accounted without a long-gap stress/band jump.
4. **Given** `?passengerCondition=0`, **Then** same-seed behavior equals current `main`.

---

### User Story 4 - Transient contact does not destroy movement identity (Priority: P1)

A soldier whose controller movement is temporarily stood down for contact does not lose and recreate the same adopted order on every transient. The controller keeps one explicit stand-down/movement authority, and the resolver does not synthesize a different formation authority in the gap.

**Why this priority**: order-population handoffs and destination/source alternation were a real, measurable share of playtest movement churn.

**Requirements**: FR-011, FR-012, FR-013

**Owner (layer and capability)**: Meso/tactical controller (13c and 16) owns stand-down and adopted movement publication. Movement Resolver owns final proposal selection and is the sole destination writer; it must not invent a replacement authority from stale fields.

**Independent Test**: a fixture toggles personal target/contact stand-down repeatedly while a movement action is pending and after adoption. The soldier keeps one stable authority, does not alternate `squad-stability` and `squad-orders`, and Loop Watch does not report a false handoff episode.

**Acceptance Scenarios**:

1. **Given** a controller movement action stood down transiently, **When** the same contact condition clears, **Then** the existing adopted movement identity resumes rather than being released and recreated.
2. **Given** a contact skill that wants the man's locomotion, **When** contact is evaluated, **Then** the movement action is handed off before the transient latch, so the skill's combat request is not rejected as a resource conflict.
2. **Given** a true owner change or final arrival, **When** movement ends, **Then** the resolver holds one explicit stable authority instead of manufacturing a fallback destination from a stale order.
3. **Given** the contact-flap fixture, **When** Loop Watch samples it, **Then** no order-handoff-churn or same-men destination-cycling alert is produced.
4. **Given** a final-leg `movement.hold`, **When** a bare contact flap occurs, **Then** the hold action and native proposal survive; a real contact-skill handoff still ends them.
5. **Given** an anchor stride within the same leg, **When** the slot point changes, **Then** the controller action and order key survive and the old adopted point remains until the replacement is received. `?controllerAnchorUpdate=0` restores the old finish/re-ask path.
6. **Given** `?stableStandDown=0`, **Then** same-seed behavior equals current `main`.

---

### User Story 5 - An adopted movement order survives until its replacement or release is received (Priority: P1)

A persistent resolver order belongs to the man who adopted it. A squad plan-serial change does not, by itself, kill or re-sign that order: the man keeps what he was told until the replacement is received/heard, or until an explicit release ends it. The resolver never re-stamps an adopted order on its own authority, and a newer pending order is never shadowed by the old one.

**Why this priority**: this is an independent authority-lifetime defect from transient stand-down. Killing an order on a plan change would make the system omniscient; re-stamping it would let stale semantics drive the man. The receipt is the boundary.

**Requirements**: FR-014, FR-015, FR-016

**Owner (layer and capability)**: Movement Resolver owns final selection and never re-stamps an adopted order. Meso (16) owns publication/release and replacement keys; Command Reception owns receipt/adoption; the two exchange explicit keys, with no second destination writer.

**Independent Test**: adopt an order, change phase/plan serial without a replacement and confirm the old order continues with its original signature. Publish a replacement and confirm the old order continues while it is pending, then ends when the replacement is received. Release the order and confirm it ends with matching keys.

**Acceptance Scenarios**:

1. **Given** an adopted persistent order and a plan-serial change with no replacement, **When** the resolver chooses a proposal, **Then** the old order remains selected with its original signature; no silent re-stamp occurs.
2. **Given** a replacement envelope pending receipt, **When** fixed steps run, **Then** the adopted order continues and the newer pending envelope is not shadowed; when it is received, the old order ends and the new order drives.
3. **Given** a release and a pending replacement, **When** their keys match or differ, **Then** adopted fields and resolver state are cleared or retained symmetrically and no stale key survives.
4. **Given** `?orderLifetime=0`, **Then** same-seed behavior equals current `main`.

---

### User Story 6 - Diagnostics distinguish regression, withdrawal and authority churn (Priority: P2)

Loop Watch and the timeline preserve the truth of unlike events: ordinary marching inefficiency, survival/withdrawal away from an objective, retreat-only seeking, and real order-authority flapping. Rich provenance is available for investigation.

**Why this priority**: a single alert total currently invites the wrong fix and hides which owner must act.

**Requirements**: FR-017, FR-018, FR-019

**Owner (layer and capability)**: Diagnostics only. Module 43 owns forward-progress measurement; Loop Watch (32) owns alert classification; timeline/export (97/99) owns retained provenance. No gameplay state or owner changes.

**Independent Test**: a straight flee/withdraw away from an objective is classified as survival/withdrawal regression, a stable retreat does not generate destination-seeking churn, and a genuine formation oscillation still alerts with writer/goal provenance.

**Acceptance Scenarios**:

1. **Given** men in `flee` or `withdraw` under an advance-phase squad, **When** progress is measured, **Then** the record identifies survival/withdrawal regression rather than ordinary marching low-progress.
2. **Given** a stable retreat-only movement, **When** Loop Watch samples it, **Then** it is not counted as destination-cycling.
3. **Given** a real formation oscillation, **When** Loop Watch samples it, **Then** the alert still fires and retains goal kind, efficiency, writer/source and stance reasons needed for attribution.
4. **Given** `?loopDiagnostics=0`, **Then** the previous classification/output is restored; same-seed gameplay state is identical in both modes.

---

### User Story 7 - Condition-gain documentation matches the implementation (Priority: P3)

Nerve scaling is applied consistently to the condition gains that the Soldier Mind contract says it scales. Changes are validated against the contract, not used as a blanket stress nerf.

**Why this priority**: the implementation/documentation mismatch is real but smaller than the contact and lifecycle defects.

**Requirements**: FR-020

**Owner (layer and capability)**: Micro. Soldier Mind (17) owns condition gains and documents their scaling.

**Independent Test**: leaderless, isolated and contagion gains use the same nerve divisor as the other gains; the off mode restores current behavior.

**Acceptance Scenarios**:

1. **Given** equal raw leaderless, isolated or contagion input, **When** two men have different nerve, **Then** the higher-nerve man's gain is scaled according to the documented rule.
2. **Given** `?nerveGainContract=0`, **Then** same-seed behavior equals current `main`.

### Edge Cases

- A target-bearing man who is pinned, reacting, retreating, in fire-control preparation, holding a firing station, or in a moving controller task keeps that higher-priority behavior.
- A terminal fleeing man who is genuinely shot still contributes incoming-fire contact; only his own target-derived combat contact is excluded.
- Passenger condition ticking must not enable perception, fire, sidearm, or weapon-cycle extensions that the passenger branch previously skipped.
- A true owner change, retreat, regroup, or final arrival must still release movement; stability must not become a stuck order.
- Resolver stability must not preserve an order across receipt of a replacement or an explicit release; a plan-serial change alone does not end it.
- A stand-down/release hold is a `hold` under the releasing owner and means "no current order", not a new squad order. Diagnostics may show it as a squad-stability hold; orderless autonomy (Spec 004 S2/S3) is the named follow-up that replaces this wait with cover/engage/squad-intent behavior.
- Loop Watch order population treats a token-bearing transient stand-down hold that retains the adopted key and a live order point as parked authority, not a live order. Order↔transient-stand-down is not a population handoff; a token-less `order-released` hold means no current order and counts as a lost order. Destination changes are still compared across transient parked gaps.
- **Controller lifecycle gap (named follow-up, before #879):** R5's receipt guarantee stops at the resolver/16 boundary. The 13a/13b controller lifecycle still releases the old action before its replacement is received, so a controller replacement can end the old order early. This is pre-existing behavior, not introduced by R5; receipt-gated controller release is queued on #863 before the cover programme.
- **Orderless autonomy (named follow-up, before #879):** a man with no current order must not default to formation-and-wait. Spec 004 S2/S3 (orders-as-directions, cut-off man) is pulled forward on #863 alongside receipt-gated release: cover, engage and squad intent until a received order overrides. Bound-resume is autonomy choosing cover while no newer order has been received.
- Diagnostics classification must not suppress genuine oscillation or writer conflicts.
- Own cover remains Spec 004 S1; no `findCover`, `cover-bound`, or cover-reservation writer is added here.
- Flee/rally tuning, battle-ending rules, reinforcement balance, truck grounding, corpse interpenetration, prop clipping, skybox seams, contact shadows, other presentation, audio, assets and animation are out of scope for R1-R7. The seeds 101-112 visual findings are follow-up work, not silently added acceptance criteria.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The tactical contact-role decision MUST distinguish a personal combat-threat target inside engagement range from instantaneous `canFire` and select the existing `fire` role for an eligible target-holder.
- **FR-002**: An in-range target-holder MUST NOT be assigned automatic area suppression/watch/march solely because his current shot is blocked; physical fire gates and higher-priority states remain authoritative. An out-of-range target MUST continue to yield to route movement.
- **FR-003**: A man without a personal combat-threat target MUST retain the existing suppression/watch choices; Perception target acquisition changes require a separately reproduced LOS/acquisition defect.
- **FR-004**: `?contactTargetFire=0` MUST restore current contact-role behavior exactly.
- **FR-005**: Engagement's squad contact report MUST exclude terminal `fledPhase` men from target-derived combat contact while preserving their Perception targets and independent incoming-fire contact.
- **FR-006**: Terminal flee MUST NOT hold `preparingContact` or at-base/reconstitution through first-hand memory refreshed only by that non-fighting man.
- **FR-007**: `?fleeContact=0` MUST restore current contact-report behavior exactly.
- **FR-008**: `SquadAI.updateSoldier()` MUST run a Soldier-Mind condition-only tick for passengers before its passenger return, without enabling unrelated extensions.
- **FR-009**: Passenger condition accounting MUST preserve elapsed band time and MUST NOT create a long-gap integration jump on dismount.
- **FR-010**: `?passengerCondition=0` MUST restore current passenger behavior exactly.
- **FR-011**: Tactical controller stand-down/resume MUST preserve the current adopted movement identity across transient contact conditions unless a real owner change or release occurs. `contact-skill` is a real locomotion handoff and is checked before the transient latch, so it never conflicts with the contact request.
- **FR-012**: The resolver MUST expose one stable authority during controller stand-down/release and MUST NOT synthesize a different formation destination from stale fields.
- **FR-013**: `?stableStandDown=0` MUST restore current controller/resolver stand-down behavior exactly.
- **FR-014**: The Movement Resolver MUST NOT re-stamp an adopted persistent order on its own authority. A plan-serial change alone neither kills nor re-signs it: the order ends only when its replacement or release is received/heard through the owner's publication path.
- **FR-015**: Meso publication/release keys and resolver persistent-order keys MUST match symmetrically for pending and adopted replacements; stale keys MUST NOT survive release, and a newer pending replacement MUST NOT be shadowed by the old order before receipt.
- **FR-016**: `?orderLifetime=0` MUST restore current persistent-order behavior exactly.
- **FR-017**: Forward-progress diagnostics MUST classify survival/withdrawal regression separately from ordinary marching inefficiency.
- **FR-018**: Loop Watch MUST NOT classify stable retreat-only movement as destination-cycling, while genuine formation oscillation MUST still alert.
- **FR-019**: Loop timeline records MUST retain goal kind, efficiency, writer/source provenance and stance reasons; `?loopDiagnostics=0` restores prior classification/output without changing gameplay.
- **FR-020**: Leaderless, isolated and contagion gains MUST follow the Soldier Mind nerve-scaling contract; `?nerveGainContract=0` restores current gains exactly.

### Key Entities

- **Personal target**: Perception-owned enemy knowledge on one soldier; it is not squad-wide target truth.
- **Combat contact**: Engagement-owned report that a squad has fighting capability or incoming fire; terminal flee knowledge alone is not fighting capability.
- **Condition tick**: Soldier-Mind-owned integration of stress, recovery, events and band dwell, including while transported.
- **Movement identity**: the controller/Meso-owned adopted order plus its key; the resolver selects proposals but does not invent a stale replacement.
- **Loop alert**: a diagnostics-owned classification of a measured movement/condition episode, with enough provenance to assign the owning layer.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: In the seeded contact-role fixture, at least 9 of 10 eligible in-range target-holders select `fire` and reach the existing orient/engage path when their line opens; targetless suppression/watch controls and out-of-range route movement remain unchanged.
- **SC-002**: In the terminal-flee fixture, target-derived contact is zero while the man cannot fight, real incoming-fire contact remains, and at-base/reconstitution completes after rearm. Off mode reproduces the old lockout.
- **SC-003**: In the passenger fixture, 20 simulated seconds produce 20 seconds of condition/band accounting within one tick, no unrelated extension runs, and dismount produces no long-gap jump.
- **SC-004**: In the contact-flap and stale-order fixtures, order-handoff/destination-cycling alerts are zero, source alternation is zero, and no old goal survives under a new signature. Off modes reproduce the old behavior.
- **SC-005**: In the diagnostics fixtures, stable retreat and survival withdrawal are not classified as path churn, genuine oscillation still alerts, and same-seed gameplay is identical with diagnostics on or off.
- **SC-006**: In the fixed-step seed 13-24 playtest replay on each merged slice's exact head, target-holder-to-`engage` conversion and contact participation improve against the recorded baseline without a rise in writer conflicts, runtime errors, or unexplained stalls. This is a regression comparison, not a promise to match old outcomes.
- **SC-007**: Environment realism is evaluated only after Spec 004 S1 is present; its SC-001 (8 of 10 men with usable cover in reach in cover within about 10 seconds) remains the cover acceptance target.
- **SC-008**: Paired benchmark wall numbers are recorded and any slowdown is explained; no new writer appears in the wire map.

## Acceptance Evidence _(mandatory, this repository)_

- **Regression**: one offline check per story that fails on `fba67dea`: contact-role fixture; terminal-flee contact/reconstitution fixture; passenger condition fixture; contact-flap movement fixture; stale-order fixture; diagnostics classification fixtures; nerve-scaling fixture.
- **Deterministic equivalence**: `?contactTargetFire=0`, `?fleeContact=0`, `?passengerCondition=0`, `?stableStandDown=0`, `?orderLifetime=0`, `?loopDiagnostics=0`, and `?nerveGainContract=0` each restore same-seed current-`main` behavior for their affected subsystem. Diagnostics on/off leaves gameplay identical.
- **Physical validation**: Muse/Kit Skills Lab and agent-bridge playtest on each behavior slice's exact head; final fixed-step seed 13-24 replay through the approved browser-testing route.
- **Paired benchmark**: the repository's three-part merge gate on each AI behavior slice, flag off vs on on the same head; causal-inaction and playtester probe pack read; wall numbers recorded.
- **Rollback**: the per-story off flags above. The diagnostics-only slice can also be reverted without touching gameplay.

## Assumptions

- The fix program is split into independent PRs. Spec 004 S1 is a dependency for cover realism, not duplicated here.
- Existing Perception `findTarget()`/LOS behavior stays unchanged until a candidate-level rejection-reason probe demonstrates a defect.
- Existing stress-break selection, flee weights and rally tuning are not changed by this feature; the fixes make their inputs and lifecycle legal.
- The final playtest uses the same fixed 0.15 s clock and seeds 13-24 so the comparison is meaningful; same-seed reruns are not treated as independent statistical samples.
- No new tactical skill, movement writer, order path, combat-RNG draw, or omniscient knowledge channel is introduced.
