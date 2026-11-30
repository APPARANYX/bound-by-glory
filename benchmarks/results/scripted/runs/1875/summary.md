# Benchmark run #1875 · scripted scenario `scripted-scout-0003` (meeting), windows `contact+60,every60`

- **OFF** flags: `strategicInterception=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ 93c55de · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/46502121103) · build v29-dev

## Verdict

**INERT: all 7 pairs identical in every field**


## Paired comparison (off against on)

- **7** pairs (unpaired: off 0, on 0) · identical in every field: **7** · runtime errors off 0 / on 0 · wall time on/off x1.014 (gate 1.25)
- no record has a timeline or stress series that parts

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 133 | 133 | 0 | 0 | 0 | 0 | 1 |
| `usKills` | 40 | 40 | 0 | 0 | 0 | 0 | 1 |
| `geKills` | 93 | 93 | 0 | 0 | 0 | 0 | 1 |
| `fire.total` | 1262 | 1262 | 0 | 0 | 0 | 0 | 1 |
| `fire.hits` | 69 | 69 | 0 | 0 | 0 | 0 | 1 |
| `retreatSamples` | 2555 | 2555 | 0 | 0 | 0 | 0 | 1 |
| `movementResolver.changes` | 36783 | 36783 | 0 | 0 | 0 | 0 | 1 |
| `grenades.throws` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.bursts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.wounded` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.casualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyWounded` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `loopAlerts.length` | 48 | 48 | 0 | 0 | 0 | 0 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 32 | 32 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.wakes` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 143 | 143 | 0 | 0 | 0 | 0 | 1 |
| `recon.contacts` | 20 | 20 | 0 | 0 | 0 | 0 | 1 |
| `recon.noContact` | 67 | 67 | 0 | 0 | 0 | 0 | 1 |
| `recon.timeouts` | 4 | 4 | 0 | 0 | 0 | 0 | 1 |
| `recon.cancelled` | 48 | 48 | 0 | 0 | 0 | 0 | 1 |
| `recon.reportsDelivered` | 105 | 105 | 0 | 0 | 0 | 0 | 1 |
| `recon.retriggerBlocked` | 125 | 125 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanOverall` | 572.5999999999999 | 572.5999999999999 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.p10Overall` | 533.6 | 533.6 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 438.6 | 438.6 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMovement` | 677.6 | 677.6 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanControl` | 678.7 | 678.7 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanCohesion` | 572.9 | 572.9 | 0 | 0 | 0 | 0 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## Where the arms part (simulated seconds)

scripted-scout-0003 (identical)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1875&repo=APPARANYX%2Fbound-by-glory&pick=-end&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1875`); it opens the full-length record (`pick=-end`), and the dropdowns choose another.

