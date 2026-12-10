# Benchmark run #1939 · 60 seeds from `887t-fresh-20261209` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&stableStandDown=0` · **ON** flags: `strategicInterception=0`
- work/spec005-r4-release-reorder-fix @ a91da30 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48498996614) · build v29-dev

## Verdict

**MOVED: 60 of 60 pairs changed (median first part 6 s); 6 of 42 counters under p 0.05 (about 2.1 by chance), 2 under 0.0012; casualties +9.0% (p 0.1175)**

- Clears the Bonferroni line (p < 0.0012): movementResolver.changes 314181 to 282586 (-10.1%, p 0); retreatSamples 114674 to 136383 (+18.9%, p 0.0011).
- Under 0.05 only: squadPerformance.meanCohesion 5412.6 to 5510.999999999998 (+1.8%, p 0.0054); squadPerformance.meanMission 3788.1999999999994 to 3714.7000000000003 (-1.9%, p 0.0273); squadPerformance.meanMovement 5987.300000000002 to 5989.500000000001 (+0.0%, p 0.0436); recon.noContact 817 to 861 (+5.4%, p 0.0488).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.008 (gate 1.25)
- the 60 changed records first part at simulated second: min 4.05, p10 6, median 6, p90 7.05, max 7.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2244 | 2445 | 3.35 | 59 | 36 | 23 | 0.1175 |
| `usKills` | 1047 | 1181 | 2.2333 | 57 | 34 | 23 | 0.1849 |
| `geKills` | 1197 | 1264 | 1.1167 | 59 | 33 | 26 | 0.435 |
| `fire.total` | 67589 | 69406 | 30.2833 | 60 | 33 | 27 | 0.519 |
| `fire.hits` | 5120 | 5679 | 9.3167 | 60 | 38 | 22 | 0.0519 |
| `retreatSamples` | 114674 | 136383 | 361.8167 | 60 | 43 | 17 | 0.0011 |
| `movementResolver.changes` | 314181 | 282586 | -526.5833 | 60 | 13 | 47 | 0 |
| `grenades.throws` | 126 | 128 | 0.0333 | 33 | 15 | 18 | 0.7283 |
| `grenades.bursts` | 126 | 128 | 0.0333 | 33 | 15 | 18 | 0.7283 |
| `grenades.wounded` | 89 | 100 | 0.1833 | 25 | 12 | 13 | 1 |
| `grenades.casualties` | 30 | 40 | 0.1667 | 22 | 11 | 11 | 1 |
| `grenades.suppressed` | 187 | 221 | 0.5667 | 26 | 13 | 13 | 1 |
| `grenades.friendlyWounded` | 1 | 4 | 0.05 | 5 | 4 | 1 | 0.375 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 23 | 24 | 0.0167 | 18 | 11 | 7 | 0.4807 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 19 | 9 | -0.1667 | 18 | 7 | 11 | 0.4807 |
| `loopAlerts.length` | 2000 | 2153 | 2.55 | 53 | 27 | 26 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 387 | 339 | -0.8 | 56 | 25 | 31 | 0.5044 |
| `stallOutcomes.wakes` | 5 | 9 | 0.0667 | 13 | 9 | 4 | 0.2668 |
| `stallOutcomes.repeats` | 2 | 3 | 0.0167 | 5 | 3 | 2 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3422 | 3378 | -0.7333 | 57 | 29 | 28 | 1 |
| `recon.contacts` | 858 | 791 | -1.1167 | 59 | 25 | 34 | 0.2976 |
| `recon.noContact` | 817 | 861 | 0.7333 | 44 | 29 | 15 | 0.0488 |
| `recon.timeouts` | 117 | 114 | -0.05 | 37 | 20 | 17 | 0.7428 |
| `recon.cancelled` | 1565 | 1543 | -0.3667 | 58 | 25 | 33 | 0.3581 |
| `recon.reportsDelivered` | 3241 | 3012 | -3.8167 | 59 | 26 | 33 | 0.435 |
| `recon.retriggerBlocked` | 1057 | 1097 | 0.6667 | 52 | 32 | 20 | 0.1263 |
| `squadPerformance.meanOverall` | 4834.700000000002 | 4828.2 | -0.1083 | 58 | 28 | 30 | 0.8957 |
| `squadPerformance.p10Overall` | 4470.499999999999 | 4460 | -0.175 | 32 | 14 | 18 | 0.5966 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3788.1999999999994 | 3714.7000000000003 | -1.225 | 60 | 21 | 39 | 0.0273 |
| `squadPerformance.meanMovement` | 5987.300000000002 | 5989.500000000001 | 0.0367 | 42 | 28 | 14 | 0.0436 |
| `squadPerformance.meanControl` | 5515.199999999998 | 5544.099999999999 | 0.4817 | 58 | 34 | 24 | 0.237 |
| `squadPerformance.meanCohesion` | 5412.6 | 5510.999999999998 | 1.64 | 58 | 40 | 18 | 0.0054 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

887t-fresh-20261209-0036 4.05 s (timeline) · 887t-fresh-20261209-0058 4.05 s (timeline) · 887t-fresh-20261209-0026 5.1 s (timeline) · 887t-fresh-20261209-0032 5.1 s (timeline) · 887t-fresh-20261209-0001 6 s (timeline) · 887t-fresh-20261209-0002 6 s (timeline) · 887t-fresh-20261209-0005 6 s (timeline) · 887t-fresh-20261209-0008 6 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1939&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec005-r4-release-reorder-fix/ai_flow_live.html?bench=1939&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1939`); it opens the seed that parts earliest, and the dropdowns choose another.

