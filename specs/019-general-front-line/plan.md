# Plan

## Who sat in the rear

Eight Twin Valleys battles of 1,200 s on the base (`f7d925ff`, seeds 135 to 140, 154 and 155, the game's own options), looked at every 10 s from 180 s on, both sides. A quiet objective is one of his with no enemy within 200 m, by the truth and not by his beliefs. Of the 71 men a side had on average, 21 were at one:

| What they did there                             | Men |
| ----------------------------------------------- | --- |
| The first squad that held it, until it was lost | 13  |
| More squads, told to stay as well               | 4   |
| Fresh squads and others on their way through    | 4   |

The home villages (A and C, D and F) were lost once in 32. Nearly all the fighting was over B and E.

Two rules put them there. An objective keeps the squad that took it for as long as it is his. And an attack under way takes in another squad only until it has `EFFORT_SHARE` of the men, and only when a squad has reported a walk from there to the objective: in four battles of 600 s (Twin Valleys 135 and 137, meeting 137, countryside 137) one of 497 reviews of a squad outside the attack took it in, and most of the rest failed for want of that report.

## Design

- `frontLine()` reads the objectives, his beliefs of their owners and his base. An objective lies between two others when the way over it is no longer than a right angle there makes it (`BETWEEN` 1.05, the squares of the two parts over the square of the whole). On a map with one row of objectives none is ever behind the line, and only the rest of the option applies.
- `postGuards()` runs at each decision before the plan is judged. It writes `P.garrison`, which was there, and nothing else. No second order path.
- `fillEffort()`, the one owner of the main effort, takes in who is left. `openWay()` asks what `sendToFree()` asks of the way to an empty objective.
- FR-004 has no new constant: 1.5 men is `LOSING / 2` of 20 men.
