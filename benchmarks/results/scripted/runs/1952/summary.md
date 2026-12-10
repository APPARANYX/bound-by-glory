# Benchmark run #1952 · 60 seeds from `887t-fresh-20261209` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&receiptRelease=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-5839y5-receipt-release @ c110542 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48582075895) · build v29-dev

## Verdict

**MOVED: 60 of 60 pairs changed (median first part 10.575 s); 1 of 42 counters under p 0.05 (about 2.1 by chance), 1 under 0.0012; casualties +5.5% (p 0.3497)**

- Clears the Bonferroni line (p < 0.0012): movementResolver.changes 284358 to 247190 (-13.1%, p 0).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.995 (gate 1.25)
- the 60 changed records first part at simulated second: min 3, p10 5.1, median 10.575, p90 12, max 16.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2366 | 2496 | 2.1667 | 56 | 32 | 24 | 0.3497 |
| `usKills` | 901 | 971 | 1.1667 | 58 | 30 | 28 | 0.8957 |
| `geKills` | 1465 | 1525 | 1 | 56 | 31 | 25 | 0.5044 |
| `fire.total` | 58298 | 62697 | 73.3167 | 60 | 35 | 25 | 0.2451 |
| `fire.hits` | 5258 | 5671 | 6.8833 | 59 | 37 | 22 | 0.0674 |
| `retreatSamples` | 122351 | 130001 | 127.5 | 60 | 33 | 27 | 0.519 |
| `movementResolver.changes` | 284358 | 247190 | -619.4667 | 60 | 10 | 50 | 0 |
| `grenades.throws` | 105 | 110 | 0.0833 | 34 | 16 | 18 | 0.8642 |
| `grenades.bursts` | 104 | 110 | 0.1 | 34 | 16 | 18 | 0.8642 |
| `grenades.wounded` | 42 | 58 | 0.2667 | 22 | 11 | 11 | 1 |
| `grenades.casualties` | 14 | 22 | 0.1333 | 14 | 9 | 5 | 0.424 |
| `grenades.suppressed` | 127 | 141 | 0.2333 | 26 | 12 | 14 | 0.845 |
| `grenades.friendlyWounded` | 9 | 3 | -0.1 | 9 | 3 | 6 | 0.5078 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 16 | 25 | 0.15 | 19 | 13 | 6 | 0.1671 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 4 | 8 | 0.0667 | 8 | 6 | 2 | 0.2891 |
| `loopAlerts.length` | 1971 | 1741 | -3.8333 | 58 | 23 | 35 | 0.148 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 284 | 280 | -0.0667 | 48 | 19 | 29 | 0.1934 |
| `stallOutcomes.wakes` | 3 | 7 | 0.0667 | 8 | 5 | 3 | 0.7266 |
| `stallOutcomes.repeats` | 2 | 1 | -0.0167 | 3 | 1 | 2 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3468 | 3506 | 0.6333 | 60 | 29 | 31 | 0.8974 |
| `recon.contacts` | 893 | 892 | -0.0167 | 58 | 28 | 30 | 0.8957 |
| `recon.noContact` | 832 | 865 | 0.55 | 51 | 31 | 20 | 0.1608 |
| `recon.timeouts` | 155 | 121 | -0.5667 | 46 | 19 | 27 | 0.302 |
| `recon.cancelled` | 1523 | 1562 | 0.65 | 58 | 26 | 32 | 0.5118 |
| `recon.reportsDelivered` | 3910 | 3602 | -5.1333 | 60 | 27 | 33 | 0.519 |
| `recon.retriggerBlocked` | 1067 | 1107 | 0.6667 | 54 | 30 | 24 | 0.4966 |
| `squadPerformance.meanOverall` | 4851.599999999999 | 4849.400000000001 | -0.0367 | 59 | 31 | 28 | 0.7948 |
| `squadPerformance.p10Overall` | 4471.499999999999 | 4474.5 | 0.05 | 38 | 19 | 19 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3821.900000000001 | 3807.4 | -0.2417 | 60 | 31 | 29 | 0.8974 |
| `squadPerformance.meanMovement` | 5989.100000000001 | 5988.700000000001 | -0.0067 | 34 | 17 | 17 | 1 |
| `squadPerformance.meanControl` | 5488.600000000002 | 5528.099999999999 | 0.6583 | 59 | 36 | 23 | 0.1175 |
| `squadPerformance.meanCohesion` | 5469.299999999997 | 5489.8 | 0.3417 | 59 | 33 | 26 | 0.435 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

887t-fresh-20261209-0049 3 s (timeline) · 887t-fresh-20261209-0003 4.05 s (timeline) · 887t-fresh-20261209-0009 4.05 s (timeline) · 887t-fresh-20261209-0005 5.1 s (timeline) · 887t-fresh-20261209-0012 5.1 s (timeline) · 887t-fresh-20261209-0015 5.1 s (timeline) · 887t-fresh-20261209-0018 5.1 s (timeline) · 887t-fresh-20261209-0021 5.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1952&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1952`); it opens the seed that parts earliest, and the dropdowns choose another.

