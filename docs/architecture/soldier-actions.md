# Soldier actions: who asks, who decides, who carries it out

**Kind:** current implementation contract (ownership chart). **Read when:** adding or changing anything a single soldier does, or chasing a man who switched task "too fast" or "never". Index and layer map: [battle architecture](../agents/battle-architecture.md). How an order travels to the man: [Command Reception](command-reception.md). `soldier-action-map-check.js` fails when an Engagement state, a Movement Resolver kind, a soldier decision slot, a soldier skill or a class has no row here.

## How to read a row

- **Asked by:** the layer or event that wants it.
- **Decided by:** the one owner that says yes or no.
- **Carried out by:** the owner of the physical effect (stance, shot, destination).
- **Resolver kind:** the Movement Resolver proposal it makes, with its priority (`movement-resolver.js` `PRIORITY`). Highest valid kind wins; the squad's ordinary order (`formation`, 20) loses to every other kind. Retreat (100) and regroup (95) also cancel his combat intent.
- **Heard first?:** whether the man must personally receive and adopt an order before acting (Command Reception, about 1 to 2 s by voice, longer by relay, never if unreachable). "Own" means it starts from his own perception or condition and needs no order. "**No**" means it reaches him on the tick his squad decides it: a short circuit (list below).

## Movement and orders

| Action | Asked by | Decided by | Carried out by | Resolver kind | Heard first? | Interrupted by |
| --- | --- | --- | --- | --- | --- | --- |
| Follow the squad order (Engagement `advance`) | Squad Leader fireteam slots (16 `updateFireteams`, 15h) or a controller skill's `movement.move` (13c to 13i through 13b) | Squad Leader (16 `publishPersonalMovement`); Engagement (13k `drill.handoff`) decides when he goes back to it after a fight | Movement Resolver, Navigation | `formation` (20) | Yes: movement envelope | any higher kind |
| Controller hold | controller skills (`movement.hold`, 13b) | 13b adapter | Movement Resolver | `hold` (50) | **No**: a direct resolver proposal | higher kinds; a new squad phase, plan or retreat ends it |
| Covered bound (`bound`) | controller 13e `combat.bound`, module 44 urgent cover, Engagement's cover choice (13k `cover.take`, `cover.score`) | Meso `controllerBound` lease for ordered bounds; Engagement for his own cover | Engagement, Movement Resolver | `cover-bound` (60) | Yes for an ordered bound (publish, then adopt); own for urgent cover | station, pin hold, stress reaction, retreat, regroup |
| Assault rush (`assault`) | nothing since Phase E E3b | Engagement | Movement Resolver | `assault-rush` (70) | n/a | no live entry found: leftover state and kind |
| Step up to fire (crest preparation under HOLD or PRECISION) | adopted squad fire control | 19b `fireControlPreparing` | Movement Resolver | `contact-reaction` (55) | Yes: posture-fire envelope | higher kinds; his own incoming fire releases HOLD |
| Firing station (`station`) | controller 13f, module 20 claims | module 20 `BattleTacticalPositions` | Engagement, Movement Resolver | `firing-station` (80); `reload-hold` (90) while reloading there | Own claim (no order envelope) | retreat, regroup, flee, station release |
| Regroup | Squad Leader phase `regroup` (15m) | Squad Leader | Movement Resolver | `regroup` (95) | **No**: resolver reads `sq.commandPhase` | retreat, flee, rage |
| Squad retreat (`withdraw`) | Squad Leader morale (16 `updateSquadState`), the General's retreat | Squad Leader | Engagement `withdraw`, Movement Resolver | `retreat` (100); `withdraw` (65) has no producer left | **No**: resolver, Engagement and 19b read `sq.state` | flee, rage only |
| Player control | the possessing player | the player | Movement Resolver | `player` (120) | n/a | nothing |

## Fighting

| Action | Asked by | Decided by | Carried out by | Resolver kind | Heard first? | Interrupted by |
| --- | --- | --- | --- | --- | --- | --- |
| Recognise a target (`orient`) | his own sighting | Engagement, 13k `drill.orient`, `drill.contact` | Engagement facing | none | Own | target lost, urgent cover, reaction, retreat |
| Aim and fire (`engage`) | his own target | Engagement, 13k `fire.personal`, `drill.fire` | 19b `tryFire`, 46 ammunition, ballistics | `hold` (50) when he holds | Fire permission: yes (posture-fire adoption, 19b `fireControlOf`); under fire he returns fire at once | pin, reaction, retreat |
| HOLD FIRE, PRECISION, OPEN | Squad Leader 15a, controller 13d through 13b | Squad Leader | 19b `fireAuthorized`, `fireControlPreparing` | none | Yes: posture-fire envelope. **No** for the stance under HOLD: `settleTransitStance` reads `squad.fireControl` (engagement.js) | his own incoming fire |
| Suppressive fire (`suppressOrder`) | Squad Leader pick inside Engagement `updateSquad` | Engagement | 19b `suppress`, 13k `fire.suppress` | none | **No**: the job is set on him the same tick (needs his own seen contact) | pin, reaction, retreat |
| Reload, clear a stoppage | his empty magazine, 13k `weapon.reload` | 46 ammunition | 46 ammunition | `reload-hold` (90) only at a station | Own | nothing; at a post he holds until done |
| Throw a grenade (`throw`) | controller 13d grenade policy, 13e covered assault | 13d (one per squad), 23 grenades revalidates | 23 grenades, Engagement | his position held | **No** order envelope; only men with their own fresh sighting qualify | stress reaction only; otherwise the throw finishes first |
| Stance (`posture.fight`, `posture.see`, `posture.commit`, `posture.march`, `posture.watch`) | Engagement each tick | 13k soldier policy | Engagement (`prone`, `crawling`, `tacticalCrouch`) | none | Own | n/a |

## Condition and stress

| Action | Asked by | Decided by | Carried out by | Resolver kind | Heard first? | Interrupted by |
| --- | --- | --- | --- | --- | --- | --- |
| Pinned (`pinned`) | incoming rounds (`SquadAI.pin`) | Engagement | Engagement stance, Movement Resolver | `hold` (85 while pinned) | Own | suppression lifts, urgent cover, reaction, retreat |
| Watch a sector (`alert`) | target lost, shared contact | Engagement | Engagement facing | none | Own (his own picture) or squad flag `inContact` | reacquired, order, quiet sector |
| Cower (`cower`) | stress band rattled under fire (17) | Engagement, 13k `stress.react` | Engagement | `hold` (85) | Own | quiet for 3 s, calmer |
| Freeze (`freeze`) | broken (17) | Engagement, 13k `stress.break` | Engagement | `hold` (85) | Own; takes no order | at least 4 s, then below broken |
| Flee (`flee`) | broken (17) | Engagement, 13k `stress.break` | 19a, Movement Resolver | `flee` (92) | Own; leaves the squad | only reaching base |
| Rage charge (`rage`) | broken, enemy within 120 m (17) | Engagement, 13k `stress.break` | 19a, Movement Resolver | `rage-charge` (72) | Own; beats his squad's retreat | at least 4 s, then below broken |

## Soldier skills by class

What a soldier can start on his own, by class, is declared in one list: `battle/modules/13l-soldier-skills.js` (spec 004). A class is its list. A controller task that moves him outranks every soldier skill; one that only holds him lets a skill run first. `?soldierSkills=0` switches the list off.

| Skill | Kind | Classes | Trigger | Owner |
| --- | --- | --- | --- | --- |
| `take-cover` | dispatched | all | personal visual contact or incoming fire in the open | Engagement and the physical cover owner |
| `urgent-cover` | retained | all | suppressed or under fire in the open | module 44 |
| `return-fire` | retained | all | he is taking fire himself | 19b |
| `pinned` | retained | all | rounds close enough to pin him | Engagement |
| `stress-reaction` | retained | all | rattled under fire, or broken | 19a |
| `reload` | retained | all | empty magazine, reserve carried | 46 |
| `go-prone` | retained | `rifleman`, `gunner` | pinned, suppressed or fighting without useful cover (others crouch) | Engagement |

Classes: `sergeant`, `gunner`, `scout`, `rifleman` (the squad composition). Retained skills run at their owner. Dispatched skills run from Engagement's soldier tick. `?soldierCover=0` disables `take-cover`.

## Known short circuits

Each of these reaches a man on the tick his squad decides it, without the personal receipt the [Command Reception contract](command-reception.md) asks for. They are wiring facts, not yet judged as bugs; each fix is its own change behind its own off flag.

1. **Retreat.** The Movement Resolver (`choose`), Engagement (`runDrill`, `withdraw`) and 19b (`engagementLive`) read `sq.state === 'retreat'` directly. A man no link reaches stops fighting and turns for home at once. `retreat-reception-gap-check.js` pins this.
2. **Regroup.** The Movement Resolver reads `sq.commandPhase === 'regroup'` and drops his combat intent at once (same check).
3. **Suppressor jobs.** Engagement `updateSquad` sets `suppressOrder` on the chosen men directly.
4. **Controller hold.** `movement.hold` goes straight to the resolver, unlike `movement.move`.
5. **HOLD-FIRE stance.** `settleTransitStance` reads `squad.fireControl`, not his adopted posture order.
6. **Squad contact flag.** 19b `engagementLive` and `squadOnHeels` keep a man in the fight on `sq.inContact` alone.

Not short circuits: his own perception, pins, wounds and stress reactions are meant to be immediate (Command Reception: "immediate survival reactions stay individual").

## Adding an action

Add its row before the code: one asker, one decider, one executor, its resolver kind if it moves him, and whether he must hear it first. A new short circuit goes in the list above with the reason. The check fails until the row exists.
