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
