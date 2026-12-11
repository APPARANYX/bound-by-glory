# Tasks: Soldier autonomy (skills by class, own cover, orders as directions, the cut-off man)

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md)
**Prerequisites**: spec approved by Ivan before T003 (constitution IX).

**Evidence is not optional.** Each story has `[EV]` tasks: a regression that fails on old code, same-seed equivalence for its off flag, Muse/Kit physical validation on the exact head, and the paired benchmark gate.

## Format: `- [ ] TNNN [P?] [USn] [EV?] Description (FR-NNN, ...) Owner: <agent>; Depends: TNNN; Status: <state>`

## Phase 1: Setup and ownership

- [x] T001 Open a tracking issue for spec 004 linking the spec folder and PR #859; record capability owners from plan.md (FR-016) Status: Done — [issue #860](https://github.com/APPARANYX/bound-by-glory/issues/860), owners from plan.md
- [x] T002 [P] Confirm the wire-map baseline gains no writer for any slice, or list each with a role and reason (FR-002, FR-016) Status: Done at `ad9eb49e5decff2007d5805e66b3df5fcddd3f32` — `wire-map-check.js` passed in the 303-check run; the manifest check asserts 13l writes no soldier/squad field; `wire-map-baseline.json` unchanged

## Phase 2: User Story 1 - Soldier skill manifest by class (P1, slice S0)

**Goal**: one declared list of soldier skills by class, dispatched from Engagement; today's self-started behaviors listed unchanged.
**Rollback**: `?soldierSkills=0`

- [x] T003 [US1] [EV] Add `tools/ai-sim-harness/soldier-skills-manifest-check.js`: every skill has classes, trigger, owner action, rank and flag; the contract validates skill ids; a gunner and a rifleman with the same facts differ only by their lists; fails without the module Depends: T001; Status: Done at `ad9eb49e5decff2007d5805e66b3df5fcddd3f32` — `node tools/ai-sim-harness/soldier-skills-manifest-check.js`: 9 passed
- [x] T004 [US1] Add `battle/modules/13l-soldier-skills.js` and the contract entries; list module 44 urgent cover, return fire under HOLD, pin and stress reactions as descriptors calling existing code; move their role gates into the descriptors Depends: T003; Status: Done at `ad9eb49e5decff2007d5805e66b3df5fcddd3f32` — manifest `every skill is a complete descriptor the contract accepts`, `classes differ by their lists`, `Engagement reads go-prone from the list` passed
- [x] T005 [US1] Dispatch soldier skills from Engagement `controllerCombatTick` and the untaken-squad branch of `runDrill` by the plan's rank order Depends: T004; Status: Done at `ad9eb49e5decff2007d5805e66b3df5fcddd3f32` — `soldierSkillTick` wired in both paths (S0 has no runners); covered by the 303-check suite and base-vs-head equivalence
- [x] T006 [US1] Extend `soldier-action-map-check.js` and `docs/architecture/soldier-actions.md` to cover the manifest and classes (FR-021) Depends: T004; Status: Done at `ad9eb49e5decff2007d5805e66b3df5fcddd3f32` — `node tools/ai-sim-harness/soldier-action-map-check.js`: 5 passed; chart has "Soldier skills by class"
- [x] T007 [US1] [EV] Same-seed equivalence: `?soldierSkills=0` and default give identical battles on the standard seeds (S0 is behavior-neutral) Depends: T005; Status: Done at `ad9eb49e5decff2007d5805e66b3df5fcddd3f32` — `soldier-skills-manifest-check.js` seed 11/23/57 equivalence passed; additionally `main` `af12086` vs head identical across 9 snapshots per seed (5 s steps to 45 s)
- [x] T008 [US1] [EV] Request Muse/Kit Skills Lab on the exact head (label `needs-kit-testing`, handoff with SHA, flags, seeds) Depends: T007; Status: Done on [PR #861](https://github.com/APPARANYX/bound-by-glory/pull/861) at `5a42ed90ac854326c6add3827bfbc88dbd1b015d` — label `needs-kit-testing`; [handoff comment](https://github.com/APPARANYX/bound-by-glory/pull/861#issuecomment-7496026221) requests Skills Lab (120 m), `?soldierSkills=0` vs default, seeds 11/23/57, acceptance "identical battles, no errors"

## Phase 3: User Story 2 - Take cover on his own (P1, slice S1)

**Goal**: a man in contact with usable cover in reach takes it and fights from it.
**Rollback**: `?soldierCover=0`

- [x] T028 [EV] Add a single-soldier Skills Lab mode with an own-cover fixture, open-ground control, class selector and same-seed timeline (FR-022) Owner: Codex; Depends: T005; Status: Implemented at `2b14883e0dad2b9102e0724cf9fb7489df08ee11`; `soldier-skills-lab-check.js` verified native spawn, visual contact, a usable wall candidate, open-ground control, exact reset replay and the squad default.
- [x] T029 [EV] Kit: verify the single-soldier lab UI, visible contact, owner timeline and replay on its exact head; repeat the own-cover drill on the S1 head for autonomous arrival and engagement (FR-022) Owner: Kit; Depends: T028; Status: Done — lab [#866](https://github.com/APPARANYX/bound-by-glory/pull/866) merged `1038cb3a`, Kit retest TEST-PASSED [verdict](https://github.com/APPARANYX/bound-by-glory/pull/866#issuecomment-7517327852); S1 own-cover drill in [#868](https://github.com/APPARANYX/bound-by-glory/pull/868) merged `23b1408b`; Kit gate MIXED [verdict](https://github.com/APPARANYX/bound-by-glory/pull/868#issuecomment-7527390446)

- [x] T009 [US2] [EV] Extend the soldier lab, manifest and nearby-cover checks to show a personal reservation, physical arrival and fire from the same slot, higher task precedence, forward choice and open-ground and flag-off controls Depends: T005; Status: Done — [#868](https://github.com/APPARANYX/bound-by-glory/pull/868) merged `23b1408b`; Kit gate MIXED [verdict](https://github.com/APPARANYX/bound-by-glory/pull/868#issuecomment-7527390446) (solo lab all classes, controls zero reservations)
- [x] T010 [US2] Add the `take-cover` skill (all classes; gunner prefers a field of fire) through `findCover`, `cover.score`/`cover.take` and module 44's reserve and bound path without the urgent marker Depends: T009; Status: Done — [#868](https://github.com/APPARANYX/bound-by-glory/pull/868) merged `23b1408b`; Kit gate MIXED [verdict](https://github.com/APPARANYX/bound-by-glory/pull/868#issuecomment-7527390446)
- [x] T011 [US2] [EV] Same-seed equivalence for `?soldierCover=0` against S0 Depends: T010; Status: Done — `soldier-skills-manifest-check.js` same-seed equivalence test (seeds 11/23/57, `soldierCover=0` vs `soldierSkills=0`) on main via [#868](https://github.com/APPARANYX/bound-by-glory/pull/868) merged `23b1408b`
- [ ] T012 [US2] [EV] Kit: Skills Lab plus the #858 agent-bridge playtest; SC-001 (8 of 10 men with usable cover in reach in it within about 10 s) and SC-002 against #858's baseline Depends: T011; Status: Ran, NOT met — [#868](https://github.com/APPARANYX/bound-by-glory/pull/868) merged `23b1408b`; Kit gate MIXED [verdict](https://github.com/APPARANYX/bound-by-glory/pull/868#issuecomment-7527390446); SC-001 8/79 (10.1%) vs 8/10 bar, Ivan merged deferring tuning to [issue #879](https://github.com/APPARANYX/bound-by-glory/issues/879). Leave unchecked until SC-001 is re-measured there
- [x] T013 [US2] [EV] Paired benchmark gate, flag off vs on, three maps; causal-inaction and probe pack read (SC-004, SC-005) Depends: T012; Status: Done — [#868](https://github.com/APPARANYX/bound-by-glory/pull/868) merged `23b1408b`; Kit gate MIXED [verdict](https://github.com/APPARANYX/bound-by-glory/pull/868#issuecomment-7527390446) (60/60 pairs per map, causal PASS, probe-pack read; SC-001 deferral tracked in T012/#879)
- [x] T030 [US2] [EV] Gate aimed, area and possessed fire on pose completion plus agility-scaled recovery. Exercise the timing, automatic rounds interrupted before launch, and `?postureFireSettle=0` (FR-023) Depends: T010; Status: Done — [#868](https://github.com/APPARANYX/bound-by-glory/pull/868) merged `23b1408b`; Kit gate MIXED [verdict](https://github.com/APPARANYX/bound-by-glory/pull/868#issuecomment-7527390446) (settle 0.362 s, zero discharges before deadline, burst rounds interrupted, flag-off control fires during pose)

## Phase 4: User Story 3 - Orders as directions (P2, slice S2)

**Goal**: an adopted order names an area; he moves toward it when able, cover to cover, and holds the best cover inside it.
**Rollback**: `?orderDirections=0`

**Design (Claude, 2026-12-10, folding in Ivan's 12-10 calls on #902):** an order is heard once (Command Reception adoption), then the man is autonomous about how he gets there and what he does on arrival, unless a newer order reaches him.

- Area radius = half the smallest gap between fireteam anchors in the squad's formation (15g `TEAM_OFFSETS`: wedge 3.5 m, line 3.0 m, column 3.0 m), so neighbouring teams' areas do not overlap. 16 adds it to the envelope `data.area`. Command Reception copies scalar data, so no new channel is needed.
- `follow-direction` (all classes, ranked above `take-cover`). Trigger: he holds his own cover, his adopted order's area does not contain that cover, and he is able (not pinned, reloading, clearing, throwing, reacting, or mid-bound). Runner: hop to the next cover toward the area through `take-cover`'s `findCover`, with the order point as `forward` and `notBehind`, and require progress of at least one cover spacing toward the point. With no such cover he releases his own cover, and the adopted order drives him straight (FR-008).
- Inside the area he holds his own cover even after the threat ages out, while the adopted envelope is the one he took cover under. A newer envelope (a new order) ends that hold (acceptance 3).
- Out of contact nothing changes: the adopted order already drives him, and his first cover in contact already biases toward it.
- A man who never hears the order is unchanged (Command Reception), so acceptance 2 already holds.

- [x] T014 [US3] [EV] Add `tools/ai-sim-harness/order-directions-check.js`: movement only after personal adoption and only when able; pinned then released starts without a new order; inside the area no shuffle to the exact slot; fails on S1 Depends: T010 Status: Done — failed on `e792916c` (`envelope names an area`; lab trace parks him in cover); passes on S2. Pin gate exercised through the same `ableToMove` gate with reloading (lab has no deterministic pin), [PR #907](https://github.com/APPARANYX/bound-by-glory/pull/907)
- [x] T015 [US3] Add the order area radius to 16 `publishPersonalMovement` envelope data (derived from formation spacing) Depends: T014; Status: Done — 15g `orderArea`, 16 `orderAreaData`, [PR #907](https://github.com/APPARANYX/bound-by-glory/pull/907)
- [x] T016 [US3] Add the `follow-direction` skill using `take-cover` with the order point as the forward goal Depends: T015; Status: Done — 13l `follow-direction`, engagement `followDirection`, [PR #907](https://github.com/APPARANYX/bound-by-glory/pull/907)
- [x] T017 [US3] [EV] Same-seed equivalence for `?orderDirections=0` against S1 Depends: T016; Status: Done — `?orderDirections=0` lab snapshot SHA-256 `79876a03…8160` equals `e792916c`, [PR #907](https://github.com/APPARANYX/bound-by-glory/pull/907)
- [ ] T018 [US3] [EV] Kit Skills Lab and playtest; paired benchmark gate, flag off vs on (SC-002, SC-004, SC-005) Depends: T017

## Phase 5: User Story 4 - The cut-off man (P3, slice S3)

**Goal**: retreat and regroup reach a man only by receipt, by seeing squadmates pull back, or by the "oh no, I'm alone" checklist; he falls back to the last safe rally point he knows.
**Rollback**: `?personalRetreat=0`

- [x] T019 [US4] [EV] Flip `tools/ai-sim-harness/retreat-reception-gap-check.js` to the contract and add cases: unreachable man keeps fighting; seen withdraw switches him after his reaction time; the checklist (no sight, none heard, unanswered callout) switches him with no fixed timer; heard retreat switches him at adoption (SC-003) Depends: T004 Status: Done — 29 tests in `retreat-reception-gap-check.js`; fails on main (no 18b, old GAP reads), [PR #916](https://github.com/APPARANYX/bound-by-glory/pull/916)
- [x] T020 [US4] Change the retreat/regroup readers in `movement-resolver.js`, `engagement.js` and `19b` to his adopted envelope or cut-off state Depends: T019 Status: Done — readers ask 18b `retreating`/`regrouping` (resolver choose/proposeCombat/signature, Engagement runDrill/withdraw, 19b engagementLive), [PR #916](https://github.com/APPARANYX/bound-by-glory/pull/916)
- [x] T021 [US4] Add Perception beliefs `squadmate-withdrawing` and `cut-off` in `squad-ai.js`, with the callout check through `09-tactical-callouts.js` Depends: T019 Status: Done, owner moved — the beliefs live in the new owner `battle/modules/18b-personal-retreat.js` (one record per man), not `squad-ai.js`; callout check via 09 `checkIn`/`answer`. Ivan Q3b: 'seen' stays here as an approved owner change, with sight checks at adoption, known-only-once-seen and expiry, [PR #916](https://github.com/APPARANYX/bound-by-glory/pull/916)
- [x] T022 [US4] Add the `fall-back` skill to the stamped `safePoint` (base if none) through 16's survival-fallback publication Depends: T020, T021 Status: Done, point-only for now — 13l `fall-back`, 16 `personalFallBack` survival publication, safe point stamped at each adoption. Ivan Q4b: FR-013 cover-to-cover split to a follow-up slice with #879, [PR #916](https://github.com/APPARANYX/bound-by-glory/pull/916)
- [x] T023 [US4] Remove the retreat and regroup entries from the chart's short-circuit list (FR-016) Depends: T022 Status: Done — `docs/architecture/soldier-actions.md` short-circuit list, [PR #916](https://github.com/APPARANYX/bound-by-glory/pull/916)
- [x] T024 [US4] [EV] Same-seed equivalence for `?personalRetreat=0` against `main` Depends: T022 Status: Done — off hashes equal main `9eba5a5` on seeds 23 and 57 (both retreat), [PR #916](https://github.com/APPARANYX/bound-by-glory/pull/916)
- [ ] T025 [US4] [EV] Kit Skills Lab and playtest; paired benchmark gate, flag off vs on (SC-003, SC-004, SC-005) Depends: T024

## Phase 6: Convergence

- [ ] T026 Run `speckit.converge` on `main` after each merged slice and reconcile task states
- [ ] T027 [EV] Run `python3 scripts/check_agent_docs.py` and record the final evidence for every FR

## Dependencies

- T001 before everything; S0 (T003-T008) before S1 and S3; S1 before S2; S3 can run beside S1 and S2 once S0 merges.
- Each story's regression task comes before its implementation; Kit and benchmark evidence come after the exact head exists.
