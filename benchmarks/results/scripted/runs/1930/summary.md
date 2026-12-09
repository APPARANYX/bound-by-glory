# Benchmark run #1930 · 60 seeds from `887-fresh-20261209` (us-defend), windows `0+600`

- **OFF** flags: `stableStandDown=0` · **ON** flags: `none`
- work/spec005-r4-review-fixes @ c18301c · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48383202252) · build v29-dev

## Verdict

**MOVED: 60 of 60 pairs changed (median first part 10.05 s); 10 of 42 counters under p 0.05 (about 2.1 by chance), 2 under 0.0012; casualties +8.5% (p 0.0674)**

- Clears the Bonferroni line (p < 0.0012): movementResolver.changes 104540 to 130026 (+24.4%, p 0); fire.total 38811 to 32148 (-17.2%, p 0.0011).
- Under 0.05 only: timeline.stalledOnsets 120 to 55 (-54.2%, p 0.0046); timeline.stalledOnsetsRepeated 120 to 55 (-54.2%, p 0.0046); recon.cancelled 454 to 504 (+11.0%, p 0.011); squadPerformance.meanMovement 5887.5 to 5912.700000000001 (+0.4%, p 0.0222); timeline.stalledSamples 4195 to 309 (-92.6%, p 0.0288); timeline.stalledSamplesRepeated 4195 to 309 (-92.6%, p 0.0288); recon.noContact 367 to 342 (-6.8%, p 0.0385); fire.hits 2429 to 2882 (+18.6%, p 0.0479).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.028 (gate 1.25)
- the 60 changed records first part at simulated second: min 5.1, p10 10.05, median 10.05, p90 52.05, max 54

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 1104 | 1198 | 1.5667 | 59 | 37 | 22 | 0.0674 |
| `usKills` | 599 | 671 | 1.2 | 55 | 28 | 27 | 1 |
| `geKills` | 505 | 527 | 0.3667 | 50 | 27 | 23 | 0.6718 |
| `fire.total` | 38811 | 32148 | -111.05 | 60 | 17 | 43 | 0.0011 |
| `fire.hits` | 2429 | 2882 | 7.55 | 58 | 37 | 21 | 0.0479 |
| `retreatSamples` | 62103 | 66637 | 75.5667 | 60 | 35 | 25 | 0.2451 |
| `movementResolver.changes` | 104540 | 130026 | 424.7667 | 60 | 50 | 10 | 0 |
| `grenades.throws` | 26 | 18 | -0.1333 | 21 | 8 | 13 | 0.3833 |
| `grenades.bursts` | 26 | 18 | -0.1333 | 21 | 8 | 13 | 0.3833 |
| `grenades.wounded` | 8 | 4 | -0.0667 | 6 | 3 | 3 | 1 |
| `grenades.casualties` | 2 | 2 | 0 | 3 | 2 | 1 | 1 |
| `grenades.suppressed` | 10 | 4 | -0.1 | 7 | 3 | 4 | 1 |
| `grenades.friendlyWounded` | 3 | 1 | -0.0333 | 2 | 1 | 1 | 1 |
| `grenades.friendlyCasualties` | 0 | 1 | 0.0167 | 1 | 1 | 0 | 1 |
| `grenades.aborted` | 1 | 2 | 0.0167 | 3 | 2 | 1 | 1 |
| `movementStalls.length` | 85 | 41 | -0.7333 | 28 | 9 | 19 | 0.0872 |
| `routeStalls.length` | 5 | 7 | 0.0333 | 6 | 4 | 2 | 0.6875 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 76 | 73 | -0.05 | 20 | 7 | 13 | 0.2632 |
| `loopAlerts.length` | 970 | 949 | -0.35 | 57 | 28 | 29 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 140 | 152 | 0.2 | 41 | 19 | 22 | 0.7552 |
| `stallOutcomes.wakes` | 1 | 0 | -0.0167 | 1 | 0 | 1 | 1 |
| `stallOutcomes.repeats` | 1 | 0 | -0.0167 | 1 | 0 | 1 | 1 |
| `timeline.stalledOnsets` | 120 | 55 | -1.0833 | 33 | 8 | 25 | 0.0046 |
| `timeline.stalledSamples` | 4195 | 309 | -64.7667 | 36 | 11 | 25 | 0.0288 |
| `timeline.stalledOnsetsRepeated` | 120 | 55 | -1.0833 | 33 | 8 | 25 | 0.0046 |
| `timeline.stalledSamplesRepeated` | 4195 | 309 | -64.7667 | 36 | 11 | 25 | 0.0288 |
| `recon.orders` | 1322 | 1335 | 0.2167 | 55 | 26 | 29 | 0.7877 |
| `recon.contacts` | 194 | 203 | 0.15 | 51 | 26 | 25 | 1 |
| `recon.noContact` | 367 | 342 | -0.4167 | 40 | 13 | 27 | 0.0385 |
| `recon.timeouts` | 241 | 223 | -0.3 | 33 | 13 | 20 | 0.2962 |
| `recon.cancelled` | 454 | 504 | 0.8333 | 51 | 35 | 16 | 0.011 |
| `recon.reportsDelivered` | 983 | 1105 | 2.0333 | 55 | 27 | 28 | 1 |
| `recon.retriggerBlocked` | 641 | 615 | -0.4333 | 51 | 20 | 31 | 0.1608 |
| `squadPerformance.meanOverall` | 5060.999999999999 | 5033.3 | -0.4617 | 60 | 28 | 32 | 0.6989 |
| `squadPerformance.p10Overall` | 4542 | 4520.3 | -0.3617 | 37 | 17 | 20 | 0.7428 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 4176.400000000001 | 4048.0000000000005 | -2.14 | 59 | 26 | 33 | 0.435 |
| `squadPerformance.meanMovement` | 5887.5 | 5912.700000000001 | 0.42 | 56 | 37 | 19 | 0.0222 |
| `squadPerformance.meanControl` | 5620.699999999998 | 5660.499999999997 | 0.6633 | 60 | 38 | 22 | 0.0519 |
| `squadPerformance.meanCohesion` | 5719.5 | 5735.300000000002 | 0.2633 | 58 | 33 | 25 | 0.3581 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

887-fresh-20261209-0030 5.1 s (timeline) · 887-fresh-20261209-0056 5.1 s (timeline) · 887-fresh-20261209-0005 8.1 s (timeline) · 887-fresh-20261209-0001 10.05 s (timeline) · 887-fresh-20261209-0002 10.05 s (timeline) · 887-fresh-20261209-0004 10.05 s (timeline) · 887-fresh-20261209-0006 10.05 s (timeline) · 887-fresh-20261209-0007 10.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1930&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec005-r4-review-fixes/ai_flow_live.html?bench=1930&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1930`); it opens the seed that parts earliest, and the dropdowns choose another.

