# Plan

Written before the first battle. Results are added below and change nothing above them.

## The battles

The code of #1434 at `251e4b5e`, 1,200 s, two trucks a side, anti-aircraft guns with the headquarters' memory of them, everything else as the page sets it. Seeds from 183 up, never used before.

| Map                                   | Seeds      | Why                                                      |
| ------------------------------------- | ---------- | -------------------------------------------------------- |
| meeting                               | 183 to 190 | the drops did not pay there in spec 023, so it gets more |
| countryside                           | 183 to 188 | the usual open battle                                    |
| village, strongpoint, defense         | 183 to 187 | one side attacks a prepared one                          |
| twin-valleys                          | 183 to 187 | the largest, eight squads a side                         |
| bocage, urban-town, landing, crossing | 183 to 186 | never tried with the drops                               |

50 battles, each fought four times: `none`, `both`, `us`, `ge`.

They were begun on `2cadfd61`. After 20 of the 200 the game itself changed: #1423 to #1432 were merged, with a radio that can fail, new rules of sight and close combat. Those 20 were thrown away unjudged, and all 200 are fought on the game as it is now. Seeds and marks are the same.

## The marks

The first three and the fifth compare `both` with `none`, all battles together. They are the [marks for every slice](https://github.com/APPARANYX/bound-by-glory/pull/905#issuecomment-8056982906) of the generals.

| Mark                                            | Passed when                                                                                                                                 |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Captures                                        | 0.90 of those without G5, or more                                                                                                           |
| Men lost                                        | 1.10 of those without, or less                                                                                                              |
| Time in long stalls (90 s and more on one axis) | 1.10 of that without, or less                                                                                                               |
| Changes of mind                                 | at most 2 more main efforts that go A, B, A within 90 s, and at most 2 more orders that go A, B, A within 10 s                              |
| His gain                                        | with G5 on one side: objective-seconds against the same battle without, and the whole 95% range above 0. Battles are drawn again, not sides |
| No map is worse                                 | no map whose whole 95% range is below 0                                                                                                     |
| Flights                                         | none under 16 men or over 32, and every squad that landed gets an order                                                                     |
| Errors                                          | none                                                                                                                                        |
| Records                                         | steps a to i change no battle, on each of the ten maps                                                                                      |
| Without fresh squads                            | the battle with G5 is the battle without, on two maps                                                                                       |
| Speed                                           | a step of the battle takes at most 1.05 times as long, measured alone on the machine                                                        |

Shown but no mark: how the time objectives are held is split between the sides, with and without, for each map. If G5 makes an attack map one-sided, Ivan decides whether that is wanted.

If a mark is failed, G5 stays off and the cause is looked for in a slice of its own.

## The result (2027-01-01)

**Three of the eleven marks are failed, so G5 stays off.** It wins battles: against the same enemy without it, a side is 540 objective-seconds better off in a battle of 1,200 s. But more men are lost than the mark allows, the generals change their minds more often, and a step of the battle takes longer.

| Mark                                 | Without G5 | With G5                                                                                                    |            |
| ------------------------------------ | ---------- | ---------------------------------------------------------------------------------------------------------- | ---------- |
| Captures                             | 223        | 239 (1.07)                                                                                                 | passed     |
| **Men lost**                         | 4,520      | 5,255 (**1.16**, mark 1.10)                                                                                | **failed** |
| Time in long stalls                  | 1          | 0.96                                                                                                       | passed     |
| **Main efforts A, B, A within 90 s** | 5          | **11** (mark 7)                                                                                            | **failed** |
| Orders A, B, A within 10 s           | 20         | 21                                                                                                         | passed     |
| His gain, objective-seconds          |            | +540 (307 to 791); of 100 sides 43 better, 18 worse, 39 the same                                           | passed     |
| No map is worse                      |            | none has all of its range below 0                                                                          | passed     |
| Flights                              |            | 128 asked for, 127 flown, 16 men in 114 and 24 in 14, every landed squad got its order; 112 took the place | passed     |
| Errors                               | 0          | 0                                                                                                          | passed     |
| Records                              |            | the same battle on each of the ten maps                                                                    | passed     |
| Without fresh squads                 |            | the same battle on meeting 183 and countryside 183, no flight                                              | passed     |
| **Speed, ms a step**                 | 9.98       | 10.87 (**1.09**, mark 1.05)                                                                                | **failed** |

Gain by map and by the side that has G5, the other without; 95% range. Share: of the time objectives are held, the Americans' without G5 and with it on both sides.

| Map          | Americans                  | Germans               | Both together        | Men lost | Share         |
| ------------ | -------------------------- | --------------------- | -------------------- | -------- | ------------- |
| bocage       | -81 (-1815 to 1571)        | +1030 (-150 to 3105)  | +474 (-610 to 1559)  | 1.40     | 65% to 46%    |
| countryside  | -458 (-1528 to 681)        | +1163 (222 to 2215)   | +353 (29 to 677)     | 1.07     | 40% to 38%    |
| crossing     | +1802 (-648 to 4445)       | +1116 (-2058 to 3739) | +1459 (1220 to 1699) | 1.21     | 59% to 81%    |
| defense      | +928 (284 to 1802)         | 0                     | +464 (142 to 901)    | 1.12     | 7% to 12%     |
| **landing**  | **-4250 (-5016 to -3456)** | +3858 (1855 to 5860)  | -196 (-885 to 493)   | 1.15     | **89% to 9%** |
| meeting      | -68 (-368 to 186)          | +321 (-52 to 788)     | +127 (-129 to 385)   | 1.10     | 75% to 74%    |
| strongpoint  | +1896 (-148 to 3890)       | 0                     | +948 (-74 to 1945)   | 1.17     | 15% to 31%    |
| twin-valleys | +180 (-378 to 918)         | +588 (164 to 1012)    | +384 (-63 to 821)    | 1.05     | 51% to 49%    |
| urban-town   | +75 (0 to 225)             | +1321 (410 to 2232)   | +698 (205 to 1191)   | 1.02     | 58% to 44%    |
| village      | +2056 (-30 to 4142)        | 0                     | +1028 (-15 to 2071)  | 1.56     | 15% to 34%    |

### What is behind the three failed marks

- **Men lost.** About the same number of men came (11,080 without, 11,176 with). Most of the rise is on village, strongpoint and bocage: attacks that stood still without the flight, and are now fought. In village 185 and 186 and strongpoint 185 and 186 captures went from 0 to 2 up to 2 to 4, and the men lost about doubled.
- **Changes of mind.** Looked into in two of the eight battles with more of them (village 183, defense 185): a side that holds all three places moves the one it guards, as a fresh squad comes in or the enemy is believed elsewhere. No attack was broken off there. The other six are not looked into.
- **Speed.** Four battles of 420 s, each twice with and twice without, nothing else running: countryside 183 1.21, village 184 1.55, meeting 185 0.89, twin-valleys 183 1.01 (no flight there). The records alone, where the battle stays the same, cost 1.03. So most of it is the battle that becomes another one, with more men in the fight. The mark does not make that difference, so it is failed.

### What no mark caught: the landing

With the flights the Americans lose the landing they win without them, in all four battles, and the average over both sides hides it. They fly 16 men to A after about 40 s and take it. Without the flight they have B after two minutes in all four battles. With it they have B by then in one (186), and lose it again. In all four the main effort then counts as spent within five minutes (at B, in 186 at C), he falls back on the place the flight won, and the squads from the beach are ordered back (followed man by man in 185). In none of the four without the flight does that happen in the first five minutes. That the 16 men are missing from the reserve explains little: given back to him, he was better off in three of four, and still far behind.

### The contract of G5, line by line

From the [plan of the generals](https://github.com/APPARANYX/bound-by-glory/pull/905#issuecomment-8056982906).

| Line                                                                                                                         | Answer                                                                                                                                                                              |
| ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A strongpoint is known from terrain and fresh reports, never from the map's name                                             | passed: steps a and b, as a record                                                                                                                                                  |
| Going round or containing a strongpoint while a cheaper way is open; 80% of the eligible cases; one squad at most to contain | **not built** in the live game. Steps c to i recorded and compared it, and [step i](../022-g5-outcome-validation/plan.md) found that going to the weaker place first pays no better |
| Every exception shows its evidence                                                                                           | not applicable, as nothing is bypassed                                                                                                                                              |
| The marks for every slice                                                                                                    | three failed, above                                                                                                                                                                 |
| What took its place: he sizes his drops (step j)                                                                             | works, pays, fails three marks                                                                                                                                                      |

### What follows

G5 stays off. The next slice would change two things: a place won by a flight does not end the attack on the ground, and no flight while his landed squads still fight for the beach. It needs battles of its own on fresh seeds, and these 50 again cannot be the proof.
