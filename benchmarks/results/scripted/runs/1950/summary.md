# Benchmark run #1950 · 60 seeds from `887t-fresh-20261209` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&receiptRelease=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-5839y5-receipt-release @ c110542 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48582035237) · build v29-dev

## Verdict

**MOVED: 60 of 60 pairs changed (median first part 11.1 s); 2 of 42 counters under p 0.05 (about 2.1 by chance), 1 under 0.0012; casualties +8.4% (p 0.237)**

- Clears the Bonferroni line (p < 0.0012): movementResolver.changes 327142 to 288751 (-11.7%, p 0).
- Under 0.05 only: recon.noContact 1024 to 1078 (+5.3%, p 0.0127).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.96 (gate 1.25)
- the 60 changed records first part at simulated second: min 4.05, p10 6, median 11.1, p90 16.05, max 21

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2268 | 2459 | 3.1833 | 58 | 34 | 24 | 0.237 |
| `usKills` | 987 | 1074 | 1.45 | 55 | 31 | 24 | 0.4188 |
| `geKills` | 1281 | 1385 | 1.7333 | 57 | 35 | 22 | 0.1112 |
| `fire.total` | 63758 | 62930 | -13.8 | 60 | 27 | 33 | 0.519 |
| `fire.hits` | 5058 | 5527 | 7.8167 | 58 | 35 | 23 | 0.148 |
| `retreatSamples` | 115421 | 121320 | 98.3167 | 60 | 34 | 26 | 0.3663 |
| `movementResolver.changes` | 327142 | 288751 | -639.85 | 60 | 7 | 53 | 0 |
| `grenades.throws` | 100 | 119 | 0.3167 | 33 | 20 | 13 | 0.2962 |
| `grenades.bursts` | 100 | 119 | 0.3167 | 33 | 20 | 13 | 0.2962 |
| `grenades.wounded` | 76 | 71 | -0.0833 | 21 | 11 | 10 | 1 |
| `grenades.casualties` | 24 | 20 | -0.0667 | 14 | 5 | 9 | 0.424 |
| `grenades.suppressed` | 170 | 167 | -0.05 | 27 | 16 | 11 | 0.4421 |
| `grenades.friendlyWounded` | 4 | 3 | -0.0167 | 6 | 2 | 4 | 0.6875 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 15 | 10 | -0.0833 | 12 | 4 | 8 | 0.3877 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 76 | 64 | -0.2 | 42 | 17 | 25 | 0.28 |
| `loopAlerts.length` | 2776 | 2598 | -2.9667 | 58 | 25 | 33 | 0.3581 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 457 | 403 | -0.9 | 57 | 22 | 35 | 0.1112 |
| `stallOutcomes.wakes` | 6 | 8 | 0.0333 | 9 | 5 | 4 | 1 |
| `stallOutcomes.repeats` | 1 | 4 | 0.05 | 3 | 3 | 0 | 0.25 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1812 | 1846 | 0.5667 | 54 | 26 | 28 | 0.8919 |
| `recon.contacts` | 127 | 121 | -0.1 | 47 | 26 | 21 | 0.5601 |
| `recon.noContact` | 1024 | 1078 | 0.9 | 53 | 36 | 17 | 0.0127 |
| `recon.timeouts` | 20 | 12 | -0.1333 | 23 | 8 | 15 | 0.21 |
| `recon.cancelled` | 568 | 560 | -0.1333 | 55 | 25 | 30 | 0.5901 |
| `recon.reportsDelivered` | 658 | 563 | -1.5833 | 54 | 21 | 33 | 0.1337 |
| `recon.retriggerBlocked` | 1449 | 1480 | 0.5167 | 54 | 29 | 25 | 0.6835 |
| `squadPerformance.meanOverall` | 4671.8 | 4670.400000000001 | -0.0233 | 56 | 28 | 28 | 1 |
| `squadPerformance.p10Overall` | 4458.7 | 4453.4 | -0.0883 | 27 | 14 | 13 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3445.6 | 3442.9999999999995 | -0.0433 | 60 | 31 | 29 | 0.8974 |
| `squadPerformance.meanMovement` | 5980.4000000000015 | 5978.300000000003 | -0.035 | 48 | 20 | 28 | 0.3123 |
| `squadPerformance.meanControl` | 5251.300000000002 | 5281.700000000001 | 0.5067 | 58 | 30 | 28 | 0.8957 |
| `squadPerformance.meanCohesion` | 5554.200000000001 | 5545 | -0.1533 | 59 | 26 | 33 | 0.435 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

887t-fresh-20261209-0045 4.05 s (timeline) · 887t-fresh-20261209-0049 4.05 s (timeline) · 887t-fresh-20261209-0001 5.1 s (timeline) · 887t-fresh-20261209-0012 5.1 s (timeline) · 887t-fresh-20261209-0051 5.1 s (timeline) · 887t-fresh-20261209-0010 6 s (timeline) · 887t-fresh-20261209-0013 6 s (timeline) · 887t-fresh-20261209-0017 6 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1950&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1950`); it opens the seed that parts earliest, and the dropdowns choose another.

