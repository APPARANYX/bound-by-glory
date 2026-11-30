# Feature Specification: The General sends squads into buildings

**Feature Branch**: `claude/project-thread-9savpi`

**Created**: 2026-11-30

**Status**: Deferred until Phase E is done (Ivan 2026-11-30). Not authorized for implementation.

**Input**: User description: "Building clearance should be on by default if working correctly." (Ivan, 2026-11-30). After Kit's #842 gate he chose: close #842, make the General actually send squads into buildings, and switch clearance on together with it.

**Authorization**: this spec asks for the owner's go-ahead before implementation (path A, constitution IX).

## Current state (verified 2026-11-30 on `main` `96f90b0`)

| Item | State |
| --- | --- |
| Building-clearance chain (15n, entry, survey, doorway watch, handback) | Works under the controller since #840: Kit's staged drill passes 7/7 on both arms ([gate](https://github.com/APPARANYX/bound-by-glory/pull/840#issuecomment-7273984123)). Opt-in through ten `?localX=1` flags. |
| Natural battles | **0 structure episodes** in 30 probe battles over three gates (`cf696f6b`, `11b4214`, #842 `d6c4d62`). The chain starts only on a route leg whose point lies inside exactly one building footprint (`structureInterface`, 15n). No producer makes such a leg: `commander-routes.js` gives each role fixed waypoints toward the town centre; mission routes follow roads and front lines. |
| Buildings on objectives | Measured 2026-11-30 from `scenario-generator.js` v20 over seeds `815-accept-20261110-0001..0040` with `?strategicInterception=0` (the benchmark maps): 39 of 182 objectives (21%) have a building centre inside their radius, 64 (35%) a footprint reaching into it; 23 of 40 battles have at least one such objective. On the 5 km strategic map the generator keeps every building outside `objective radius + half-diagonal + 6 m` (lines 380, 579), so none qualifies there. |
| Defenders | Already occupy building stations through hardpoints (`20-building-hardpoints.js`); not part of this feature. |
| #842 (chain on by default) | Closed. Turning on `localPlan`/`localTasks` also switched on the Squad Leader's situational arbitration for every squad and cut recon orders 40-45% on both defend maps ([gate](https://github.com/APPARANYX/bound-by-glory/pull/842#issuecomment-7288203008)). |

## User Scenarios & Testing *(mandatory)*

### User Story 1 - An attacking squad clears the building at its objective (Priority: P1)

When the General sends a squad to capture an objective that has a building on it, the squad's route passes through that building: it crosses the doorway, surveys the ground floor, posts a doorway watch, then goes on to hold the objective. In a real battle, the player sees squads take the houses on an objective instead of standing in the street beside them.

**Why this priority**: it is the whole point. Without a building leg in a real route the clearance chain never runs.

**Independent Test**: offline, a capture brief for an objective with a building inside its radius carries one building leg before the objective point; one without a building carries none. In natural battles (Kit), structure episodes are above 0, and each one ends in a handback or a stall-budget timeout.

**Acceptance Scenarios**:

1. **Given** a capture or assault brief for an objective with a building whose footprint reaches into the objective radius and that has a door Navigation can reach, **When** the General issues the brief, **Then** the route gets exactly one leg at an interior point of that building, before the objective point.
2. **Given** that leg, **When** the squad reaches it, **Then** the existing chain runs (entry, survey, watch) and the march goes on only after its handback or the stall-replan budget, exactly as in the staged drill.
3. **Given** a brief for an objective with no such building, or a defend, screen, reserve or intercept brief, **When** issued, **Then** the route is unchanged.

### User Story 2 - Only the building chain comes on, nothing else (Priority: P1)

Switching clearance on must not switch on the Squad Leader's situational arbitration (approach, regroup, recon, support, maneuver, protect) for every squad, which is what broke recon in #842.

**Why this priority**: the #842 failure. Clearance must be separable from the rest of the local plan.

**Independent Test**: with the feature on, `localPlan.on` arbitration choices are not made for squads that are not on a building leg; paired benchmark recon orders, contacts and reports are not significantly lower than with the feature off.

**Acceptance Scenarios**:

1. **Given** the feature on and a squad not on a building leg, **When** the Squad Leader updates, **Then** no local-plan arbitration choice is made for it (same decisions as main).
2. **Given** the feature on, **When** the paired benchmark runs, **Then** recon counters move by less than the significance line on every map.

### User Story 3 - A building leg never strands a squad (Priority: P2)

A building leg is a detour. If entry is refused, the house is occupied by the enemy, or the squad is in contact, the squad must not stall in front of the door.

**Independent Test**: offline, a refused or blocked entry ends at the stall-replan budget with `entryTimedOut` and the march goes on (existing behavior); a building with a fresh reported threat inside is not chosen.

**Acceptance Scenarios**:

1. **Given** a building with a reported enemy inside (urban operating picture), **When** the brief is issued, **Then** that building is not chosen (the squad assaults the objective as today).
2. **Given** a building leg whose entry is never accepted, **When** the stall-replan budget passes, **Then** the march leaves the leg and says so (`entryTimedOut`), as #840 already guarantees.

### Edge Cases

- Two buildings inside the radius: the one nearest the objective point; ties by building id (deterministic, no RNG draw).
- Several squads with the same objective: each gets the same building only if the General's own brief already sends them to the same point; no new allocation logic between squads.
- The leg point must be inside the footprint and reachable from a door portal; if not, no leg.
- A brief re-issued with the same key keeps the same route (no re-planning churn).
- The 5 km strategic map never has a building on an objective (generator exclusion, measured 0 of 180); routes there are unchanged.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The Macro mission route owner MUST add at most one building leg to a capture or assault brief when, and only when, a building with a reachable door has its footprint reaching into the objective radius, choosing deterministically.
- **FR-002**: The building leg point MUST be an interior point that `structureInterface` accepts (inside exactly one footprint) and that Navigation can reach through a door portal.
- **FR-003**: A building with a reported threat inside (urban operating picture, own reports only) MUST NOT be chosen. No enemy truth is read.
- **FR-004**: The building-clearance links of the local plan (structures, entry and gate, survey, watch, contact resume, continuity, structure orders) MUST be able to run without the situational arbitration and without `localTasks` choices for squads not on a building leg.
- **FR-005**: The feature MUST ship behind one off flag that restores today's routes and opt-in chain; legacy play (`?tacticalController=legacy`) MUST stay equal to `main`.
- **FR-006**: No new timer, movement writer or order path: the leg is part of the brief's route, executed by the existing march provider, chain and route-transition lease.
- **FR-007**: Diagnostics MUST show, per brief, whether a building leg was added and why not (no building, threat reported, unreachable, intent excluded).

### Key Entities

- **Building leg**: one extra waypoint in a brief's route, inside a building footprint on the objective; owned by the Macro brief, read by the march provider and the chain.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In Kit's 10-battle natural probe, S1 structure episodes are above 0, with at least one handback where men moved and arrived.
- **SC-002**: No squad is stationary for 60 s or more on a building leg; every structure episode ends in a handback or a reported timeout.
- **SC-003**: Paired benchmark (feature on vs off): 0 writer conflicts, no new real broken behavior, recon counters not significantly lower.
- **SC-004**: `?tacticalController=legacy` fingerprints byte-identical to `main`.

## Acceptance Evidence *(mandatory, this repository)*

- **Regression**: offline checks for FR-001 to FR-004 that fail on `main` (brief with and without a building leg; threat-reported building skipped; chain runs without arbitration).
- **Deterministic equivalence**: legacy fingerprints (SC-004); the off flag restores `main` routes.
- **Physical validation**: Kit's building drill on both arms plus the natural 10-battle probe on the exact head.
- **Paired benchmark**: three-part gate, 60 seeds per map, feature on vs off; wall recorded, not gated.
- **Rollback**: one off flag (name set in the plan).

## Assumptions

- [NEEDS CLARIFICATION: which squads take the building leg? Recommended: only squads with a capture or assault brief for that objective. Alternative: also flank and support roles on their approach legs, which needs buildings near those waypoints too.]
- [NEEDS CLARIFICATION: should a building leg require that the objective is not yet held by own troops? Recommended: yes, no clearance of a house inside an objective we already own.]
- Defenders keep using hardpoints; defending squads get no building legs.
- On the classic town map a qualifying building exists in about 23 of 40 battles (measured above), enough for SC-001. The rule uses "footprint reaches into the objective radius", not a new distance constant.
