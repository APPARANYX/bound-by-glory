# Plan

## What he can know

A squad used to report one enemy and never how many. In the [paper study](https://github.com/APPARANYX/bound-by-glory/pull/1405) one reported group stood for some 27 men, and what he believed hardly told a hopeless attack from a good one: 43% of his attacks at one reported group succeeded, 34% at three.

His men know more. Counted from what they have seen themselves in the last 10 s, in 13 development battles (seeds 132 to 134 and 4, 900 s), the most they saw at one time in 30 s follows what really stood within 100 m of the objective: about 8 men and 1.2 more for each one seen, correlation 0.68. So he reckons 10 and one for each man seen. How many of his attacks took the objective within three minutes, by his men there against that reckoning:

| His men for each enemy he reckons | Attacks that succeeded |
| --- | --- |
| under 0.35 | 6% of 36 |
| 0.35 to 0.5 | 25% of 44 |
| 0.5 to 0.75 | 38% of 74 |
| 0.75 to 1.5 | 50% of 111 |
| 1.5 and more | 79% of 76 |

Under 0.4 for 10 s it was 6% of 87 moments, one in eight of all. It made no difference that more squads of his were on their way (3% of 37). Hence HOPELESS 0.4, on the men there and nobody else, and ENOUGH 1.5.

The same count at an objective he holds, where an enemy is seen: with under three quarters as many men as he reckons it was lost within three minutes in 36% of 394 moments, with more in 7% of 1,135. Hence SHORT 0.75.

## Where it goes

- `enemiesSeen()` in `post/tactics.js` adds one field to the sitrep that is sent anyway, so no message and no random number is added. `braid.js` keeps it with the report.
- `countUpdate()`, `reckoned()` and `oddsAt()` in the force: the counts live on the force's ledger. A squad on its way out says nothing about who is there, and nobody seen counts only from where the squad has the objective in view on the map.
- `hopelessUpdate()` writes the ledger's ordinary record of a culminated axis. `planBroken()`, `commitPlan()` and the arbiter go on from there as after any failed attack. There is no second way to end or to choose an attack.
- `rallyCommit()` changes only where the squads of a broken-off attack hold: `P.holdAt`, which `holdGround()` already orders. The order carries `away`, and the squad's own `disengage` action, which it already uses when its attack culminates, takes it there. No new movement.
- `axisCulminated()` asks `menEnough()` when the record says hopeless. `fillEffort()` takes squads until ENOUGH when an attack begins from a recovery.
- `saveObjectives()` uses the errand of freeObjective, which already has one owner for a squad that holds an objective, and is never part of an attack.

## Rollback

Both options are off by default in the Lab, in the game and headless. `?regroup=1` and `?saveObjective=1` turn them on.
