# Troop trucks

`braid/trucks.js` is the only owner of the trucks: it drives them, seats and drops the men, takes their hits and
brings new ones. The world moves the riders' bodies through its hooks (`board`, `carry`, `alight`); nothing else
writes a truck or a man aboard. Its rules are checked by `braid/trucks-check.cjs`; the client's side by
`trucks-test.cjs`.

## Flags

- `?trucks=0..4` a side, or the battle menu's TRUCKS. The Defold game has 2 a side unless asked otherwise; the Lab
  and every battle built without the option have none, and those battles are unchanged (hash-checked).
- `?trucks=0` is the off flag: no truck is made, no action or hook does anything.
- `?tankTrucks=0`: tanks no longer pick trucks as targets (a shell at men can still catch one).
- `?laneGrace=0`: a truck's corners may not brush into hedges.
- `?truckRoute=0`: trucks route and work tight corners as before (see Routing).
- `?truckGain=0`: a truck rocking against a corner is not counted as stuck (its men stay aboard).
- `?truckTargets=0`: men no longer fire at a truck when they have nobody to aim at (riders are still shot at).

## Rules

- A squad with more than 140 m to go gets the nearest free truck of its side. The truck drives to it, the men walk
  to the tailboard and climb on (soldier action `board`, then `ride`), and it drives them by road where it can.
- It stops 50 m short of the squad's objective and the men get down and walk the rest.
- Cruise speed is 7 m/s on roads; fast (12 m/s) only for relief squads from the reserve (role 1 or a
  reinforcement squad, `-rN`).
- Shot at (a round on it or a rider, or a rider sees an enemy within 90 m): it halts, the men get down and fight.
  Quiet for 12 s, they climb back on and it goes on. A fight that lasts 90 s ends the lift: the truck goes home.
- Rounds that miss a rider hit the truck now and then; grenades, satchels and shells near it hurt it more. At 0 it
  is destroyed: it burns, hurts the men still on it, and its wreck is solid (blocks men and shots like a hull).
- Empty or not, an enemy truck a man sees (in front of him, or within 30 m) is his mark when he has nobody to aim
  at or beat: he fires at it, and each round into its box strikes it at 60% close in, down to 20% at 115 m. An
  empty truck shot at on its way to fetch a squad turns back.
- Tanks go after trucks they see, after enemy tanks and before men: the machine gun within its 110 m reach, a
  high-explosive shell farther off (one wrecks a truck). `?tankTrucks=0` leaves trucks to splash only.
- A lost truck is replaced at its side's park 60 s later.
- A truck stuck for 6 s finds another way; 30 s and it puts its men down where it is. Stuck means standing still, or
  not a truck length from where it was 30 s ago (rocking against a corner); `?truckGain=0` counts only standing still.
- The played man: F / X at the tailboard of a waiting truck of his side gets him on; F / X or the stick and he
  jumps down once it is slow enough.

## Routing

- Its own grid (2 m cells, 1.7 m from walls), roads cheaper, kept off the edges of gaps; stopped trucks and tanks
  routed round. Each straightened stretch must keep the truck's width (1.25 m + 0.45 m a side) clear all along, not
  only at the cells' middles (it used to graze hedges and catch a corner there).
- A corner caught: it tries each lock ahead of time, backing as far as it can (2.5 s at most) and then turning for
  its way, and backs on the one that gets it nearest its way; if it cannot back at all, forward on whichever lock
  goes on. The place is kept off its next ways for 90 s, and the same corner twice within 12 s makes a new way.
- Grace in the hedges (bocage lanes): its corners may brush 0.4 m into a hedge or hedgerow bank, never a wall, house
  or tree. Its ways keep their full clearance (planning nearer the hedges sent it into lanes too tight and doubled the
  give-ups). Bocage 1-12: 13 -> 5 give-ups; countryside, meeting, Ardennes unchanged.
- Nose to nose with another vehicle or behind a stopped one: after 4 s a way round it, after 10 s it backs off.
- Measured (300 s, 2 trucks a side, gave up a way it could not make): countryside + meeting seeds 21-40: 25 -> 4;
  bocage 1-8: 30 -> 9; Ardennes 1-8: 14 -> 8.

## Drawing

`tools/sprite-baker/truck.mjs` bakes `braid/sprites/trucks/` from main's truck model (body per side, front and rear
wheels in 4 roll frames, three seated takes of every class per side: rifleman, scout, sergeant, gunner, medic). `truck-pack.cjs` halves it into `data/trucks.png` and
`data/trucks.json`. `battle.js` sends `frame.trucks` (`trucksFrame`), `trucks.lua` draws the wheels (rolling, the
front ones steering), body, riders (each as his own class, battle.js sends each seat's role) and the wreck (destruction pictures from the tank pack). A man aboard is drawn
only as a rider.

Before scaling, `truck-weather.cjs` applies paint wear, mud and wood grain to the truck bodies and wheels.
The treatment uses the overhead paint template. Check the mask coordinates when replacing the truck model.
Two dust sprites share an unused patch of the truck sheet. They follow forward wheel travel on dry roads and
disappear in rain, storms, snow or winter. At destruction, the bonnet catches first, followed by the cargo bed.
The flames and smoke die down over the final six seconds of the 25-second burn.

## Sound

`vehicle_sound.lua` submits one mix for all visible trucks and armor. A truck can be the only vehicle.
`truck_sound.lua` blends the US or German idle and load loops using wheel travel between samples.
Acceleration raises the engine note. Stopping silences the tire noise and brings the engine back to idle.
Wrecking a truck cuts the engine, plays a single impact and starts the fire loop. Returning to an already
burning wreck only brings back the fire. The range, pause and restart clear the mix.

Run `node trucks-test.cjs` and `node vehicle-sound-test.cjs` here for the drawing and mixer checks.

## Limits

- The driver is not a man: he is never hit, the truck is.
- In tight bocage lanes a truck may put its men down early.
- The Lab draws no trucks.
