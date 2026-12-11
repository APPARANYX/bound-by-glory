# Benchmark run #1967 · 20 seeds from `916-fresh-20261211` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&personalRetreat=0` · **ON** flags: `strategicInterception=0`
- claude/spec004-s3-cut-off-179698817513253 @ 41dbc95 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48783649065) · build v29-dev

## Verdict

**MOVED: 20 of 20 pairs changed (median first part 254.025 s); 9 of 42 counters under p 0.05 (about 2.1 by chance), 2 under 0.0012; casualties +2.1% (p 0.6476)**

- Clears the Bonferroni line (p < 0.0012): squadPerformance.meanControl 1744.8000000000002 to 1820.4999999999998 (+4.3%, p 0); squadPerformance.meanMovement 1991.7 to 1993.9999999999998 (+0.1%, p 0.001).
- Under 0.05 only: retreatSamples 38064 to 51364 (+34.9%, p 0.0026); squadPerformance.meanMission 1147.8 to 1106.6000000000001 (-3.6%, p 0.0026); recon.orders 675 to 552 (-18.2%, p 0.0044); recon.retriggerBlocked 510 to 446 (-12.5%, p 0.0075); recon.noContact 356 to 315 (-11.5%, p 0.0127); stallOutcomes.wakes 0 to 8 (new, p 0.0156); squadPerformance.meanCohesion 1845.7000000000003 to 1867.3 (+1.2%, p 0.0414).

## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.936 (gate 1.25)
- the 20 changed records first part at simulated second: min 71.1, p10 204, median 254.025, p90 287.1, max 308.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 821 | 838 | 0.85 | 19 | 11 | 8 | 0.6476 |
| `usKills` | 435 | 407 | -1.4 | 17 | 10 | 7 | 0.6291 |
| `geKills` | 386 | 431 | 2.25 | 19 | 12 | 7 | 0.3593 |
| `fire.total` | 22944 | 22318 | -31.3 | 19 | 10 | 9 | 1 |
| `fire.hits` | 1847 | 2096 | 12.45 | 19 | 11 | 8 | 0.6476 |
| `retreatSamples` | 38064 | 51364 | 665 | 20 | 17 | 3 | 0.0026 |
| `movementResolver.changes` | 98308 | 92131 | -308.85 | 20 | 7 | 13 | 0.2632 |
| `grenades.throws` | 33 | 45 | 0.6 | 9 | 5 | 4 | 1 |
| `grenades.bursts` | 33 | 45 | 0.6 | 9 | 5 | 4 | 1 |
| `grenades.wounded` | 21 | 38 | 0.85 | 6 | 3 | 3 | 1 |
| `grenades.casualties` | 8 | 13 | 0.25 | 6 | 3 | 3 | 1 |
| `grenades.suppressed` | 49 | 74 | 1.25 | 10 | 4 | 6 | 0.7539 |
| `grenades.friendlyWounded` | 0 | 2 | 0.1 | 2 | 2 | 0 | 0.5 |
| `grenades.friendlyCasualties` | 0 | 2 | 0.1 | 2 | 2 | 0 | 0.5 |
| `grenades.aborted` | 6 | 7 | 0.05 | 6 | 3 | 3 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 20 | 17 | -0.15 | 11 | 5 | 6 | 1 |
| `loopAlerts.length` | 956 | 830 | -6.3 | 19 | 9 | 10 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 141 | 135 | -0.3 | 17 | 9 | 8 | 1 |
| `stallOutcomes.wakes` | 0 | 8 | 0.4 | 7 | 7 | 0 | 0.0156 |
| `stallOutcomes.repeats` | 0 | 5 | 0.25 | 4 | 4 | 0 | 0.125 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 675 | 552 | -6.15 | 19 | 3 | 16 | 0.0044 |
| `recon.contacts` | 51 | 34 | -0.85 | 13 | 4 | 9 | 0.2668 |
| `recon.noContact` | 356 | 315 | -2.05 | 17 | 3 | 14 | 0.0127 |
| `recon.timeouts` | 10 | 3 | -0.35 | 8 | 1 | 7 | 0.0703 |
| `recon.cancelled` | 220 | 181 | -1.95 | 17 | 5 | 12 | 0.1435 |
| `recon.reportsDelivered` | 235 | 155 | -4 | 14 | 5 | 9 | 0.424 |
| `recon.retriggerBlocked` | 510 | 446 | -3.2 | 18 | 3 | 15 | 0.0075 |
| `squadPerformance.meanOverall` | 1555.8000000000002 | 1561.8000000000004 | 0.3 | 20 | 10 | 10 | 1 |
| `squadPerformance.p10Overall` | 1486.9 | 1494.1000000000001 | 0.36 | 10 | 6 | 4 | 0.7539 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1147.8 | 1106.6000000000001 | -2.06 | 20 | 3 | 17 | 0.0026 |
| `squadPerformance.meanMovement` | 1991.7 | 1993.9999999999998 | 0.115 | 15 | 14 | 1 | 0.001 |
| `squadPerformance.meanControl` | 1744.8000000000002 | 1820.4999999999998 | 3.785 | 20 | 19 | 1 | 0 |
| `squadPerformance.meanCohesion` | 1845.7000000000003 | 1867.3 | 1.08 | 20 | 15 | 5 | 0.0414 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

916-fresh-20261211-0014 71.1 s (timeline) · 916-fresh-20261211-0003 204 s (timeline) · 916-fresh-20261211-0007 212.1 s (timeline) · 916-fresh-20261211-0002 214.05 s (timeline) · 916-fresh-20261211-0006 216 s (timeline) · 916-fresh-20261211-0009 216 s (timeline) · 916-fresh-20261211-0016 225 s (timeline) · 916-fresh-20261211-0011 238.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1967&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1967`); it opens the seed that parts earliest, and the dropdowns choose another.

