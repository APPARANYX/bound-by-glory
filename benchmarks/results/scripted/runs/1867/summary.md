# Benchmark run #1867 · 60 seeds from `815-accept-20261110` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&controllerTakeNew=0&controllerRetreatReask=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ fb6740d · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/46348656358) · build v29-dev

## Verdict

**WEAK: 20 of 20 pairs changed (median first part 289.5 s); 1 of 42 counters under p 0.05 (about 2.1 by chance); casualties -0.3% (p 0.8145)**

- Under 0.05 only: writerConflicts 12 to 0 (-100.0%, p 0.0313).

## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.989 (gate 1.25)
- the 18 changed records first part at simulated second: min 187.05, p10 244.05, median 289.5, p90 477, max 513

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 677 | 675 | -0.1 | 18 | 8 | 10 | 0.8145 |
| `usKills` | 308 | 329 | 1.05 | 16 | 10 | 6 | 0.4545 |
| `geKills` | 369 | 346 | -1.15 | 17 | 5 | 12 | 0.1435 |
| `fire.total` | 27407 | 27808 | 20.05 | 18 | 12 | 6 | 0.2379 |
| `fire.hits` | 1582 | 1588 | 0.3 | 18 | 10 | 8 | 0.8145 |
| `retreatSamples` | 38793 | 38741 | -2.6 | 18 | 11 | 7 | 0.4807 |
| `movementResolver.changes` | 98727 | 96766 | -98.05 | 18 | 8 | 10 | 0.8145 |
| `grenades.throws` | 13 | 16 | 0.15 | 8 | 5 | 3 | 0.7266 |
| `grenades.bursts` | 13 | 14 | 0.05 | 7 | 4 | 3 | 1 |
| `grenades.wounded` | 9 | 4 | -0.25 | 4 | 2 | 2 | 1 |
| `grenades.casualties` | 3 | 0 | -0.15 | 1 | 0 | 1 | 1 |
| `grenades.suppressed` | 12 | 7 | -0.25 | 4 | 1 | 3 | 0.625 |
| `grenades.friendlyWounded` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 0 | 3 | 0.15 | 2 | 2 | 0 | 0.5 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 6 | 6 | 0 | 2 | 1 | 1 | 1 |
| `loopAlerts.length` | 702 | 697 | -0.25 | 16 | 7 | 9 | 0.8036 |
| `writerConflicts` | 12 | 0 | -0.6 | 6 | 0 | 6 | 0.0313 |
| `regroups.entries` | 122 | 130 | 0.4 | 15 | 8 | 7 | 1 |
| `stallOutcomes.wakes` | 3 | 3 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1125 | 1186 | 3.05 | 17 | 10 | 7 | 0.6291 |
| `recon.contacts` | 288 | 288 | 0 | 15 | 7 | 8 | 1 |
| `recon.noContact` | 263 | 262 | -0.05 | 10 | 5 | 5 | 1 |
| `recon.timeouts` | 29 | 34 | 0.25 | 8 | 6 | 2 | 0.2891 |
| `recon.cancelled` | 536 | 581 | 2.25 | 17 | 11 | 6 | 0.3323 |
| `recon.reportsDelivered` | 1199 | 1150 | -2.45 | 16 | 6 | 10 | 0.4545 |
| `recon.retriggerBlocked` | 352 | 359 | 0.35 | 13 | 8 | 5 | 0.5811 |
| `squadPerformance.meanOverall` | 1608.4000000000003 | 1610.9 | 0.125 | 19 | 9 | 10 | 1 |
| `squadPerformance.p10Overall` | 1489.2 | 1488.4 | -0.04 | 8 | 5 | 3 | 0.7266 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1249.8 | 1242.6999999999998 | -0.355 | 18 | 6 | 12 | 0.2379 |
| `squadPerformance.meanMovement` | 1995.6 | 1995.6999999999996 | 0.005 | 9 | 5 | 4 | 1 |
| `squadPerformance.meanControl` | 1844.7 | 1853.6000000000001 | 0.445 | 18 | 12 | 6 | 0.2379 |
| `squadPerformance.meanCohesion` | 1791.9 | 1794.8000000000004 | 0.145 | 18 | 9 | 9 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

815-accept-20261110-0003 187.05 s (timeline) · 815-accept-20261110-0006 244.05 s (timeline) · 815-accept-20261110-0011 246 s (timeline) · 815-accept-20261110-0016 248.1 s (timeline) · 815-accept-20261110-0002 267 s (timeline) · 815-accept-20261110-0004 267 s (timeline) · 815-accept-20261110-0018 276 s (timeline) · 815-accept-20261110-0012 279 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1867&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1867`); it opens the seed that parts earliest, and the dropdowns choose another.

