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

- `frontLine()` reads the objectives, his beliefs of their owners and his base. An objective lies between two others when the way over it is no longer than a right angle there makes it (`BETWEEN` 1.05, the squares of the two parts over the square of the whole). On a map with one row of objectives, and no base among them, none is ever behind the line, and the option does nothing (see below).
- `postGuards()` runs at each decision before the plan is judged. It writes `P.garrison`, which was there, and nothing else. No second order path.
- `fillEffort()`, the one owner of the main effort, takes in who is left. `openWay()` asks what `sendToFree()` asks of the way to an empty objective.
- FR-004 has no new constant: 1.5 men is `LOSING / 2` of 20 men.

## Against today's general

Battles of 1,200 s with the game's own options, each seed fought twice with the sides swapped. Ahead means more objectives at the end. The seeds marked fresh were fought once, after the rules were settled.

| Twin Valleys                                    | Battles | Ahead | Behind | Level | Objectives | Men lost      |
| ----------------------------------------------- | ------- | ----- | ------ | ----- | ---------- | ------------- |
| First version, without FR-004, seeds 135 to 138 | 8       | 3     | 3      | 2     | 32 v 32    | 476 v 538     |
| Seeds 135 to 138                                | 8       | 5     | 0      | 3     | 38 v 26    | 457 v 578     |
| Fresh seeds 139, 140, 154, 155                  | 8       | 4     | 1      | 3     | 35 v 29    | 463 v 464     |
| Two tanks a side, seeds 136, 139, 154, 155      | 8       | 4     | 3      | 1     | 36 v 28    | 594 v 631     |
| All but the first version                       | 24      | 13    | 4      | 7     | 109 v 83   | 1,514 v 1,673 |

The first version showed that the men now came, and that he called a big attack off after the losses of a small one. FR-004 came from that.

At first the option worked on maps with one row of objectives too: one guard for each, and all others in the attack.

| One row of objectives                                                                 | Battles | Ahead | Behind | Objectives | Men lost  |
| ------------------------------------------------------------------------------------- | ------- | ----- | ------ | ---------- | --------- |
| Countryside and meeting 135 and 136, urban village, bocage, polders and station 135   | 16      | 11    | 5      | 34 v 14    | 798 v 907 |
| Fresh: meeting, urban town, ardennes, desert, landing, tuscany, port and crossing 154 | 16      | 8     | 8      | 23 v 25    | 780 v 678 |
| Fresh, two tanks a side: bocage and urban village 154, meeting and polders 155        | 8       | 2     | 6      | 6 v 18     | 361 v 324 |

The fresh seeds showed no gain, and with tanks it lost. There is no rear on these maps to take men from: what joined the attack was the second squad at an objective in the fight. So he has no front line there now, and does as he did. Battles with the option on are the same as on the base, man for man: polders, urban village, meeting and bocage 154 for 600 s, and ardennes, countryside, crossing, polders, station and urban village 155 for 150 s.

## The rear with the option on

Twin Valleys, seeds 135, 137, 139 and 154, counted as at the top. Both sides without the option, then both with it:

|                                  | Without | With |
| -------------------------------- | ------- | ---- |
| At a quiet objective, on average | 20      | 8    |
| Of these, told to stay there     | 17      | 5    |
| In the attack from 5:00 to 10:00 | 24      | 49   |
