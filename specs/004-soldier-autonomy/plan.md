# Implementation Plan: Soldier autonomy (skills by class, own cover, orders as directions, the cut-off man)

**Branch**: `claude/project-thread-6r40l5` (spec); each slice gets its own branch and PR | **Date**: 2026-12-07 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/004-soldier-autonomy/spec.md` (clarified 2026-12-07)

## Summary

Give each soldier a declared list of self-started skills by class, executed inside Engagement's existing per-soldier tick, and ship the first three: take cover in contact, move toward an adopted order area when able, fall back when cut off. A controller task always outranks a soldier skill. Retreat and regroup stop reaching men on the squad's decision tick: a man switches on his own receipt, on seeing a squadmate pull back, or on an "oh no, I'm alone" cue checklist. Every slice ships behind its own off flag. No new movement writer, timer or squad/soldier field outside the declared owners.

## Technical Context

**Language/Version**: browser JavaScript (ES5-style IIFE modules under `battle/`), Node 22 for the offline harness

**Primary Dependencies**: existing owners only: Engagement (`engagement.js`), cover owner (`modules/19-engagement-cover-positions.js`), soldier policy (`modules/13k-tactical-soldier-policy.js`), capability contract (`tactical-capability-contract.js`), Command Reception (`modules/18-command-reception.js`), Perception and beliefs (`squad-ai.js`), callouts (`modules/09-tactical-callouts.js`), Movement Resolver (`movement-resolver.js`), Squad Leader (`modules/16-squad-plan-stability.js`, `15h`, `15k` `safePoint`)

**Storage**: N/A

**Testing**: `tools/ai-sim-harness/*-check.js` (offline, CI's Sim regressions); Muse/Kit Skills Lab and agent-bridge playtests; the GitHub standard paired benchmark

**Target Platform**: the battle page (desktop primary, phone secondary)

**Project Type**: simulation game (single repository)

**Performance Goals**: neutral or explained against current `main` (speed recorded, not blocking; constitution VII)

**Constraints**: deterministic (no combat-RNG draw to choose a skill), no omniscience (only his own beliefs and received orders), one owner per capability, wire map only shrinks

**Scale/Scope**: about 100 soldiers per battle, 0.15 s soldier tick

## Constitution Check

| Principle | How this plan meets it |
| --- | --- |
| I Evidence | Every slice has an offline check that fails on old code, CI on its head, Kit physical validation and the paired gate before "ready". |
| II Equivalence | Each off flag gives a same-seed battle identical to `main` (checked per slice). The manifest slice (S0) is behavior-neutral and proven by same-seed equivalence. |
| III One owner | Skill selection and execution: Engagement. Cover slots: module 19. Destination: Movement Resolver. Receipt: Command Reception. New beliefs (seen withdraw, cut off): the personal retreat owner `modules/18b-personal-retreat.js` (Ivan, #916 Q3b). Squad state: Squad Leader (unchanged; only its readers change). |
| IV Knowledge | Triggers read his own beliefs, his adopted orders and his own condition; the cut-off checklist uses his sight, his `heard` beliefs and a real callout. |
| V Physical validation | Kit runs Skills Lab plus the #858 agent-bridge playtest per slice on its exact head. |
| VI Benchmarks | Standard paired benchmark, flag off vs on on the same head, three maps; causal-inaction and probe pack read. |
| VII Performance | Cover search reuses the cover owner's cache and its search cadence; isolation checks run only when he is able to look around. Wall time recorded per gate. |
| VIII Coordination | One branch and PR per slice; handoff to Kit with SHA, flags, seeds and acceptance. |
| IX Authorization | Spec needs Ivan's go before S0; each slice merges on his word naming the PR. Off flags: `?soldierSkills=0` (S0 manifest dispatch), `?soldierCover=0`, `?orderDirections=0`, `?personalRetreat=0`. |
| X Traceability | FR-001 to FR-021 map to tasks in `tasks.md`; each story has an `[EV]` task. |

Gate: passes. No principle needs an exception.

## Design

### Soldier skill manifest (US1, FR-017 to FR-021)

- New module `battle/modules/13l-soldier-skills.js` exposes `BattleSoldierSkills`: a frozen list of skill descriptors `{ id, classes, rank, flag, trigger(facts), request }` and `select(s, battle, facts)`. Classes are today's roles (`sergeant`, `gunner`, `scout`, `rifleman`) from `SquadAI.COMPOSITION`.
- `trigger` is pure (detached facts only, like 13k). `request` names an existing owner action; Engagement executes it. The capability contract declares the skill ids beside `SOLDIER_DECISIONS` and validates `select`'s answer.
- Rank (highest first): player, received retreat or regroup, stress reaction, controller task that moves him (`bound`, `grenade`, `pinned`, station), **soldier skill**, controller task that holds him (`fire`, `watch`, `suppress`, `prepare`, `march`). A soldier skill may run under a holding task: he takes cover, then keeps doing the task's drill from there.
- Entry point: `controllerCombatTick` (Engagement) asks `BattleSoldierSkills.select` before running a non-moving drill; a man with no controller task asks it too (today he does nothing).
- S0 lists today's self-started behaviors (module 44 urgent cover, return fire under HOLD, pin, stress reactions) as descriptors that call the existing code unchanged, and moves the scattered role checks that gate them into the descriptors. Behavior-neutral.

### Take cover (US2, FR-001 to FR-005)

- Skill `take-cover` (all classes; the gunner prefers cover with a field of fire). Trigger: personal contact (his own seen threat or incoming fire), not in usable cover, no moving task. Request: `findCover` with the existing `cover.score` / `cover.take` slots, direction bias toward his adopted order point (`forward` term already in `cover.score`), the existing evade rule when suppressed.
- Execution reuses module 44's urgent-cover path without its urgency: reserve the slot, Engagement `bound`, resolver `cover-bound` (60), arrival within 0.45 m, then `engage` from cover. Search cadence is the cover owner's existing `coverSearch` agility stat.
- Posture and discharge (FR-023, owner authorized with S1): Engagement owns readiness. It uses the shared pose durations and the existing agility settle scale for 0.25–0.50 s of aim recovery. SquadAI applies the same deadline to each trigger path. Native projectile flight discards queued burst rounds interrupted before launch. The independently reversible flag is `?postureFireSettle=0`.

### Orders as directions (US3, FR-006 to FR-009)

- The Squad Leader's personal movement publication (16 `publishPersonalMovement`) adds an area radius to the envelope's `data` (derived from formation spacing). Command Reception copies scalar `data` already; no new channel.
- Skill `follow-direction` (all classes). Trigger: an adopted order whose area does not contain him, and he is able (not pinned, reloading, clearing, throwing, mid-bound, reacting). Request: `take-cover` with the order point as the forward goal, or a straight `formation` move when no cover lies toward it. Inside the area: hold the best cover there instead of the exact slot.

### Cut-off man (US4, FR-010 to FR-016)

- Readers change: the resolver's retreat/regroup branch, Engagement `runDrill` and 19b `engagementLive` read the man's adopted retreat/regroup envelope (or his `cut-off` state) instead of `sq.state` / `sq.commandPhase` under `?personalRetreat`.
- The personal retreat owner (18b, not Perception; #916 Q3b) keeps two belief kinds: `squadmate-withdrawing` (seen, through his view cone and line of sight; adoption pays Command Reception's visual channel timing) and `cut-off` (the checklist). The checklist runs only when he is able to look around: (a) no squadmate in sight, (b) no `heard` squadmate belief (voice, callout, friendly fire) since his last check, (c) a `calloutAnswer` callout he sends gets no reply (the callout owner's real miss model under noise). Each cue pays his recognition and processing time.
- Skill `fall-back` (all classes). Trigger: `cut-off` or `squadmate-withdrawing`, with no received retreat. Request: movement to the last `safePoint` he knew (point-only in S3; cover to cover follows with #879, #916 Q4b) (stamped on him when he adopts any order), else base, through the existing survival-fallback publication in 16 (`survivalFallback`).
- `retreat-reception-gap-check.js` flips to assert the contract.

## Slices (one PR each, in order)

The single-soldier range is a tooling PR before S1. Extend the existing Skills Lab with a scenario preset, one actor per side via native spawn, a nearby physical wall and an open control, and a fixed-step observation timeline. A paused seed reset recreates both actors and the evidence starts fresh. The mode is opt-in via `labMode=soldier`; the squad lab is the fallback. The lab can record the S0 baseline while S1 is pending. S2 and S3 add their respective drills when their behavior lands.

| Slice | Content | Flag | Depends |
| --- | --- | --- | --- |
| S0 | Manifest module, contract entries, existing self-started behaviors as descriptors, chart and map check cover it | `?soldierSkills=0` | spec approved |
| S1 | `take-cover` skill | `?soldierCover=0` | S0 |
| S2 | Order area plus `follow-direction` skill | `?orderDirections=0` | S1 |
| S3 | Personal retreat readers, seen-withdraw and cut-off beliefs, `fall-back` skill | `?personalRetreat=0` | S0 (independent of S1, S2) |

## Project Structure

### Documentation (this feature)

```text
specs/004-soldier-autonomy/
├── spec.md
├── plan.md          # this file
├── research.md      # decisions and alternatives
├── tasks.md
└── checklists/requirements.md
```

### Source Code (repository root)

```text
battle/
├── engagement.js                         # skill dispatch in the soldier tick; retreat readers (S3)
├── movement-resolver.js                  # retreat/regroup readers (S3)
├── tactical-capability-contract.js       # skill ids beside SOLDIER_DECISIONS
├── modules/18b-personal-retreat.js       # personal retreat beliefs: squadmate-withdrawing, cut-off (S3, #916 Q3b)
└── modules/
    ├── 13l-soldier-skills.js             # NEW: the manifest (S0)
    ├── 13k-tactical-soldier-policy.js    # pure choices reused by skills
    ├── 19-engagement-cover-positions.js  # findCover reused
    ├── 19b-engagement-fire-stance.js     # engagementLive reader (S3)
    ├── 09-tactical-callouts.js           # callout used by the checklist (S3)
    ├── 16-squad-plan-stability.js        # order area in publication (S2); survival fallback reused (S3)
    └── 44-combat-urgency.js              # urgent cover listed as a skill (S0)
tools/ai-sim-harness/
├── soldier-skills-manifest-check.js      # S0
├── soldier-take-cover-check.js           # S1
├── order-directions-check.js             # S2
└── retreat-reception-gap-check.js        # flipped in S3
docs/architecture/soldier-actions.md      # updated per slice
```

**Structure Decision**: extend the existing modules; one new module (13l) holds the manifest because no current owner holds per-class skill lists.

## Complexity Tracking

No constitution violations to justify. The one new module is a declaration list read by Engagement; it writes nothing itself.
