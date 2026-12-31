# Plan

## Where he lost his time

Eight Twin Valleys battles of 1,200 s on the front line's head (`71e6dd92`, seeds 135 to 140, 154 and 155, both generals with `frontLine`, the game's own options), looked at every second:

- He won 25 objectives he attacked, and the next attack began in the same second 25 times.
- 21 attacks ended without the objective. After 12 of them he never attacked again, with up to 603 s left. After the others he waited 73 to 490 s, and 7 times went back to the same place.
- Each of those 21 times another objective that was not his had three of the enemy or fewer within 50 m, by the truth and not by his beliefs.
- What held him was the firefight. In four of the battles he looked 394 times for a way on during a recovery, and each time too few of his squads were out of contact.

What a look at an objective is worth, from the same battles (the men really there, counted every 10 s while he attacked elsewhere):

| What his men last saw there           | Cases | Men there | Three or fewer |
| ------------------------------------- | ----- | --------- | -------------- |
| Nobody, up to 30 s ago                | 197   | 0.7       | 92%            |
| One group, up to 30 s ago             | 535   | 14.8      | 0%             |
| One group, 2 to 5 min ago             | 85    | 11.5      | 0%             |
| One group, longer ago                 | 30    | 8.7       | 0%             |
| Several groups, up to 30 s ago        | 252   | 20.4      | 0%             |
| Nothing: nobody looked in that attack | 1,824 | 7.1       | 39%            |

`reckonedMen()` and `LOOK_S` come from this table. A place where a few are seen is not a weak one.

Trips on foot of 130 to 570 m took 1.95 m/s (22 of them, seeds 135, 138 and 140, straight from where the squad stood to the edge of the objective, stops included), and on a truck of about 440 m close to 100 s, loading included. `PACE`, `LIFT_S` come from that.

## Design

- `rt.adapter.trip()` in the world answers one question from the map: how long a way is on foot and by truck. Squares of 20 m, the ground by `terrain.moveCost`, roads by `terrain.onRoad`. Worked out once for each objective.
- `nextFrom()` reads his squads' reports, `looks` and the map, and proposes. `moveOn()` runs after `goOn()`, the owner of the step after a win, and commits through `commitPlan()` with the squads that go, as `goOn()` does. No second order path, no second choice while an attack is under way.
- `away` on the existing order starts the squad's existing `disengage` action. No new movement writer.
- Those that stay hold their ground by the rule for squads outside a departure (`axisElse`).
- The option needs `frontLine`, and does nothing where he has no rear.

## What the first versions got wrong

Battles against the general with the front line alone, seeds 136, 139, 154 and 155, each fought twice with the sides swapped:

| Version                                                | Ahead | Behind | Level | Objectives | Men lost  |
| ------------------------------------------------------ | ----- | ------ | ----- | ---------- | --------- |
| Squads break away for a minute at most                 | 3     | 3      | 2     | 30 v 34    | 535 v 476 |
| They commit until they are there, trucks near his base | 5     | 0      | 3     | 38 v 26    | 534 v 550 |

In the first one 8 of the 12 moves had not arrived after five minutes or by the end of the battle. The squads got out of the fight at 2 m/s. Then they met the enemy again 100 m on, went over to bounds of a few metres, and stayed there. And he counted on trucks for squads 500 m from any truck.

## Against the general with the front line alone

Battles of 1,200 s with the game's own options, each seed fought twice with the sides swapped. Ahead means more objectives at the end. The new seeds were fought once, after the rules were settled.

| Twin Valleys                           | Battles | Ahead | Behind | Level | Objectives | Men lost      |
| -------------------------------------- | ------- | ----- | ------ | ----- | ---------- | ------------- |
| Seeds 135, 137, 138, 140               | 8       | 4     | 1      | 3     | 35 v 29    | 563 v 532     |
| Seeds 136, 139, 154, 155               | 8       | 5     | 0      | 3     | 38 v 26    | 534 v 550     |
| New seeds 159 to 162                   | 8       | 6     | 1      | 1     | 41 v 23    | 550 v 496     |
| All of them                            | 24      | 15    | 2      | 7     | 114 v 78   | 1,647 v 1,578 |
| Two tanks a side, new seeds 159 to 162 | 8       | 3     | 2      | 3     | 33 v 31    | 622 v 574     |

It costs a few more men: 4% more over the 24. With two tanks a side it is level: no gain shown there, in eight battles only.

What he did with his time, on average in the 16 battles of the second and third row:

|                               | With     | Without  |
| ----------------------------- | -------- | -------- |
| Attacking                     | 18.4 min | 14.4 min |
| Recovering after a failed one | 1.6 min  | 5.5 min  |

## The same battle without the option

Man for man, by the digest of every tick: Twin Valleys 139 for 150 s with the front line and without, `nextMove` off, omitted, and on without the front line; Twin Valleys 140 for 330 s with the front line, `nextMove` off. On a map with one row of objectives (bocage 154, 150 s) also with both options on.
