# Feature Specification: Soldier Skill Tuning Lab

**Feature Branch**: `work/spec-006-skill-tuning-lab`

**Created**: 2026-12-08

**Status**: Draft

**Input**: User description: "The cover drills work in the lab but not in real combat, likely because the nearest cover is too far away. Flesh out the single-man lab with tunable settings for each skill so we can tune realistic expectations, for example go to cover when the nearest cover is 100 m away and currently refused. Let us tune the skills until they do what we want. Make all soldier skills available and make the lab agent-accessible and tunable. Prefer a fast reset over a complete page reload so we can tune, retry with the same settings, test, tune, and restart quickly." (Ivan, 2026-12-08)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Tune a skill and retry without reloading (Priority: P1)

A range operator selects one soldier class and a drill, changes a declared skill parameter such as the take-cover search range, and applies the change. The lab resets the same seed in place, preserves the tuned values and drill configuration, and shows the resulting native behavior. Repeating the cycle does not navigate or recreate the page.

**Why this priority**: This is the core tuning loop. Without it, every experiment is slow and the result cannot be tied reliably to the settings that produced it.

**Requirements**: FR-001, FR-002, FR-003, FR-004, FR-011, FR-012

**Owner (layer and capability)**: Skills Lab owns drill configuration, reset orchestration, display and export. Each tuned value remains owned by its existing gameplay owner (Engagement/cover, urgency, fire stance, mind/stress, ammunition, posture); no tuning registry writes soldier, squad, order, destination or perception state.

**Independent Test**: Start the single-soldier lab, set the take-cover range from its 26 m default to 120 m, apply and reset twice, and verify that the same seed and effective settings reproduce the same timeline. With the default 26 m, a 100 m cover is refused; with 120 m, it becomes a candidate and the soldier can take it if the other native gates permit.

**Acceptance Scenarios**:

1. **Given** the single-soldier lab is open, **When** the operator changes a declared tunable and activates Apply and Reset, **Then** the page does not navigate, the tunables remain visible, and the same seed restarts.
2. **Given** a 100 m cover and default production values, **When** the drill runs, **Then** no cover candidate is found within the current 26 m range.
3. **Given** the same fixture with take-cover range set to 120 m, **When** the drill resets and runs, **Then** the cover is considered and the timeline records any remaining native refusal reason rather than silently ignoring it.
4. **Given** identical seed, drill configuration and tunables, **When** reset and replay run repeatedly, **Then** the native observations and exported effective settings are identical.

---

### User Story 2 - Exercise and tune every soldier skill (Priority: P1)

The operator can choose any of the seven declared soldier skills and run a drill that produces its real trigger through native owners. Each skill exposes only its declared, owner-backed tunables and shows why it did or did not fire. Class restrictions remain visible and honest.

**Why this priority**: A tuning lab that only covers `take-cover` cannot explain the rest of soldier behavior, and several current drills cannot produce the stimuli their skills need.

**Requirements**: FR-005, FR-006, FR-007, FR-011, FR-012

**Owner (layer and capability)**: Skills Lab owns drill premises and observation. Native owners retain all effects: Engagement/cover for take-cover and posture, urgency for urgent-cover, fire stance for return-fire, SquadAI/Engagement for pin, mind/stress for stress reactions, ammunition for reload, and posture/Engagement for go-prone. Stimuli must enter through those owners rather than writing soldier state.

**Independent Test**: For each of `take-cover`, `urgent-cover`, `return-fire`, `pinned`, `stress-reaction`, `reload`, and `go-prone`, select a drill, run it, and verify that the timeline records the native trigger or a specific native refusal. Verify that `go-prone` is available only to rifleman and gunner.

**Acceptance Scenarios**:

1. **Given** a selected skill, **When** its drill runs, **Then** the lab reports the effective tunables, trigger facts, selected action, and owner/effect or a named refusal.
2. **Given** the incoming-fire drill, **When** native rounds or near misses occur, **Then** urgent cover, return fire and pin respond through their normal owners without direct fixture writes to suppression, stress or ammunition.
3. **Given** the stress drill, **When** native events produce the chosen stress band, **Then** the selected reaction is observed through the normal mind/stress path.
4. **Given** the reload drill, **When** the magazine empties through real firing, **Then** reload or stoppage behavior and its deadlines are observed through the ammunition owner.
5. **Given** a class without a skill, **When** the drill is selected, **Then** the lab shows the class restriction instead of forcing the behavior.

---

### User Story 3 - Drive the same tuning loop as an agent (Priority: P2)

An authorized local agent can read the effective lab configuration, apply a validated patch, reset with the same settings, advance the fixed clock, and read the resulting native snapshot without a page reload. The controls are available only in the isolated Skills Lab and reject unknown or unsafe values.

**Why this priority**: Manual tuning does not scale to the full skill matrix; agents need the same deterministic loop without a raw restart or arbitrary state access.

**Requirements**: FR-008, FR-009, FR-010, FR-012

**Owner (layer and capability)**: Agent bridge owns transport and validation; Skills Lab owns lab-scoped configuration and reset; MCP owns tool schemas. No eval, generic object-path setter or direct combat-state writer is exposed.

**Independent Test**: Through the agent bridge, configure a 100 m cover drill, set take-cover range to 120 m, reset, advance 10 simulated seconds, and read a snapshot whose effective configuration matches the requested patch. Attempt an unknown key and an out-of-range value and verify both are rejected without changing the lab.

**Acceptance Scenarios**:

1. **Given** `?agentBridge=1` and an isolated Skills Lab, **When** the agent requests snapshot/configure/tune/reset, **Then** the methods operate on Skills Lab state and return the effective configuration.
2. **Given** an unknown tunable, wrong type or out-of-range value, **When** the agent submits it, **Then** the whole patch is rejected and the prior configuration remains intact.
3. **Given** a raw `battle_restart`, **When** an agent needs a fresh drill, **Then** the documented path is the Skills Lab reset, not the raw restart.
4. **Given** a non-lab or production page, **When** the agent requests tuning controls, **Then** they are unavailable.

---

### User Story 4 - Place the soldier and author cover geometry (Priority: P1)

Before starting a drill, the operator can drag the soldier's start marker to a new position and add, remove or clear physical cover features on the range. The drill resets in place with the new layout, uses the same native spawn, collision, LOS and cover owners as before, and replays identically for the same seed and layout.

**Why this priority**: Cover behavior depends on distance and geometry. Tuning only numeric ranges against one fixed wall cannot answer whether a soldier will use a hedge at 40 m, approach from an exposed flank, or refuse cover that is physically unreachable.

**Requirements**: FR-003, FR-012, FR-013, FR-015, FR-016, FR-017, FR-018

**Owner (layer and capability)**: Skills Lab owns the editable drill layout, marker interaction and cover-feature list. The scenario generator/spawn owner places the soldier, TerrainFeatures/shared geometry owns the physical cover, and Engagement/cover, navigation and LOS consume that same geometry. Layout editing MUST NOT write soldier position, cover slots, destinations or combat state directly.

**Independent Test**: Drag the soldier to a new start, add a wall and a hedge, remove one feature, and verify that the soldier spawns at the dropped point, the surviving features are physical obstacles, and reset reproduces the same timeline. Verify that adding the first feature preserves the existing default wall unless the operator clears it.

**Acceptance Scenarios**:

1. **Given** a paused single-soldier drill at time zero, **When** the operator drags the blue start marker and releases it, **Then** the soldier respawns at the dropped point and the effective configuration records `soldierStart`.
2. **Given** the drill is running or has advanced, **When** the operator attempts to drag the start marker, **Then** placement is unavailable until reset returns the drill to its initial paused state.
3. **Given** an own-cover drill, **When** the operator adds the first cover feature, **Then** the existing default wall is preserved as the first feature and the new feature is appended.
4. **Given** authored features, **When** the drill resets, **Then** every surviving feature has the same visual mesh and shared physical footprint, and removed features are disposed.
5. **Given** identical seed, soldier start and feature list, **When** reset and replay run repeatedly, **Then** the native timeline and effective-configuration export are identical.

---

### Edge Cases

- A distance or cover-layout change must rebuild physical geometry, navigation, LOS and the cover registry together; stale obstacles or meshes must not survive.
- A numeric-only change must not rebuild geometry or consume combat RNG.
- Reset during a scheduled burst, reload or bound must clear transient state through the full restart lifecycle without leaking tunables into actors.
- Out-of-range, NaN, unknown, duplicate or partial patches must be rejected atomically.
- Class-restricted skills must not be forced onto a class that lacks them.
- A lab override must never change normal battle defaults or a later non-lab session.
- The agent surface must not expose arbitrary JS, generic state writes or production remote control.
- Dragging the soldier must be available only before the drill starts; a running drill must not teleport an actor.
- A feature list must remain bounded, validated and free of duplicate ids; a failed layout edit must leave the prior geometry and configuration untouched.
- Adding the first feature to an own-cover drill must not silently delete the existing default wall.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The Skills Lab MUST expose a single validated drill-configuration object covering role, seed, target distance, cover layout and cover offset/distance, while preserving current URL initialization and defaults.
- **FR-002**: The Skills Lab MUST expose an in-place apply-and-reset operation that preserves tunables and drill configuration, clears all transient traces/counters/cooldowns through the full restart lifecycle, and performs no page navigation.
- **FR-003**: Numeric/skill-only changes MUST use actor reset; distance/layout/geometry changes MUST rebuild the scenario, physical cover, navigation, cover registry and related render resources coherently.
- **FR-004**: Each tunable MUST declare its skill, owner, units, type, default, minimum, maximum and apply mode. Defaults MUST reproduce current behavior and MUST NOT alter normal battle configuration.
- **FR-005**: The lab MUST provide natural, owner-driven drill stimuli for all seven manifest skills: take-cover, urgent-cover, return-fire, pinned, stress-reaction, reload and go-prone.
- **FR-006**: The lab MUST NOT write soldier fields, squad orders, destinations, suppression, stress, ammunition or perception directly to simulate a skill or its trigger.
- **FR-007**: The lab MUST export effective tunables, drill configuration, class restrictions and native trigger/refusal/effect observations for every skill.
- **FR-008**: The Skills Lab MUST expose lab-scoped snapshot, configure, tune and reset methods through the agent bridge, with MCP schemas and loopback-only operation.
- **FR-009**: Agent tuning MUST validate names, types, ranges and payload size, reject unknown keys atomically, and record applied changes in the exported audit history.
- **FR-010**: Agent controls MUST NOT expose eval, generic object-path writes or production-page remote control.
- **FR-011**: Each owner that needs runtime tuning MUST expose an explicit get/apply adapter with validation; private closure constants MUST NOT be mutated through a generic registry.
- **FR-012**: Deterministic replay, existing wire-map/contract checks, and same-seed reset equality MUST hold with default and tuned configurations.
- **FR-013**: The current single-soldier wall/open fixtures, role selector, timeline and same-seed reset behavior MUST remain available with unchanged defaults.
- **FR-014**: The lab MUST provide a `?skillLabTuning=0` rollback that disables runtime tuning and agent tuning controls and restores the current URL/default behavior.
- **FR-015**: Drill configuration MUST include an optional soldier start and an optional bounded list of cover features, with validation for coordinates, dimensions, angle, type and duplicate ids; invalid layout patches MUST be atomic.
- **FR-016**: Before the drill starts, the lab MUST allow drag/drop placement of the soldier through the native spawn owner; placement MUST be disabled once the drill is running and MUST NOT write the live actor position directly.
- **FR-017**: Cover features MUST be created and removed through the lab configuration, use the same visual and physical geometry owners as other lab cover, and preserve the default wall when the first feature is added unless the operator clears features.
- **FR-018**: Soldier placement and cover-feature edits MUST replay deterministically with the same seed and layout, leave no stale meshes/obstacles, and remain disabled under `?skillLabTuning=0`.

### Key Entities

- **Drill Configuration**: role, seed, target distance, cover layout, cover offset/distance, duration and URL-derived flags.
- **Soldier Start**: optional `{x, z}` spawn position for the single-soldier drill, applied through the scenario spawn owner before reset.
- **Cover Feature**: stable id, type (`wall` or `hedge`), center `{x, z}`, width, depth, angle and height; rendered and consumed as one physical terrain-prism obstacle.
- **Tunable Descriptor**: skill id, owner id, parameter name, units, type, default, minimum, maximum, apply mode and optional URL key.
- **Effective Lab Configuration**: the complete resolved drill configuration, owner defaults, overrides and adapter versions used for a run.
- **Skill Observation**: native trigger facts, selected skill/action, refusal reason, deadlines, owner effect and movement/firing result.
- **Tuning Audit Entry**: previous value, new value, source (UI or agent), validation result and reset/rebuild mode.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A user can change a skill parameter, reset in place, and retry with the identical seed and effective settings without a full page reload.
- **SC-002**: With default values, a 100 m cover is refused by the current 26 m S1 range; with a 120 m lab override, it is considered and the outcome is explained. Normal battle defaults remain unchanged.
- **SC-003**: All seven soldier skills have a runnable drill and native trigger/refusal/effect evidence, with class restrictions enforced.
- **SC-004**: Repeated runs with identical seed, drill configuration and tunables produce identical native timelines and effective-configuration exports.
- **SC-005**: An agent can complete the configure → reset → advance → snapshot loop using only allowlisted Skills Lab methods, and invalid patches leave the prior configuration untouched.
- **SC-006**: No new soldier/squad/order/destination writer is introduced, and default lab behavior is equivalent to the current implementation.
- **SC-007**: An operator can drag the soldier to a new start and add/remove physical cover features without a reload; the same seed and layout replay identically, and invalid layouts leave the prior state untouched.

## Acceptance Evidence *(mandatory, this repository)*

- **Regression**: offline checks for drill configuration, fast reset, tuning validation, default equivalence, each owner adapter, natural stimuli and agent allowlist behavior; the cover-range regression must fail on current 26 m behavior.
- **Deterministic equivalence**: same-seed replay with default and tuned configurations, including repeated reset and geometry rebuild cases.
- **Physical validation**: Muse/Kit Skills Lab on exact heads for the 100 m cover drill, every skill drill, fast reset workflow and agent-driven loop.
- **Paired benchmark**: not applicable to lab-only tooling while production defaults are unchanged; any later change to shipped AI defaults requires its own spec and benchmark gate.
- **Rollback**: `?skillLabTuning=0` restores the current URL/default lab behavior and disables agent tuning controls.

## Assumptions

- This feature tunes lab-scoped configuration; it does not change shipped AI defaults or approve new combat behavior for normal battles.
- The seven skills in the current soldier-skill manifest are the complete initial scope; S2/S3 skills can use the same framework later.
- Desktop/local agent access is in scope. Production remote control and arbitrary script execution are out of scope.
- Existing Skills Lab URL parameters remain supported for deep links and current CI probes.
- The owner-specific adapters may initially expose only the parameters needed by each skill drill; additional parameters can be added through the same descriptor contract.