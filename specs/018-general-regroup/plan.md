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

## Two versions

The first version broke off every attack that was hopeless and waited until it had men enough to come back. It was behind today's general in 6 of 10 battles: the squads pulled out kept more of their men, but with nothing better to do they gave ground for nothing. So now he breaks off only for something better, and the squads gather for it at once.

The second version was behind in 5 of 7 with `regroup` alone. He pulled men off for a new attack while an objective of his close by was falling, and called off an attack when one squad of eight was there. Hence the conditions on squads near an objective that is short of men, and on an attack that has not been tried.

With both options it was ahead in 10 of 16 battles (seed 137, 1,200 s, sides swapped). Then 39 single decisions were each fought twice from the same moment (seeds 139 and 140), with that decision and without it:

| Six minutes later                         | Broken off, 12 | Saved, 27     |
| ----------------------------------------- | -------------- | ------------- |
| his men                                   | +0.8 ± 2.3     | -2.7 ± 2.7    |
| the enemy's men                           | +0.8 ± 4.6     | +1.8 ± 2.1    |
| lead, objectives held for so many seconds | +35 ± 83       | -83 ± 66      |
| objective still his                       |                | 17 against 15 |

Neither is proven by itself. The saves that cost most took one of two squads from an attack that stood at two to one. So now an attack that has met the enemy gives up a squad only when it is hopeless or keeps ENOUGH.

Twelve fresh battles (seed 140) went the other way, 4 ahead and 8 behind: 14 to 14 in all. The maps lost from both sides start with three squads, and there he split what he had. One squad of two left for another objective while the other stayed, and an attack of two gave one up. So now the whole attack goes or none of it, never one squad alone, and an attack of two squads gives none up.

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
