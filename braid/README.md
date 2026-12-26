# BRAID — clean-room tactical cognition

**Status:** experimental, draft PR, not wired into the shipping battle. Nothing in `battle/` imports this directory.

BRAID is a replacement AI architecture, not a compatibility layer. It was written from a blank file after reading the current M3C system, its roadmap, and the parked AI experiments. It reuses no code from them.

The name is a project label, not an industry term. It **braids** five things into one decision stream:

- **Beliefs** — decaying `seen` / `told` / `heard` tracks, never hidden enemy truth.
- **Reports** — contact reports, sitreps and objective observations travel as delayed messages.
- **Actions** — a small utility-scored set per echelon, with commitment and hysteresis.
- **Intents** — the only output: move, posture, weapon, facing. The world owns execution.
- **Decisions** — every switch is traceable; the lab can show the losing candidates too.

## Run it

Headless battle:

```bash
node braid/run.js
node braid/run.js --seed 11 --seconds 240 --scenario defense
node braid/run.js --scenario cutoff --squads 1 --enemy-squads 2 --json
```

Open the lab in a browser:

- `braid/index.html` — quick field view.
- `braid/lab.html` — scenario workbench, A/B runs, tactical metrics, decision inspector.

On a branch preview:

```
preview.php?ref=<branch>&braid=1
```

The launcher stages `braid/` when the branch contains it and redirects to `braid/lab.html`. The Actions preview also copies `braid/` and prints its URL.

### Lab controls

- Desktop: WASD, drag or scroll to pan; Q/E, ctrl+wheel or trackpad pinch to zoom; click a soldier to inspect him.
- Phone: detected as a coarse pointer with no fine pointer, the main game's own test. `?layout=mobile` or `?layout=desktop` forces a layout. The map fills the screen and opens zoomed in to fill it. The controls (top), panels (right), map tools (bottom) and help (left) are drawers, all closed at the start; tapping the map closes an open drawer. Drag pans, two-finger pinch zooms, and tapping a soldier selects him and turns the panels to the Inspector.
- Xbox controller (any layout, `braid/mobile.js`): LS pans (RB fast, LB precision); RT/LT or RS zoom; A selects the soldier under the cross and follows him; D-pad left/right steps to the previous or next soldier; D-pad up/down changes the speed; Y fits the map; B closes a drawer, otherwise deselects. X runs or pauses and RS click steps. A Menu tap plays a soldier (the selected one, else a US soldier at random), and a hold opens the controls. View opens the panels (on the desktop it cycles tabs); inside them LB/RB change tab and the D-pad scrolls. Deadzone, button roles and Menu tap/hold follow `battle/camera-controls.js`.
- Playing a soldier on the north-up map (`?playerCam=map`; the default view is the top-down FPS below), as the main game's `stepPlayer` on a top-down map: LS moves (up the screen is up the map), L3 runs, RS turns him to where it points, LT steadies him (18% turn rate, half the spread, a long sight line, the view closes in, no running), RT is a real trigger as main's playerFireRay: held, he fires as fast as the rifle cycles, each round down his bore with a scatter (0.01 rad steady, twice that otherwise, more moving, stressed, turning or wounded) and striking the first man on that line, friend or foe, unless cover or a parapet takes it; nothing picks a target for him (the gold line is his bore, a fainter one where the stick points while he turns), RB readies a grenade (RS sets direction and 5-40 m, RT throws), A prone, B crouch (each again: stand), Y the selector (none on these weapons), X dresses (a medic) or drags the man beside him, Menu tap another soldier of his side, Menu hold the controls, View hands him back. Rumble on a shot, a throw and a wound. When he goes down another soldier follows in 3 s (A at once). His own decisions stop while he is played (`Runtime.possess`); the world executes the player's intent as anyone's, except that his walk is not routed round walls for him and his grenade is not held back for friends near the burst. `?player=0` keeps the camera-only controller (Menu runs or pauses, X steps).
- Player camera (top-down FPS, the default): the view is his eyes. He stands 80% of the way down the view and always faces up the screen; turning turns the world. LS moves relative to his facing (forward, back, strafe) and RS turns him (2.2 rad/s, 18% with LT), as main's camera-relative controls; with a grenade ready RS up/down sets 5-40 m. D-pad up/down sets how far ahead he looks (40, 60, 90, 130 or 180 m: farther shows more and smaller, like a wider field of view); LT closes in ×1.6. Only what he believes is drawn: enemies on their feet only as the world's perception says he sees them, men down or dead where he can see them lie, friends he sees or within 45 m, his other tracks as red rings with a question mark (dashed: heard or told) fading over 30 s; outside the world's focus cone (about 68 degrees each side) the ground is dark. A compass needle points north. `?playerCam=map` keeps the north-up camera with the twin-stick aim. Sound still pans east-west, not by his facing.
- Playing a soldier on the desktop (keyboard and mouse, main's desktop player controls, `braid/mobile.js`): P plays the selected soldier (else a US soldier at random), and in play the next one; WASD move (relative to his facing in the FPS view), Shift runs, the mouse turns him (0.0022 rad a pixel, 18% while steadying; click the map to take the mouse with pointer lock, Esc gives it back), the left button fires, the right steadies, the wheel sets the view's reach, G readies a grenade (the mouse up/down sets 5-40 m, the left button throws), C crouch, Z prone, B the selector, F dress or drag, V back to the camera, Space the next man when his is down. Pad and desktop work together. While a soldier is played the lab's own keys, wheel, drag and clicks stand aside. Off with `?player=0`.

## One loop, every echelon

```text
sense -> believe -> weigh -> commit -> intend -> (maybe) tell
```

A force, a squad and a soldier are the same record: a body, a parent, children, a fixed belief table, one commitment and one inbox. They differ only in sensors, effectors and heartbeat.

| Echelon | Senses                                      | Decides                                                 | Acts                                               |
| ------- | ------------------------------------------- | ------------------------------------------------------- | -------------------------------------------------- |
| Force   | squad sitreps, reported objective ownership | a committed plan: main effort, reserve trigger, re-plan | radio order: anchor + direction + radius + posture |
| Squad   | reported contacts, own aggregate, roster    | advance, bound, defend, regroup, withdraw, scout        | voice task to each man; two-team token protocol    |
| Soldier | own eyes, ears, messages, last rally        | cover, bound, advance, support, engage, hold, fallback  | movement mode, posture, weapon, facing             |

### The force commits a plan, not a search (`intention`)

Each general weighs a few short plans over the objective graph: the main objective (the highest priority) straight, or a flank objective first as its prerequisite; with the main objective held, take another or hold. He weighs them on his beliefs only: objective reports, his squads' sitreps (contacts, culminations) and where his squads are. He commits one before the battle and fights it: a main effort of named squads on the plan's current objective, the rest supporting where the allocation sends them, and the reserve held by the HQ for the plan's named trigger (attacking: the main effort on its first objective, down to 60%, or held up in contact 60 s without 15 m of ground; holding: the enemy at an objective held; after a loss: a counterattack at once; at 4:00 regardless). He plans again only when his beliefs break the plan: the main effort culminated or spent there, an objective he held lost, the enemy believed much stronger there than when he planned, or the plan done. A plan he keeps has a 0.15 edge. The lab's Brief tab is the pre-mission brief: pick a side and its general walks through the plan, the plans he weighed and why they lost, and each re-brief. `intention: false` restores the allocation alone (reserve released at 40 s or the first contact).

### Orders are fields, not coordinates

An order is `{anchor, direction, radius, posture}`. A soldier resolves it into a loose formation point, then into local cover. Squads never publish per-man slots and soldiers never read a squad plan. This is the order-area model in `specs/004-soldier-autonomy`, implemented from scratch.

### Bounds are a token protocol, not a lease chain

A squad has two fireteams and one token. Only the token team moves; the other is the base of fire. The token passes when the movers arrive, abort because they are pinned, or run out of time. A bound cannot start without a living, unsuppressed base of fire. There is no 7-second lease cycle, no authorization ladder and no central formation solver.

### Movement and fire are orthogonal

The action chooses locomotion; `post()` independently chooses weapon and posture. Walk + crouch + shoot is one tick of three channels, not a special state. Cover-to-cover movement uses the same local cover query, not a route graph.

### Self-preservation

- **Cover first.** In contact with nothing between him and the enemy, getting into cover outranks any bound or advance. The search widens 30, 60, then 100 m until it finds cover, ranked by how soon he can be in it.
- **Sprints cost breath.** The world owns stamina: about 7 s of sprinting (~33 m), then he is blown. In contact a blown man drops prone and waits until he is 70% recovered (about 3 s), then runs the next leg.
- **Grenades have fuses.** Mk II and M24 grenades burn about 4.5 s from the throw, so a grenade lands and lies there. A man who notices one within 13 m runs clear if he has the time and breath. Otherwise he goes flat, which halves the fragments.
- **Intervals.** Cover claims are 3.8 m apart. Squads move in a skirmish line across the direction of advance, 5 m between men. A bounding team spreads along its bound point instead of converging on it.
- **Corners one at a time.** Each side keeps a queue per corner. The first man stops and looks while the rest wait 4.5 m apart. The next man moves up 1.6 s after the man ahead goes round.

### Communication has a physical limit

- Force ↔ squad: radio, delayed.
- Squad ↔ soldier: voice, delayed by distance.
- Beyond 90 m: hand signals / runner, slower; beyond `runnerRange` (180 m default): no link.
- A cut-off man calls out; if no answer arrives, he falls back to his last received rally point. Receiving a real order ends isolation.

### Knowledge has a fixed budget

Each agent has eight belief slots with replacement. A heard track cannot evict a seen track. Seen deaths retire a track; unseen deaths change nothing. A restart is an epoch, not a cache-invalidation project.

## Files

| File                  | Role                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------ |
| `braid.js`            | Runtime: SoA state, beliefs, delayed mail, deadline scheduler, commitment, trace, metrics.       |
| `tactics.js`          | Doctrine data, utility tables, token protocol, force allocation, soldier post-processing.        |
| `terrain.js`          | Height-aware hedges, low walls, trenches, foxholes, craters; cover, blast and LOS queries.       |
| `world.js`            | Reference body: LOS, cover, movement, fire, suppression, grenades, smoke, objectives, scenarios. |
| `sprites.js`          | Generated top-down soldier sprites with stance, role and walk phase.                             |
| `run.js`              | Headless runner (experiment, not a test).                                                        |
| `lab.js` / `lab.html` | Scenario workbench, A/B comparison, metrics, inspector, overlays, export.                        |
| `index.html`          | Quick field view.                                                                                |

Decision code (`braid.js` + `tactics.js`) is about 2.4k lines including comments. The whole directory, including the independent world, terrain, sprites and both UIs, is about 5k lines. The shipping AI decision slice measured in the teardown is 36k lines before diagnostics and tooling.

## Field kit

- **Hedges** block movement and sight. **Low walls** are cover you can stand over, crouch behind or be grenaded behind.
- **Trenches** are enterable: crouch to stay below the lip, fire from a fire-step, and use grenades to clear them.
- **Foxholes** are one-man cover; **craters** are shallow prone cover.
- Soldiers are generated top-down sprites with stance, role and walking variants. There are no external assets.
- Fragmentation grenades have arcs, scatter, blast falloff, terrain protection, suppression and friendly-fire risk.
- Smoke grenades are carried by leaders and scouts and block line of sight for both sides.
- **Concrete walls, hedgerows and farm buildings** are oriented rectangles, not circles. Buildings have a floor, walls with door gaps, and window sills you crouch behind and stand to fire over. Men cross walls only at doors.
- **Hard body clearance:** two living men never share ground. Cover spots are claimed, so nobody is offered or sent to a spot someone else holds.
- **Committed firing spots:** a man picks a spot once, keeps it until he arrives or loses it, then dwells before the next hop. A routed man commits to one retreat point instead of flipping between "run home" and "run away".
- **Pathfinding** (grid A\*, only when a wall blocks the straight line) with door routing, so long walls are walked around, not ground against.
- New scenarios: trench line, strongpoint assault, village assault, and the mixed-cover drill.

- **Wounds by hit location** (after Rainbow Six: Rogue Spear, where one bullet can kill): head kills, torso 45–95, arm 11–24 (spoils aim), leg 14–30 (he limps). Below 20 he is down. Ten hits always kill; most kills take two or three.
- **Self-preservation:** a man caught in the open in contact lies flat; under fire he runs only to cover within 14 m and finishes a run he starts. A frightened man goes to ground in nearby cover instead of sprinting to the rear. Sprinting men do not fire.
- **Planned movement:** near an enemy-held objective, or once anything is known about the enemy, squads advance by bounding overwatch: one team walks forward while the other kneels and watches its sector. In contact, bounds are 3–5 s rushes that end prone.
- **Corner checks:** approaching a wall end, building corner or doorway he cannot see past, a man stops short, turns to look round it, then moves on.

`node braid/measure.js [other-checkout]` reports stacking, direction reversals and stuck men per scenario, for before/after comparison.

`node braid/claim-index-check.cjs [scenario,... [seed,... [seconds]]]` plays each battle with and without `claimIndex` in step and fails on the first tick they differ.

`node braid/armor-check.cjs` tries the rules of the battle's tanks (`armor.js`, `createBattle({ armor: 1 })`, none by default): shells and the breaches they make, armor, smoke, tracks, the commander, the infantry's satchel charges and rifle grenades, and that the same seed gives the same battle. `node braid/nests-check.cjs` tries the machine guns in their nests (`nests.js`, on the hedgerow map with tanks): who mans one, hand-over, capture, ammunition and damage.

## Adapter contract

The runtime has no engine globals and no imports. To put it in a real battle, implement one adapter:

```js
// world -> runtime
rt.observe(id, { x, z, heading, hp, ammo, visible, friends });
rt.signal(id, 'hit' | 'suppressed' | 'death' | 'down' | 'objective' | 'arrive', data);
rt.noise(x, z, side, range, hostileTrack);

// runtime -> world
var intent = rt.intent(id); // { move, x, z, mode, stance, fire, target, heading, throw, smoke }
rt.adapter.cover(id, threatX, threatZ, radius, dirX, dirZ);
// -> { sheltered, spots: [{x, z, stance, type, score}] }
rt.adapter.grenadeValue(id, x, z); // 0..1 covered-target value
rt.adapter.grenadeEscape(id, grenadeX, grenadeZ);
// -> directly reachable {x, z}, or null when going prone is safer
```

The world remains authoritative for movement, collision, LOS, ballistics, wounds, animation, transport and objective rules. BRAID never reads hidden enemy state and never writes a destination directly.

## Lab metrics

The lab samples every 0.5 simulated seconds:

- exposed / sheltered / suppressed / moving share of in-contact samples;
- cover selections, bound starts and completions, withdrawals, isolations;
- order issue → delivery latency (mean and max), message and report counts;
- thinks, commitment switches, cover queries, seen deaths;
- per-side survivors, kills, shots, hits and captures.

A/B mode runs the same seed and scenario with two doctrines or communication models. Export writes the config, summary and metrics as JSON. Same seed + same config replays the same battle.

## Honest limits

- The reference world is 2D and deliberately simple: hitscan weapons, simple terrain primitives, no buildings, vehicles, wound locations, artillery or skeletal animation. Sprites are generated, not hand-authored art.
- It is not evidence that BRAID beats the shipping AI. It is evidence that the architecture runs, explains itself and produces measurable tactical behavior with far less machinery.
- Playtesting exposed real defects: a terrain clamp bug, cross-trench LOS, a same-tick grenade reservation bug, and a trench-facing bug. They were fixed and the scenarios were re-run. Trench and strongpoint fights are intentionally lethal; they are tuning scenarios, not balanced game content.
- The cut-off and command-delay scenarios are inspectable, but natural isolation is rare in an open-field reference battle; do not read that as validation of the real game's building/urban cases.
- No CI, no test suite and no benchmark claims were added for this experiment, per the owner's instruction.
