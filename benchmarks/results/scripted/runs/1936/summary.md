# Benchmark run #1936 · 20 seeds from `887t-fresh-20261209` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&stableStandDown=0` · **ON** flags: `strategicInterception=0`
- work/spec005-r4-rollback-order @ 8c4430c · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48422884521) · build v29-dev

## Verdict

**MOVED: 20 of 20 pairs changed (median first part 6 s); 1 of 42 counters under p 0.05 (about 2.1 by chance), 1 under 0.0012; casualties -1.5% (p 1)**

- Clears the Bonferroni line (p < 0.0012): movementResolver.changes 100849 to 118295 (+17.3%, p 0).

## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.973 (gate 1.25)
- the 20 changed records first part at simulated second: min 5.1, p10 5.1, median 6, p90 6, max 6

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 732 | 721 | -0.55 | 18 | 9 | 9 | 1 |
| `usKills` | 358 | 330 | -1.4 | 19 | 10 | 9 | 1 |
| `geKills` | 374 | 391 | 0.85 | 18 | 10 | 8 | 0.8145 |
| `fire.total` | 22498 | 22871 | 18.65 | 19 | 11 | 8 | 0.6476 |
| `fire.hits` | 1608 | 1577 | -1.55 | 20 | 9 | 11 | 0.8238 |
| `retreatSamples` | 40421 | 34535 | -294.3 | 20 | 7 | 13 | 0.2632 |
| `movementResolver.changes` | 100849 | 118295 | 872.3 | 20 | 20 | 0 | 0 |
| `grenades.throws` | 48 | 34 | -0.7 | 13 | 7 | 6 | 1 |
| `grenades.bursts` | 48 | 34 | -0.7 | 13 | 7 | 6 | 1 |
| `grenades.wounded` | 29 | 19 | -0.5 | 8 | 4 | 4 | 1 |
| `grenades.casualties` | 6 | 10 | 0.2 | 3 | 2 | 1 | 1 |
| `grenades.suppressed` | 56 | 44 | -0.6 | 8 | 4 | 4 | 1 |
| `grenades.friendlyWounded` | 0 | 1 | 0.05 | 1 | 1 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 11 | 1 | -0.5 | 5 | 0 | 5 | 0.0625 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 3 | 13 | 0.5 | 8 | 7 | 1 | 0.0703 |
| `loopAlerts.length` | 631 | 787 | 7.8 | 19 | 14 | 5 | 0.0636 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 101 | 115 | 0.7 | 19 | 12 | 7 | 0.3593 |
| `stallOutcomes.wakes` | 2 | 6 | 0.2 | 5 | 4 | 1 | 0.375 |
| `stallOutcomes.repeats` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1090 | 1150 | 3 | 20 | 11 | 9 | 0.8238 |
| `recon.contacts` | 297 | 297 | 0 | 19 | 10 | 9 | 1 |
| `recon.noContact` | 271 | 303 | 1.6 | 14 | 11 | 3 | 0.0574 |
| `recon.timeouts` | 27 | 24 | -0.15 | 11 | 5 | 6 | 1 |
| `recon.cancelled` | 473 | 507 | 1.7 | 19 | 12 | 7 | 0.3593 |
| `recon.reportsDelivered` | 1059 | 1001 | -2.9 | 19 | 10 | 9 | 1 |
| `recon.retriggerBlocked` | 350 | 388 | 1.9 | 18 | 13 | 5 | 0.0963 |
| `squadPerformance.meanOverall` | 1615.8999999999996 | 1619.6000000000001 | 0.185 | 20 | 11 | 9 | 0.8238 |
| `squadPerformance.p10Overall` | 1494.2 | 1492.6999999999998 | -0.075 | 11 | 6 | 5 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1260.3999999999999 | 1286.9 | 1.325 | 20 | 13 | 7 | 0.2632 |
| `squadPerformance.meanMovement` | 1995.6999999999998 | 1995.7000000000003 | 0 | 14 | 7 | 7 | 1 |
| `squadPerformance.meanControl` | 1853.8000000000002 | 1825.0999999999997 | -1.435 | 20 | 6 | 14 | 0.1153 |
| `squadPerformance.meanCohesion` | 1815.4 | 1792.2999999999997 | -1.155 | 19 | 6 | 13 | 0.1671 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

887t-fresh-20261209-0005 5.1 s (timeline) · 887t-fresh-20261209-0008 5.1 s (timeline) · 887t-fresh-20261209-0009 5.1 s (timeline) · 887t-fresh-20261209-0011 5.1 s (timeline) · 887t-fresh-20261209-0014 5.1 s (timeline) · 887t-fresh-20261209-0015 5.1 s (timeline) · 887t-fresh-20261209-0020 5.1 s (timeline) · 887t-fresh-20261209-0001 6 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1936&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec005-r4-rollback-order/ai_flow_live.html?bench=1936&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1936`); it opens the seed that parts earliest, and the dropdowns choose another.

