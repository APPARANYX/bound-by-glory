# P Layer — Playing a role in the squad

**Feature Branch**: `work/p-layer-player-command`

**Created**: 2026-12-29

**Status**: Draft

**Input**: Ivan wants the player to receive an assignment when playing a squad member and give orders when leading the squad. This is a proposal for later development. Implementation needs separate approval.

## User Scenarios & Testing

### User Story 1 - Know what my squad is doing (Priority: P1)

As a squad member joining a battle in progress, I can distinguish the squad's objective from my own job. For example, the squad has been assigned C and I am still waiting for a personal destination.

**Requirements**: FR-001, FR-002

**Owner (layer and capability)**: Macro owns the squad objective. Meso owns personal assignments. Defold presents only information delivered to the current role.

**Independent Test**: Join a squad before and after its first order arrives, then switch squads.

**Acceptance Scenarios**: Before delivery I see “Awaiting orders”. After delivery I see the current squad and objective. Changing squads removes the old order even if my new squad has none.

### User Story 2 - Find my place and acknowledge (Priority: P2)

As a member, I can find the meeting point without opening a menu or giving up control.

**Requirements**: FR-003, FR-004

**Owner (layer and capability)**: Defold owns guidance and player input. Meso owns assignment status.

**Independent Test**: Receive a destination, acknowledge twice, walk away and receive a replacement.

**Acceptance Scenarios**: Only one acknowledgement is recorded. Acknowledging does not count as arrival. I can ignore the marker, choose my path and hide guidance. The replacement removes the earlier marker and acknowledgement.

### User Story 3 - Give an order as leader (Priority: P3)

As the current leader, I still receive HQ's objective. I can choose how my own squad pursues it.

**Requirements**: FR-005, FR-006

**Owner (layer and capability)**: Meso owns the single active squad intent. Defold owns command selection and confirmation.

**Independent Test**: Open the command menu as a leader, preview a destination, cancel, reopen and confirm. Repeat as a member.

**Acceptance Scenarios**: Cancellation changes nothing. Confirmation gives the leader feedback and preserves the higher objective. A member or former leader cannot issue a command, including from an already open menu.

### User Story 4 - See my squad respond (Priority: P4)

As leader, I can tell whether my squad received an order, is acting on it, or cannot reach the requested location.

**Requirements**: FR-007, FR-008

**Owner (layer and capability)**: Meso translates orders into individual assignments. Micro owns each AI member's actions and movement. Human players retain their own controls.

**Independent Test**: Order a regroup, interrupt one member's journey, then supersede the order. Repeat with an unreachable destination.

**Acceptance Scenarios**: Available members respond. An interrupted member resumes only the current assignment. A blocked destination produces feedback without false completion. Returning to autonomous leadership restores ordinary squad decisions.

### User Story 5 - Participate in a scripted mission (Priority: P5)

A mission designer can assign a squad to an area using the same player roles. Mission progress remains meaningful when a person joins, leaves or changes roles.

**Requirements**: FR-009, FR-010

**Owner (layer and capability)**: Scenario authoring owns mission conditions. Macro assigns intent. The mission evaluator alone awards progress.

**Independent Test**: Play the same authored scenario as a member and as leader, then disable player guidance and repeat.

**Acceptance Scenarios**: Before the trigger neither player gets the assignment. After the trigger each sees the instruction appropriate to their role. Giving or acknowledging an order alone never changes the score.

### User Story 6 - Transfer command cleanly (Priority: P6)

As a player switching roles or losing my leader, I know who is in charge and which order remains active.

**Requirements**: FR-011, FR-012

**Owner (layer and capability)**: The existing squad roster owns succession. Meso owns accepted orders. Defold clears stale selections.

**Independent Test**: Change the acting leader while a command is pending, then rejoin as an ordinary member and restart the mission.

**Acceptance Scenarios**: The old leader loses command immediately. The successor sees the latest accepted order, never the unconfirmed draft. AI leadership covers a vacant role. Restart removes all prior authority and assignments.

### User Story 7 - Share a squad online (Priority: P7)

Two people in one squad see consistent orders while retaining independent control. This stage depends on the multiplayer authority model and can be deferred independently.

**Requirements**: FR-013, FR-014

**Owner (layer and capability)**: The authoritative multiplayer session owns membership and delivery. Squad intent remains with Meso.

**Independent Test**: Disconnect the leader, transfer leadership, reconnect and deliver an earlier command twice.

**Acceptance Scenarios**: Both players converge on the latest valid assignment. Duplicates and stale commands have no effect. Opponents receive no private order details.

### Edge Cases

- A playable sergeant and the current leader may differ. Authority follows the current appointment, including after reassignment.
- A player without a squad gets no squad controls. A player whose role changes mid-selection must select again.
- Separate a delayed report, an unreachable point, a cancelled order and an assignment already fulfilled. An absent report cannot confirm success.
- If the squad objective changes while a player order is active, show the new objective. An invalidated order expires with a reason. A compatible one remains until replaced or completed.

## Requirements

### Functional Requirements

- **FR-001** Show squad identity, current role, last delivered squad objective and personal assignment separately. Label missing information explicitly.
- **FR-002** Restrict all views and markers to the current recipient's knowledge. Never expose hidden occupants or the mission evaluator's private state.
- **FR-003** Offer an optional direction, distance and map marker for the current destination. Honor interface scaling, use text as well as color and keep the action view usable.
- **FR-004** Allow acknowledgement once per assignment. Ignoring an assignment creates no automatic movement, forced camera change or automatic penalty.
- **FR-005** Validate leadership and membership when accepting a command. Restrict authority to the current squad.
- **FR-006** Let the leader preview, confirm or cancel Move, Hold, Follow, Regroup, Search Area, Interact with Objective and Resume Autonomous Orders using supported input devices. Disable unsupported choices with a reason.
- **FR-007** Preserve one active squad intent. Each AI member chooses how to carry out their assignment. Human squadmates receive guidance only.
- **FR-008** Distinguish pending, received, active, interrupted, blocked, complete and superseded orders. Resume only valid work. Report only known progress to the leader.
- **FR-009** Route campaign and editor assignments through the ordinary command hierarchy. Keep mission objectives distinct from personal destinations.
- **FR-010** Evaluate completion from the mission's existing physical conditions regardless of who leads. Keep previously saved scenarios playable.
- **FR-011** On loss, transfer or role switch, remove former authority and pending inputs before accepting another command. Preserve valid accepted orders during handover.
- **FR-012** Restore autonomous leadership when no human leader is active. Reset pending commands, markers and acknowledgements on restart.
- **FR-013** Accept each authorized online command once and reject outdated or unauthorized commands. Restore the current assignment on reconnect.
- **FR-014** Deliver only role-appropriate orders and reports to each participant. Joining a session must not disclose another team's private state.

### Key Entities

A **squad objective** is the purpose given by HQ or the mission. A **squad order** records the authorized leader's decision and its current status. A **personal assignment** belongs to one member and may include a destination. A **leadership appointment** determines who can issue orders. A **report** records what someone learned and when it reached its recipient.

## Success Criteria

### Measurable Outcomes

- **SC-001** In every scripted role change, the next displayed view contains zero previous-squad markers or commands.
- **SC-002** Acknowledging, ignoring or hiding an order changes no human movement input and awards no mission progress in all test cases.
- **SC-003** Every accepted order has one current issuer. All unauthorized, duplicate and stale submissions are rejected or ignored in the handover and reconnect tests.
- **SC-004** In an unobstructed regroup test, every available AI member receives a task and reaches the assigned area. Blocked and interrupted cases record the correct outcome without false arrivals.
- **SC-005** Replaying identical physical mission events as leader, member and observer yields identical objective credit. Changing only hidden enemy state produces no change to delivered guidance before observation.
- **SC-006** Players can read, acknowledge and replace an order with each supported input method without losing movement control. All online recipients agree on the latest valid assignment after delivery resumes.

## Acceptance Evidence

For this draft, validate the requirement references and checklist offline. No runtime approval is implied. Future implementation must supply the following evidence.

- **Regression** — Record each story's starting role, delivered orders, actions, expected result and observed result. Cover the negative examples alongside the successful cases.
- **Deterministic equivalence** — Compare identical inputs and seeds with guidance hidden, visible and disabled. AI-only sessions must remain unchanged.
- **Physical validation** — Kit verifies actual movement, interruptions, player controls and handovers on each relevant build. Inspect visible guidance separately from simulation traces.
- **Paired benchmark** — Apply the repository's behavior and performance gates to decision changes. Presentation-only changes require frame and input checks. This document runs no simulation.
- **Rollback** — Require independent opt-out for each behavior change, plus a way to restore existing possession and AI command for the whole session. Test old scenarios with all additions off.

## Assumptions

The first release is single-player Defold. Existing squad and mission rules remain authoritative. New voice acting, a new general, direct control of other humans, changes to Mission 1 terrain and multiplayer hosting are outside this proposal. P1 through P7 describe future increments. Scope, bindings and release order remain subject to review.
