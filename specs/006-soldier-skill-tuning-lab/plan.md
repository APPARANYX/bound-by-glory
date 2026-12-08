# Implementation Plan: Soldier Skill Tuning Lab

**Branch**: `work/spec-006-skill-tuning-lab` (spec); implementation slices get their own branches | **Date**: 2026-12-08 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/006-soldier-skill-tuning-lab/spec.md`

## Summary

Add a lab-scoped, owner-backed tuning framework to the existing single-soldier Skills Lab. Operators and authorized local agents will be able to adjust declared skill parameters, apply them with a same-seed in-place reset, observe native trigger/refusal/effect evidence, and export the complete effective configuration. Production AI defaults remain unchanged. Fast actor resets handle numeric changes; distance and cover-layout changes rebuild the coherent scenario geometry. Before a drill starts, operators can also drag the soldier's start marker and author physical wall/hedge features so range and cover questions use real geometry rather than a single fixed fixture.

## Technical Context

**Language/Version**: browser JavaScript (ES5-style IIFE modules under `battle/`), Node 22 for the offline harness

**Primary Dependencies**: existing Skills Lab (`battle/skills-lab.js`), Engagement and cover owner (`engagement.js`, `modules/19-engagement-cover-positions.js`), soldier skill manifest (`modules/13l-soldier-skills.js`), soldier policy (`13k`), urgency (`44`), fire stance (`19b`), mind/stress (`17`, `19a`), ammunition (`46`), stats (`10`), agent bridge (`99z-agent-bridge.js`) and its MCP server (`tools/agent-bridge-mcp/`)

**Storage**: N/A (configuration and audit live in the lab session; exported JSON is operator-downloaded)

**Testing**: `tools/ai-sim-harness/*-check.js`, `scripts/check_agent_docs.py`, Muse/Kit Skills Lab and agent-bridge validation on exact heads

**Target Platform**: desktop and phone battle page; loopback agent bridge for local development

**Project Type**: simulation game (single repository)

**Performance Goals**: no page navigation for tuning; numeric-only changes do not rebuild geometry; record reset and rebuild timings without changing simulation cadence

**Constraints**: deterministic, no combat-RNG draws for configuration, no omniscience, no new combat writers, no production remote-control surface, lab defaults equivalent to current behavior

**Scale/Scope**: one soldier and one native target per drill; seven current manifest skills; one local agent session

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this plan meets it |
| --- | --- |
| I Evidence | Each story starts with an offline check that fails on current code; exact-head CI and Kit validation follow. |
| II Equivalence | Defaults reproduce current lab behavior; tuned versus off uses same-seed comparisons. Production defaults are untouched. |
| III One owner | Skills Lab owns configuration/reset; each gameplay parameter stays with its current owner through an explicit adapter. No new combat writers. |
| IV Knowledge | Drill stimuli enter through native Perception, fire, suppression, mind and ammunition owners. No direct fixture state writes. |
| V Physical validation | Kit exercises real native actors and the 100 m cover case on the exact head. |
| VI Benchmarks | Lab tooling requires no production benchmark while defaults are unchanged. Any later production behavior change gets its own spec and gate. |
| VII Performance | Record reset/rebuild timings and simulation wall time; numeric tuning avoids geometry rebuilds. |
| VIII Coordination | Spec PR first, then independent implementation slices on their own branches; handoffs pin exact heads. |
| IX Authorization | This spec requires Ivan's go before implementation. `?skillLabTuning=0` disables runtime/agent tuning. |
| X Traceability | FR-001 through FR-018 map to tasks and evidence in `tasks.md`. |

Gate: passes. No principle needs an exception.

## Design

### Configuration and ownership

A versioned tuning registry declares each tunable: skill id, owner, parameter, units, type, default, minimum, maximum, apply mode (`reset` or `rebuild`) and optional URL key. Defaults are read from the current owners at startup. The registry is a declaration surface, not a physics owner.

Owner adapters expose `getTuning()` and `applyTuning(patch)` with validation. Initial adapters: Engagement/cover (`take-cover` range and search timing), urgency (`urgent-cover` range), fire stance (`return-fire` window), mind/stress (reaction selection/timing), ammunition (reload/clear timing), posture (`go-prone` holds and long-range threshold), and stats (only where a skill-specific effect is needed). The lab applies a complete validated patch atomically; invalid patches leave the prior configuration untouched.

### Reset modes

`BattleSkillsLab.reset({config, tunables, preserveTunables})` performs the full lab cleanup and native restart. Numeric/skill-only changes reuse the existing scenario and actor reset. Distance, cover layout or cover offset changes rebuild the scenario and physical cover once, update obstacle/physical versions and navigation consistently, dispose old meshes, then run the same native restart. Tunables survive reset intentionally; transient skill state does not.

### Layout editing and placement

Drill configuration owns an optional `soldierStart` (`{x, z}`) and optional `coverFeatures` list. Dragging a lab-only start marker is enabled only while the drill is paused at time zero; releasing it calls `moveSoldierStart`, which writes the scenario spawn zone and performs the normal reset rather than moving a live actor. Feature add/remove calls rebuild the scenario and physical cover through the same `scatterCover` path as other lab cover, so the visual mesh, nav/LOS/ballistic obstacle and cover registry stay one coherent object. The first feature added to an own-cover drill preserves the existing default wall as a feature. Feature lists are capped at 20 and validated atomically; removed meshes are disposed. All layout edits stay disabled under `?skillLabTuning=0`.

### Skill drills and observability

Each manifest skill gets a drill descriptor naming its stimulus, eligible classes and observables. Incoming fire, near misses, sustained fire and magazine depletion are produced through native fire/ammunition owners. The target remains a real native actor; lab-only permissions allow the stimulus but do not write suppression, stress, ammo or orders.

The existing timeline is extended with effective tunables and native trigger/refusal/effect facts: selected skill, search range/cadence, cover candidate/refusal, urgent cause, fire authorization, pin deadline, stress band/reaction, reload/stoppage deadlines, posture deadlines and movement proposal owner/kind/reason.

### Agent surface

The bridge adds `skillsLabSnapshot`, `skillsLabConfigure`, `skillsLabSetTunables`, `skillsLabReset`, `skillsLabMoveSoldierStart`, `skillsLabAddCoverFeature` and `skillsLabRemoveCoverFeature`, with matching MCP tools. They are available only when Skills Lab isolation is active. Schemas allowlist keys, types, ranges and payload size; responses include effective configuration and audit entries. Raw `battle_restart` remains available but is documented as insufficient for a lab reset. No eval, arbitrary object-path writes or production remote-control method is added.

## Project Structure

### Documentation (this feature)

```text
specs/006-soldier-skill-tuning-lab/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── skills-lab-tuning.md
└── checklists/
    └── requirements.md
```

### Source Code (repository root)

```text
battle/
├── skills-lab.js                         # drill config, reset modes, UI, timeline, export
├── engagement.js                         # take-cover/posture tuning adapters
├── modules/
│   ├── 13l-soldier-skills.js             # manifest references to tuning descriptors
│   ├── 19-engagement-cover-positions.js  # cover range/search adapter
│   ├── 19b-engagement-fire-stance.js     # return-fire/posture adapter
│   ├── 17-soldier-mind.js                # stress adapter
│   ├── 19a-engagement-stress-reactions.js# reaction adapter
│   ├── 44-combat-urgency.js              # urgent-cover adapter
│   ├── 46-ammunition-stoppages.js        # reload adapter
│   ├── 10-soldier-stats.js               # stat-specific adapter where required
│   └── 99z-agent-bridge.js               # lab-scoped agent methods
tools/
├── ai-sim-harness/                       # config/reset/tuning/agent checks
└── agent-bridge-mcp/server.mjs           # MCP schemas
docs/
└── architecture/soldier-actions.md       # updated skill/tuning ownership
```

**Structure Decision**: extend existing owners; add no new combat writer. Skills Lab owns only lab configuration, reset orchestration and observation.

## Complexity Tracking

No constitution violations to justify.