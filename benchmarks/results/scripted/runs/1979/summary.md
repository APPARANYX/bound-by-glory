# Benchmark run #1979 · 60 seeds from `917-fresh-20261211` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&survivalReception=0` · **ON** flags: `strategicInterception=0`
- claude/s3-b2-survival-reception @ b8b83d9 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48928020294) · build v29-dev

## Verdict

**WEAK: 19 of 19 pairs changed (median first part 208.05 s); 2 of 42 counters under p 0.05 (about 2.1 by chance); casualties -6.1% (p 0.6476)**

- Under 0.05 only: loopAlerts.length 662 to 574 (-13.3%, p 0.0192); geKills 428 to 349 (-18.5%, p 0.0213).

## Paired comparison (off against on)

- **19** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.94 (gate 1.25)
- the 19 changed records first part at simulated second: min 180, p10 187.05, median 208.05, p90 267, max 269.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 765 | 718 | -2.4737 | 19 | 8 | 11 | 0.6476 |
| `usKills` | 337 | 369 | 1.6842 | 19 | 10 | 9 | 1 |
| `geKills` | 428 | 349 | -4.1579 | 16 | 3 | 13 | 0.0213 |
| `fire.total` | 23871 | 21190 | -141.1053 | 19 | 6 | 13 | 0.1671 |
| `fire.hits` | 1887 | 1701 | -9.7895 | 19 | 8 | 11 | 0.6476 |
| `retreatSamples` | 48833 | 47746 | -57.2105 | 19 | 7 | 12 | 0.3593 |
| `movementResolver.changes` | 77198 | 75472 | -90.8421 | 19 | 6 | 13 | 0.1671 |
| `grenades.throws` | 41 | 30 | -0.5789 | 12 | 6 | 6 | 1 |
| `grenades.bursts` | 41 | 30 | -0.5789 | 12 | 6 | 6 | 1 |
| `grenades.wounded` | 31 | 18 | -0.6842 | 10 | 3 | 7 | 0.3438 |
| `grenades.casualties` | 18 | 3 | -0.7895 | 7 | 1 | 6 | 0.125 |
| `grenades.suppressed` | 47 | 33 | -0.7368 | 11 | 3 | 8 | 0.2266 |
| `grenades.friendlyWounded` | 2 | 1 | -0.0526 | 1 | 0 | 1 | 1 |
| `grenades.friendlyCasualties` | 1 | 0 | -0.0526 | 1 | 0 | 1 | 1 |
| `grenades.aborted` | 4 | 5 | 0.0526 | 3 | 2 | 1 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 19 | 11 | -0.4211 | 9 | 2 | 7 | 0.1797 |
| `loopAlerts.length` | 662 | 574 | -4.6316 | 19 | 4 | 15 | 0.0192 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 130 | 106 | -1.2632 | 17 | 5 | 12 | 0.1435 |
| `stallOutcomes.wakes` | 3 | 2 | -0.0526 | 5 | 2 | 3 | 1 |
| `stallOutcomes.repeats` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1057 | 1031 | -1.3684 | 19 | 9 | 10 | 1 |
| `recon.contacts` | 265 | 255 | -0.5263 | 19 | 9 | 10 | 1 |
| `recon.noContact` | 263 | 273 | 0.5263 | 13 | 9 | 4 | 0.2668 |
| `recon.timeouts` | 42 | 47 | 0.2632 | 13 | 7 | 6 | 1 |
| `recon.cancelled` | 467 | 437 | -1.5789 | 18 | 8 | 10 | 0.8145 |
| `recon.reportsDelivered` | 964 | 858 | -5.5789 | 17 | 7 | 10 | 0.6291 |
| `recon.retriggerBlocked` | 328 | 334 | 0.3158 | 17 | 8 | 9 | 1 |
| `squadPerformance.meanOverall` | 1521.4 | 1529.0000000000005 | 0.4 | 19 | 12 | 7 | 0.3593 |
| `squadPerformance.p10Overall` | 1417.9999999999998 | 1423.5 | 0.2895 | 11 | 8 | 3 | 0.2266 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1131.2000000000003 | 1168.8999999999999 | 1.9842 | 19 | 14 | 5 | 0.0636 |
| `squadPerformance.meanMovement` | 1895.3999999999999 | 1896.1000000000001 | 0.0368 | 10 | 6 | 4 | 0.7539 |
| `squadPerformance.meanControl` | 1774.9 | 1768.2999999999997 | -0.3474 | 18 | 8 | 10 | 0.8145 |
| `squadPerformance.meanCohesion` | 1750.8999999999999 | 1741.1000000000001 | -0.5158 | 19 | 7 | 12 | 0.3593 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

917-fresh-20261211-0016 180 s (timeline) · 917-fresh-20261211-0004 187.05 s (timeline) · 917-fresh-20261211-0002 190.05 s (timeline) · 917-fresh-20261211-0020 191.1 s (timeline) · 917-fresh-20261211-0017 198 s (timeline) · 917-fresh-20261211-0008 200.1 s (timeline) · 917-fresh-20261211-0015 200.1 s (timeline) · 917-fresh-20261211-0001 203.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1979&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1979`); it opens the seed that parts earliest, and the dropdowns choose another.

