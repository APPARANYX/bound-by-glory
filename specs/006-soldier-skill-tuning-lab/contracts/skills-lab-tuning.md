# Contract: Skills Lab Tuning API

All methods are available only when `SKILLS_LAB` and `BATTLE_PREVIEW` are active and `BattleSkillsLab` exists. `?skillLabTuning=0` disables configure/tune/reset methods while leaving read-only snapshot available.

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

## MCP tools

Mirror the four methods with the same schemas and size limits. Loopback only; no eval, arbitrary script, generic state setter or production-page exposure.

## Errors

`{ok:false, error:{code, message, field?}}` with no mutation. Codes: `unknown-key`, `invalid-type`, `out-of-range`, `not-lab`, `tuning-disabled`, `payload-too-large`, `internal-error`.