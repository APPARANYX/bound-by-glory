# Benchmark run #1941 · 60 seeds from `887t-fresh-20261209` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&receiptRelease=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-5839y5-receipt-release @ 61d0765 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48535882522) · build v29-dev

## Verdict

**MOVED: 60 of 60 pairs changed (median first part 11.1 s); 1 of 42 counters under p 0.05 (about 2.1 by chance), 1 under 0.0012; casualties +10.3% (p 0.1112)**

- Clears the Bonferroni line (p < 0.0012): movementResolver.changes 327142 to 288499 (-11.8%, p 0).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.998 (gate 1.25)
- the 60 changed records first part at simulated second: min 4.05, p10 6, median 11.1, p90 16.05, max 21

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2268 | 2502 | 3.9 | 57 | 35 | 22 | 0.1112 |
| `usKills` | 987 | 1122 | 2.25 | 56 | 33 | 23 | 0.2288 |
| `geKills` | 1281 | 1380 | 1.65 | 57 | 34 | 23 | 0.1849 |
| `fire.total` | 63758 | 63183 | -9.5833 | 60 | 29 | 31 | 0.8974 |
| `fire.hits` | 5058 | 5670 | 10.2 | 57 | 33 | 24 | 0.2892 |
| `retreatSamples` | 115421 | 117485 | 34.4 | 60 | 30 | 30 | 1 |
| `movementResolver.changes` | 327142 | 288499 | -644.05 | 60 | 7 | 53 | 0 |
| `grenades.throws` | 100 | 113 | 0.2167 | 34 | 22 | 12 | 0.1214 |
| `grenades.bursts` | 100 | 113 | 0.2167 | 34 | 22 | 12 | 0.1214 |
| `grenades.wounded` | 76 | 75 | -0.0167 | 24 | 14 | 10 | 0.5413 |
| `grenades.casualties` | 24 | 26 | 0.0333 | 15 | 7 | 8 | 1 |
| `grenades.suppressed` | 170 | 186 | 0.2667 | 29 | 19 | 10 | 0.136 |
| `grenades.friendlyWounded` | 4 | 3 | -0.0167 | 6 | 2 | 4 | 0.6875 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 15 | 11 | -0.0667 | 14 | 6 | 8 | 0.7905 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 76 | 58 | -0.3 | 40 | 17 | 23 | 0.4296 |
| `loopAlerts.length` | 2776 | 2629 | -2.45 | 58 | 28 | 30 | 0.8957 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 457 | 407 | -0.8333 | 56 | 23 | 33 | 0.2288 |
| `stallOutcomes.wakes` | 6 | 7 | 0.0167 | 8 | 4 | 4 | 1 |
| `stallOutcomes.repeats` | 1 | 3 | 0.0333 | 2 | 2 | 0 | 0.5 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1812 | 1850 | 0.6333 | 58 | 31 | 27 | 0.694 |
| `recon.contacts` | 127 | 117 | -0.1667 | 47 | 23 | 24 | 1 |
| `recon.noContact` | 1024 | 1072 | 0.8 | 54 | 34 | 20 | 0.0759 |
| `recon.timeouts` | 20 | 13 | -0.1167 | 26 | 10 | 16 | 0.3269 |
| `recon.cancelled` | 568 | 564 | -0.0667 | 54 | 28 | 26 | 0.8919 |
| `recon.reportsDelivered` | 658 | 558 | -1.6667 | 55 | 22 | 33 | 0.177 |
| `recon.retriggerBlocked` | 1449 | 1480 | 0.5167 | 55 | 30 | 25 | 0.5901 |
| `squadPerformance.meanOverall` | 4671.8 | 4659.4000000000015 | -0.2067 | 57 | 27 | 30 | 0.7914 |
| `squadPerformance.p10Overall` | 4458.7 | 4446.900000000001 | -0.1967 | 28 | 12 | 16 | 0.5716 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3445.6 | 3451.4000000000005 | 0.0967 | 60 | 35 | 25 | 0.2451 |
| `squadPerformance.meanMovement` | 5980.4000000000015 | 5978.100000000001 | -0.0383 | 44 | 17 | 27 | 0.1742 |
| `squadPerformance.meanControl` | 5251.300000000002 | 5259.399999999999 | 0.135 | 59 | 29 | 30 | 1 |
| `squadPerformance.meanCohesion` | 5554.200000000001 | 5537.000000000002 | -0.2867 | 60 | 26 | 34 | 0.3663 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

887t-fresh-20261209-0045 4.05 s (timeline) · 887t-fresh-20261209-0049 4.05 s (timeline) · 887t-fresh-20261209-0001 5.1 s (timeline) · 887t-fresh-20261209-0012 5.1 s (timeline) · 887t-fresh-20261209-0051 5.1 s (timeline) · 887t-fresh-20261209-0010 6 s (timeline) · 887t-fresh-20261209-0013 6 s (timeline) · 887t-fresh-20261209-0017 6 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1941&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1941`); it opens the seed that parts earliest, and the dropdowns choose another.

