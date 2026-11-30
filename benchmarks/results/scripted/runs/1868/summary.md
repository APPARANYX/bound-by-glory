# Benchmark run #1868 · 60 seeds from `815-accept-20261110` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&controllerTakeNew=0&controllerRetreatReask=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ fb6740d · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/46348665948) · build v29-dev

## Verdict

**QUIET: 20 of 20 pairs changed (median first part 308.1 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties -2.3% (p 0.6072)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.996 (gate 1.25)
- the 15 changed records first part at simulated second: min 194.1, p10 252, median 308.1, p90 460.05, max 477.15

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 705 | 689 | -0.8 | 15 | 9 | 6 | 0.6072 |
| `usKills` | 229 | 228 | -0.05 | 12 | 7 | 5 | 0.7744 |
| `geKills` | 476 | 461 | -0.75 | 11 | 5 | 6 | 1 |
| `fire.total` | 19432 | 18961 | -23.55 | 15 | 6 | 9 | 0.6072 |
| `fire.hits` | 1491 | 1523 | 1.6 | 14 | 9 | 5 | 0.424 |
| `retreatSamples` | 35002 | 36423 | 71.05 | 12 | 9 | 3 | 0.146 |
| `movementResolver.changes` | 97948 | 97431 | -25.85 | 15 | 4 | 11 | 0.1185 |
| `grenades.throws` | 33 | 30 | -0.15 | 5 | 2 | 3 | 1 |
| `grenades.bursts` | 32 | 30 | -0.1 | 5 | 2 | 3 | 1 |
| `grenades.wounded` | 30 | 28 | -0.1 | 3 | 1 | 2 | 1 |
| `grenades.casualties` | 12 | 12 | 0 | 2 | 1 | 1 | 1 |
| `grenades.suppressed` | 82 | 82 | 0 | 3 | 1 | 2 | 1 |
| `grenades.friendlyWounded` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 6 | 6 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 7 | 3 | -0.2 | 2 | 0 | 2 | 0.5 |
| `loopAlerts.length` | 542 | 524 | -0.9 | 15 | 6 | 9 | 0.6072 |
| `writerConflicts` | 2 | 0 | -0.1 | 1 | 0 | 1 | 1 |
| `regroups.entries` | 89 | 83 | -0.3 | 7 | 2 | 5 | 0.4531 |
| `stallOutcomes.wakes` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1306 | 1305 | -0.05 | 13 | 6 | 7 | 1 |
| `recon.contacts` | 338 | 340 | 0.1 | 11 | 5 | 6 | 1 |
| `recon.noContact` | 245 | 253 | 0.4 | 11 | 7 | 4 | 0.5488 |
| `recon.timeouts` | 37 | 39 | 0.1 | 8 | 4 | 4 | 1 |
| `recon.cancelled` | 671 | 654 | -0.85 | 13 | 4 | 9 | 0.2668 |
| `recon.reportsDelivered` | 1361 | 1339 | -1.1 | 14 | 9 | 5 | 0.424 |
| `recon.retriggerBlocked` | 359 | 372 | 0.65 | 11 | 7 | 4 | 0.5488 |
| `squadPerformance.meanOverall` | 1616.7000000000005 | 1614.1000000000001 | -0.13 | 16 | 8 | 8 | 1 |
| `squadPerformance.p10Overall` | 1487.9 | 1487.6 | -0.015 | 6 | 2 | 4 | 0.6875 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1286.0000000000002 | 1275.1000000000001 | -0.545 | 13 | 5 | 8 | 0.5811 |
| `squadPerformance.meanMovement` | 1995.5 | 1995.9 | 0.02 | 8 | 6 | 2 | 0.2891 |
| `squadPerformance.meanControl` | 1833.9999999999998 | 1840.1000000000001 | 0.305 | 15 | 8 | 7 | 1 |
| `squadPerformance.meanCohesion` | 1771.1 | 1780 | 0.445 | 14 | 11 | 3 | 0.0574 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

815-accept-20261110-0001 194.1 s (timeline) · 815-accept-20261110-0006 252 s (timeline) · 815-accept-20261110-0010 261 s (timeline) · 815-accept-20261110-0015 262.05 s (timeline) · 815-accept-20261110-0017 263.1 s (timeline) · 815-accept-20261110-0018 290.1 s (timeline) · 815-accept-20261110-0007 300 s (timeline) · 815-accept-20261110-0011 308.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1868&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1868`); it opens the seed that parts earliest, and the dropdowns choose another.

