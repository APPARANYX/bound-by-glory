# Data Model: Soldier Skill Tuning Lab

## DrillConfiguration

- `role`: `rifleman | gunner | scout | sergeant`
- `seed`: non-empty string
- `targetDistanceM`: number, 5–300
- `coverLayout`: `open | mixed | staggered | dense | hedgerow | original`
- `coverOffsetM`: number, 0–300 (distance from the soldier to the drill cover)
- `durationSeconds`: integer, 0 or 30–900
- `pace`: `baseline | purposeful | autonomous`

Validation: unknown keys rejected; all fields resolved before any mutation; current URL defaults remain valid.

## TunableDescriptor

- `id`: stable string, unique
- `skillId`: one of the seven manifest skill ids
- `owner`: registered owner adapter id
- `parameter`: owner-specific name
- `units`: `m | s | ratio | count | boolean | enum`
- `type`: `number | integer | boolean | enum`
- `default`: owner-provided current default
- `minimum` / `maximum`: inclusive bounds where numeric
- `applyMode`: `reset | rebuild`
- `urlKey`: optional deep-link key

Validation: descriptor ids unique; defaults within bounds; owner adapter must exist before the descriptor is exposed.

## EffectiveLabConfiguration

- `schemaVersion`
- `drill`: DrillConfiguration
- `tunables`: map of descriptor id to resolved value
- `adapterVersions`: map of owner id to version
- `urlFlags`: current URL flags
- `audit`: ordered TuningAuditEntry list

Invariant: two runs with identical EffectiveLabConfiguration and seed produce identical native timelines.

## TuningAuditEntry

- `at`: simulation time or ISO timestamp
- `source`: `ui | agent`
- `changes`: list of `{id, previous, next}`
- `result`: `applied | rejected`
- `reason`: optional validation/refusal text
- `mode`: `reset | rebuild`

## SkillObservation

- `skillId`
- `classId`
- `available`: boolean plus class restriction reason
- `triggerFacts`: detached native facts
- `decision`: selected or refused
- `refusalReason`: owner-provided reason or null
- `effect`: owner-specific outcome (cover slot/range, reaction, deadline, reload state, posture)
- `movement`: proposal owner/kind/reason
- `timing`: trigger, decision, effect and completion timestamps

Invariant: observations are read-only projections and never feed back into the simulation.