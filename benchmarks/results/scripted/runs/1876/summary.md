# Benchmark run #1876 · 60 seeds from `844-fresh-20261201` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ 3c7479d · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/46760273905) · build v29-dev

## Verdict

**MOVED: 60 of 60 pairs changed (median first part 2.1 s); 5 of 42 counters under p 0.05 (about 2.1 by chance), 1 under 0.0012; casualties -0.1% (p 0.2892)**

- Clears the Bonferroni line (p < 0.0012): recon.noContact 825 to 962 (+16.6%, p 0).
- Under 0.05 only: recon.cancelled 529 to 389 (-26.5%, p 0.0013); squadPerformance.meanCohesion 5355.700000000001 to 5417.100000000001 (+1.1%, p 0.0135); recon.timeouts 7 to 17 (+142.9%, p 0.0192); squadPerformance.meanMovement 5973.500000000001 to 5975.700000000002 (+0.0%, p 0.0275).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.967 (gate 1.25)
- the 60 changed records first part at simulated second: min 1.05, p10 2.1, median 2.1, p90 2.1, max 3

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2145 | 2142 | -0.05 | 57 | 33 | 24 | 0.2892 |
| `usKills` | 1002 | 962 | -0.6667 | 57 | 26 | 31 | 0.5966 |
| `geKills` | 1143 | 1180 | 0.6167 | 56 | 31 | 25 | 0.5044 |
| `fire.total` | 75407 | 73328 | -34.65 | 60 | 26 | 34 | 0.3663 |
| `fire.hits` | 4884 | 5047 | 2.7167 | 59 | 31 | 28 | 0.7948 |
| `retreatSamples` | 99838 | 97760 | -34.6333 | 60 | 27 | 33 | 0.519 |
| `movementResolver.changes` | 404542 | 404847 | 5.0833 | 60 | 32 | 28 | 0.6989 |
| `grenades.throws` | 77 | 87 | 0.1667 | 34 | 16 | 18 | 0.8642 |
| `grenades.bursts` | 77 | 87 | 0.1667 | 34 | 16 | 18 | 0.8642 |
| `grenades.wounded` | 55 | 57 | 0.0333 | 20 | 6 | 14 | 0.1153 |
| `grenades.casualties` | 16 | 13 | -0.05 | 9 | 2 | 7 | 0.1797 |
| `grenades.suppressed` | 87 | 114 | 0.45 | 21 | 8 | 13 | 0.3833 |
| `grenades.friendlyWounded` | 1 | 3 | 0.0333 | 3 | 2 | 1 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 15 | 21 | 0.1 | 19 | 11 | 8 | 0.6476 |
| `movementStalls.length` | 0 | 1 | 0.0167 | 1 | 1 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 47 | 38 | -0.15 | 34 | 13 | 21 | 0.2295 |
| `loopAlerts.length` | 2774 | 2879 | 1.75 | 58 | 29 | 29 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 453 | 422 | -0.5167 | 56 | 23 | 33 | 0.2288 |
| `stallOutcomes.wakes` | 8 | 11 | 0.05 | 19 | 11 | 8 | 0.6476 |
| `stallOutcomes.repeats` | 2 | 3 | 0.0167 | 5 | 3 | 2 | 1 |
| `timeline.stalledOnsets` | 0 | 1 | 0.0167 | 1 | 1 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 6 | 0.1 | 1 | 1 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 1 | 0.0167 | 1 | 1 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 6 | 0.1 | 1 | 1 | 0 | 1 |
| `recon.orders` | 1506 | 1533 | 0.45 | 57 | 32 | 25 | 0.427 |
| `recon.contacts` | 100 | 109 | 0.15 | 46 | 26 | 20 | 0.4614 |
| `recon.noContact` | 825 | 962 | 2.2833 | 54 | 45 | 9 | 0 |
| `recon.timeouts` | 7 | 17 | 0.1667 | 19 | 15 | 4 | 0.0192 |
| `recon.cancelled` | 529 | 389 | -2.3333 | 57 | 16 | 41 | 0.0013 |
| `recon.reportsDelivered` | 455 | 502 | 0.7833 | 51 | 28 | 23 | 0.5758 |
| `recon.retriggerBlocked` | 1285 | 1301 | 0.2667 | 52 | 28 | 24 | 0.6778 |
| `squadPerformance.meanOverall` | 4655.1 | 4654.0999999999985 | -0.0167 | 58 | 25 | 33 | 0.3581 |
| `squadPerformance.p10Overall` | 4449.1 | 4446.200000000001 | -0.0483 | 39 | 18 | 21 | 0.7493 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3433.4000000000015 | 3420.1999999999994 | -0.22 | 59 | 30 | 29 | 1 |
| `squadPerformance.meanMovement` | 5973.500000000001 | 5975.700000000002 | 0.0367 | 41 | 28 | 13 | 0.0275 |
| `squadPerformance.meanControl` | 5295.999999999998 | 5282.800000000002 | -0.22 | 59 | 26 | 33 | 0.435 |
| `squadPerformance.meanCohesion` | 5355.700000000001 | 5417.100000000001 | 1.0233 | 60 | 40 | 20 | 0.0135 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

844-fresh-20261201-0036 1.05 s (timeline) · 844-fresh-20261201-0054 1.05 s (timeline) · 844-fresh-20261201-0001 2.1 s (timeline) · 844-fresh-20261201-0002 2.1 s (timeline) · 844-fresh-20261201-0003 2.1 s (timeline) · 844-fresh-20261201-0004 2.1 s (timeline) · 844-fresh-20261201-0005 2.1 s (timeline) · 844-fresh-20261201-0006 2.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1876&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1876`); it opens the seed that parts earliest, and the dropdowns choose another.

