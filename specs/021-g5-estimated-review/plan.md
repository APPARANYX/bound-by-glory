# The review on estimated marches: design and results

**Answer.** On the 30 battles where G5h counted no comparison there are now 206, in 28 of the 30. G5i has something to check.

## Design

- `estimatedReview()` in the force tactics runs beside the G5g review, at the same moment and on the same reports. It returns a record and changes nothing. The review, its rules and its counts stay as they were.
- The march is the map's own answer (`rt.adapter.trip`, [spec 020](../020-general-next-move/spec.md)) at 2 m/s, to the edge of the objective. An attack in contact needs 60 s to break off and gather, which is what it took in the [regroup](https://github.com/APPARANYX/bound-by-glory/pull/1410) battles (45 to 70 s).
- The Support Points are worked out by the review's own `fundingWindow()`, for a place that is his 5 s after the squads arrive. That is a condition, not a forecast: nothing says that they take it.
- The record is kept in `opportunityLogs[hq].estimates`, apart from the reported ones, with counters and the newest 16 comparisons.
- Constitution check: one owner, reported knowledge only, unknown stays unknown, no order path, no random draw, off unless asked for.

Nobody is asked to go: a reading for the squads of the attack, in contact or not, is the question G5h could not put. Whether they may leave is for the general's own rules, which are unchanged.

## The 30 battles of G5h again

The same maps, seeds and length, both sides. The battles are the same: 1,246 reviews, as before.

|                                      | Reported walks (G5h) | Estimated marches |
| ------------------------------------ | -------------------- | ----------------- |
| Comparisons                          | 0                    | 206               |
| Reviews with one                     | 0                    | 173 of 1,246      |
| Battles with one                     | 0 of 30              | 28 of 30          |
| Different places, by battle and side | 0                    | 70                |

Squads of the attack were in contact in 169 of the 173.

**The first count said 309, and that was wrong.** The strength of a place was rounded to three decimals before it was compared with the main objective's, which was not. Where the same enemy is seen from both, the two are equal, and rounding let the place pass as the weaker one about half the time: 103 of the 309. They are compared rounded alike now, and the regression holds a case. The numbers here are the first record with that rule applied to it. Four of the battles played again gave exactly the same.

Why the other reviews compared nothing: main objective already his 634, nothing else to take 88, opening plan 60, no squads to go 42, a squad's report too old 19, main objective reported empty 2, and in 228 no single place qualified. Of the 756 places weighed, 300 were in nobody's sight, at least 211 were not weaker than the main objective and at most 39 were too far for the time left.

| Map           | Battles | Comparisons |
| ------------- | ------- | ----------- |
| Landing       | 3       | 41          |
| Port          | 4       | 40          |
| Meeting       | 3       | 36          |
| Bocage        | 3       | 26          |
| Twin Valleys  | 6       | 22          |
| Defense       | 2       | 14          |
| Strongpoint   | 2       | 12          |
| Countryside   | 2       | 7           |
| Village       | 2       | 6           |
| Close village | 3       | 2           |

## What they say

- Going by way of the other place takes 128 s longer than going straight in the middle case, 33 s to 206 s for eight in ten.
- **Money is hardly ever the reason.** In 11 of 206 would he have been able to buy something sooner. G5g was built around that gain. In 69 he would have had the same points in the end either way.
- 19 of the places had seen an attack of his fail shortly before.

## What it means for G5i

It can start. It should check the estimates against what happened: how long the marches took, whether the place was taken, and whether the main objective fell sooner or later than after going straight. Only the way he chose can be checked in a battle. The other one needs the same battle fought twice.

Two warnings. The 206 are not independent: 70 places in 28 battles, 3 of them repeats of the others with recon flights. And a comparison on the points alone would nearly always say that it makes no difference, so G5i has to look at time and at objectives.

## Cost and equivalence

- 0.02 ms a review at the median and 9.7 ms at worst, when the way to a place is worked out for the first time. 20 ms in 700 s of battle. Off, nothing is computed.
- Twin Valleys 4 for 260 s and Meeting 132 for 90 s: the same battle man for man with the option on, off and omitted, and as on the integration branch.

## Reproduction

```
node braid/opportunity-estimates-check.cjs
node braid/opportunity-census.cjs landing:132 --with=g5Estimates=1
node braid/opportunity-census.cjs landing:132 --with=g5Estimates=1 --json > a.json
node braid/opportunity-census.cjs --merge a.json b.json
```
