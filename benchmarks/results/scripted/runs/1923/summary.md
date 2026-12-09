# Benchmark run #1923 · 20 seeds from `883-fresh-20261209` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0` · **ON** flags: `strategicInterception=0`
- work/spec005-r5-review-fixes @ 0d9d63f · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48306629519) · build v29-dev

## Verdict

**INERT: all 20 pairs identical in every field**


## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **20** · runtime errors off 0 / on 0 · wall time on/off x0.971 (gate 1.25)
- no record has a timeline or stress series that parts

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 794 | 794 | 0 | 0 | 0 | 0 | 1 |
| `usKills` | 329 | 329 | 0 | 0 | 0 | 0 | 1 |
| `geKills` | 465 | 465 | 0 | 0 | 0 | 0 | 1 |
| `fire.total` | 21395 | 21395 | 0 | 0 | 0 | 0 | 1 |
| `fire.hits` | 1783 | 1783 | 0 | 0 | 0 | 0 | 1 |
| `retreatSamples` | 32724 | 32724 | 0 | 0 | 0 | 0 | 1 |
| `movementResolver.changes` | 137742 | 137742 | 0 | 0 | 0 | 0 | 1 |
| `grenades.throws` | 33 | 33 | 0 | 0 | 0 | 0 | 1 |
| `grenades.bursts` | 33 | 33 | 0 | 0 | 0 | 0 | 1 |
| `grenades.wounded` | 23 | 23 | 0 | 0 | 0 | 0 | 1 |
| `grenades.casualties` | 9 | 9 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 37 | 37 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyWounded` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 14 | 14 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 22 | 22 | 0 | 0 | 0 | 0 | 1 |
| `loopAlerts.length` | 961 | 961 | 0 | 0 | 0 | 0 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 200 | 200 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.wakes` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 7 | 7 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 7 | 7 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 512 | 512 | 0 | 0 | 0 | 0 | 1 |
| `recon.contacts` | 33 | 33 | 0 | 0 | 0 | 0 | 1 |
| `recon.noContact` | 323 | 323 | 0 | 0 | 0 | 0 | 1 |
| `recon.timeouts` | 4 | 4 | 0 | 0 | 0 | 0 | 1 |
| `recon.cancelled` | 121 | 121 | 0 | 0 | 0 | 0 | 1 |
| `recon.reportsDelivered` | 125 | 125 | 0 | 0 | 0 | 0 | 1 |
| `recon.retriggerBlocked` | 437 | 437 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanOverall` | 1548.5 | 1548.5 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.p10Overall` | 1480 | 1480 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1144.8 | 1144.8 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMovement` | 1990.5000000000002 | 1990.5000000000002 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanControl` | 1745.3999999999999 | 1745.3999999999999 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanCohesion` | 1790.9 | 1790.9 | 0 | 0 | 0 | 0 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

883-fresh-20261209-0001 (identical) · 883-fresh-20261209-0002 (identical) · 883-fresh-20261209-0003 (identical) · 883-fresh-20261209-0004 (identical) · 883-fresh-20261209-0005 (identical) · 883-fresh-20261209-0006 (identical) · 883-fresh-20261209-0007 (identical) · 883-fresh-20261209-0008 (identical)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1923&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec005-r5-review-fixes/ai_flow_live.html?bench=1923&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1923`); it opens the seed that parts earliest, and the dropdowns choose another.

