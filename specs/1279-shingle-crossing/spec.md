# The Shingle • Keep the company alive

**Feature Branch**: `work/braid-shingle-crossing`
**Created**: 2026-12-28
**Status**: Active

## User Scenarios & Testing

### User Story 1 - Land with support (Priority: P1)

**Requirements**: FR-001, FR-002
**Owner (layer and capability)**: Micro vehicle simulation owns all vehicle poses. Defold owns wreck art.
**Independent Test**: On the 60710 opening, count eight active vehicles and three old wrecks. Observe smoke and no new explosion or loss credit at deployment.

### User Story 2 - Open the crossing (Priority: P1)

**Requirements**: FR-003, FR-004
**Owner (layer and capability)**: Campaign engineers own the marked obstacle. Vehicle movement consumes the crossing state.
**Independent Test**: Check both pickups. Interrupt a job, open the four lanes out of order and verify only the assigned pair moves each time. Secure the trenches and pillboxes after all four lanes are open.

### User Story 3 - Bring them home (Priority: P1)

**Requirements**: FR-005, FR-006
**Owner (layer and capability)**: Campaign world owns the result. The field menu displays its numbers.
**Independent Test**: Compare 25 living with 24, including wounded survivors, before and after the old four-minute limit.

### Edge cases

Losing the minimum on the victory tick takes precedence. A force with nobody able to play cannot complete the mission. Replaying restores the entire roster and obstruction.

## Requirements

- **FR-001** Start four pairs of US light tanks on the beach, distinct from passengers.
- **FR-002** Add three smoking wrecks using existing artwork, with no initial casualty event.
- **FR-003** Collect two mission satchels at Tools and two at Stores. Each pickup supplies its two nearest numbered dragon’s teeth lanes. Each uses the existing engineer interaction.
- **FR-004** Prevent early vehicle passage even through alternate gaps. Each completion independently releases one pair. Only infantry can open a lane. Existing support against emplacements becomes available at the shingle.
- **FR-005** In the playable mission, hold Tools, Stores and Shingle together and secure all four trench and pillbox sectors after opening the lanes with over half the original infantry alive. End on loss of the minimum. No time limit.
- **FR-006** Show the requirement and survivor count in orders, play and results. Keep other missions, planning game and Quick Play unchanged.

## Success Criteria

- **SC-001** Eight active and three wrecked vehicles appear on a fresh start and replay.
- **SC-002** Zero premature crossings. All four pairs move through their own openings. Active defenders occupying fortifications prevent completion.
- **SC-003** No timeout at 240 seconds. A win is possible with 25 living, impossible with 24.

## Acceptance Evidence

Run deterministic campaign regressions and a rollback control. Kit owns browser verification of deployment, movement, smoke, HUD, restart and frame pacing. No shared AI tuning or general benchmark claims.

## Assumptions

The [battalion account](https://www.dday-overlord.com/en/battle-of-normandy/after-action-reports/29th-infantry/121st-engineer-combat-bn) estimated half the initial force as casualties. Using half as the survival benchmark is a game rule. The count excludes vehicles and includes wounded living soldiers.
