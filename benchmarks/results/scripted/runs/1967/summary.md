# Benchmark run #1967 · 60 seeds from `916-fresh-20261211` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&personalRetreat=0` · **ON** flags: `strategicInterception=0`
- claude/spec004-s3-cut-off-179698817513253 @ 41dbc95 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48783649065) · build v29-dev

## Verdict

**MOVED: 19 of 19 pairs changed (median first part 252 s); 8 of 42 counters under p 0.05 (about 2.1 by chance), 1 under 0.0012; casualties +0.9% (p 0.8145)**

- Clears the Bonferroni line (p < 0.0012): squadPerformance.meanControl 1656.6 to 1729.1999999999998 (+4.4%, p 0.0001).
- Under 0.05 only: squadPerformance.meanMovement 1892.1999999999998 to 1894.3999999999999 (+0.1%, p 0.0018); retreatSamples 35863 to 48338 (+34.8%, p 0.0044); squadPerformance.meanMission 1092.9999999999998 to 1053.1 (-3.7%, p 0.0044); recon.orders 638 to 527 (-17.4%, p 0.0075); recon.retriggerBlocked 483 to 424 (-12.2%, p 0.0127); stallOutcomes.wakes 0 to 8 (new, p 0.0156); recon.noContact 339 to 299 (-11.8%, p 0.0213).

## Paired comparison (off against on)

- **19** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.902 (gate 1.25)
- the 19 changed records first part at simulated second: min 71.1, p10 204, median 252, p90 287.1, max 308.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 787 | 794 | 0.3684 | 18 | 10 | 8 | 0.8145 |
| `usKills` | 408 | 385 | -1.2105 | 16 | 10 | 6 | 0.4545 |
| `geKills` | 379 | 409 | 1.5789 | 18 | 11 | 7 | 0.4807 |
| `fire.total` | 21920 | 21277 | -33.8421 | 18 | 9 | 9 | 1 |
| `fire.hits` | 1774 | 1992 | 11.4737 | 18 | 10 | 8 | 0.8145 |
| `retreatSamples` | 35863 | 48338 | 656.5789 | 19 | 16 | 3 | 0.0044 |
| `movementResolver.changes` | 93187 | 87435 | -302.7368 | 19 | 7 | 12 | 0.3593 |
| `grenades.throws` | 30 | 45 | 0.7895 | 8 | 5 | 3 | 0.7266 |
| `grenades.bursts` | 30 | 45 | 0.7895 | 8 | 5 | 3 | 0.7266 |
| `grenades.wounded` | 19 | 38 | 1 | 5 | 3 | 2 | 1 |
| `grenades.casualties` | 7 | 13 | 0.3158 | 5 | 3 | 2 | 1 |
| `grenades.suppressed` | 46 | 74 | 1.4737 | 9 | 4 | 5 | 1 |
| `grenades.friendlyWounded` | 0 | 2 | 0.1053 | 2 | 2 | 0 | 0.5 |
| `grenades.friendlyCasualties` | 0 | 2 | 0.1053 | 2 | 2 | 0 | 0.5 |
| `grenades.aborted` | 6 | 7 | 0.0526 | 6 | 3 | 3 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 18 | 15 | -0.1579 | 11 | 5 | 6 | 1 |
| `loopAlerts.length` | 915 | 778 | -7.2105 | 18 | 8 | 10 | 0.8145 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 130 | 131 | 0.0526 | 16 | 9 | 7 | 0.8036 |
| `stallOutcomes.wakes` | 0 | 8 | 0.4211 | 7 | 7 | 0 | 0.0156 |
| `stallOutcomes.repeats` | 0 | 5 | 0.2632 | 4 | 4 | 0 | 0.125 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 638 | 527 | -5.8421 | 18 | 3 | 15 | 0.0075 |
| `recon.contacts` | 44 | 32 | -0.6316 | 12 | 4 | 8 | 0.3877 |
| `recon.noContact` | 339 | 299 | -2.1053 | 16 | 3 | 13 | 0.0213 |
| `recon.timeouts` | 9 | 3 | -0.3158 | 7 | 1 | 6 | 0.125 |
| `recon.cancelled` | 213 | 174 | -2.0526 | 17 | 5 | 12 | 0.1435 |
| `recon.reportsDelivered` | 199 | 140 | -3.1053 | 13 | 5 | 8 | 0.5811 |
| `recon.retriggerBlocked` | 483 | 424 | -3.1053 | 17 | 3 | 14 | 0.0127 |
| `squadPerformance.meanOverall` | 1479.5000000000002 | 1485.4000000000003 | 0.3105 | 19 | 9 | 10 | 1 |
| `squadPerformance.p10Overall` | 1413.1 | 1420.1000000000001 | 0.3684 | 9 | 5 | 4 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1092.9999999999998 | 1053.1 | -2.1 | 19 | 3 | 16 | 0.0044 |
| `squadPerformance.meanMovement` | 1892.1999999999998 | 1894.3999999999999 | 0.1158 | 14 | 13 | 1 | 0.0018 |
| `squadPerformance.meanControl` | 1656.6 | 1729.1999999999998 | 3.8211 | 19 | 18 | 1 | 0.0001 |
| `squadPerformance.meanCohesion` | 1754.0000000000002 | 1774.5 | 1.0789 | 19 | 14 | 5 | 0.0636 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

916-fresh-20261211-0014 71.1 s (timeline) · 916-fresh-20261211-0003 204 s (timeline) · 916-fresh-20261211-0007 212.1 s (timeline) · 916-fresh-20261211-0002 214.05 s (timeline) · 916-fresh-20261211-0006 216 s (timeline) · 916-fresh-20261211-0009 216 s (timeline) · 916-fresh-20261211-0016 225 s (timeline) · 916-fresh-20261211-0011 238.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1967&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1967`); it opens the seed that parts earliest, and the dropdowns choose another.

