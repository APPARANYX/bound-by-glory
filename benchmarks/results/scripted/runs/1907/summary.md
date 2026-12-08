# Benchmark run #1907 · 60 seeds from `pr866-flags` (ge-defend), windows `0+600`

- **OFF** flags: `suppressionMuzzleCover=0&grenadeRifleRecovery=0` · **ON** flags: `none`
- work/spec004-soldier-lab @ 20f87b0 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/47974527703) · build v29-dev

## Verdict

**WEAK: 27 of 60 pairs changed (median first part 376.05 s); 1 of 42 counters under p 0.05 (about 2.1 by chance); casualties -4.0% (p 0.6072)**

- Under 0.05 only: loopAlerts.length 1004 to 953 (-5.1%, p 0.0192).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **33** · runtime errors off 0 / on 0 · wall time on/off x0.987 (gate 1.25)
- the 23 changed records first part at simulated second: min 168, p10 300, median 376.05, p90 548.1, max 582

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 1236 | 1187 | -0.8167 | 15 | 6 | 9 | 0.6072 |
| `usKills` | 456 | 433 | -0.3833 | 11 | 5 | 6 | 1 |
| `geKills` | 780 | 754 | -0.4333 | 17 | 6 | 11 | 0.3323 |
| `fire.total` | 42265 | 41458 | -13.45 | 22 | 7 | 15 | 0.1338 |
| `fire.hits` | 2802 | 2645 | -2.6167 | 18 | 7 | 11 | 0.4807 |
| `retreatSamples` | 55374 | 54813 | -9.35 | 19 | 7 | 12 | 0.3593 |
| `movementResolver.changes` | 106460 | 106103 | -5.95 | 20 | 10 | 10 | 1 |
| `grenades.throws` | 39 | 37 | -0.0333 | 6 | 3 | 3 | 1 |
| `grenades.bursts` | 38 | 36 | -0.0333 | 5 | 3 | 2 | 1 |
| `grenades.wounded` | 19 | 18 | -0.0167 | 4 | 3 | 1 | 0.625 |
| `grenades.casualties` | 7 | 7 | 0 | 3 | 1 | 2 | 1 |
| `grenades.suppressed` | 45 | 29 | -0.2667 | 3 | 2 | 1 | 1 |
| `grenades.friendlyWounded` | 4 | 1 | -0.05 | 1 | 0 | 1 | 1 |
| `grenades.friendlyCasualties` | 1 | 0 | -0.0167 | 1 | 0 | 1 | 1 |
| `grenades.aborted` | 6 | 8 | 0.0333 | 2 | 2 | 0 | 0.5 |
| `movementStalls.length` | 105 | 115 | 0.1667 | 7 | 5 | 2 | 0.4531 |
| `routeStalls.length` | 6 | 6 | 0 | 2 | 1 | 1 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 67 | 74 | 0.1167 | 5 | 4 | 1 | 0.375 |
| `loopAlerts.length` | 1004 | 953 | -0.85 | 19 | 4 | 15 | 0.0192 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 212 | 209 | -0.05 | 12 | 9 | 3 | 0.146 |
| `stallOutcomes.wakes` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 133 | 140 | 0.1167 | 6 | 4 | 2 | 0.6875 |
| `timeline.stalledSamples` | 766 | 843 | 1.2833 | 8 | 5 | 3 | 0.7266 |
| `timeline.stalledOnsetsRepeated` | 133 | 140 | 0.1167 | 6 | 4 | 2 | 0.6875 |
| `timeline.stalledSamplesRepeated` | 766 | 843 | 1.2833 | 8 | 5 | 3 | 0.7266 |
| `recon.orders` | 1533 | 1544 | 0.1833 | 15 | 7 | 8 | 1 |
| `recon.contacts` | 253 | 256 | 0.05 | 13 | 7 | 6 | 1 |
| `recon.noContact` | 384 | 377 | -0.1167 | 11 | 4 | 7 | 0.5488 |
| `recon.timeouts` | 250 | 248 | -0.0333 | 7 | 2 | 5 | 0.4531 |
| `recon.cancelled` | 583 | 594 | 0.1833 | 15 | 9 | 6 | 0.6072 |
| `recon.reportsDelivered` | 1148 | 1201 | 0.8833 | 12 | 6 | 6 | 1 |
| `recon.retriggerBlocked` | 734 | 734 | 0 | 13 | 6 | 7 | 1 |
| `squadPerformance.meanOverall` | 5045.499999999998 | 5046.299999999998 | 0.0133 | 19 | 9 | 10 | 1 |
| `squadPerformance.p10Overall` | 4529.699999999999 | 4530 | 0.005 | 9 | 4 | 5 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 4167.299999999999 | 4157.999999999999 | -0.155 | 14 | 6 | 8 | 0.7905 |
| `squadPerformance.meanMovement` | 5892.099999999998 | 5889.0999999999985 | -0.05 | 13 | 5 | 8 | 0.5811 |
| `squadPerformance.meanControl` | 5594.900000000001 | 5602.4 | 0.125 | 16 | 9 | 7 | 0.8036 |
| `squadPerformance.meanCohesion` | 5627.399999999999 | 5628.400000000001 | 0.0167 | 16 | 8 | 8 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

pr866-flags-0058 168 s (stress) · pr866-flags-0015 269.1 s (timeline) · pr866-flags-0030 300 s (timeline) · pr866-flags-0043 316.05 s (timeline) · pr866-flags-0003 340.05 s (timeline) · pr866-flags-0029 342 s (timeline) · pr866-flags-0035 348 s (timeline) · pr866-flags-0044 355.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1907&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec004-soldier-lab/ai_flow_live.html?bench=1907&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1907`); it opens the seed that parts earliest, and the dropdowns choose another.

