# Benchmark run #1935 · 20 seeds from `887t-fresh-20261209` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&stableStandDown=0` · **ON** flags: `strategicInterception=0`
- work/spec005-r4-rollback-order @ 8c4430c · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48422862461) · build v29-dev

## Verdict

**MOVED: 20 of 20 pairs changed (median first part 5.55 s); 3 of 42 counters under p 0.05 (about 2.1 by chance), 2 under 0.0012; casualties -9.4% (p 0.1153)**

- Clears the Bonferroni line (p < 0.0012): movementResolver.changes 137962 to 159172 (+15.4%, p 0); loopAlerts.length 959 to 1228 (+28.1%, p 0.0004).
- Under 0.05 only: squadPerformance.meanControl 1741.5 to 1715.8000000000002 (-1.5%, p 0.0118).

## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.008 (gate 1.25)
- the 20 changed records first part at simulated second: min 5.1, p10 5.1, median 5.55, p90 6, max 6

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 789 | 715 | -3.7 | 20 | 6 | 14 | 0.1153 |
| `usKills` | 335 | 296 | -1.95 | 20 | 7 | 13 | 0.2632 |
| `geKills` | 454 | 419 | -1.75 | 20 | 8 | 12 | 0.5034 |
| `fire.total` | 20516 | 22247 | 86.55 | 20 | 12 | 8 | 0.5034 |
| `fire.hits` | 1761 | 1534 | -11.35 | 18 | 5 | 13 | 0.0963 |
| `retreatSamples` | 33667 | 31435 | -111.6 | 20 | 7 | 13 | 0.2632 |
| `movementResolver.changes` | 137962 | 159172 | 1060.5 | 20 | 20 | 0 | 0 |
| `grenades.throws` | 32 | 27 | -0.25 | 13 | 6 | 7 | 1 |
| `grenades.bursts` | 32 | 27 | -0.25 | 13 | 6 | 7 | 1 |
| `grenades.wounded` | 25 | 21 | -0.2 | 6 | 3 | 3 | 1 |
| `grenades.casualties` | 11 | 7 | -0.2 | 4 | 2 | 2 | 1 |
| `grenades.suppressed` | 53 | 31 | -1.1 | 10 | 3 | 7 | 0.3438 |
| `grenades.friendlyWounded` | 2 | 0 | -0.1 | 2 | 0 | 2 | 0.5 |
| `grenades.friendlyCasualties` | 1 | 0 | -0.05 | 1 | 0 | 1 | 1 |
| `grenades.aborted` | 3 | 4 | 0.05 | 6 | 3 | 3 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 19 | 16 | -0.15 | 12 | 4 | 8 | 0.3877 |
| `loopAlerts.length` | 959 | 1228 | 13.45 | 20 | 18 | 2 | 0.0004 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 149 | 179 | 1.5 | 17 | 11 | 6 | 0.3323 |
| `stallOutcomes.wakes` | 2 | 4 | 0.1 | 5 | 3 | 2 | 1 |
| `stallOutcomes.repeats` | 0 | 2 | 0.1 | 2 | 2 | 0 | 0.5 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 536 | 565 | 1.45 | 19 | 10 | 9 | 1 |
| `recon.contacts` | 40 | 31 | -0.45 | 14 | 5 | 9 | 0.424 |
| `recon.noContact` | 340 | 351 | 0.55 | 18 | 11 | 7 | 0.4807 |
| `recon.timeouts` | 6 | 4 | -0.1 | 9 | 4 | 5 | 1 |
| `recon.cancelled` | 135 | 151 | 0.8 | 19 | 9 | 10 | 1 |
| `recon.reportsDelivered` | 155 | 136 | -0.95 | 17 | 9 | 8 | 1 |
| `recon.retriggerBlocked` | 452 | 473 | 1.05 | 19 | 12 | 7 | 0.3593 |
| `squadPerformance.meanOverall` | 1549.7 | 1543.5 | -0.31 | 17 | 5 | 12 | 0.1435 |
| `squadPerformance.p10Overall` | 1479.4 | 1476.3 | -0.155 | 13 | 6 | 7 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1146.0000000000002 | 1152.2 | 0.31 | 20 | 13 | 7 | 0.2632 |
| `squadPerformance.meanMovement` | 1992.4 | 1991.8999999999996 | -0.025 | 12 | 5 | 7 | 0.7744 |
| `squadPerformance.meanControl` | 1741.5 | 1715.8000000000002 | -1.285 | 20 | 4 | 16 | 0.0118 |
| `squadPerformance.meanCohesion` | 1800.7 | 1787.6999999999996 | -0.65 | 20 | 8 | 12 | 0.5034 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

887t-fresh-20261209-0001 5.1 s (timeline) · 887t-fresh-20261209-0005 5.1 s (timeline) · 887t-fresh-20261209-0007 5.1 s (timeline) · 887t-fresh-20261209-0008 5.1 s (timeline) · 887t-fresh-20261209-0009 5.1 s (timeline) · 887t-fresh-20261209-0011 5.1 s (timeline) · 887t-fresh-20261209-0012 5.1 s (timeline) · 887t-fresh-20261209-0014 5.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1935&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec005-r4-rollback-order/ai_flow_live.html?bench=1935&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1935`); it opens the seed that parts earliest, and the dropdowns choose another.

