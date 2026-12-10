# Benchmark run #1944 · 60 seeds from `887t-fresh-20261209` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&fleeContact=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-5839y5 @ 5a12af5 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48541351023) · build v29-dev

## Verdict

**WEAK: 20 of 20 pairs changed (median first part 6 s); 6 of 42 counters under p 0.05 (about 2.1 by chance); casualties -5.4% (p 0.2632)**

- Under 0.05 only: squadPerformance.meanCohesion 1847.1999999999998 to 1789.4999999999995 (-3.1%, p 0.0026); retreatSamples 41720 to 30483 (-26.9%, p 0.0118); squadPerformance.meanMission 1262.6999999999998 to 1292.8000000000002 (+2.4%, p 0.0118); movementResolver.changes 91555 to 103155 (+12.7%, p 0.0414); recon.cancelled 478 to 571 (+19.5%, p 0.0414); squadPerformance.meanOverall 1617.5000000000002 to 1625.5 (+0.5%, p 0.0414).

## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.046 (gate 1.25)
- the 20 changed records first part at simulated second: min 4.05, p10 4.05, median 6, p90 7.05, max 7.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 738 | 698 | -2 | 20 | 7 | 13 | 0.2632 |
| `usKills` | 292 | 297 | 0.25 | 19 | 11 | 8 | 0.6476 |
| `geKills` | 446 | 401 | -2.25 | 19 | 7 | 12 | 0.3593 |
| `fire.total` | 19699 | 18670 | -51.45 | 19 | 10 | 9 | 1 |
| `fire.hits` | 1578 | 1565 | -0.65 | 20 | 11 | 9 | 0.8238 |
| `retreatSamples` | 41720 | 30483 | -561.85 | 20 | 4 | 16 | 0.0118 |
| `movementResolver.changes` | 91555 | 103155 | 580 | 20 | 15 | 5 | 0.0414 |
| `grenades.throws` | 30 | 42 | 0.6 | 9 | 7 | 2 | 0.1797 |
| `grenades.bursts` | 30 | 42 | 0.6 | 9 | 7 | 2 | 0.1797 |
| `grenades.wounded` | 15 | 16 | 0.05 | 6 | 3 | 3 | 1 |
| `grenades.casualties` | 4 | 6 | 0.1 | 4 | 3 | 1 | 0.625 |
| `grenades.suppressed` | 49 | 38 | -0.55 | 10 | 4 | 6 | 0.7539 |
| `grenades.friendlyWounded` | 4 | 2 | -0.1 | 3 | 1 | 2 | 1 |
| `grenades.friendlyCasualties` | 0 | 1 | 0.05 | 1 | 1 | 0 | 1 |
| `grenades.aborted` | 2 | 8 | 0.3 | 7 | 6 | 1 | 0.125 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 3 | 3 | 0 | 4 | 2 | 2 | 1 |
| `loopAlerts.length` | 630 | 580 | -2.5 | 20 | 7 | 13 | 0.2632 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 96 | 127 | 1.55 | 18 | 13 | 5 | 0.0963 |
| `stallOutcomes.wakes` | 1 | 0 | -0.05 | 1 | 0 | 1 | 1 |
| `stallOutcomes.repeats` | 1 | 0 | -0.05 | 1 | 0 | 1 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1124 | 1277 | 7.65 | 19 | 14 | 5 | 0.0636 |
| `recon.contacts` | 300 | 369 | 3.45 | 19 | 14 | 5 | 0.0636 |
| `recon.noContact` | 284 | 274 | -0.5 | 18 | 8 | 10 | 0.8145 |
| `recon.timeouts` | 43 | 30 | -0.65 | 12 | 3 | 9 | 0.146 |
| `recon.cancelled` | 478 | 571 | 4.65 | 20 | 15 | 5 | 0.0414 |
| `recon.reportsDelivered` | 1416 | 1564 | 7.4 | 20 | 10 | 10 | 1 |
| `recon.retriggerBlocked` | 368 | 370 | 0.1 | 15 | 7 | 8 | 1 |
| `squadPerformance.meanOverall` | 1617.5000000000002 | 1625.5 | 0.4 | 20 | 15 | 5 | 0.0414 |
| `squadPerformance.p10Overall` | 1493.8 | 1502.7 | 0.445 | 19 | 12 | 7 | 0.3593 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1262.6999999999998 | 1292.8000000000002 | 1.505 | 20 | 16 | 4 | 0.0118 |
| `squadPerformance.meanMovement` | 1996.8000000000006 | 1996.2 | -0.03 | 11 | 2 | 9 | 0.0654 |
| `squadPerformance.meanControl` | 1836.8 | 1830.7000000000003 | -0.305 | 19 | 9 | 10 | 1 |
| `squadPerformance.meanCohesion` | 1847.1999999999998 | 1789.4999999999995 | -2.885 | 20 | 3 | 17 | 0.0026 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

887t-fresh-20261209-0003 4.05 s (timeline) · 887t-fresh-20261209-0009 4.05 s (timeline) · 887t-fresh-20261209-0005 5.1 s (timeline) · 887t-fresh-20261209-0011 5.1 s (timeline) · 887t-fresh-20261209-0012 5.1 s (timeline) · 887t-fresh-20261209-0015 5.1 s (timeline) · 887t-fresh-20261209-0018 5.1 s (timeline) · 887t-fresh-20261209-0006 6 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1944&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1944`); it opens the seed that parts earliest, and the dropdowns choose another.

