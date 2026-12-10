# Benchmark run #1938 · 20 seeds from `887t-fresh-20261209` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&stableStandDown=0` · **ON** flags: `strategicInterception=0`
- work/spec005-r4-release-reorder-fix @ a91da30 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48498979820) · build v29-dev

## Verdict

**MOVED: 20 of 20 pairs changed (median first part 6 s); 6 of 42 counters under p 0.05 (about 2.1 by chance), 2 under 0.0012; casualties -0.6% (p 0.8238)**

- Clears the Bonferroni line (p < 0.0012): movementResolver.changes 137962 to 113465 (-17.8%, p 0); recon.cancelled 135 to 205 (+51.9%, p 0.0007).
- Under 0.05 only: squadPerformance.meanCohesion 1800.7 to 1842.2 (+2.3%, p 0.0118); vacantObjectiveStalls.length 19 to 33 (+73.7%, p 0.0352); recon.orders 536 to 650 (+21.3%, p 0.0414); recon.retriggerBlocked 452 to 507 (+12.2%, p 0.049).

## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.998 (gate 1.25)
- the 20 changed records first part at simulated second: min 5.1, p10 5.1, median 6, p90 7.05, max 7.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 789 | 784 | -0.25 | 20 | 9 | 11 | 0.8238 |
| `usKills` | 335 | 338 | 0.15 | 19 | 8 | 11 | 0.6476 |
| `geKills` | 454 | 446 | -0.4 | 18 | 10 | 8 | 0.8145 |
| `fire.total` | 20516 | 20472 | -2.2 | 20 | 10 | 10 | 1 |
| `fire.hits` | 1761 | 1765 | 0.2 | 20 | 11 | 9 | 0.8238 |
| `retreatSamples` | 33667 | 36292 | 131.25 | 20 | 11 | 9 | 0.8238 |
| `movementResolver.changes` | 137962 | 113465 | -1224.85 | 20 | 0 | 20 | 0 |
| `grenades.throws` | 32 | 40 | 0.4 | 14 | 7 | 7 | 1 |
| `grenades.bursts` | 32 | 40 | 0.4 | 14 | 7 | 7 | 1 |
| `grenades.wounded` | 25 | 32 | 0.35 | 8 | 5 | 3 | 0.7266 |
| `grenades.casualties` | 11 | 10 | -0.05 | 6 | 4 | 2 | 0.6875 |
| `grenades.suppressed` | 53 | 66 | 0.65 | 10 | 5 | 5 | 1 |
| `grenades.friendlyWounded` | 2 | 0 | -0.1 | 2 | 0 | 2 | 0.5 |
| `grenades.friendlyCasualties` | 1 | 0 | -0.05 | 1 | 0 | 1 | 1 |
| `grenades.aborted` | 3 | 5 | 0.1 | 5 | 3 | 2 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 19 | 33 | 0.7 | 15 | 12 | 3 | 0.0352 |
| `loopAlerts.length` | 959 | 950 | -0.45 | 20 | 12 | 8 | 0.5034 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 149 | 167 | 0.9 | 19 | 10 | 9 | 1 |
| `stallOutcomes.wakes` | 2 | 1 | -0.05 | 3 | 1 | 2 | 1 |
| `stallOutcomes.repeats` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 536 | 650 | 5.7 | 20 | 15 | 5 | 0.0414 |
| `recon.contacts` | 40 | 50 | 0.5 | 14 | 7 | 7 | 1 |
| `recon.noContact` | 340 | 359 | 0.95 | 18 | 9 | 9 | 1 |
| `recon.timeouts` | 6 | 6 | 0 | 9 | 4 | 5 | 1 |
| `recon.cancelled` | 135 | 205 | 3.5 | 19 | 17 | 2 | 0.0007 |
| `recon.reportsDelivered` | 155 | 278 | 6.15 | 19 | 13 | 6 | 0.1671 |
| `recon.retriggerBlocked` | 452 | 507 | 2.75 | 17 | 13 | 4 | 0.049 |
| `squadPerformance.meanOverall` | 1549.7 | 1553.4 | 0.185 | 18 | 12 | 6 | 0.2379 |
| `squadPerformance.p10Overall` | 1479.4 | 1480.3999999999999 | 0.05 | 13 | 7 | 6 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1146.0000000000002 | 1151.9 | 0.295 | 20 | 10 | 10 | 1 |
| `squadPerformance.meanMovement` | 1992.4 | 1992.8000000000004 | 0.02 | 17 | 10 | 7 | 0.6291 |
| `squadPerformance.meanControl` | 1741.5 | 1730.1 | -0.57 | 19 | 9 | 10 | 1 |
| `squadPerformance.meanCohesion` | 1800.7 | 1842.2 | 2.075 | 20 | 16 | 4 | 0.0118 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

887t-fresh-20261209-0001 5.1 s (timeline) · 887t-fresh-20261209-0009 5.1 s (timeline) · 887t-fresh-20261209-0012 5.1 s (timeline) · 887t-fresh-20261209-0002 6 s (timeline) · 887t-fresh-20261209-0004 6 s (timeline) · 887t-fresh-20261209-0005 6 s (timeline) · 887t-fresh-20261209-0006 6 s (timeline) · 887t-fresh-20261209-0007 6 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1938&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec005-r4-release-reorder-fix/ai_flow_live.html?bench=1938&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1938`); it opens the seed that parts earliest, and the dropdowns choose another.

