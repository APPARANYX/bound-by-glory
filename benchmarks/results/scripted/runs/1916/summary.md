# Benchmark run #1916 · 60 seeds from `spec004-s1-cover-settle` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&soldierCover=0&postureFireSettle=0` · **ON** flags: `strategicInterception=0`
- work/cover-bound-planted-rise @ af446ce · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48110559799) · build v29-dev

## Verdict

**WEAK: 60 of 60 pairs changed (median first part 162.525 s); 1 of 42 counters under p 0.05 (about 2.1 by chance); casualties -1.1% (p 0.2976)**

- Under 0.05 only: recon.retriggerBlocked 1049 to 981 (-6.5%, p 0.0293).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.011 (gate 1.25)
- the 60 changed records first part at simulated second: min 107.1, p10 123, median 162.525, p90 217.05, max 259.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2135 | 2112 | -0.3833 | 59 | 25 | 34 | 0.2976 |
| `usKills` | 855 | 784 | -1.1833 | 55 | 20 | 35 | 0.0581 |
| `geKills` | 1280 | 1328 | 0.8 | 55 | 28 | 27 | 1 |
| `fire.total` | 65056 | 60564 | -74.8667 | 60 | 24 | 36 | 0.155 |
| `fire.hits` | 4850 | 4621 | -3.8167 | 57 | 21 | 36 | 0.0627 |
| `retreatSamples` | 109680 | 111543 | 31.05 | 60 | 33 | 27 | 0.519 |
| `movementResolver.changes` | 306093 | 301459 | -77.2333 | 60 | 28 | 32 | 0.6989 |
| `grenades.throws` | 96 | 122 | 0.4333 | 33 | 20 | 13 | 0.2962 |
| `grenades.bursts` | 96 | 122 | 0.4333 | 33 | 20 | 13 | 0.2962 |
| `grenades.wounded` | 60 | 70 | 0.1667 | 17 | 8 | 9 | 1 |
| `grenades.casualties` | 23 | 23 | 0 | 11 | 5 | 6 | 1 |
| `grenades.suppressed` | 183 | 174 | -0.15 | 23 | 10 | 13 | 0.6776 |
| `grenades.friendlyWounded` | 0 | 4 | 0.0667 | 3 | 3 | 0 | 0.25 |
| `grenades.friendlyCasualties` | 0 | 2 | 0.0333 | 1 | 1 | 0 | 1 |
| `grenades.aborted` | 16 | 21 | 0.0833 | 11 | 7 | 4 | 0.5488 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 14 | 11 | -0.05 | 13 | 4 | 9 | 0.2668 |
| `loopAlerts.length` | 1860 | 1858 | -0.0333 | 58 | 30 | 28 | 0.8957 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 323 | 313 | -0.1667 | 52 | 26 | 26 | 1 |
| `stallOutcomes.wakes` | 11 | 8 | -0.05 | 12 | 5 | 7 | 0.7744 |
| `stallOutcomes.repeats` | 3 | 1 | -0.0333 | 2 | 0 | 2 | 0.5 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3556 | 3465 | -1.5167 | 58 | 24 | 34 | 0.237 |
| `recon.contacts` | 830 | 854 | 0.4 | 57 | 32 | 25 | 0.427 |
| `recon.noContact` | 840 | 803 | -0.6167 | 48 | 18 | 30 | 0.1114 |
| `recon.timeouts` | 120 | 124 | 0.0667 | 40 | 19 | 21 | 0.8746 |
| `recon.cancelled` | 1684 | 1621 | -1.05 | 59 | 28 | 31 | 0.7948 |
| `recon.reportsDelivered` | 3464 | 3659 | 3.25 | 60 | 35 | 25 | 0.2451 |
| `recon.retriggerBlocked` | 1049 | 981 | -1.1333 | 48 | 16 | 32 | 0.0293 |
| `squadPerformance.meanOverall` | 4856.200000000001 | 4838.399999999999 | -0.2967 | 57 | 21 | 36 | 0.0627 |
| `squadPerformance.p10Overall` | 4470.900000000001 | 4469.3 | -0.0267 | 38 | 20 | 18 | 0.8714 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3803 | 3751.7999999999993 | -0.8533 | 59 | 23 | 36 | 0.1175 |
| `squadPerformance.meanMovement` | 5986.600000000001 | 5986.4000000000015 | -0.0033 | 36 | 17 | 19 | 0.8679 |
| `squadPerformance.meanControl` | 5549.6 | 5539.999999999998 | -0.16 | 60 | 24 | 36 | 0.155 |
| `squadPerformance.meanCohesion` | 5397.700000000001 | 5392.699999999998 | -0.0833 | 60 | 28 | 32 | 0.6989 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

spec004-s1-cover-settle-0018 107.1 s (timeline) · spec004-s1-cover-settle-0059 112.05 s (timeline) · spec004-s1-cover-settle-0055 115.05 s (timeline) · spec004-s1-cover-settle-0050 119.1 s (timeline) · spec004-s1-cover-settle-0031 122.1 s (timeline) · spec004-s1-cover-settle-0052 123 s (timeline) · spec004-s1-cover-settle-0035 124.05 s (timeline) · spec004-s1-cover-settle-0032 127.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1916&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/cover-bound-planted-rise/ai_flow_live.html?bench=1916&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1916`); it opens the seed that parts earliest, and the dropdowns choose another.

