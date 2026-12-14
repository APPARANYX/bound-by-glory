# Seeded world placement and objective-marker grounding

## First-load seed behavior

A visit to `battle_sim.php` / the local battle page **without** an explicit
`?seed=` chooses a new `BattleScenarioGenerator.newSeed('live')` on every page
load or refresh, including default-entry links. We do not rewrite that seed into the URL. The chosen seed remains
visible in the HUD and diagnostics. An explicit `?seed=example` is deterministic
and remains suitable for bug reproduction and benchmarks; operator scenario
controls may also deliberately select a specific seed.

**Legacy seed cleanup:** Older releases silently wrote generated
`?seed=live-<timestamp>-<random>` values into the browser URL. When such a URL
is opened now, it produces a **new random battlefield** and removes the stale
`seed` parameter with `history.replaceState`. Refreshing it then produces another
random seed. Deliberate `live-...` replay links must include `&pinSeed=1`
(`?seed=live-...&pinSeed=1`); other explicitly named seeds still replay
unchanged. The URL cleanup preserves unrelated query parameters.
Manual smoke: open `battle_sim.php?seed=live-mu8p91no-4c64u`; the URL
must lose only the `seed` parameter and the HUD should show a different
`live-...` value. Refresh and confirm a *third* value. Compare with
`?seed=live-mu8p91no-4c64u&pinSeed=1`, which must retain that exact seed
and replay the same world on refresh.

## Terrain contact for objective art

Capture flags and poles sample the **rendered `battleField` GroundMesh**
height (`getHeightAtCoordinates`) when available, using the usual
`sim.heightAt` in headless contexts. The pole embeds slightly into its ground.
Each visible sandbag bottom embeds a little below the lowest sampled longitudinal
end; this avoids separated sandbag pieces visibly hovering over hills. This
adjusts marker presentation only, not objective gameplay coordinates.

When a seed places a flag inside a solid structure/cover, its **visual pole**
chooses the nearest deterministic clear spot within 21 m of the logical
capture point. If nothing clears, the marker is omitted instead of rendering
through a wall. The capture zone itself never moves.

Individual decorative sandbags are omitted if they would intersect a building,
cover volume or roadway. They are **not** silently added as new nav collision
bodies; six short, separated clusters remain an indication, not a continuous
defensive wall.

## Nonintersecting cover

`BattleTerrainFeatures.scatter` now validates candidate hedge runs, tree
trunks/foliage, rocks, logs and low walls against the already accepted *exact*
physical footprints. Rotated rectangles use separating axes and circles use
nearest point on the box. A cheaply rejected bounding-circle test avoids most
work. Continuous hedge pieces may meet at their intended joints; independently
generated cover may not intersect them. Roads and visual flag/sandbag positions
reserve clear approach lanes. Buildings retain their existing exclusion zones.
A rejected candidate is **omitted**, not shoved into another barrier; the same
seed produces the same decision with no new RNG draws.

Shell holes (#879 item 3b, `?shellHoles=0` places none) are placed last, one
attempt per 4,000 m², from their own RNG stream (`terrainSeed ^ 'crat'`), so
no earlier draw, id or decision moves. Each keeps the #414 1.6 m passage from
every accepted footprint, roads and the flag corridors, and the building
keepout. A hole is a low earth rim (physical circle, tactical `height 0.55`,
`cover 0.4`, `type 'crater'`): terrain has no deformation path, so men lie at
the rim rather than in a dug hole. `shell-hole-check.js` is the gate.

Hedge firing gaps (#879 3g, `?hedgeGaps=0` cuts none): along each hedge run,
one render chunk in every `HEDGE_GAP_EVERY` (3, about 8-9 m apart; never a
run's first or last chunk, phase from its own RNG stream `terrainSeed ^ 'gaps'`)
is cut down to its earth bank, `HEDGE_BANK_HEIGHT` 1.0 m visible, and drawn at
that height. The 08 coalescer keeps one prism per run and records each cut as a
notch (`notches: [{u0, u1, top0, top1}]` along the run's axis, the bank top
above the merged base); the obstacle field's prism test uses the notch's top
there, so sight and rounds pass over the bank standing and a prone man stays
hidden. The footprint, movement and the #414 planner's placement stay the whole
run; its sight scoring sees over the banks. Module 19 adds a cover slot centred
behind each notch on both faces. `hedge-gaps-check.js` is the gate.

A continuous hedge consists of touching terrain-prism sections; numerical
rounding at the shared face does not count as a physical overlap. Distinct
intersections still fail the seeded geometry regression.

This prevents generator-created impassable crossings; it does **not** replace
runtime Navigation, guarantee every possible dynamic fortification avoids every
other object, or guarantee that every squad can reach every location. A full
movement/connectivity benchmark is still recommended before calling the
navigation problem comprehensively solved.

## Checks

- `node tools/ai-sim-harness/world-placement-check.js`: seeded replay,
  physical-to-physical separation, road/building and marker clearance,
  actual rendered-height priority, explicit-seed replay behavior
- Existing `map-pipeline-check.js`, `objective-marker-check.js`,
  `objective-nav-check.js` and engagement regression suites
- `node tools/ai-sim-harness/initial-seed-url-check.js`: legacy auto-seed
  cleanup, preserved named and pinned replay links, and refreshed bare URLs
- Visual QA: start with a bare URL twice, confirm two seed labels; reload a
  `?seed=...` URL and confirm identical world; inspect flags and sandbags from
  ground-level player view and a hill; check roads, hedge junctions and cover
  near building entrances from above.
