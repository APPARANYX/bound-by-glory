# Benchmark run #1874 · 20 seeds from `815-accept-20261110` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&controllerStructureChain=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ d6c4d62 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/46470270663) · build v29-dev

## Verdict

**MOVED: 20 of 20 pairs changed (median first part 161.1 s); 5 of 42 counters under p 0.05 (about 2.1 by chance), 4 under 0.0012; casualties -1.1% (p 1)**

- Clears the Bonferroni line (p < 0.0012): recon.orders 1339 to 740 (-44.7%, p 0); recon.contacts 364 to 132 (-63.7%, p 0); recon.cancelled 668 to 316 (-52.7%, p 0); recon.reportsDelivered 1570 to 458 (-70.8%, p 0).
- Under 0.05 only: recon.retriggerBlocked 380 to 318 (-16.3%, p 0.0026).

## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.972 (gate 1.25)
- the 20 changed records first part at simulated second: min 92.1, p10 127.05, median 161.1, p90 214.05, max 221.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 726 | 718 | -0.4 | 19 | 9 | 10 | 1 |
| `usKills` | 225 | 250 | 1.25 | 20 | 11 | 9 | 0.8238 |
| `geKills` | 501 | 468 | -1.65 | 18 | 6 | 12 | 0.2379 |
| `fire.total` | 20832 | 20117 | -35.75 | 20 | 10 | 10 | 1 |
| `fire.hits` | 1604 | 1583 | -1.05 | 18 | 10 | 8 | 0.8145 |
| `retreatSamples` | 34583 | 37322 | 136.95 | 20 | 13 | 7 | 0.2632 |
| `movementResolver.changes` | 102421 | 105207 | 139.3 | 20 | 12 | 8 | 0.5034 |
| `grenades.throws` | 36 | 29 | -0.35 | 9 | 5 | 4 | 1 |
| `grenades.bursts` | 36 | 29 | -0.35 | 9 | 5 | 4 | 1 |
| `grenades.wounded` | 16 | 15 | -0.05 | 1 | 0 | 1 | 1 |
| `grenades.casualties` | 6 | 4 | -0.1 | 1 | 0 | 1 | 1 |
| `grenades.suppressed` | 52 | 47 | -0.25 | 4 | 1 | 3 | 0.625 |
| `grenades.friendlyWounded` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 6 | 6 | 0 | 5 | 3 | 2 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 3 | 2 | -0.05 | 4 | 2 | 2 | 1 |
| `loopAlerts.length` | 605 | 631 | 1.3 | 20 | 13 | 7 | 0.2632 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 101 | 113 | 0.6 | 19 | 11 | 8 | 0.6476 |
| `stallOutcomes.wakes` | 4 | 4 | 0 | 5 | 3 | 2 | 1 |
| `stallOutcomes.repeats` | 1 | 0 | -0.05 | 1 | 0 | 1 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1339 | 740 | -29.95 | 20 | 0 | 20 | 0 |
| `recon.contacts` | 364 | 132 | -11.6 | 19 | 0 | 19 | 0 |
| `recon.noContact` | 243 | 228 | -0.75 | 16 | 5 | 11 | 0.2101 |
| `recon.timeouts` | 39 | 43 | 0.2 | 13 | 8 | 5 | 0.5811 |
| `recon.cancelled` | 668 | 316 | -17.6 | 20 | 0 | 20 | 0 |
| `recon.reportsDelivered` | 1570 | 458 | -55.6 | 20 | 1 | 19 | 0 |
| `recon.retriggerBlocked` | 380 | 318 | -3.1 | 20 | 3 | 17 | 0.0026 |
| `squadPerformance.meanOverall` | 1625.1 | 1620.2 | -0.245 | 19 | 8 | 11 | 0.6476 |
| `squadPerformance.p10Overall` | 1495.6 | 1498.1 | 0.125 | 15 | 9 | 6 | 0.6072 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1283.8 | 1259.3000000000002 | -1.225 | 20 | 9 | 11 | 0.8238 |
| `squadPerformance.meanMovement` | 1994.5999999999997 | 1996.0999999999997 | 0.075 | 11 | 9 | 2 | 0.0654 |
| `squadPerformance.meanControl` | 1845.1 | 1834.7 | -0.52 | 20 | 6 | 14 | 0.1153 |
| `squadPerformance.meanCohesion` | 1789.1000000000001 | 1803.3 | 0.71 | 20 | 13 | 7 | 0.2632 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

815-accept-20261110-0008 92.1 s (timeline) · 815-accept-20261110-0002 127.05 s (timeline) · 815-accept-20261110-0007 136.05 s (timeline) · 815-accept-20261110-0010 136.05 s (timeline) · 815-accept-20261110-0001 141 s (timeline) · 815-accept-20261110-0017 142.05 s (timeline) · 815-accept-20261110-0013 146.1 s (timeline) · 815-accept-20261110-0012 154.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1874&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1874`); it opens the seed that parts earliest, and the dropdowns choose another.

