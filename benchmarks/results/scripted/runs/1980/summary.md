# Benchmark run #1980 · 60 seeds from `917-fresh-20261211` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&survivalReception=0` · **ON** flags: `strategicInterception=0`
- claude/s3-b2-survival-reception @ b8b83d9 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48928024276) · build v29-dev

## Verdict

**WEAK: 60 of 60 pairs changed (median first part 210.525 s); 1 of 42 counters under p 0.05 (about 2.1 by chance); casualties +2.9% (p 0.0519)**

- Under 0.05 only: movementResolver.changes 230767 to 240144 (+4.1%, p 0.0027).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.998 (gate 1.25)
- the 60 changed records first part at simulated second: min 149.1, p10 162, median 210.525, p90 262.05, max 294

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2476 | 2547 | 1.1833 | 60 | 38 | 22 | 0.0519 |
| `usKills` | 885 | 957 | 1.2 | 59 | 34 | 25 | 0.2976 |
| `geKills` | 1591 | 1590 | -0.0167 | 57 | 27 | 30 | 0.7914 |
| `fire.total` | 63587 | 64146 | 9.3167 | 60 | 32 | 28 | 0.6989 |
| `fire.hits` | 5529 | 5945 | 6.9333 | 60 | 35 | 25 | 0.2451 |
| `retreatSamples` | 145304 | 140991 | -71.8833 | 60 | 29 | 31 | 0.8974 |
| `movementResolver.changes` | 230767 | 240144 | 156.2833 | 60 | 42 | 18 | 0.0027 |
| `grenades.throws` | 131 | 150 | 0.3167 | 32 | 22 | 10 | 0.0501 |
| `grenades.bursts` | 131 | 149 | 0.3 | 32 | 22 | 10 | 0.0501 |
| `grenades.wounded` | 77 | 93 | 0.2667 | 19 | 13 | 6 | 0.1671 |
| `grenades.casualties` | 25 | 43 | 0.3 | 14 | 9 | 5 | 0.424 |
| `grenades.suppressed` | 198 | 219 | 0.35 | 25 | 15 | 10 | 0.4244 |
| `grenades.friendlyWounded` | 8 | 7 | -0.0167 | 7 | 3 | 4 | 1 |
| `grenades.friendlyCasualties` | 1 | 0 | -0.0167 | 1 | 0 | 1 | 1 |
| `grenades.aborted` | 18 | 25 | 0.1167 | 19 | 13 | 6 | 0.1671 |
| `movementStalls.length` | 0 | 1 | 0.0167 | 1 | 1 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 15 | 12 | -0.05 | 15 | 6 | 9 | 0.6072 |
| `loopAlerts.length` | 1797 | 1867 | 1.1667 | 58 | 33 | 25 | 0.3581 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 349 | 317 | -0.5333 | 56 | 27 | 29 | 0.8939 |
| `stallOutcomes.wakes` | 13 | 11 | -0.0333 | 10 | 4 | 6 | 0.7539 |
| `stallOutcomes.repeats` | 3 | 2 | -0.0167 | 4 | 1 | 3 | 0.625 |
| `timeline.stalledOnsets` | 0 | 1 | 0.0167 | 1 | 1 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 8 | 0.1333 | 1 | 1 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 1 | 0.0167 | 1 | 1 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 8 | 0.1333 | 1 | 1 | 0 | 1 |
| `recon.orders` | 3330 | 3514 | 3.0667 | 56 | 33 | 23 | 0.2288 |
| `recon.contacts` | 833 | 900 | 1.1167 | 59 | 34 | 25 | 0.2976 |
| `recon.noContact` | 843 | 887 | 0.7333 | 53 | 34 | 19 | 0.0534 |
| `recon.timeouts` | 131 | 104 | -0.45 | 40 | 16 | 24 | 0.2682 |
| `recon.cancelled` | 1468 | 1559 | 1.5167 | 57 | 32 | 25 | 0.427 |
| `recon.reportsDelivered` | 3209 | 3552 | 5.7167 | 60 | 37 | 23 | 0.0925 |
| `recon.retriggerBlocked` | 1045 | 1108 | 1.05 | 53 | 32 | 21 | 0.169 |
| `squadPerformance.meanOverall` | 4834.499999999998 | 4832.6 | -0.0317 | 58 | 28 | 30 | 0.8957 |
| `squadPerformance.p10Overall` | 4499.2 | 4489.099999999999 | -0.1683 | 44 | 18 | 26 | 0.2912 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3696.4999999999995 | 3694.6000000000004 | -0.0317 | 59 | 26 | 33 | 0.435 |
| `squadPerformance.meanMovement` | 5988.600000000002 | 5988.399999999999 | -0.0033 | 32 | 14 | 18 | 0.5966 |
| `squadPerformance.meanControl` | 5582.0999999999985 | 5569.800000000001 | -0.205 | 60 | 26 | 34 | 0.3663 |
| `squadPerformance.meanCohesion` | 5462.999999999998 | 5488.900000000001 | 0.4317 | 60 | 34 | 26 | 0.3663 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

917-fresh-20261211-0053 149.1 s (timeline) · 917-fresh-20261211-0040 152.1 s (timeline) · 917-fresh-20261211-0003 155.1 s (timeline) · 917-fresh-20261211-0012 155.1 s (timeline) · 917-fresh-20261211-0020 159 s (timeline) · 917-fresh-20261211-0004 162 s (timeline) · 917-fresh-20261211-0010 166.05 s (timeline) · 917-fresh-20261211-0045 170.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1980&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1980`); it opens the seed that parts earliest, and the dropdowns choose another.

