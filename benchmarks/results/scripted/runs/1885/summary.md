# Benchmark run #1885 · 20 seeds from `846-fresh-20261202` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&tacticalController=legacy` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ fdda0f8 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/46917940182) · build v29-dev

## Verdict

**MOVED: 20 of 20 pairs changed (median first part 0.15 s); 10 of 42 counters under p 0.05 (about 2.1 by chance), 9 under 0.0012; casualties -14.4% (p 0.0414)**

- Clears the Bonferroni line (p < 0.0012): fire.total 12349 to 26389 (+113.7%, p 0); movementResolver.changes 70743 to 130444 (+84.4%, p 0); vacantObjectiveStalls.length 92 to 8 (-91.3%, p 0); squadPerformance.meanOverall 1590.1000000000001 to 1554 (-2.3%, p 0); squadPerformance.meanMission 1222.3999999999999 to 1132.7000000000003 (-7.3%, p 0); squadPerformance.meanMovement 1995.1000000000001 to 1991.1 (-0.2%, p 0); squadPerformance.meanControl 1886.8000000000004 to 1780.8000000000002 (-5.6%, p 0); loopAlerts.length 321 to 845 (+163.2%, p 0.0004); recon.noContact 367 to 304 (-17.2%, p 0.0005).
- Under 0.05 only: casualties 886 to 758 (-14.4%, p 0.0414).
- Wall time on/off x1.834 is over the 1.25 gate.

## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.834 (gate 1.25)
- the 20 changed records first part at simulated second: min 0.15, p10 0.15, median 0.15, p90 0.15, max 0.15

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 886 | 758 | -6.4 | 20 | 5 | 15 | 0.0414 |
| `usKills` | 356 | 271 | -4.25 | 20 | 6 | 14 | 0.1153 |
| `geKills` | 530 | 487 | -2.15 | 20 | 7 | 13 | 0.2632 |
| `fire.total` | 12349 | 26389 | 702 | 20 | 20 | 0 | 0 |
| `fire.hits` | 1950 | 1743 | -10.35 | 20 | 7 | 13 | 0.2632 |
| `retreatSamples` | 41150 | 34236 | -345.7 | 20 | 6 | 14 | 0.1153 |
| `movementResolver.changes` | 70743 | 130444 | 2985.05 | 20 | 20 | 0 | 0 |
| `grenades.throws` | 4 | 7 | 0.15 | 5 | 3 | 2 | 1 |
| `grenades.bursts` | 4 | 7 | 0.15 | 5 | 3 | 2 | 1 |
| `grenades.wounded` | 4 | 9 | 0.25 | 4 | 3 | 1 | 0.625 |
| `grenades.casualties` | 3 | 3 | 0 | 4 | 3 | 1 | 0.625 |
| `grenades.suppressed` | 12 | 16 | 0.2 | 5 | 3 | 2 | 1 |
| `grenades.friendlyWounded` | 0 | 2 | 0.1 | 1 | 1 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 1 | 3 | 0.1 | 2 | 2 | 0 | 0.5 |
| `movementStalls.length` | 2 | 0 | -0.1 | 1 | 0 | 1 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 92 | 8 | -4.2 | 20 | 0 | 20 | 0 |
| `loopAlerts.length` | 321 | 845 | 26.2 | 20 | 18 | 2 | 0.0004 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 80 | 118 | 1.9 | 17 | 11 | 6 | 0.3323 |
| `stallOutcomes.wakes` | 3 | 2 | -0.05 | 5 | 2 | 3 | 1 |
| `stallOutcomes.repeats` | 1 | 1 | 0 | 2 | 1 | 1 | 1 |
| `timeline.stalledOnsets` | 2 | 0 | -0.1 | 1 | 0 | 1 | 1 |
| `timeline.stalledSamples` | 42 | 0 | -2.1 | 1 | 0 | 1 | 1 |
| `timeline.stalledOnsetsRepeated` | 2 | 0 | -0.1 | 1 | 0 | 1 | 1 |
| `timeline.stalledSamplesRepeated` | 42 | 0 | -2.1 | 1 | 0 | 1 | 1 |
| `recon.orders` | 545 | 505 | -2 | 20 | 8 | 12 | 0.5034 |
| `recon.contacts` | 27 | 31 | 0.2 | 13 | 8 | 5 | 0.5811 |
| `recon.noContact` | 367 | 304 | -3.15 | 16 | 1 | 15 | 0.0005 |
| `recon.timeouts` | 11 | 5 | -0.3 | 9 | 3 | 6 | 0.5078 |
| `recon.cancelled` | 115 | 147 | 1.6 | 19 | 14 | 5 | 0.0636 |
| `recon.reportsDelivered` | 117 | 103 | -0.7 | 17 | 7 | 10 | 0.6291 |
| `recon.retriggerBlocked` | 433 | 425 | -0.4 | 16 | 10 | 6 | 0.4545 |
| `squadPerformance.meanOverall` | 1590.1000000000001 | 1554 | -1.805 | 20 | 1 | 19 | 0 |
| `squadPerformance.p10Overall` | 1481.7 | 1481.8 | 0.005 | 8 | 4 | 4 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1222.3999999999999 | 1132.7000000000003 | -4.485 | 20 | 1 | 19 | 0 |
| `squadPerformance.meanMovement` | 1995.1000000000001 | 1991.1 | -0.2 | 20 | 1 | 19 | 0 |
| `squadPerformance.meanControl` | 1886.8000000000004 | 1780.8000000000002 | -5.3 | 20 | 1 | 19 | 0 |
| `squadPerformance.meanCohesion` | 1815.6 | 1810.6 | -0.25 | 20 | 10 | 10 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

846-fresh-20261202-0001 0.15 s (timeline) · 846-fresh-20261202-0002 0.15 s (timeline) · 846-fresh-20261202-0003 0.15 s (timeline) · 846-fresh-20261202-0004 0.15 s (timeline) · 846-fresh-20261202-0005 0.15 s (timeline) · 846-fresh-20261202-0006 0.15 s (timeline) · 846-fresh-20261202-0007 0.15 s (timeline) · 846-fresh-20261202-0008 0.15 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1885&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1885`); it opens the seed that parts earliest, and the dropdowns choose another.

