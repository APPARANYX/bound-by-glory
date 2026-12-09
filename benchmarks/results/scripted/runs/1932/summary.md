# Benchmark run #1932 · 20 seeds from `887t-fresh-20261209` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&stableStandDown=0` · **ON** flags: `strategicInterception=0`
- work/spec005-r4-review-fixes @ c18301c · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48392385907) · build v29-dev

## Verdict

**MOVED: 20 of 20 pairs changed (median first part 5.55 s); 2 of 42 counters under p 0.05 (about 2.1 by chance), 1 under 0.0012; casualties -1.1% (p 1)**

- Clears the Bonferroni line (p < 0.0012): movementResolver.changes 137962 to 172878 (+25.3%, p 0).
- Under 0.05 only: recon.contacts 40 to 26 (-35.0%, p 0.0352).

## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.995 (gate 1.25)
- the 20 changed records first part at simulated second: min 5.1, p10 5.1, median 5.55, p90 6, max 6

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 789 | 780 | -0.45 | 19 | 10 | 9 | 1 |
| `usKills` | 335 | 305 | -1.5 | 19 | 7 | 12 | 0.3593 |
| `geKills` | 454 | 475 | 1.05 | 19 | 9 | 10 | 1 |
| `fire.total` | 20516 | 18698 | -90.9 | 20 | 9 | 11 | 0.8238 |
| `fire.hits` | 1761 | 1675 | -4.3 | 20 | 10 | 10 | 1 |
| `retreatSamples` | 33667 | 34160 | 24.65 | 20 | 11 | 9 | 0.8238 |
| `movementResolver.changes` | 137962 | 172878 | 1745.8 | 20 | 20 | 0 | 0 |
| `grenades.throws` | 32 | 17 | -0.75 | 12 | 4 | 8 | 0.3877 |
| `grenades.bursts` | 32 | 17 | -0.75 | 12 | 4 | 8 | 0.3877 |
| `grenades.wounded` | 25 | 13 | -0.6 | 7 | 4 | 3 | 1 |
| `grenades.casualties` | 11 | 3 | -0.4 | 4 | 2 | 2 | 1 |
| `grenades.suppressed` | 53 | 18 | -1.75 | 8 | 2 | 6 | 0.2891 |
| `grenades.friendlyWounded` | 2 | 0 | -0.1 | 2 | 0 | 2 | 0.5 |
| `grenades.friendlyCasualties` | 1 | 0 | -0.05 | 1 | 0 | 1 | 1 |
| `grenades.aborted` | 3 | 4 | 0.05 | 6 | 3 | 3 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 19 | 21 | 0.1 | 12 | 5 | 7 | 0.7744 |
| `loopAlerts.length` | 959 | 1017 | 2.9 | 20 | 12 | 8 | 0.5034 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 149 | 134 | -0.75 | 17 | 7 | 10 | 0.6291 |
| `stallOutcomes.wakes` | 2 | 1 | -0.05 | 3 | 1 | 2 | 1 |
| `stallOutcomes.repeats` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 536 | 573 | 1.85 | 17 | 11 | 6 | 0.3323 |
| `recon.contacts` | 40 | 26 | -0.7 | 15 | 3 | 12 | 0.0352 |
| `recon.noContact` | 340 | 352 | 0.6 | 17 | 11 | 6 | 0.3323 |
| `recon.timeouts` | 6 | 6 | 0 | 10 | 5 | 5 | 1 |
| `recon.cancelled` | 135 | 164 | 1.45 | 19 | 13 | 6 | 0.1671 |
| `recon.reportsDelivered` | 155 | 130 | -1.25 | 19 | 8 | 11 | 0.6476 |
| `recon.retriggerBlocked` | 452 | 461 | 0.45 | 19 | 11 | 8 | 0.6476 |
| `squadPerformance.meanOverall` | 1549.7 | 1548.8000000000002 | -0.045 | 20 | 9 | 11 | 0.8238 |
| `squadPerformance.p10Overall` | 1479.4 | 1476.1 | -0.165 | 15 | 5 | 10 | 0.3018 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1146.0000000000002 | 1150.7000000000003 | 0.235 | 18 | 8 | 10 | 0.8145 |
| `squadPerformance.meanMovement` | 1992.4 | 1992.1 | -0.015 | 10 | 4 | 6 | 0.7539 |
| `squadPerformance.meanControl` | 1741.5 | 1737.6 | -0.195 | 20 | 7 | 13 | 0.2632 |
| `squadPerformance.meanCohesion` | 1800.7 | 1783.7999999999997 | -0.845 | 20 | 9 | 11 | 0.8238 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

887t-fresh-20261209-0001 5.1 s (timeline) · 887t-fresh-20261209-0005 5.1 s (timeline) · 887t-fresh-20261209-0007 5.1 s (timeline) · 887t-fresh-20261209-0008 5.1 s (timeline) · 887t-fresh-20261209-0009 5.1 s (timeline) · 887t-fresh-20261209-0011 5.1 s (timeline) · 887t-fresh-20261209-0012 5.1 s (timeline) · 887t-fresh-20261209-0014 5.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1932&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec005-r4-review-fixes/ai_flow_live.html?bench=1932&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1932`); it opens the seed that parts earliest, and the dropdowns choose another.

