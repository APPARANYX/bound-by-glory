# Benchmark run #1947 · 60 seeds from `887t-fresh-20261209` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&fleeContact=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-5839y5 @ 5a12af5 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48548343707) · build v29-dev

## Verdict

**WEAK: 59 of 60 pairs changed (median first part 328.05 s); 3 of 42 counters under p 0.05 (about 2.1 by chance); casualties -2.4% (p 0.3123)**

- Under 0.05 only: squadPerformance.meanCohesion 5393.500000000001 to 5379.399999999997 (-0.3%, p 0.04); squadPerformance.meanMovement 5974.999999999999 to 5973.9 (-0.0%, p 0.0428); movementResolver.changes 402391 to 405540 (+0.8%, p 0.0489).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **1** · runtime errors off 0 / on 0 · wall time on/off x0.996 (gate 1.25)
- the 59 changed records first part at simulated second: min 220.05, p10 270, median 328.05, p90 417, max 474

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2299 | 2244 | -0.9167 | 48 | 20 | 28 | 0.3123 |
| `usKills` | 997 | 1001 | 0.0667 | 46 | 26 | 20 | 0.4614 |
| `geKills` | 1302 | 1243 | -0.9833 | 45 | 17 | 28 | 0.1352 |
| `fire.total` | 65765 | 66064 | 4.9833 | 51 | 26 | 25 | 1 |
| `fire.hits` | 5147 | 5040 | -1.7833 | 49 | 24 | 25 | 1 |
| `retreatSamples` | 99733 | 99277 | -7.6 | 51 | 25 | 26 | 1 |
| `movementResolver.changes` | 402391 | 405540 | 52.4833 | 51 | 33 | 18 | 0.0489 |
| `grenades.throws` | 108 | 108 | 0 | 19 | 10 | 9 | 1 |
| `grenades.bursts` | 108 | 107 | -0.0167 | 20 | 10 | 10 | 1 |
| `grenades.wounded` | 81 | 82 | 0.0167 | 12 | 6 | 6 | 1 |
| `grenades.casualties` | 34 | 26 | -0.1333 | 9 | 3 | 6 | 0.5078 |
| `grenades.suppressed` | 187 | 188 | 0.0167 | 15 | 6 | 9 | 0.6072 |
| `grenades.friendlyWounded` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 13 | 14 | 0.0167 | 9 | 4 | 5 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 52 | 33 | -0.3167 | 31 | 10 | 21 | 0.0708 |
| `loopAlerts.length` | 2870 | 2881 | 0.1833 | 47 | 26 | 21 | 0.5601 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 464 | 465 | 0.0167 | 43 | 20 | 23 | 0.7608 |
| `stallOutcomes.wakes` | 12 | 10 | -0.0333 | 10 | 5 | 5 | 1 |
| `stallOutcomes.repeats` | 4 | 4 | 0 | 6 | 4 | 2 | 0.6875 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1600 | 1608 | 0.1333 | 41 | 22 | 19 | 0.7552 |
| `recon.contacts` | 139 | 139 | 0 | 25 | 13 | 12 | 1 |
| `recon.noContact` | 989 | 981 | -0.1333 | 37 | 16 | 21 | 0.5114 |
| `recon.timeouts` | 14 | 17 | 0.05 | 14 | 9 | 5 | 0.424 |
| `recon.cancelled` | 415 | 414 | -0.0167 | 41 | 21 | 20 | 1 |
| `recon.reportsDelivered` | 499 | 538 | 0.65 | 29 | 19 | 10 | 0.136 |
| `recon.retriggerBlocked` | 1347 | 1353 | 0.1 | 36 | 20 | 16 | 0.6177 |
| `squadPerformance.meanOverall` | 4657.3 | 4664.100000000001 | 0.1133 | 53 | 28 | 25 | 0.7838 |
| `squadPerformance.p10Overall` | 4448.3 | 4450.6 | 0.0383 | 28 | 18 | 10 | 0.1849 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3440.2 | 3449.699999999999 | 0.1583 | 47 | 26 | 21 | 0.5601 |
| `squadPerformance.meanMovement` | 5974.999999999999 | 5973.9 | -0.0183 | 30 | 9 | 21 | 0.0428 |
| `squadPerformance.meanControl` | 5250.700000000003 | 5245.999999999999 | -0.0783 | 50 | 26 | 24 | 0.8877 |
| `squadPerformance.meanCohesion` | 5393.500000000001 | 5379.399999999997 | -0.235 | 47 | 16 | 31 | 0.04 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

887t-fresh-20261209-0055 220.05 s (timeline) · 887t-fresh-20261209-0058 228 s (timeline) · 887t-fresh-20261209-0056 233.1 s (timeline) · 887t-fresh-20261209-0005 244.05 s (timeline) · 887t-fresh-20261209-0008 248.1 s (timeline) · 887t-fresh-20261209-0043 270 s (timeline) · 887t-fresh-20261209-0031 271.05 s (timeline) · 887t-fresh-20261209-0049 278.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1947&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1947`); it opens the seed that parts earliest, and the dropdowns choose another.

