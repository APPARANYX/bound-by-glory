# Tanks in the Defold game

Two things share the same pictures and sounds:

- **The battle's tanks** (`?armor=1` to `3` a side, or TANKS in the battle menu; none by default): real units of
  BRAID's battle. Men see them, get down from them and walk round them; their shells hurt men and break the map.
- **The range** (`?tanks=1`, `?tanks=Tiger`, or RANGE in the menu): made-up states on open ground, to check what is
  drawn. Nothing in the battle knows of it.

| File                   | What it does                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------ |
| `braid/armor.js`       | The battle's tanks: driving, sight, targets, shells, armor, loss, tracks, crew. The only place that decides  |
| `battle.js`            | Sends each tick's records (`armorFrame`), with whether the played man may see each tank                      |
| `tank_battle.lua`      | Reads the records back as states between two ticks; each round's end told once                               |
| `braid/sprites/tanks/` | The commander pack (v2) as WebP, with its measures (`armor.json`, `commander.json`)                          |
| `tank-pack.cjs`        | Packs a side's art into one texture and measures it into `data/tanks.json`                                   |
| `tank_crew.lua`        | The commander's phases, from what is wanted of him now; no callbacks, so any change may interrupt            |
| `tanks.lua`            | Draws the list. **The state a tank needs is listed at its top**                                              |
| `tank_sound.lua`       | Sounds from the same states; clips are the manifest's group `vehicles` ([audio](../../docs/agents/audio.md)) |
| `tank_range.lua`       | The range                                                                                                    |

Tests: `node tanks-test.cjs` (drawing), `node tank-battle-test.cjs` (records), `node ../../braid/armor-check.cjs` (rules).

## The battle's rules, and what they leave out

- `opts.armor`: `true` or 1 to 3 a side, or `{ us: ['M5A1 Stuart'], ge: ['Tiger I'] }`. Without it no tank code runs and
  a battle is tick for tick what it was.
- A tank goes for the nearest objective its side does not hold, waits for its infantry, and hunts a tank it has heard.
  High explosive at groups and men behind cover, solid shot at tanks, the machine gun at the rest; medics are spared.
- A shell stops at the first thing in its way. High explosive uses the grenades' own burst, against the cover that
  stood when it went off, and then breaks it: the next shell goes through the gap. Solid shot breaks only where it hits.
- A tank is lost cold, burning, or with its ammunition; the wreck stays, blocks and gives cover.
- **Not there yet:** infantry have nothing that hurts a tank (rifle rounds only hit an exposed commander); the player
  cannot order or drive one; a tank out of sight leaves no remembered ghost; the browser Lab has none. Armor, guns and
  speeds are rounded from the real ones and not tuned.

`destruction.lua` draws what shells do (high explosive, solid shot, smoke) and the three ways a tank is lost (cold,
burning, or cooked off with its turret thrown), from `braid/sprites/destruction/`. `?grenadeArt=0` keeps the old
picture of a grenade's burst.
