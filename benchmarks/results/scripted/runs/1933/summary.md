# Benchmark run #1933 · 20 seeds from `887t-fresh-20261209` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&stableStandDown=0` · **ON** flags: `strategicInterception=0`
- work/spec005-r4-review-fixes @ c18301c · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48392390940) · build v29-dev

## Verdict

**MOVED: 20 of 20 pairs changed (median first part 6 s); 2 of 42 counters under p 0.05 (about 2.1 by chance), 1 under 0.0012; casualties -0.4% (p 0.5034)**

- Clears the Bonferroni line (p < 0.0012): movementResolver.changes 100849 to 135105 (+34.0%, p 0).
- Under 0.05 only: fire.total 22498 to 18164 (-19.3%, p 0.0026).

## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.958 (gate 1.25)
- the 20 changed records first part at simulated second: min 5.1, p10 5.1, median 6, p90 6, max 6

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 732 | 729 | -0.15 | 20 | 8 | 12 | 0.5034 |
| `usKills` | 358 | 379 | 1.05 | 20 | 12 | 8 | 0.5034 |
| `geKills` | 374 | 350 | -1.2 | 18 | 10 | 8 | 0.8145 |
| `fire.total` | 22498 | 18164 | -216.7 | 20 | 3 | 17 | 0.0026 |
| `fire.hits` | 1608 | 1525 | -4.15 | 20 | 7 | 13 | 0.2632 |
| `retreatSamples` | 40421 | 39441 | -49 | 20 | 11 | 9 | 0.8238 |
| `movementResolver.changes` | 100849 | 135105 | 1712.8 | 20 | 20 | 0 | 0 |
| `grenades.throws` | 48 | 44 | -0.2 | 12 | 6 | 6 | 1 |
| `grenades.bursts` | 48 | 44 | -0.2 | 12 | 6 | 6 | 1 |
| `grenades.wounded` | 29 | 31 | 0.1 | 7 | 4 | 3 | 1 |
| `grenades.casualties` | 6 | 14 | 0.4 | 5 | 3 | 2 | 1 |
| `grenades.suppressed` | 56 | 66 | 0.5 | 7 | 4 | 3 | 1 |
| `grenades.friendlyWounded` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 11 | 2 | -0.45 | 3 | 0 | 3 | 0.25 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 3 | 2 | -0.05 | 4 | 1 | 3 | 0.625 |
| `loopAlerts.length` | 631 | 684 | 2.65 | 19 | 12 | 7 | 0.3593 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 101 | 111 | 0.5 | 17 | 9 | 8 | 1 |
| `stallOutcomes.wakes` | 2 | 3 | 0.05 | 3 | 2 | 1 | 1 |
| `stallOutcomes.repeats` | 0 | 1 | 0.05 | 1 | 1 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1090 | 1189 | 4.95 | 20 | 11 | 9 | 0.8238 |
| `recon.contacts` | 297 | 313 | 0.8 | 20 | 10 | 10 | 1 |
| `recon.noContact` | 271 | 290 | 0.95 | 16 | 12 | 4 | 0.0768 |
| `recon.timeouts` | 27 | 30 | 0.15 | 16 | 8 | 8 | 1 |
| `recon.cancelled` | 473 | 539 | 3.3 | 20 | 14 | 6 | 0.1153 |
| `recon.reportsDelivered` | 1059 | 1274 | 10.75 | 20 | 9 | 11 | 0.8238 |
| `recon.retriggerBlocked` | 350 | 379 | 1.45 | 19 | 12 | 7 | 0.3593 |
| `squadPerformance.meanOverall` | 1615.8999999999996 | 1608.5999999999997 | -0.365 | 20 | 11 | 9 | 0.8238 |
| `squadPerformance.p10Overall` | 1494.2 | 1485 | -0.46 | 12 | 4 | 8 | 0.3877 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1260.3999999999999 | 1254.1 | -0.315 | 20 | 10 | 10 | 1 |
| `squadPerformance.meanMovement` | 1995.6999999999998 | 1996.1000000000004 | 0.02 | 10 | 6 | 4 | 0.7539 |
| `squadPerformance.meanControl` | 1853.8000000000002 | 1846.8999999999999 | -0.345 | 20 | 8 | 12 | 0.5034 |
| `squadPerformance.meanCohesion` | 1815.4 | 1809.1999999999998 | -0.31 | 20 | 9 | 11 | 0.8238 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

887t-fresh-20261209-0005 5.1 s (timeline) · 887t-fresh-20261209-0008 5.1 s (timeline) · 887t-fresh-20261209-0009 5.1 s (timeline) · 887t-fresh-20261209-0011 5.1 s (timeline) · 887t-fresh-20261209-0014 5.1 s (timeline) · 887t-fresh-20261209-0015 5.1 s (timeline) · 887t-fresh-20261209-0020 5.1 s (timeline) · 887t-fresh-20261209-0001 6 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1933&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec005-r4-review-fixes/ai_flow_live.html?bench=1933&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1933`); it opens the seed that parts earliest, and the dropdowns choose another.

