# Research: Soldier Skill Tuning Lab

## Decision 1: Lab-scoped owner adapters, not global mutable constants

**Decision**: Expose explicit get/apply adapters from each gameplay owner and keep lab overrides separate from normal battle defaults.

**Rationale**: Most constants are private closure values or captured once at module load. Mutating exported primitives would be unreliable and could leak into normal battles.

**Alternatives considered**: A global tuning object with object-path writes (rejected: no ownership or validation, unsafe agent surface); editing constants and reloading (rejected: slow and loses session state).

## Decision 2: Two reset modes

**Decision**: Actor reset for numeric/skill changes; coherent geometry rebuild for distance/layout changes.

**Rationale**: `BattleSkillsLab.reset()` already reproduces same-seed actors. Cover geometry also lives in scene meshes, obstacles, navigation and the cover registry, so a numeric reset cannot safely change it.

**Alternatives considered**: Always rebuild everything (rejected: unnecessary cost and complexity); mutate cover in place (rejected: stale geometry/navigation risk).

## Decision 3: Recent-shot evidence is a receipt, not live readiness

**Decision**: Keep the strict live `supportDischarged` check for current holder/relocation choices, and use a separate historical receipt for start-of-bound support.

**Rationale**: The 120 m drill stalled when a supporter fired and then reloaded/handed back. The shot happened; current state must not erase that evidence. This remains independent of posture-settle behavior.

**Alternatives considered**: Disable posture settle (rejected: hides the actual support-evidence bug); relax live holder selection (rejected: weakens current support requirements).

## Decision 4: Natural stimuli only

**Decision**: Build opt-in stimuli through native fire, suppression, mind and ammunition owners; never write their state directly.

**Rationale**: Direct writes would produce false skill evidence and violate knowledge/ownership boundaries.

**Alternatives considered**: Set `suppressedUntil`, stress, ammo or target fields directly (rejected: fabricated triggers).

## Decision 5: Agent controls are lab-scoped and schema-bound

**Decision**: Add named Skills Lab methods to the existing bridge and MCP server, with allowlisted schemas and lab-only gating.

**Rationale**: A loopback origin check is not authorization for arbitrary writes. Named methods can be validated and audited without exposing eval or object-path mutation.

**Alternatives considered**: Arbitrary eval (rejected: unsafe and unbounded); raw `battle_restart` (rejected: does not reset Skills Lab state); URL-only reload (rejected: no fast iteration).