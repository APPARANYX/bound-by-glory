# Benchmark run #1895 · 20 seeds from `850-fresh-20261204` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ 96df026 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/47421574967) · build v29-dev

## Verdict

**INERT: all 20 pairs identical in every field**


## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **20** · runtime errors off 0 / on 0 · wall time on/off x0.996 (gate 1.25)
- no record has a timeline or stress series that parts

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 721 | 721 | 0 | 0 | 0 | 0 | 1 |
| `usKills` | 381 | 381 | 0 | 0 | 0 | 0 | 1 |
| `geKills` | 340 | 340 | 0 | 0 | 0 | 0 | 1 |
| `fire.total` | 22732 | 22732 | 0 | 0 | 0 | 0 | 1 |
| `fire.hits` | 1775 | 1775 | 0 | 0 | 0 | 0 | 1 |
| `retreatSamples` | 41569 | 41569 | 0 | 0 | 0 | 0 | 1 |
| `movementResolver.changes` | 103376 | 103376 | 0 | 0 | 0 | 0 | 1 |
| `grenades.throws` | 37 | 37 | 0 | 0 | 0 | 0 | 1 |
| `grenades.bursts` | 37 | 37 | 0 | 0 | 0 | 0 | 1 |
| `grenades.wounded` | 32 | 32 | 0 | 0 | 0 | 0 | 1 |
| `grenades.casualties` | 15 | 15 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 66 | 66 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyWounded` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 9 | 9 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 5 | 5 | 0 | 0 | 0 | 0 | 1 |
| `loopAlerts.length` | 645 | 645 | 0 | 0 | 0 | 0 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 104 | 104 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.wakes` | 5 | 5 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1128 | 1128 | 0 | 0 | 0 | 0 | 1 |
| `recon.contacts` | 273 | 273 | 0 | 0 | 0 | 0 | 1 |
| `recon.noContact` | 277 | 277 | 0 | 0 | 0 | 0 | 1 |
| `recon.timeouts` | 28 | 28 | 0 | 0 | 0 | 0 | 1 |
| `recon.cancelled` | 529 | 529 | 0 | 0 | 0 | 0 | 1 |
| `recon.reportsDelivered` | 974 | 974 | 0 | 0 | 0 | 0 | 1 |
| `recon.retriggerBlocked` | 347 | 347 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanOverall` | 1610.3000000000004 | 1610.3000000000004 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.p10Overall` | 1487.3999999999999 | 1487.3999999999999 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1234.8 | 1234.8 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMovement` | 1996.5 | 1996.5 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanControl` | 1858.6999999999998 | 1858.6999999999998 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanCohesion` | 1821.3000000000002 | 1821.3000000000002 | 0 | 0 | 0 | 0 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

850-fresh-20261204-0001 (identical) · 850-fresh-20261204-0002 (identical) · 850-fresh-20261204-0003 (identical) · 850-fresh-20261204-0004 (identical) · 850-fresh-20261204-0005 (identical) · 850-fresh-20261204-0006 (identical) · 850-fresh-20261204-0007 (identical) · 850-fresh-20261204-0008 (identical)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1895&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1895`); it opens the seed that parts earliest, and the dropdowns choose another.

