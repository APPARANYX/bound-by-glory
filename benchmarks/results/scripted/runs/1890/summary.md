# Benchmark run #1890 · 60 seeds from `849-fresh-20261203` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ 4728cb6 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/47237818862) · build v29-dev

## Verdict

**INERT: all 19 pairs identical in every field**


## Paired comparison (off against on)

- **19** pairs (unpaired: off 0, on 0) · identical in every field: **19** · runtime errors off 0 / on 0 · wall time on/off x0.998 (gate 1.25)
- no record has a timeline or stress series that parts

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 584 | 584 | 0 | 0 | 0 | 0 | 1 |
| `usKills` | 181 | 181 | 0 | 0 | 0 | 0 | 1 |
| `geKills` | 403 | 403 | 0 | 0 | 0 | 0 | 1 |
| `fire.total` | 21499 | 21499 | 0 | 0 | 0 | 0 | 1 |
| `fire.hits` | 1230 | 1230 | 0 | 0 | 0 | 0 | 1 |
| `retreatSamples` | 36659 | 36659 | 0 | 0 | 0 | 0 | 1 |
| `movementResolver.changes` | 91182 | 91182 | 0 | 0 | 0 | 0 | 1 |
| `grenades.throws` | 7 | 7 | 0 | 0 | 0 | 0 | 1 |
| `grenades.bursts` | 7 | 7 | 0 | 0 | 0 | 0 | 1 |
| `grenades.wounded` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.casualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyWounded` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `loopAlerts.length` | 591 | 591 | 0 | 0 | 0 | 0 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 94 | 94 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.wakes` | 3 | 3 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1084 | 1084 | 0 | 0 | 0 | 0 | 1 |
| `recon.contacts` | 246 | 246 | 0 | 0 | 0 | 0 | 1 |
| `recon.noContact` | 268 | 268 | 0 | 0 | 0 | 0 | 1 |
| `recon.timeouts` | 36 | 36 | 0 | 0 | 0 | 0 | 1 |
| `recon.cancelled` | 513 | 513 | 0 | 0 | 0 | 0 | 1 |
| `recon.reportsDelivered` | 941 | 941 | 0 | 0 | 0 | 0 | 1 |
| `recon.retriggerBlocked` | 324 | 324 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanOverall` | 1530.4 | 1530.4 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.p10Overall` | 1415.9 | 1415.9 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1176.8000000000002 | 1176.8000000000002 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMovement` | 1896.1999999999996 | 1896.1999999999996 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanControl` | 1759.9999999999998 | 1759.9999999999998 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanCohesion` | 1712.8 | 1712.8 | 0 | 0 | 0 | 0 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

849-fresh-20261203-0001 (identical) · 849-fresh-20261203-0002 (identical) · 849-fresh-20261203-0004 (identical) · 849-fresh-20261203-0005 (identical) · 849-fresh-20261203-0006 (identical) · 849-fresh-20261203-0007 (identical) · 849-fresh-20261203-0008 (identical) · 849-fresh-20261203-0009 (identical)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1890&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1890`); it opens the seed that parts earliest, and the dropdowns choose another.

