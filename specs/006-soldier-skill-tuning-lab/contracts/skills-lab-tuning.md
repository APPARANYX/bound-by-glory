# Contract: Skills Lab Tuning API

All methods are available only when `SKILLS_LAB` and `BATTLE_PREVIEW` are active and `BattleSkillsLab` exists. `?skillLabTuning=0` disables configure/tune/layout/reset methods while leaving read-only snapshot available.

## `skillsLabSnapshot()`

Returns `BattleSkillsLab.snapshot()` plus:

- `effectiveConfig`: EffectiveLabConfiguration
- `tunables`: descriptor list with current values
- `observations`: SkillObservation list
- `audit`: TuningAuditEntry list

## `skillsLabConfigure(params)`

- `drill`: partial DrillConfiguration
- `reset`: boolean, default `true`
- `preserveTunables`: boolean, default `true`

Returns `{ok, mode, effectiveConfig, snapshot}`. Rejects the whole request on any unknown key, invalid enum, non-finite number or out-of-range value.

## `skillsLabSetTunables(params)`

- `patch`: map of tunable descriptor id to value
- `reset`: boolean, default `true`
- `preserveTunables`: boolean, default `true`

Returns `{ok, mode, effectiveConfig, snapshot}`. The patch is atomic; no value changes if any entry fails validation. `mode` is `actor-reset` or `geometry-rebuild`.

## `skillsLabReset(params)`

- `preserveTunables`: boolean, default `true`
- `preserveDrill`: boolean, default `true`

Returns `{ok, mode, effectiveConfig, snapshot}`. Uses the full Skills Lab reset lifecycle; raw `battle_restart` is not a substitute.

## `skillsLabMoveSoldierStart(params)`

- `x`, `z`: finite numbers in [-500, 500]

Returns `{ok, mode, effectiveConfig, snapshot}`. Updates the drill's `soldierStart`, applies it to the scenario spawn zone, and resets the same seed. The UI permits this only while the drill is paused at time zero; agent calls are validated identically and never move a live actor directly.

## `skillsLabAddCoverFeature(params)`

- `feature`: CoverFeature without `id` (id auto-assigned) or with a valid unique id
- `type`: `wall | hedge` (default `wall`)
- missing `x`/`z` default to a point near the current soldier start

Returns `{ok, mode, effectiveConfig, snapshot}`. Rebuilds physical geometry and resets. Adding the first feature to an own-cover drill preserves the existing default wall as the first entry.

## `skillsLabRemoveCoverFeature(params)`

- `id`: existing feature id

Returns `{ok, mode, effectiveConfig, snapshot}`. Rebuilds physical geometry and disposes removed meshes before reset. Removing an id that is not present is a no-op success with the current effective configuration.

## MCP tools

Mirror the methods with the same schemas and size limits. Loopback only; no eval, arbitrary script, generic state setter or production-page exposure.

## Errors

`{ok:false, error:{code, message, field?}}` with no mutation. Codes: `unknown-key`, `invalid-type`, `out-of-range`, `not-lab`, `tuning-disabled`, `payload-too-large`, `internal-error`.