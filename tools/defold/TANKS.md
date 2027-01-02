# Tanks in the Defold game

Two things share the same pictures and sounds:

- **The battle's tanks** (`?armor=1` to `3` a side, or TANKS in the battle menu; none by default): real units of
  BRAID's battle. Men see them, get down from them and walk round them; their shells hurt men and break the map.
- **The range** (`?tanks=1`, `?tanks=Tiger`, or RANGE in the menu): made-up states on open ground, to check what is
  drawn. Nothing in the battle knows of it.

| File                   | What it does                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------ |
| `braid/armor.js`       | The battle's tanks: driving, sight, targets, shells, armor, loss, tracks, crew. The only place that decides  |
| `braid/nests.js`       | The machine guns in their nests: who mans one, its ammunition and damage                                     |
| `nests.lua`            | Draws the nests and their guns; the men at them are ordinary men (`atlas.js` `gunFrame`)                     |
| `battle.js`            | Sends each tick's records (`armorFrame`), with whether the played man may see each tank                      |
| `tank_battle.lua`      | Reads the records back as states between two ticks; each round's end told once                               |
| `braid/sprites/tanks/` | The commander pack (v2) as WebP, with its measures (`armor.json`, `commander.json`)                          |
| `tank-pack.cjs`        | Packs a side's art into one texture and measures it into `data/tanks.json`                                   |
| `tank_crew.lua`        | The commander's phases, from what is wanted of him now; no callbacks, so any change may interrupt            |
| `tanks.lua`            | Draws the list. **The state a tank needs is listed at its top**                                              |
| `tank_sound.lua`       | Sounds from the same states; clips are the manifest's group `vehicles` ([audio](../../docs/agents/audio.md)) |
| `tank_range.lua`       | The range                                                                                                    |

Tests: `node tanks-test.cjs` (drawing), `node tank-battle-test.cjs` (records), `node ../../braid/armor-check.cjs` and
`node ../../braid/nests-check.cjs` (rules).

## The battle's rules, and what they leave out

- `opts.armor`: `true` or 1 to 3 a side, or `{ us: ['M5A1 Stuart'], ge: ['Tiger I'] }`. Without it no tank code runs and
  a battle is tick for tick what it was.
- A tank goes for the nearest objective its side does not hold, waits for its infantry, and hunts a tank it has heard.
  High explosive at groups and men behind cover, solid shot at tanks, the machine gun at the rest; medics are spared.
- Tanks and infantry work together, each part with a switch (`armor.js` `SCREEN`, `TOWN`, `SWARM`, `ANGLE`):
  - In the open up to five men who are sent the same way walk behind a tank's hull (`?tankScreen=0`, `opts.tankScreen:
false`; the soldier's own action `with-tank`), and it keeps to their pace. They leave it when it stops to fight, when
    it has seen an enemy tank, or when the enemy they know of is not in front of it. It prefers the objective they are
    sent to. Between houses they go first and it waits, 25 s at most, until two are ahead of it.
  - Three or more enemy soldiers it knows of within 45 m, and more than it has friends within 25 m, and it backs up to
    40 m along the way it came, front and guns to them, then waits 20 s for its infantry (`?tankFallback=0`).
  - Come to an objective among houses it takes, within 36 m, the place with the longest view toward the enemy and the
    least else open to it, not the angle another tank of its side holds, and stays there with its front that way for
    at least 15 s (`?tankAngles=0`). A way there of more than 72 m, twice as far as it looks for a place, is not worth
    it (`?tankNear=0`: any way, searched for over the whole map, 0.6 s in which the battle stands still).
  - It comes to 32 m from the middle of an objective. That is outside the circle in towns (19 m) and on eight more maps
    (24 m), and at its edge where it reaches 30 to 34 m. Once its crew knows of no enemy in the circle it drives in, all
    of its hull, and looks for that place only inside (`?tankInside=0`: it stays where it is).
- What a tank touches does not hold it: another tank, a truck's wreck, the end of a wall. A pose is refused only when it
  brings the tank nearer than 0.2 m to a hull or 0.05 m to a wall, and nearer than it is. With no way back it goes out
  forward, and it tries its only way again, as in a lane, before it gives an objective up (`?tankApart=0`,
  `opts.tankApart: false`: it stands there for good).
- The commander's machine gun on an American tank's roof turns on its own ring (`?roofGun=0`, `opts.roofGun: false`: as it
  was; `armor.js` `ROOF`), at 3 rad/s, wherever the turret points and however it turns under it. He stays at it for 30 s
  after the last man he saw, sweeping about, and closes his hatch for a tank, for fire on his own, or a man within 20 m.
- Hedgerows (`?hedgerows=0`, `opts.hedgerows: false`; `armor.js` `HEDGE`, from the owner's notes of 2026-12-21 and the
  29th Division's drill of July 1944). Where a tank's way crosses one into a field 32 to 100 m wide, near ground it is
  to take or with an enemy about, it stops with its gun through the brush, fires smoke at both far corners and, as the
  men start over, rakes the far bank with its machine gun. Up to eight men, sent the same way, form up 5.5 m apart along
  the near bank and walk over at 2.1 m/s, firing from the hip (`with-tank`, reasons `line-up` and `across`;
  `tactics/post` `marching`). When three are at the far bank, or after 50 s, it follows; two tanks take turns. An American
  tank goes through the bank with its prongs, and leaves a gap 5.8 m wide. A German one backs off, and a rifleman who
  has stayed by it with his satchel charge sets that at the foot of the bank, gets clear, and it drives through the hole
  (`?charges=0`, `opts.charges: false`: none of it); with no such man, or after 25 s, it goes round by the gate. A
  gate or a lane costs a tank's way extra: it is where it is waited for. The prongs lie under the hull in
  `tanks.lua`'s layout and are torn off when the tank is lost (`?prongs=0`: not drawn).
- The map for it is `bocage` (`landscapes.js`, any number of tanks): fields about 95 m by 70 with one gate each, a lane between
  two banks, and for men gaps 3 m wide and slots cut down to 1.1 m. Its banks (`bank: true`) take four shells where a
  hedge elsewhere takes one. Its lane is laid from pictures of a sunken one, 19.5 m each: straight, bend and T
  (`?sunkenLanes=0`, `opts.sunkenLanes: false`: the level lane before it); the banks' solids follow the pictures. Left to
  other slices: mortar smoke.
- On that map, with tanks, eight machine guns on tripods stand in sandbagged nests by the corners of the fields to be
  taken, four of each side's make (`?nests=0`, `opts.nests: false`: none). A gun belongs to nobody: any man but a medic
  may take the gunner's place or the assistant's (the soldier's own action `man-gun`), from 60 m, if it bears on the
  enemy he knows of or on the ground he is sent to. He keeps his role and his own arms, and has them back when he
  leaves. One man can fire it; an assistant shortens a reload to 60% and takes the gun over if the gunner goes. The gun
  swings 35 degrees to each side, has 1,000 rounds, and keeps its ammunition and its damage; a shell or a satchel by it
  wrecks it. The played man: F or X behind one, again or a step away to leave it. How often men use them, and to what
  effect, is not tuned.
- A shell stops at the first thing in its way. High explosive uses the grenades' own burst, against the cover that
  stood when it went off, and then breaks it: the next shell goes through the gap. Solid shot breaks only where it hits.
- An enemy tank the played man saw and lost stays where he last saw it, dim, and fades over 15 s, as his men's last seen
  figures do; it goes at once if he sees it again, or sees the place empty (`battle.js` `tankGhosts`; `?tankGhosts=0`).
- With as many a side as each other the losses come out about even (106 American, 93 German in 60 battles of 4 minutes,
  2 or 3 a side). Two things keep it so: the sides start as mirror images, and the Jumbo has the 76 mm gun.
- Every shell is drawn as a wide tracer along the way it really flew each tick (`armor.paths`), and its burst starts as it
  arrives; high explosive, satchels and a tank blowing up bend the picture as a grenade does, but wider. Within 100 m of
  a tank on the move the played man's view trembles, in proportion to how near, fast and heavy it is, seen or not
  (`tank_battle.lua` `rounds`, `blasts`, `tremor`). Off: `?shellTracers=0`, `?shellWarp=0`, `?tankShake=0`.
- A tank is lost cold, burning, or with its ammunition; the wreck stays, blocks and gives cover.
- Two riflemen of a squad carry a satchel charge each (`?satchel=0`, `opts.satchel: false`: nobody). One within 45 m of
  an enemy tank he can see (70 m if its turret is turned away) runs to about 9 m, off its nose and gun where he can, and
  throws; five seconds later it goes off. On the deck it destroys any tank but one heavy in four, which is halted;
  against the side it breaks a track and may destroy it. Fear, a grenade or a friend by the tank stops him. The played
  man has one too (not a medic): G, G again, then fire; the right mouse button or Y changes between throwing it and
  setting it down before him (2 s on his knees, a 7 s fuse; it opens a hedgerow's bank or a wall; `?charges=0`). The rules are `armor.js` (`satchel`), `world.js` (`SATCHEL`) and
  the soldier's own action `satchel`; the pictures are the rifleman's `satchel-*` sheets (`satchel-place` for setting it down).
- Rifle grenades (`?rifleGrenades=0`, `opts.rifleGrenades: false`: nobody): three American riflemen a squad at most have
  an M7 launcher and three M9A1s each, one German a Schiessbecher and five armor-piercing ones. A man who sees, within
  125 m, a tank his grenade can go through from some side goes up to 40 m for a place 18 to 92 m from it with that side
  open to him, kneels, fits the grenade (2.5 s), lays it and fires. It flies at 50 m/s in an arc, really drops, and hits
  what is in its way. Its shaped charge goes through 60 mm (US) or 70 mm (German) at any range, against the plate it
  meets and the angle: so not a Tiger, nor the front of a medium. A first hole finishes a tank three times in ten, a second one
  always. The German figure, the numbers carried and the odds are estimates. The played rifleman: G until RIFLE GREN,
  then fire. The rules are `armor.js` (`rifle`, `shaped`), `world.js` (`RIFLE_GRENADES`) and the soldier's own action
  `rifle-grenade`; the pictures are the rifleman's `rifle-grenade-*` sheets; `fx.lua` draws it in the air.
- **Not there yet:** no bazooka or Panzerfaust, and rifle rounds only hit an exposed commander; the player cannot order or drive one; the browser Lab has none. Armor, guns and
  speeds are rounded from the real ones and not tuned.

`destruction.lua` draws what shells do (high explosive, solid shot, smoke) and the three ways a tank is lost (cold,
burning, or cooked off with its turret thrown), from `braid/sprites/destruction/`. `?grenadeArt=0` keeps the old
picture of a grenade's burst.
