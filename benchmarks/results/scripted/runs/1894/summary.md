# Benchmark run #1894 · 20 seeds from `850-fresh-20261204` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ 96df026 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/47421568530) · build v29-dev

## Verdict

**INERT: all 20 pairs identical in every field**


## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **20** · runtime errors off 0 / on 0 · wall time on/off x0.992 (gate 1.25)
- no record has a timeline or stress series that parts

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 711 | 711 | 0 | 0 | 0 | 0 | 1 |
| `usKills` | 255 | 255 | 0 | 0 | 0 | 0 | 1 |
| `geKills` | 456 | 456 | 0 | 0 | 0 | 0 | 1 |
| `fire.total` | 19691 | 19691 | 0 | 0 | 0 | 0 | 1 |
| `fire.hits` | 1504 | 1504 | 0 | 0 | 0 | 0 | 1 |
| `retreatSamples` | 38473 | 38473 | 0 | 0 | 0 | 0 | 1 |
| `movementResolver.changes` | 102222 | 102222 | 0 | 0 | 0 | 0 | 1 |
| `grenades.throws` | 46 | 46 | 0 | 0 | 0 | 0 | 1 |
| `grenades.bursts` | 46 | 46 | 0 | 0 | 0 | 0 | 1 |
| `grenades.wounded` | 40 | 40 | 0 | 0 | 0 | 0 | 1 |
| `grenades.casualties` | 14 | 14 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 88 | 88 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyWounded` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 9 | 9 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `loopAlerts.length` | 652 | 652 | 0 | 0 | 0 | 0 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 124 | 124 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.wakes` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1284 | 1284 | 0 | 0 | 0 | 0 | 1 |
| `recon.contacts` | 364 | 364 | 0 | 0 | 0 | 0 | 1 |
| `recon.noContact` | 275 | 275 | 0 | 0 | 0 | 0 | 1 |
| `recon.timeouts` | 51 | 51 | 0 | 0 | 0 | 0 | 1 |
| `recon.cancelled` | 566 | 566 | 0 | 0 | 0 | 0 | 1 |
| `recon.reportsDelivered` | 1489 | 1489 | 0 | 0 | 0 | 0 | 1 |
| `recon.retriggerBlocked` | 354 | 354 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanOverall` | 1610.2999999999997 | 1610.2999999999997 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.p10Overall` | 1486.2000000000003 | 1486.2000000000003 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1266.4000000000003 | 1266.4000000000003 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMovement` | 1995.6 | 1995.6 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanControl` | 1833.3999999999996 | 1833.3999999999996 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanCohesion` | 1770.5999999999995 | 1770.5999999999995 | 0 | 0 | 0 | 0 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

850-fresh-20261204-0001 (identical) · 850-fresh-20261204-0002 (identical) · 850-fresh-20261204-0003 (identical) · 850-fresh-20261204-0004 (identical) · 850-fresh-20261204-0005 (identical) · 850-fresh-20261204-0006 (identical) · 850-fresh-20261204-0007 (identical) · 850-fresh-20261204-0008 (identical)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1894&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1894`); it opens the seed that parts earliest, and the dropdowns choose another.

