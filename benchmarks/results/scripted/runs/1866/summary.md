# Benchmark run #1866 · 60 seeds from `815-accept-20261110` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&controllerTakeNew=0&controllerRetreatReask=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ fb6740d · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/46348649802) · build v29-dev

## Verdict

**WEAK: 24 of 24 pairs changed (median first part 353.1 s); 3 of 42 counters under p 0.05 (about 2.1 by chance); casualties +0.7% (p 0.6476)**

- Under 0.05 only: squadPerformance.meanOverall 1855.6999999999998 to 1853.6999999999996 (-0.1%, p 0.0192); recon.orders 628 to 607 (-3.3%, p 0.0352); recon.retriggerBlocked 528 to 510 (-3.4%, p 0.0352).
- Unpaired records: off 34, on 0 (a seed or checkpoint only one arm reached: the flag changed how long the battle lasted, or a shard failed).

## Paired comparison (off against on)

- **24** pairs (unpaired: off 34, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.972 (gate 1.25)
- the 22 changed records first part at simulated second: min 251.1, p10 311.1, median 353.1, p90 455.1, max 565.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 857 | 863 | 0.25 | 19 | 11 | 8 | 0.6476 |
| `usKills` | 401 | 401 | 0 | 18 | 9 | 9 | 1 |
| `geKills` | 456 | 462 | 0.25 | 19 | 10 | 9 | 1 |
| `fire.total` | 29826 | 30587 | 31.7083 | 22 | 13 | 9 | 0.5235 |
| `fire.hits` | 2058 | 2052 | -0.25 | 21 | 10 | 11 | 1 |
| `retreatSamples` | 42492 | 43347 | 35.625 | 21 | 12 | 9 | 0.6636 |
| `movementResolver.changes` | 164961 | 164989 | 1.1667 | 22 | 10 | 12 | 0.8318 |
| `grenades.throws` | 18 | 21 | 0.125 | 9 | 6 | 3 | 0.5078 |
| `grenades.bursts` | 18 | 21 | 0.125 | 9 | 6 | 3 | 0.5078 |
| `grenades.wounded` | 15 | 11 | -0.1667 | 4 | 1 | 3 | 0.625 |
| `grenades.casualties` | 2 | 2 | 0 | 2 | 1 | 1 | 1 |
| `grenades.suppressed` | 26 | 20 | -0.25 | 4 | 1 | 3 | 0.625 |
| `grenades.friendlyWounded` | 2 | 1 | -0.0417 | 1 | 0 | 1 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 1 | 3 | 0.0833 | 4 | 3 | 1 | 0.625 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 18 | 15 | -0.125 | 11 | 4 | 7 | 0.5488 |
| `loopAlerts.length` | 1259 | 1217 | -1.75 | 22 | 8 | 14 | 0.2863 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 180 | 188 | 0.3333 | 20 | 11 | 9 | 0.8238 |
| `stallOutcomes.wakes` | 4 | 4 | 0 | 2 | 1 | 1 | 1 |
| `stallOutcomes.repeats` | 4 | 3 | -0.0417 | 1 | 0 | 1 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 628 | 607 | -0.875 | 15 | 3 | 12 | 0.0352 |
| `recon.contacts` | 37 | 42 | 0.2083 | 16 | 9 | 7 | 0.8036 |
| `recon.noContact` | 347 | 341 | -0.25 | 12 | 4 | 8 | 0.3877 |
| `recon.timeouts` | 2 | 1 | -0.0417 | 1 | 0 | 1 | 1 |
| `recon.cancelled` | 221 | 204 | -0.7083 | 16 | 4 | 12 | 0.0768 |
| `recon.reportsDelivered` | 145 | 146 | 0.0417 | 13 | 6 | 7 | 1 |
| `recon.retriggerBlocked` | 528 | 510 | -0.75 | 15 | 3 | 12 | 0.0352 |
| `squadPerformance.meanOverall` | 1855.6999999999998 | 1853.6999999999996 | -0.0833 | 19 | 4 | 15 | 0.0192 |
| `squadPerformance.p10Overall` | 1777.1 | 1775.8999999999999 | -0.05 | 13 | 8 | 5 | 0.5811 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1351.8000000000002 | 1350 | -0.075 | 20 | 10 | 10 | 1 |
| `squadPerformance.meanMovement` | 2389.2 | 2389.8999999999996 | 0.0292 | 13 | 8 | 5 | 0.5811 |
| `squadPerformance.meanControl` | 2111.4 | 2117.0999999999995 | 0.2375 | 22 | 13 | 9 | 0.5235 |
| `squadPerformance.meanCohesion` | 2147.3000000000006 | 2150.3 | 0.125 | 19 | 11 | 8 | 0.6476 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

815-accept-20261110-0002 251.1 s (timeline) · 815-accept-20261110-0030 309 s (timeline) · 815-accept-20261110-0001 311.1 s (timeline) · 815-accept-20261110-0016 313.05 s (timeline) · 815-accept-20261110-0020 324 s (timeline) · 815-accept-20261110-0017 330 s (timeline) · 815-accept-20261110-0033 333 s (timeline) · 815-accept-20261110-0010 333.15 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1866&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1866`); it opens the seed that parts earliest, and the dropdowns choose another.

