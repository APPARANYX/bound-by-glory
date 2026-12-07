# Benchmark run #1903 · 20 seeds from `862-fresh-20261207` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0` · **ON** flags: `strategicInterception=0`
- work/phase-e-e3b-15n-15o-20261207 @ 407db08 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/47931939399) · build v29-dev

## Verdict

**INERT: all 20 pairs identical in every field**


## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **20** · runtime errors off 0 / on 0 · wall time on/off x1.014 (gate 1.25)
- no record has a timeline or stress series that parts

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 697 | 697 | 0 | 0 | 0 | 0 | 1 |
| `usKills` | 324 | 324 | 0 | 0 | 0 | 0 | 1 |
| `geKills` | 373 | 373 | 0 | 0 | 0 | 0 | 1 |
| `fire.total` | 25593 | 25593 | 0 | 0 | 0 | 0 | 1 |
| `fire.hits` | 1506 | 1506 | 0 | 0 | 0 | 0 | 1 |
| `retreatSamples` | 42912 | 42912 | 0 | 0 | 0 | 0 | 1 |
| `movementResolver.changes` | 104391 | 104391 | 0 | 0 | 0 | 0 | 1 |
| `grenades.throws` | 15 | 15 | 0 | 0 | 0 | 0 | 1 |
| `grenades.bursts` | 15 | 15 | 0 | 0 | 0 | 0 | 1 |
| `grenades.wounded` | 8 | 8 | 0 | 0 | 0 | 0 | 1 |
| `grenades.casualties` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 23 | 23 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyWounded` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 3 | 3 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 6 | 6 | 0 | 0 | 0 | 0 | 1 |
| `loopAlerts.length` | 651 | 651 | 0 | 0 | 0 | 0 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 123 | 123 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.wakes` | 3 | 3 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1094 | 1094 | 0 | 0 | 0 | 0 | 1 |
| `recon.contacts` | 253 | 253 | 0 | 0 | 0 | 0 | 1 |
| `recon.noContact` | 269 | 269 | 0 | 0 | 0 | 0 | 1 |
| `recon.timeouts` | 21 | 21 | 0 | 0 | 0 | 0 | 1 |
| `recon.cancelled` | 531 | 531 | 0 | 0 | 0 | 0 | 1 |
| `recon.reportsDelivered` | 969 | 969 | 0 | 0 | 0 | 0 | 1 |
| `recon.retriggerBlocked` | 333 | 333 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanOverall` | 1603.2 | 1603.2 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.p10Overall` | 1486.4 | 1486.4 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1231.1000000000001 | 1231.1000000000001 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMovement` | 1996.7000000000005 | 1996.7000000000005 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanControl` | 1854.9 | 1854.9 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanCohesion` | 1822.4999999999995 | 1822.4999999999995 | 0 | 0 | 0 | 0 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

862-fresh-20261207-0001 (identical) · 862-fresh-20261207-0002 (identical) · 862-fresh-20261207-0003 (identical) · 862-fresh-20261207-0004 (identical) · 862-fresh-20261207-0005 (identical) · 862-fresh-20261207-0006 (identical) · 862-fresh-20261207-0007 (identical) · 862-fresh-20261207-0008 (identical)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1903&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/phase-e-e3b-15n-15o-20261207/ai_flow_live.html?bench=1903&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1903`); it opens the seed that parts earliest, and the dropdowns choose another.

