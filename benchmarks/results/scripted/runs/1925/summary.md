# Benchmark run #1925 · 20 seeds from `883-fresh-20261209` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0` · **ON** flags: `strategicInterception=0`
- work/spec005-r5-review-fixes @ 0d9d63f · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48307075232) · build v29-dev

## Verdict

**INERT: all 20 pairs identical in every field**


## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **20** · runtime errors off 0 / on 0 · wall time on/off x0.997 (gate 1.25)
- no record has a timeline or stress series that parts

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 730 | 730 | 0 | 0 | 0 | 0 | 1 |
| `usKills` | 301 | 301 | 0 | 0 | 0 | 0 | 1 |
| `geKills` | 429 | 429 | 0 | 0 | 0 | 0 | 1 |
| `fire.total` | 20420 | 20420 | 0 | 0 | 0 | 0 | 1 |
| `fire.hits` | 1710 | 1710 | 0 | 0 | 0 | 0 | 1 |
| `retreatSamples` | 33590 | 33590 | 0 | 0 | 0 | 0 | 1 |
| `movementResolver.changes` | 101903 | 101903 | 0 | 0 | 0 | 0 | 1 |
| `grenades.throws` | 46 | 46 | 0 | 0 | 0 | 0 | 1 |
| `grenades.bursts` | 46 | 46 | 0 | 0 | 0 | 0 | 1 |
| `grenades.wounded` | 23 | 23 | 0 | 0 | 0 | 0 | 1 |
| `grenades.casualties` | 7 | 7 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 87 | 87 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyWounded` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 15 | 15 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `loopAlerts.length` | 560 | 560 | 0 | 0 | 0 | 0 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 93 | 93 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.wakes` | 4 | 4 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 4 | 4 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1118 | 1118 | 0 | 0 | 0 | 0 | 1 |
| `recon.contacts` | 269 | 269 | 0 | 0 | 0 | 0 | 1 |
| `recon.noContact` | 286 | 286 | 0 | 0 | 0 | 0 | 1 |
| `recon.timeouts` | 43 | 43 | 0 | 0 | 0 | 0 | 1 |
| `recon.cancelled` | 503 | 503 | 0 | 0 | 0 | 0 | 1 |
| `recon.reportsDelivered` | 1104 | 1104 | 0 | 0 | 0 | 0 | 1 |
| `recon.retriggerBlocked` | 333 | 333 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanOverall` | 1620.7 | 1620.7 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.p10Overall` | 1491.1999999999998 | 1491.1999999999998 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1289.5000000000002 | 1289.5000000000002 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMovement` | 1995.7 | 1995.7 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanControl` | 1836.9 | 1836.9 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanCohesion` | 1775.3999999999999 | 1775.3999999999999 | 0 | 0 | 0 | 0 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

883-fresh-20261209-0001 (identical) · 883-fresh-20261209-0002 (identical) · 883-fresh-20261209-0003 (identical) · 883-fresh-20261209-0004 (identical) · 883-fresh-20261209-0005 (identical) · 883-fresh-20261209-0006 (identical) · 883-fresh-20261209-0007 (identical) · 883-fresh-20261209-0008 (identical)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1925&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec005-r5-review-fixes/ai_flow_live.html?bench=1925&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1925`); it opens the seed that parts earliest, and the dropdowns choose another.

