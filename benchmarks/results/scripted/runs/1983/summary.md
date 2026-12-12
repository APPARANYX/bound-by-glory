# Benchmark run #1983 · 20 seeds from `918-fresh-20261212` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&workPlacement=0` · **ON** flags: `strategicInterception=0`
- claude/414-work-placement @ 519d642 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48988161601) · build v29-dev

## Verdict

**INERT: all 20 pairs identical in every field**


## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **20** · runtime errors off 0 / on 0 · wall time on/off x0.997 (gate 1.25)
- no record has a timeline or stress series that parts

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 790 | 790 | 0 | 0 | 0 | 0 | 1 |
| `usKills` | 350 | 350 | 0 | 0 | 0 | 0 | 1 |
| `geKills` | 440 | 440 | 0 | 0 | 0 | 0 | 1 |
| `fire.total` | 21256 | 21256 | 0 | 0 | 0 | 0 | 1 |
| `fire.hits` | 1844 | 1844 | 0 | 0 | 0 | 0 | 1 |
| `retreatSamples` | 44254 | 44254 | 0 | 0 | 0 | 0 | 1 |
| `movementResolver.changes` | 91631 | 91631 | 0 | 0 | 0 | 0 | 1 |
| `grenades.throws` | 38 | 38 | 0 | 0 | 0 | 0 | 1 |
| `grenades.bursts` | 38 | 38 | 0 | 0 | 0 | 0 | 1 |
| `grenades.wounded` | 33 | 33 | 0 | 0 | 0 | 0 | 1 |
| `grenades.casualties` | 7 | 7 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 71 | 71 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyWounded` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 12 | 12 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 29 | 29 | 0 | 0 | 0 | 0 | 1 |
| `loopAlerts.length` | 935 | 935 | 0 | 0 | 0 | 0 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 138 | 138 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.wakes` | 3 | 3 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 604 | 604 | 0 | 0 | 0 | 0 | 1 |
| `recon.contacts` | 40 | 40 | 0 | 0 | 0 | 0 | 1 |
| `recon.noContact` | 325 | 325 | 0 | 0 | 0 | 0 | 1 |
| `recon.timeouts` | 6 | 6 | 0 | 0 | 0 | 0 | 1 |
| `recon.cancelled` | 211 | 211 | 0 | 0 | 0 | 0 | 1 |
| `recon.reportsDelivered` | 198 | 198 | 0 | 0 | 0 | 0 | 1 |
| `recon.retriggerBlocked` | 474 | 474 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanOverall` | 1558.9999999999998 | 1558.9999999999998 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.p10Overall` | 1493.3 | 1493.3 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1136.6000000000001 | 1136.6000000000001 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMovement` | 1993.2999999999997 | 1993.2999999999997 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanControl` | 1766.3999999999996 | 1766.3999999999996 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanCohesion` | 1853.6000000000001 | 1853.6000000000001 | 0 | 0 | 0 | 0 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

918-fresh-20261212-0001 (identical) · 918-fresh-20261212-0002 (identical) · 918-fresh-20261212-0003 (identical) · 918-fresh-20261212-0004 (identical) · 918-fresh-20261212-0005 (identical) · 918-fresh-20261212-0006 (identical) · 918-fresh-20261212-0007 (identical) · 918-fresh-20261212-0008 (identical)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1983&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1983`); it opens the seed that parts earliest, and the dropdowns choose another.

