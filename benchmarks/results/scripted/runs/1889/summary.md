# Benchmark run #1889 · 60 seeds from `849-fresh-20261203` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ 4728cb6 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/47237814435) · build v29-dev

## Verdict

**INERT: all 18 pairs identical in every field**


## Paired comparison (off against on)

- **18** pairs (unpaired: off 0, on 0) · identical in every field: **18** · runtime errors off 0 / on 0 · wall time on/off x1.007 (gate 1.25)
- no record has a timeline or stress series that parts

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 655 | 655 | 0 | 0 | 0 | 0 | 1 |
| `usKills` | 284 | 284 | 0 | 0 | 0 | 0 | 1 |
| `geKills` | 371 | 371 | 0 | 0 | 0 | 0 | 1 |
| `fire.total` | 22685 | 22685 | 0 | 0 | 0 | 0 | 1 |
| `fire.hits` | 1500 | 1500 | 0 | 0 | 0 | 0 | 1 |
| `retreatSamples` | 28548 | 28548 | 0 | 0 | 0 | 0 | 1 |
| `movementResolver.changes` | 125748 | 125748 | 0 | 0 | 0 | 0 | 1 |
| `grenades.throws` | 28 | 28 | 0 | 0 | 0 | 0 | 1 |
| `grenades.bursts` | 28 | 28 | 0 | 0 | 0 | 0 | 1 |
| `grenades.wounded` | 17 | 17 | 0 | 0 | 0 | 0 | 1 |
| `grenades.casualties` | 5 | 5 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 31 | 31 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyWounded` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 6 | 6 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 17 | 17 | 0 | 0 | 0 | 0 | 1 |
| `loopAlerts.length` | 843 | 843 | 0 | 0 | 0 | 0 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 130 | 130 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.wakes` | 3 | 3 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 450 | 450 | 0 | 0 | 0 | 0 | 1 |
| `recon.contacts` | 34 | 34 | 0 | 0 | 0 | 0 | 1 |
| `recon.noContact` | 294 | 294 | 0 | 0 | 0 | 0 | 1 |
| `recon.timeouts` | 6 | 6 | 0 | 0 | 0 | 0 | 1 |
| `recon.cancelled` | 103 | 103 | 0 | 0 | 0 | 0 | 1 |
| `recon.reportsDelivered` | 118 | 118 | 0 | 0 | 0 | 0 | 1 |
| `recon.retriggerBlocked` | 397 | 397 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanOverall` | 1395.4 | 1395.4 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.p10Overall` | 1333.1 | 1333.1 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1040.3999999999999 | 1040.3999999999999 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMovement` | 1792 | 1792 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanControl` | 1570.5999999999997 | 1570.5999999999997 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanCohesion` | 1608.0000000000002 | 1608.0000000000002 | 0 | 0 | 0 | 0 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

849-fresh-20261203-0001 (identical) · 849-fresh-20261203-0002 (identical) · 849-fresh-20261203-0003 (identical) · 849-fresh-20261203-0004 (identical) · 849-fresh-20261203-0005 (identical) · 849-fresh-20261203-0006 (identical) · 849-fresh-20261203-0007 (identical) · 849-fresh-20261203-0008 (identical)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1889&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1889`); it opens the seed that parts earliest, and the dropdowns choose another.

