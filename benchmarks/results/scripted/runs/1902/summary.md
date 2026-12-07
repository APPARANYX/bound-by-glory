# Benchmark run #1902 · 20 seeds from `862-fresh-20261207` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0` · **ON** flags: `strategicInterception=0`
- work/phase-e-e3b-15n-15o-20261207 @ 407db08 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/47931920256) · build v29-dev

## Verdict

**INERT: all 20 pairs identical in every field**


## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **20** · runtime errors off 0 / on 0 · wall time on/off x1.035 (gate 1.25)
- no record has a timeline or stress series that parts

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 711 | 711 | 0 | 0 | 0 | 0 | 1 |
| `usKills` | 314 | 314 | 0 | 0 | 0 | 0 | 1 |
| `geKills` | 397 | 397 | 0 | 0 | 0 | 0 | 1 |
| `fire.total` | 25810 | 25810 | 0 | 0 | 0 | 0 | 1 |
| `fire.hits` | 1676 | 1676 | 0 | 0 | 0 | 0 | 1 |
| `retreatSamples` | 36227 | 36227 | 0 | 0 | 0 | 0 | 1 |
| `movementResolver.changes` | 139550 | 139550 | 0 | 0 | 0 | 0 | 1 |
| `grenades.throws` | 22 | 22 | 0 | 0 | 0 | 0 | 1 |
| `grenades.bursts` | 22 | 22 | 0 | 0 | 0 | 0 | 1 |
| `grenades.wounded` | 15 | 15 | 0 | 0 | 0 | 0 | 1 |
| `grenades.casualties` | 4 | 4 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 30 | 30 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyWounded` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 5 | 5 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 13 | 13 | 0 | 0 | 0 | 0 | 1 |
| `loopAlerts.length` | 1068 | 1068 | 0 | 0 | 0 | 0 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 187 | 187 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.wakes` | 3 | 3 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 483 | 483 | 0 | 0 | 0 | 0 | 1 |
| `recon.contacts` | 32 | 32 | 0 | 0 | 0 | 0 | 1 |
| `recon.noContact` | 317 | 317 | 0 | 0 | 0 | 0 | 1 |
| `recon.timeouts` | 6 | 6 | 0 | 0 | 0 | 0 | 1 |
| `recon.cancelled` | 117 | 117 | 0 | 0 | 0 | 0 | 1 |
| `recon.reportsDelivered` | 115 | 115 | 0 | 0 | 0 | 0 | 1 |
| `recon.retriggerBlocked` | 416 | 416 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanOverall` | 1545.8999999999996 | 1545.8999999999996 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.p10Overall` | 1479.2 | 1479.2 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1134.5 | 1134.5 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMovement` | 1991.3000000000002 | 1991.3000000000002 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanControl` | 1742.3999999999999 | 1742.3999999999999 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanCohesion` | 1796.2 | 1796.2 | 0 | 0 | 0 | 0 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

862-fresh-20261207-0001 (identical) · 862-fresh-20261207-0002 (identical) · 862-fresh-20261207-0003 (identical) · 862-fresh-20261207-0004 (identical) · 862-fresh-20261207-0005 (identical) · 862-fresh-20261207-0006 (identical) · 862-fresh-20261207-0007 (identical) · 862-fresh-20261207-0008 (identical)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1902&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/phase-e-e3b-15n-15o-20261207/ai_flow_live.html?bench=1902&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1902`); it opens the seed that parts earliest, and the dropdowns choose another.

