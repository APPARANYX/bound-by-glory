# Benchmark run #1904 · 20 seeds from `862-fresh-20261207` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0` · **ON** flags: `strategicInterception=0`
- work/phase-e-e3b-15n-15o-20261207 @ 407db08 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/47931953360) · build v29-dev

## Verdict

**INERT: all 20 pairs identical in every field**


## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **20** · runtime errors off 0 / on 0 · wall time on/off x0.986 (gate 1.25)
- no record has a timeline or stress series that parts

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 669 | 669 | 0 | 0 | 0 | 0 | 1 |
| `usKills` | 204 | 204 | 0 | 0 | 0 | 0 | 1 |
| `geKills` | 465 | 465 | 0 | 0 | 0 | 0 | 1 |
| `fire.total` | 19771 | 19771 | 0 | 0 | 0 | 0 | 1 |
| `fire.hits` | 1569 | 1569 | 0 | 0 | 0 | 0 | 1 |
| `retreatSamples` | 40370 | 40370 | 0 | 0 | 0 | 0 | 1 |
| `movementResolver.changes` | 101937 | 101937 | 0 | 0 | 0 | 0 | 1 |
| `grenades.throws` | 32 | 32 | 0 | 0 | 0 | 0 | 1 |
| `grenades.bursts` | 32 | 32 | 0 | 0 | 0 | 0 | 1 |
| `grenades.wounded` | 25 | 25 | 0 | 0 | 0 | 0 | 1 |
| `grenades.casualties` | 6 | 6 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 78 | 78 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyWounded` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 5 | 5 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 3 | 3 | 0 | 0 | 0 | 0 | 1 |
| `loopAlerts.length` | 576 | 576 | 0 | 0 | 0 | 0 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 109 | 109 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.wakes` | 5 | 5 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1226 | 1226 | 0 | 0 | 0 | 0 | 1 |
| `recon.contacts` | 331 | 331 | 0 | 0 | 0 | 0 | 1 |
| `recon.noContact` | 273 | 273 | 0 | 0 | 0 | 0 | 1 |
| `recon.timeouts` | 29 | 29 | 0 | 0 | 0 | 0 | 1 |
| `recon.cancelled` | 567 | 567 | 0 | 0 | 0 | 0 | 1 |
| `recon.reportsDelivered` | 1451 | 1451 | 0 | 0 | 0 | 0 | 1 |
| `recon.retriggerBlocked` | 334 | 334 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanOverall` | 1610.3000000000002 | 1610.3000000000002 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.p10Overall` | 1487.2 | 1487.2 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1257.1000000000001 | 1257.1000000000001 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMovement` | 1995.4 | 1995.4 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanControl` | 1855.5 | 1855.5 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanCohesion` | 1795.6 | 1795.6 | 0 | 0 | 0 | 0 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

862-fresh-20261207-0001 (identical) · 862-fresh-20261207-0002 (identical) · 862-fresh-20261207-0003 (identical) · 862-fresh-20261207-0004 (identical) · 862-fresh-20261207-0005 (identical) · 862-fresh-20261207-0006 (identical) · 862-fresh-20261207-0007 (identical) · 862-fresh-20261207-0008 (identical)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1904&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/phase-e-e3b-15n-15o-20261207/ai_flow_live.html?bench=1904&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1904`); it opens the seed that parts earliest, and the dropdowns choose another.

