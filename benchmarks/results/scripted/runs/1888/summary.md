# Benchmark run #1888 · 20 seeds from `849-fresh-20261203` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ 4728cb6 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/47237756248) · build v29-dev

## Verdict

**INERT: all 20 pairs identical in every field**


## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **20** · runtime errors off 0 / on 0 · wall time on/off x0.997 (gate 1.25)
- no record has a timeline or stress series that parts

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 709 | 709 | 0 | 0 | 0 | 0 | 1 |
| `usKills` | 327 | 327 | 0 | 0 | 0 | 0 | 1 |
| `geKills` | 382 | 382 | 0 | 0 | 0 | 0 | 1 |
| `fire.total` | 26255 | 26255 | 0 | 0 | 0 | 0 | 1 |
| `fire.hits` | 1626 | 1626 | 0 | 0 | 0 | 0 | 1 |
| `retreatSamples` | 45935 | 45935 | 0 | 0 | 0 | 0 | 1 |
| `movementResolver.changes` | 106369 | 106369 | 0 | 0 | 0 | 0 | 1 |
| `grenades.throws` | 53 | 53 | 0 | 0 | 0 | 0 | 1 |
| `grenades.bursts` | 53 | 53 | 0 | 0 | 0 | 0 | 1 |
| `grenades.wounded` | 39 | 39 | 0 | 0 | 0 | 0 | 1 |
| `grenades.casualties` | 13 | 13 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 105 | 105 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyWounded` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 9 | 9 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 3 | 3 | 0 | 0 | 0 | 0 | 1 |
| `loopAlerts.length` | 672 | 672 | 0 | 0 | 0 | 0 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 108 | 108 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.wakes` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1174 | 1174 | 0 | 0 | 0 | 0 | 1 |
| `recon.contacts` | 267 | 267 | 0 | 0 | 0 | 0 | 1 |
| `recon.noContact` | 278 | 278 | 0 | 0 | 0 | 0 | 1 |
| `recon.timeouts` | 48 | 48 | 0 | 0 | 0 | 0 | 1 |
| `recon.cancelled` | 549 | 549 | 0 | 0 | 0 | 0 | 1 |
| `recon.reportsDelivered` | 904 | 904 | 0 | 0 | 0 | 0 | 1 |
| `recon.retriggerBlocked` | 356 | 356 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanOverall` | 1607.0999999999997 | 1607.0999999999997 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.p10Overall` | 1493.9 | 1493.9 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1226 | 1226 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMovement` | 1996.3000000000002 | 1996.3000000000002 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanControl` | 1857 | 1857 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanCohesion` | 1827.3 | 1827.3 | 0 | 0 | 0 | 0 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

849-fresh-20261203-0001 (identical) · 849-fresh-20261203-0002 (identical) · 849-fresh-20261203-0003 (identical) · 849-fresh-20261203-0004 (identical) · 849-fresh-20261203-0005 (identical) · 849-fresh-20261203-0006 (identical) · 849-fresh-20261203-0007 (identical) · 849-fresh-20261203-0008 (identical)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1888&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1888`); it opens the seed that parts earliest, and the dropdowns choose another.

