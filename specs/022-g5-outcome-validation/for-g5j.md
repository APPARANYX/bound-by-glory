# What G5j has to start from

Two things that came up on 2026-12-31 while this spec was under way: Ivan's idea of the drop, and the coming radio. Neither is built here. They are kept so that [G5j](https://github.com/APPARANYX/bound-by-glory/pull/905) starts from them.

## Radio that can fail

Astra's radio changes ([#1429](https://github.com/APPARANYX/bound-by-glory/pull/1429), [#1430](https://github.com/APPARANYX/bound-by-glory/pull/1430), not merged at the time of writing) end the certainty that a message arrives. 5% of them are lost. A squad without a living sergeant has no radio, and beyond 180 m nothing reaches it. Astra's principle: "the general must make decisions based on what he reasonably knows, including the possibility that his orders were never received."

| Rule                                                                       | Where it stands                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No report is not weakness, and a place nobody has seen stays unknown       | The review compares nothing without a sighting of both places                                                                                                                                                                                                                                                                                   |
| A report counts from when it was made, and the age limits stay as they are | The review reads the time it was made (`r.src`), 15 s for a squad's own state. What a runner brings after 16 s is too old for it, on purpose                                                                                                                                                                                                    |
| An order that was sent is not an operation that has begun                  | [#1420](https://github.com/APPARANYX/bound-by-glory/pull/1420) has him go by the order he sent instead of the one that arrived, which he could not know. Whether a squad is on its way he reads from its reports. `distressOf()` and `distressCourse()` still read the order that arrived (`rt.orders`). That has to go once the radio can fail |
| The counters of the radio (`rt.stats.radio*`) are for us                   | Force tactics read none of them                                                                                                                                                                                                                                                                                                                 |
| Say whether the radio was on, and compare like with like                   | Every battle of this spec was fought without the radio changes                                                                                                                                                                                                                                                                                  |

Tried together with #1420 on Twin Valleys, seed 139, 600 s: no squad swings between two orders, and no squad goes longer than 9 s without the last order sent to it. Without #1420 there are 172 swings and one squad waits 12 s.

## A drop he sizes himself

Ivan: drops "can be multiples" of 8. "He should judge how big of a drop he needs, if he needs 32 he should hold any other support until he can do that if it's a reasonable wait, almost like taking a risk, which he should be doing sometimes."

**What tells him the size.** Who holds the place, which he knows. How many contacts he has there does not tell. At 65 moments of 31 battles (the maps and seeds of G5h, today's rules), the enemy within 50 m of the weaker place when a drop would land:

| The place is      | Moments | Middle case | 3 in 4 at most | Most |
| ----------------- | ------- | ----------- | -------------- | ---- |
| nobody's yet      | 20      | 2           | 6              | 8    |
| held by the enemy | 44      | 11          | 19             | 48   |

So 16 men for a place nobody holds, and 24 to 32 for one the enemy holds. 8 are too few: with 5 to 9 of the enemy near, one squad took the place once in 7 on the fresh battles, more squads 4 times.

**What he can have.** A battle starts with 80 points and 16 men in reserve. At his first contact, about a minute in, he spends 55 points on a strafing run and a bomb. The first review comes seconds later and finds 25 points, one squad. If he bought nothing more from there on, he would have these within two minutes:

| Squads | Moments of 65 |
| ------ | ------------- |
| 1      | 47            |
| 2      | 13            |
| 3      | 6             |
| 4      | 4             |

The middle wait for 32 men is twelve minutes. Points are only half of it. The reserve grows by one man for each objective he holds every 20 s, and the fresh squads that come by road are taken from it too. So saving has to start with the battle, and 32 men are out of reach unless the reserve is bigger.

**What saving is worth.** Tried with a prototype outside the repository, on whole battles of 600 s, one side at a time, 25 points for each squad. He buys no other support until his first drop (240 s at most), and again from the moment he finds a place until the drop (120 s at most, then he goes with what he has).

| He drops                                | Side battles | Better | Worse | Same | Worth against what he does, s (range) |
| --------------------------------------- | ------------ | ------ | ----- | ---- | ------------------------------------- |
| One squad, without saving               | 45           | 14     | 10    | 21   | 24 (-102 to 148)                      |
| By need, 8 men for a place nobody holds | 41           | 20     | 17    | 4    | 9 (-213 to 213)                       |
| By need, never fewer than 16            | 56           | 24     | 22    | 10   | -16 (-188 to 126)                     |

- 16 men took a place nobody held 16 times in 19. The drop works.
- It wins nothing in the end, because the strafing, the bombs and the fresh squads he went without are worth about as much.
- In all these battles he never once had 32 men to drop.
- What did pay, over the 111 moments of [the plan](plan.md), first and fresh together: all the squads he has for the price of one. 86 s better than what he did (23 to 138), 34 better, 19 worse. There he gave up nothing else for it.

**So the question before G5j is the price.** It is a rule of the game, and Ivan's: does a drop stay 8 men for 25 points, or does one flight bring 16? With 16 for 25 the numbers above speak for G5j. With 25 for every 8 men they do not.

Also for G5j: a drop needs clear ground near the objective, not only on it. Now and then the planes fly, nobody jumps, and the points are gone. And 1 of 57 weaker places lay within range of the enemy's flak, so flak rarely decides.
