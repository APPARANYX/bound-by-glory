# Benchmark run #1892 · 20 seeds from `849-fresh-20261203` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ 4728cb6 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/47251033965) · build v29-dev

## Verdict

**INERT: all 20 pairs identical in every field**


## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **20** · runtime errors off 0 / on 0 · wall time on/off x1.001 (gate 1.25)
- no record has a timeline or stress series that parts

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 622 | 622 | 0 | 0 | 0 | 0 | 1 |
| `usKills` | 197 | 197 | 0 | 0 | 0 | 0 | 1 |
| `geKills` | 425 | 425 | 0 | 0 | 0 | 0 | 1 |
| `fire.total` | 22057 | 22057 | 0 | 0 | 0 | 0 | 1 |
| `fire.hits` | 1304 | 1304 | 0 | 0 | 0 | 0 | 1 |
| `retreatSamples` | 37453 | 37453 | 0 | 0 | 0 | 0 | 1 |
| `movementResolver.changes` | 97088 | 97088 | 0 | 0 | 0 | 0 | 1 |
| `grenades.throws` | 11 | 11 | 0 | 0 | 0 | 0 | 1 |
| `grenades.bursts` | 11 | 11 | 0 | 0 | 0 | 0 | 1 |
| `grenades.wounded` | 4 | 4 | 0 | 0 | 0 | 0 | 1 |
| `grenades.casualties` | 3 | 3 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 3 | 3 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyWounded` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `loopAlerts.length` | 619 | 619 | 0 | 0 | 0 | 0 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 95 | 95 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.wakes` | 3 | 3 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1164 | 1164 | 0 | 0 | 0 | 0 | 1 |
| `recon.contacts` | 275 | 275 | 0 | 0 | 0 | 0 | 1 |
| `recon.noContact` | 291 | 291 | 0 | 0 | 0 | 0 | 1 |
| `recon.timeouts` | 38 | 38 | 0 | 0 | 0 | 0 | 1 |
| `recon.cancelled` | 537 | 537 | 0 | 0 | 0 | 0 | 1 |
| `recon.reportsDelivered` | 1088 | 1088 | 0 | 0 | 0 | 0 | 1 |
| `recon.retriggerBlocked` | 341 | 341 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanOverall` | 1614.5 | 1614.5 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.p10Overall` | 1491.6 | 1491.6 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1252.5000000000002 | 1252.5000000000002 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMovement` | 1995.8999999999996 | 1995.8999999999996 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanControl` | 1848.4999999999998 | 1848.4999999999998 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanCohesion` | 1800.6 | 1800.6 | 0 | 0 | 0 | 0 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

849-fresh-20261203-0001 (identical) · 849-fresh-20261203-0002 (identical) · 849-fresh-20261203-0003 (identical) · 849-fresh-20261203-0004 (identical) · 849-fresh-20261203-0005 (identical) · 849-fresh-20261203-0006 (identical) · 849-fresh-20261203-0007 (identical) · 849-fresh-20261203-0008 (identical)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1892&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1892`); it opens the seed that parts earliest, and the dropdowns choose another.

