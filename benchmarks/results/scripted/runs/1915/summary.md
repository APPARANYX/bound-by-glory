# Benchmark run #1915 · 60 seeds from `spec004-s1-cover-settle` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&soldierCover=0&postureFireSettle=0` · **ON** flags: `strategicInterception=0`
- work/cover-bound-planted-rise @ af446ce · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48110522757) · build v29-dev

## Verdict

**QUIET: 60 of 60 pairs changed (median first part 155.55 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties -2.5% (p 0.4188)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.005 (gate 1.25)
- the 60 changed records first part at simulated second: min 92.1, p10 123, median 155.55, p90 196.05, max 260.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2131 | 2077 | -0.9 | 55 | 24 | 31 | 0.4188 |
| `usKills` | 1090 | 1079 | -0.1833 | 56 | 26 | 30 | 0.6889 |
| `geKills` | 1041 | 998 | -0.7167 | 58 | 26 | 32 | 0.5118 |
| `fire.total` | 68939 | 66118 | -47.0167 | 60 | 22 | 38 | 0.0519 |
| `fire.hits` | 4790 | 4864 | 1.2333 | 58 | 33 | 25 | 0.3581 |
| `retreatSamples` | 127864 | 122642 | -87.0333 | 60 | 29 | 31 | 0.8974 |
| `movementResolver.changes` | 306440 | 310520 | 68 | 60 | 34 | 26 | 0.3663 |
| `grenades.throws` | 60 | 77 | 0.2833 | 29 | 15 | 14 | 1 |
| `grenades.bursts` | 60 | 77 | 0.2833 | 29 | 15 | 14 | 1 |
| `grenades.wounded` | 44 | 67 | 0.3833 | 13 | 8 | 5 | 0.5811 |
| `grenades.casualties` | 15 | 22 | 0.1167 | 10 | 6 | 4 | 0.7539 |
| `grenades.suppressed` | 105 | 141 | 0.6 | 19 | 10 | 9 | 1 |
| `grenades.friendlyWounded` | 4 | 0 | -0.0667 | 3 | 0 | 3 | 0.25 |
| `grenades.friendlyCasualties` | 1 | 0 | -0.0167 | 1 | 0 | 1 | 1 |
| `grenades.aborted` | 11 | 7 | -0.0667 | 7 | 4 | 3 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 12 | 12 | 0 | 17 | 8 | 9 | 1 |
| `loopAlerts.length` | 1793 | 1892 | 1.65 | 59 | 32 | 27 | 0.6029 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 328 | 336 | 0.1333 | 54 | 27 | 27 | 1 |
| `stallOutcomes.wakes` | 8 | 9 | 0.0167 | 13 | 7 | 6 | 1 |
| `stallOutcomes.repeats` | 2 | 1 | -0.0167 | 2 | 1 | 1 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3247 | 3174 | -1.2167 | 58 | 27 | 31 | 0.694 |
| `recon.contacts` | 800 | 764 | -0.6 | 55 | 25 | 30 | 0.5901 |
| `recon.noContact` | 835 | 849 | 0.2333 | 51 | 24 | 27 | 0.7798 |
| `recon.timeouts` | 122 | 105 | -0.2833 | 36 | 15 | 21 | 0.405 |
| `recon.cancelled` | 1429 | 1402 | -0.45 | 59 | 28 | 31 | 0.7948 |
| `recon.reportsDelivered` | 2956 | 2793 | -2.7167 | 59 | 30 | 29 | 1 |
| `recon.retriggerBlocked` | 1017 | 1019 | 0.0333 | 52 | 23 | 29 | 0.4885 |
| `squadPerformance.meanOverall` | 4833.799999999999 | 4820.2 | -0.2267 | 59 | 23 | 36 | 0.1175 |
| `squadPerformance.p10Overall` | 4474.4 | 4461.499999999999 | -0.215 | 36 | 16 | 20 | 0.6177 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3734.7000000000007 | 3747.300000000001 | 0.21 | 59 | 32 | 27 | 0.6029 |
| `squadPerformance.meanMovement` | 5988.200000000002 | 5988.000000000003 | -0.0033 | 27 | 12 | 15 | 0.7011 |
| `squadPerformance.meanControl` | 5570.500000000001 | 5545.299999999999 | -0.42 | 59 | 24 | 35 | 0.1925 |
| `squadPerformance.meanCohesion` | 5437.799999999999 | 5407.800000000001 | -0.5 | 57 | 22 | 35 | 0.1112 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

spec004-s1-cover-settle-0054 92.1 s (timeline) · spec004-s1-cover-settle-0004 108 s (timeline) · spec004-s1-cover-settle-0049 117 s (timeline) · spec004-s1-cover-settle-0036 120 s (timeline) · spec004-s1-cover-settle-0056 120 s (timeline) · spec004-s1-cover-settle-0006 123 s (timeline) · spec004-s1-cover-settle-0042 123 s (timeline) · spec004-s1-cover-settle-0011 125.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1915&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/cover-bound-planted-rise/ai_flow_live.html?bench=1915&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1915`); it opens the seed that parts earliest, and the dropdowns choose another.

