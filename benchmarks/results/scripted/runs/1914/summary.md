# Benchmark run #1914 · 60 seeds from `spec004-s1-cover-settle` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&soldierCover=0&postureFireSettle=0` · **ON** flags: `strategicInterception=0`
- work/cover-bound-planted-rise @ af446ce · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48110492452) · build v29-dev

## Verdict

**WEAK: 60 of 60 pairs changed (median first part 216.525 s); 1 of 42 counters under p 0.05 (about 2.1 by chance); casualties -2.7% (p 0.7914)**

- Under 0.05 only: geKills 1352 to 1233 (-8.8%, p 0.0163).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.049 (gate 1.25)
- the 60 changed records first part at simulated second: min 172.05, p10 186, median 216.525, p90 239.1, max 258

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2252 | 2191 | -1.0167 | 57 | 30 | 27 | 0.7914 |
| `usKills` | 900 | 958 | 0.9667 | 53 | 32 | 21 | 0.169 |
| `geKills` | 1352 | 1233 | -1.9833 | 57 | 19 | 38 | 0.0163 |
| `fire.total` | 69902 | 68294 | -26.8 | 60 | 26 | 34 | 0.3663 |
| `fire.hits` | 5100 | 4958 | -2.3667 | 60 | 30 | 30 | 1 |
| `retreatSamples` | 96283 | 100340 | 67.6167 | 59 | 34 | 25 | 0.2976 |
| `movementResolver.changes` | 404582 | 409592 | 83.5 | 60 | 31 | 29 | 0.8974 |
| `grenades.throws` | 84 | 88 | 0.0667 | 38 | 19 | 19 | 1 |
| `grenades.bursts` | 84 | 88 | 0.0667 | 38 | 19 | 19 | 1 |
| `grenades.wounded` | 53 | 77 | 0.4 | 26 | 14 | 12 | 0.845 |
| `grenades.casualties` | 17 | 26 | 0.15 | 17 | 9 | 8 | 1 |
| `grenades.suppressed` | 130 | 139 | 0.15 | 32 | 14 | 18 | 0.5966 |
| `grenades.friendlyWounded` | 1 | 3 | 0.0333 | 4 | 3 | 1 | 0.625 |
| `grenades.friendlyCasualties` | 0 | 1 | 0.0167 | 1 | 1 | 0 | 1 |
| `grenades.aborted` | 23 | 14 | -0.15 | 15 | 5 | 10 | 0.3018 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 61 | 47 | -0.2333 | 41 | 17 | 24 | 0.3489 |
| `loopAlerts.length` | 2777 | 2873 | 1.6 | 57 | 33 | 24 | 0.2892 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 450 | 465 | 0.25 | 55 | 28 | 27 | 1 |
| `stallOutcomes.wakes` | 11 | 14 | 0.05 | 14 | 8 | 6 | 0.7905 |
| `stallOutcomes.repeats` | 5 | 3 | -0.0333 | 7 | 2 | 5 | 0.4531 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1608 | 1586 | -0.3667 | 53 | 25 | 28 | 0.7838 |
| `recon.contacts` | 146 | 129 | -0.2833 | 44 | 21 | 23 | 0.8804 |
| `recon.noContact` | 969 | 985 | 0.2667 | 50 | 28 | 22 | 0.4799 |
| `recon.timeouts` | 15 | 12 | -0.05 | 14 | 7 | 7 | 1 |
| `recon.cancelled` | 428 | 418 | -0.1667 | 52 | 22 | 30 | 0.3317 |
| `recon.reportsDelivered` | 642 | 528 | -1.9 | 50 | 24 | 26 | 0.8877 |
| `recon.retriggerBlocked` | 1360 | 1347 | -0.2167 | 52 | 22 | 30 | 0.3317 |
| `squadPerformance.meanOverall` | 4653.799999999999 | 4644.400000000001 | -0.1567 | 59 | 26 | 33 | 0.435 |
| `squadPerformance.p10Overall` | 4451 | 4446.5 | -0.075 | 30 | 13 | 17 | 0.5847 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3467.0000000000005 | 3439.7000000000003 | -0.455 | 60 | 23 | 37 | 0.0925 |
| `squadPerformance.meanMovement` | 5973.800000000002 | 5975.499999999998 | 0.0283 | 44 | 26 | 18 | 0.2912 |
| `squadPerformance.meanControl` | 5249.100000000001 | 5259.300000000003 | 0.17 | 60 | 28 | 32 | 0.6989 |
| `squadPerformance.meanCohesion` | 5350.499999999999 | 5364.2 | 0.2283 | 58 | 29 | 29 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

spec004-s1-cover-settle-0032 172.05 s (timeline) · spec004-s1-cover-settle-0021 176.1 s (timeline) · spec004-s1-cover-settle-0005 178.05 s (timeline) · spec004-s1-cover-settle-0018 184.05 s (timeline) · spec004-s1-cover-settle-0052 184.05 s (timeline) · spec004-s1-cover-settle-0060 186 s (timeline) · spec004-s1-cover-settle-0017 187.05 s (timeline) · spec004-s1-cover-settle-0031 187.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1914&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/cover-bound-planted-rise/ai_flow_live.html?bench=1914&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1914`); it opens the seed that parts earliest, and the dropdowns choose another.

