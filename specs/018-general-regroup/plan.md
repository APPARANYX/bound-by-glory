# Plan

## What he can know

A squad used to report one enemy and never how many. In the [paper study](https://github.com/APPARANYX/bound-by-glory/pull/1405) one reported group stood for some 27 men, and what he believed hardly told a hopeless attack from a good one: 43% of his attacks at one reported group succeeded, 34% at three.

His men know more: what they have seen themselves in the last 10 s, and the most of it at one time in 30 s. In 14 development battles (seeds 135 and 136, 700 s) about 5 more men stood within 50 m of an objective he attacked than his squads reported. So he reckons 5 and one for each man seen. How many of his attacks took the objective within three minutes, by his men within 100 m against that reckoning:

| His men for each enemy he reckons | Attacks that succeeded |
| --------------------------------- | ---------------------- |
| under 0.5                         | 0% of 28               |
| 0.5 to 0.75                       | 14% of 78              |
| 0.75 to 1                         | 40% of 73              |
| 1 to 2                            | 47% of 516             |
| 2 to 3                            | 55% of 184             |
| 3 and more                        | 90% of 109             |

Hence HOPELESS 0.75 on the men there and nobody else, and ENOUGH 3. At an objective he holds, where an enemy is seen, by his men within 50 m:

| His men for each enemy he reckons | Objectives lost within three minutes |
| --------------------------------- | ------------------------------------ |
| under 0.5                         | 71% of 177                           |
| 0.5 to 1                          | 27% of 444                           |
| 1 to 2                            | 13% of 452                           |
| 2 and more                        | 1% of 257                            |

Hence SHORT 1 and TOO_LATE 0.5. Counting the enemy up to 100 m away, as the first version did, told far less (0.57 against 0.80, where 0.5 is a coin and 1 is always right): on most maps the circles of two objectives overlap at that distance, and an enemy at one of them counted for both.

## What was tried

Battles of 1,200 s against today's general with the game's own options, sides swapped. Ahead means more objectives at the end.

| Version                                                                             | Battles | Ahead | Behind |
| ----------------------------------------------------------------------------------- | ------- | ----- | ------ |
| 1. Break off every hopeless attack, come back with enough men                       | 10      | 4     | 6      |
| 2. Break off only for something better, gather, go together                         | 7       | 2     | 5      |
| 2. Save an objective, enemy counted within 100 m                                    | 8       | 3     | 5      |
| 2. Both, enemy counted within 50 m, no men taken from beside a threatened objective | 28      | 14    | 14     |
| 2. Both, the whole attack goes or none of it                                        | 4       | 1     | 3      |
| 3. Attack with ENOUGH men or all he can spare                                       | 13      | 5     | 8      |
| Final. Both, only a hopeless attack gathers                                         | 16      | 7     | 9      |
| Final, with two tanks a side                                                        | 8       | 3     | 5      |

None of it wins more: 39 ahead and 55 behind in 94 battles, so if anything a little less. What each taught:

- With nothing better to do, breaking off gives ground for nothing. Hence `betterUse()`.
- With three squads in all, one sent off alone and one left behind lose both places. Hence the whole attack or none of it.
- An attack broken off for its losses often still wins its objective from where it stands. Hence only the hopeless one gathers.
- There is little left to add to an attack: he has 19 men in it on average, and 2 stand by. So the rule of version 3 was taken out again.

39 single decisions were each fought twice from the same moment (seeds 139 and 140), with that decision and without it:

| Six minutes later                         | Broken off, 12 | Saved, 27     |
| ----------------------------------------- | -------------- | ------------- |
| his men                                   | +0.8 ± 2.3     | -2.7 ± 2.7    |
| the enemy's men                           | +0.8 ± 4.6     | +1.8 ± 2.1    |
| lead, objectives held for so many seconds | +35 ± 83       | -83 ± 66      |
| objective still his                       |                | 17 against 15 |

One squad sent to an objective hardly ever changes who holds it. The saves that cost most took one of two squads from an attack that stood at two to one. So now an attack of two squads gives none up, and one that has met the enemy gives one up only when it is hopeless or keeps ENOUGH.

## What it means for the flights and the scouts

Both would tell him the rough strength at an objective nobody looks at. A trial, not in this branch, gave him that for free and at once: none, up to ten or more men within 50 m of each objective, true and always fresh, in the place of what he believes when he weighs his plans. In 24 battles (seed 158) he was ahead in 11 and behind in 13. Real flights know less, later and for points.

What decides is earlier. In 81 of these battles one side held more objectives after four minutes, and 63 times that side was ahead at the end.

## Where it goes

- `enemiesSeen()` in `post/tactics.js` adds one field to the sitrep that is sent anyway, so no message and no random number is added. `braid.js` keeps it with the report.
- `countUpdate()`, `reckoned()` and `oddsAt()` in the force: the counts live on the force's ledger. A squad on its way out says nothing about who is there, and nobody seen counts only from where the squad has the objective in view on the map.
- `hopelessUpdate()` writes the ledger's ordinary record of a culminated axis. `planBroken()`, `commitPlan()` and the arbiter go on from there as after any failed attack. There is no second way to end or to choose an attack.
- `betterUse()` chooses among the plans the arbiter itself weighs (`planOptions()`), and `rallyPoint()` finds the place by the map and the enemies his squads report.
- `rallyCommit()` changes only where the squads hold: `P.holdAt`, which `holdGround()` already orders. The order carries `away`, and the squad's own `disengage` action, which it already uses when its attack culminates, takes it there. No new movement.
- `rallyDone()` hands the gathered squads to `commitPlan()` as the attack's named squads, the way `goOn()` already does.
- `saveObjectives()` uses the errand of freeObjective, which already has one owner for a squad that holds an objective, and is never part of an attack.

## Rollback

Both options are off by default in the Lab, in the game and headless. `?regroup=1` and `?saveObjective=1` turn them on.
