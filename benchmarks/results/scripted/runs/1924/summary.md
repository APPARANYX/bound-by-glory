# Benchmark run #1924 · 20 seeds from `883-fresh-20261209` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0` · **ON** flags: `strategicInterception=0`
- work/spec005-r5-review-fixes @ 0d9d63f · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48307073132) · build v29-dev

## Verdict

**INERT: all 20 pairs identical in every field**


## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **20** · runtime errors off 0 / on 0 · wall time on/off x0.994 (gate 1.25)
- no record has a timeline or stress series that parts

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 752 | 752 | 0 | 0 | 0 | 0 | 1 |
| `usKills` | 338 | 338 | 0 | 0 | 0 | 0 | 1 |
| `geKills` | 414 | 414 | 0 | 0 | 0 | 0 | 1 |
| `fire.total` | 22104 | 22104 | 0 | 0 | 0 | 0 | 1 |
| `fire.hits` | 1699 | 1699 | 0 | 0 | 0 | 0 | 1 |
| `retreatSamples` | 39945 | 39945 | 0 | 0 | 0 | 0 | 1 |
| `movementResolver.changes` | 104083 | 104083 | 0 | 0 | 0 | 0 | 1 |
| `grenades.throws` | 65 | 65 | 0 | 0 | 0 | 0 | 1 |
| `grenades.bursts` | 64 | 64 | 0 | 0 | 0 | 0 | 1 |
| `grenades.wounded` | 45 | 45 | 0 | 0 | 0 | 0 | 1 |
| `grenades.casualties` | 12 | 12 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 117 | 117 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyWounded` | 3 | 3 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 9 | 9 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 11 | 11 | 0 | 0 | 0 | 0 | 1 |
| `loopAlerts.length` | 516 | 516 | 0 | 0 | 0 | 0 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 136 | 136 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.wakes` | 4 | 4 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1154 | 1154 | 0 | 0 | 0 | 0 | 1 |
| `recon.contacts` | 287 | 287 | 0 | 0 | 0 | 0 | 1 |
| `recon.noContact` | 284 | 284 | 0 | 0 | 0 | 0 | 1 |
| `recon.timeouts` | 44 | 44 | 0 | 0 | 0 | 0 | 1 |
| `recon.cancelled` | 513 | 513 | 0 | 0 | 0 | 0 | 1 |
| `recon.reportsDelivered` | 1053 | 1053 | 0 | 0 | 0 | 0 | 1 |
| `recon.retriggerBlocked` | 345 | 345 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanOverall` | 1619.1 | 1619.1 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.p10Overall` | 1488.3999999999996 | 1488.3999999999996 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1280.3 | 1280.3 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMovement` | 1995.4999999999998 | 1995.4999999999998 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanControl` | 1848.1000000000001 | 1848.1000000000001 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanCohesion` | 1792.3 | 1792.3 | 0 | 0 | 0 | 0 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

883-fresh-20261209-0001 (identical) · 883-fresh-20261209-0002 (identical) · 883-fresh-20261209-0003 (identical) · 883-fresh-20261209-0004 (identical) · 883-fresh-20261209-0005 (identical) · 883-fresh-20261209-0006 (identical) · 883-fresh-20261209-0007 (identical) · 883-fresh-20261209-0008 (identical)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1924&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec005-r5-review-fixes/ai_flow_live.html?bench=1924&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1924`); it opens the seed that parts earliest, and the dropdowns choose another.

