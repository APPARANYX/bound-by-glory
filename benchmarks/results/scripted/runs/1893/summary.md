# Benchmark run #1893 · 20 seeds from `850-fresh-20261204` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ 96df026 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/47421543287) · build v29-dev

## Verdict

**INERT: all 20 pairs identical in every field**


## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **20** · runtime errors off 0 / on 0 · wall time on/off x1.006 (gate 1.25)
- no record has a timeline or stress series that parts

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 789 | 789 | 0 | 0 | 0 | 0 | 1 |
| `usKills` | 364 | 364 | 0 | 0 | 0 | 0 | 1 |
| `geKills` | 425 | 425 | 0 | 0 | 0 | 0 | 1 |
| `fire.total` | 22206 | 22206 | 0 | 0 | 0 | 0 | 1 |
| `fire.hits` | 1755 | 1755 | 0 | 0 | 0 | 0 | 1 |
| `retreatSamples` | 32417 | 32417 | 0 | 0 | 0 | 0 | 1 |
| `movementResolver.changes` | 137041 | 137041 | 0 | 0 | 0 | 0 | 1 |
| `grenades.throws` | 39 | 39 | 0 | 0 | 0 | 0 | 1 |
| `grenades.bursts` | 39 | 39 | 0 | 0 | 0 | 0 | 1 |
| `grenades.wounded` | 32 | 32 | 0 | 0 | 0 | 0 | 1 |
| `grenades.casualties` | 12 | 12 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 58 | 58 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyWounded` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 5 | 5 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 17 | 17 | 0 | 0 | 0 | 0 | 1 |
| `loopAlerts.length` | 1026 | 1026 | 0 | 0 | 0 | 0 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 168 | 168 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.wakes` | 4 | 4 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 506 | 506 | 0 | 0 | 0 | 0 | 1 |
| `recon.contacts` | 39 | 39 | 0 | 0 | 0 | 0 | 1 |
| `recon.noContact` | 319 | 319 | 0 | 0 | 0 | 0 | 1 |
| `recon.timeouts` | 6 | 6 | 0 | 0 | 0 | 0 | 1 |
| `recon.cancelled` | 128 | 128 | 0 | 0 | 0 | 0 | 1 |
| `recon.reportsDelivered` | 171 | 171 | 0 | 0 | 0 | 0 | 1 |
| `recon.retriggerBlocked` | 442 | 442 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanOverall` | 1546.7 | 1546.7 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.p10Overall` | 1477.1 | 1477.1 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1147.6 | 1147.6 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMovement` | 1991.3000000000002 | 1991.3000000000002 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanControl` | 1738.7000000000003 | 1738.7000000000003 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanCohesion` | 1779.9000000000003 | 1779.9000000000003 | 0 | 0 | 0 | 0 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

850-fresh-20261204-0001 (identical) · 850-fresh-20261204-0002 (identical) · 850-fresh-20261204-0003 (identical) · 850-fresh-20261204-0004 (identical) · 850-fresh-20261204-0005 (identical) · 850-fresh-20261204-0006 (identical) · 850-fresh-20261204-0007 (identical) · 850-fresh-20261204-0008 (identical)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1893&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1893`); it opens the seed that parts earliest, and the dropdowns choose another.

