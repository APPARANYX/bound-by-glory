# Tanks in the Defold game

A tank and its commander, drawn from a list of states, and a test range that makes those states up. **BRAID's
battle has no tanks**: nobody in it sees, hits or walks round these, and nothing here is told to it.

| File                   | What it does                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------ |
| `braid/sprites/tanks/` | The commander pack (v2) as WebP, with its measures (`armor.json`, `commander.json`)                          |
| `tank-pack.cjs`        | Packs a side's art into one texture and measures it into `data/tanks.json`                                   |
| `tank_crew.lua`        | The commander's phases, from what is wanted of him now; no callbacks, so any change may interrupt            |
| `tanks.lua`            | Draws the list. **The state a tank needs is listed at its top**                                              |
| `tank_sound.lua`       | Sounds from the same states; clips are the manifest's group `vehicles` ([audio](../../docs/agents/audio.md)) |
| `tank_range.lua`       | The range: `?tanks=1`, `?tanks=Tiger` (any tank's name), or TANKS in the battle menu. Off by default         |

Test: `node tanks-test.cjs`.

## What the battle must supply before tanks can be in it

Today `tank_range.lua` invents all of these:

- tank units, with position, hull heading and movement, that men and rounds collide with
- a turret heading, turned at a limited rate (the pack states no traverse limits)
- how far each track has run, forward and back
- the commander's order: under cover, up, scanning, binoculars, roof gun; and where he looks and aims
- who fires the roof gun, its rounds and their flight
- the commander hit, and his replacement (a new crew id)
- the main gun's rounds, strikes on armor, shell bursts, and the tank's destruction
- fog: whether the player may see the tank

`destruction.lua` draws what shells do (high explosive, solid shot, smoke) and the three ways a tank is lost (cold,
burning, or cooked off with its turret thrown), from `braid/sprites/destruction/`. `?grenadeArt=0` keeps the old
picture of a grenade's burst.
