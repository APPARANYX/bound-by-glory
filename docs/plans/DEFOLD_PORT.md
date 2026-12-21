# Running BRAID on Defold: sizing and plan

Status: proposal for Ivan's decision. Text only; no code changes. Written by Braid Dev (Kiro thread).
Base: BRAID `experiment/braid-solid-world`.

**Assumption.** "The game" here is the BRAID Lab game on this branch (the playable soldier, the AI battle, the painted terrain and sprites), not the Babylon.js main game under `battle/`. If Ivan means the main game, the answer below is larger and I'd need to size it separately.

## Short answer

It is a **rewrite, not a port**. Defold runs Lua (plus C++ extensions) and has no Canvas 2D, so none of the JavaScript runs there unchanged. The part of BRAID that is simulation can be translated line by line. The part that is presentation has to be rebuilt on Defold's own pipeline.

Rough size for one experienced developer who already knows Defold, as an **estimate from line counts and architecture, not a measurement**:

| Scope                                                                                                                              | Estimate    |
| ---------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| Feasibility spike (below)                                                                                                          | 2 weeks     |
| Playable vertical slice: one scenario, rifleman only, both factions, sim + sprites + input, no fog, weather, destruction or Lab UI | 6–10 weeks  |
| Parity with the current Lab: all roles, fog, painted terrain, scenery, medic and care, destruction, controller and phone           | 6–10 months |

If nobody on the team knows Defold, add a month to the first number and expect the rest to run to the long end.

## What there is to move

Measured from this branch (`braid/*.js`, about 35,600 lines):

| Part                        | Lines                | What it is                                                                                | On Defold                                                                                                     |
| --------------------------- | -------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Simulation                  | about 14,000         | `world.js` 4.6k, `braid.js` 1.9k, tactics 4.9k, `terrain.js` 1.5k, `fog.js`, `weapons.js` | Translate to Lua. Deterministic, well covered by node checks.                                                 |
| Painted terrain and scenery | about 5,000          | `terrain-art.js`, `climate.js`, street and field art                                      | Rebuild. Painted on Canvas 2D at runtime from seeded maps. Defold has no Canvas 2D.                           |
| Renderer and effects        | about 5,000          | `gl-layer.js` (Pixi), lens, fog drawing, tracers, scars                                   | Rebuild as render scripts, materials and GLSL. Defold already draws on the GPU, so this is where it helps.    |
| Sprites and animation       | about 1,400 + 151 MB | `atlas.js`, `sprites.js`, hundreds of sheets across five roles and two factions           | Convert to Defold atlases and flipbooks. Needs a build step.                                                  |
| Lab UI, input, phone        | about 8,000          | `lab.js` 6.2k, `mobile.js` 1.5k                                                           | Rebuild in Defold GUI and input bindings. Much of `lab.js` is a developer workbench and need not come across. |
| Tests                       | 100+ node checks     | probes, replays, `braid/*-check.cjs`                                                      | Do not port. Reuse as the reference (below).                                                                  |

## Options

| Option                                    | What it is                                                           | Verdict                                                                                                                                                             |
| ----------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. Native Defold game                     | Sim in Lua, art on Defold's pipeline.                                | The real port. Everything below is about this.                                                                                                                      |
| B. Defold shell around the JS             | Defold HTML5 build calling the JS sim through its JavaScript bridge. | Web only, two runtimes, a JSON hop every tick. It gives up what Defold is for. Not recommended.                                                                     |
| C. Wrap the existing web build for phones | A WebView shell around the current game.                             | Days, not months. It does not fix the phone memory and WebGL context-loss problems, but it is the cheap way to be on a store. Worth knowing before committing to A. |

## Why Defold, and what it costs

Possible gains (to be verified in the spike, not assumed): a small engine, native iOS and Android builds, no WebGL context loss, a texture compression pipeline, and a mature input and controller layer. The phone memory work on the KTX2 sheets is the pressure behind this.

Costs: the whole JavaScript codebase and its tooling stop applying; the Pixi renderer, the Canvas 2D terrain painter and the Lab workbench are discarded; and the game would fork from the main Babylon game, with two code bases to keep in step.

## Plan for option A

1. **Spike (2 weeks).** In Defold: the ground-hit ballistics table, one soldier on `terrain.los` over a loaded map, one animated sprite sheet, one baked terrain tile. Measure frame time, memory and bundle size on a mid-range phone, and check how a 164-sheet sprite set is packed and loaded.
2. **Sim in Lua (about 8–14 weeks for the full sim).** Translate in dependency order: RNG and math, `terrain`, `weapons`, `braid`, tactics, `world`. Drive it from golden traces written by the node sim (the same per-tick position, hp, stance and life hash `braid-offflag-replay.js` uses). Port a module only when its trace matches.
3. **Presentation (about 10–16 weeks).** Terrain baked offline to tiles (see risks), sprites converted by a build step, then fog, lens and tracers as materials.
4. **Input, UI, phone, QA (about 4–8 weeks).**

## Risks

- **Procedural terrain.** The Lab now starts a random seed each load, and the terrain is painted on Canvas 2D at runtime. Defold has no Canvas 2D, so either maps are pre-baked (the seed set is then fixed) or terrain rasterisation is rebuilt on buffers or render targets. This is the biggest unknown and the first thing the spike should price.
- **Exact determinism.** The sim uses 32-bit integer maths (`Math.imul`, seeded generators) and trigonometry. Lua has no 32-bit integer multiply; the `bit` library plus a 16-bit split can emulate it, and the generators should then match. `sin`, `cos` and `atan2` can differ in the last digit between runtimes, so traces should be compared with a tolerance, not byte for byte.
- **Performance of the sim.** The sim leans on typed arrays; Lua tables are slower, so expect to restructure the hot loops. How much headroom the sim has on a phone is unmeasured.
- **Asset size.** 151 MB of sprites is too much for a store bundle without the compression and on-demand loading the spike must prove.
- **Two games.** Keeping BRAID behaviour in step with the Babylon main game is a permanent cost if both survive.

## Open questions for Ivan

1. Is "the game" the BRAID Lab game, or the Babylon main game?
2. What is the target: iOS and Android stores, desktop, or the same web build with a better runtime?
3. Is a random seed on every load a requirement for the shipped game, or only for the Lab?
4. Is it acceptable that the JS version and a Defold version diverge afterwards?

## Decision needed

Approve the 2-week spike (or choose option C first). I'd stop after the spike and report the measured numbers before anything larger.
