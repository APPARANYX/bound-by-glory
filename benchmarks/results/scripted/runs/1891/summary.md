# Benchmark run #1891 · 60 seeds from `849-fresh-20261203` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ 4728cb6 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/47246258753) · build v29-dev

## Verdict

**INERT: all 19 pairs identical in every field**


## Paired comparison (off against on)

- **19** pairs (unpaired: off 0, on 0) · identical in every field: **19** · runtime errors off 0 / on 0 · wall time on/off x0.975 (gate 1.25)
- no record has a timeline or stress series that parts

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 686 | 686 | 0 | 0 | 0 | 0 | 1 |
| `usKills` | 285 | 285 | 0 | 0 | 0 | 0 | 1 |
| `geKills` | 401 | 401 | 0 | 0 | 0 | 0 | 1 |
| `fire.total` | 24172 | 24172 | 0 | 0 | 0 | 0 | 1 |
| `fire.hits` | 1603 | 1603 | 0 | 0 | 0 | 0 | 1 |
| `retreatSamples` | 30501 | 30501 | 0 | 0 | 0 | 0 | 1 |
| `movementResolver.changes` | 132430 | 132430 | 0 | 0 | 0 | 0 | 1 |
| `grenades.throws` | 28 | 28 | 0 | 0 | 0 | 0 | 1 |
| `grenades.bursts` | 28 | 28 | 0 | 0 | 0 | 0 | 1 |
| `grenades.wounded` | 17 | 17 | 0 | 0 | 0 | 0 | 1 |
| `grenades.casualties` | 5 | 5 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 31 | 31 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyWounded` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 8 | 8 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 17 | 17 | 0 | 0 | 0 | 0 | 1 |
| `loopAlerts.length` | 894 | 894 | 0 | 0 | 0 | 0 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 134 | 134 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.wakes` | 3 | 3 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 474 | 474 | 0 | 0 | 0 | 0 | 1 |
| `recon.contacts` | 37 | 37 | 0 | 0 | 0 | 0 | 1 |
| `recon.noContact` | 307 | 307 | 0 | 0 | 0 | 0 | 1 |
| `recon.timeouts` | 6 | 6 | 0 | 0 | 0 | 0 | 1 |
| `recon.cancelled` | 109 | 109 | 0 | 0 | 0 | 0 | 1 |
| `recon.reportsDelivered` | 128 | 128 | 0 | 0 | 0 | 0 | 1 |
| `recon.retriggerBlocked` | 415 | 415 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanOverall` | 1473.1 | 1473.1 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.p10Overall` | 1407.3999999999999 | 1407.3999999999999 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1095.9 | 1095.9 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMovement` | 1891.9999999999998 | 1891.9999999999998 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanControl` | 1660.1999999999998 | 1660.1999999999998 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanCohesion` | 1698.2 | 1698.2 | 0 | 0 | 0 | 0 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

849-fresh-20261203-0001 (identical) · 849-fresh-20261203-0002 (identical) · 849-fresh-20261203-0003 (identical) · 849-fresh-20261203-0005 (identical) · 849-fresh-20261203-0006 (identical) · 849-fresh-20261203-0007 (identical) · 849-fresh-20261203-0008 (identical) · 849-fresh-20261203-0009 (identical)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1891&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1891`); it opens the seed that parts earliest, and the dropdowns choose another.

