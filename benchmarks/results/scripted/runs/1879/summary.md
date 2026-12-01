# Benchmark run #1879 · 20 seeds from `844-fresh-20261201` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&tacticalController=legacy` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ 3c7479d · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/46760332187) · build v29-dev

## Verdict

**MOVED: 20 of 20 pairs changed (median first part 0.15 s); 15 of 42 counters under p 0.05 (about 2.1 by chance), 7 under 0.0012; casualties -17.9% (p 0.0636)**

- Clears the Bonferroni line (p < 0.0012): fire.total 11851 to 23293 (+96.5%, p 0); movementResolver.changes 72113 to 136240 (+88.9%, p 0); vacantObjectiveStalls.length 96 to 14 (-85.4%, p 0); regroups.entries 61 to 166 (+172.1%, p 0); squadPerformance.meanControl 1850.8 to 1750.6 (-5.4%, p 0); loopAlerts.length 359 to 1011 (+181.6%, p 0.0004); squadPerformance.meanOverall 1596.8 to 1555.5000000000002 (-2.6%, p 0.0004).
- Under 0.05 only: recon.noContact 383 to 319 (-16.7%, p 0.0023); squadPerformance.meanMission 1252.3 to 1144.4999999999998 (-8.6%, p 0.0026); grenades.throws 9 to 32 (+255.6%, p 0.0034); grenades.bursts 9 to 32 (+255.6%, p 0.0034); squadPerformance.meanMovement 1995 to 1991.6 (-0.2%, p 0.0042); recon.orders 600 to 530 (-11.7%, p 0.0075); squadPerformance.meanCohesion 1809.7 to 1800.9999999999998 (-0.5%, p 0.0414); recon.contacts 23 to 46 (+100.0%, p 0.049).
- Wall time on/off x1.902 is over the 1.25 gate.

## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.902 (gate 1.25)
- the 20 changed records first part at simulated second: min 0.15, p10 0.15, median 0.15, p90 0.15, max 0.15

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 872 | 716 | -7.8 | 19 | 5 | 14 | 0.0636 |
| `usKills` | 395 | 290 | -5.25 | 20 | 7 | 13 | 0.2632 |
| `geKills` | 477 | 426 | -2.55 | 18 | 5 | 13 | 0.0963 |
| `fire.total` | 11851 | 23293 | 572.1 | 20 | 19 | 1 | 0 |
| `fire.hits` | 1886 | 1631 | -12.75 | 20 | 9 | 11 | 0.8238 |
| `retreatSamples` | 33037 | 30903 | -106.7 | 20 | 11 | 9 | 0.8238 |
| `movementResolver.changes` | 72113 | 136240 | 3206.35 | 20 | 20 | 0 | 0 |
| `grenades.throws` | 9 | 32 | 1.15 | 13 | 12 | 1 | 0.0034 |
| `grenades.bursts` | 9 | 32 | 1.15 | 13 | 12 | 1 | 0.0034 |
| `grenades.wounded` | 17 | 22 | 0.25 | 8 | 6 | 2 | 0.2891 |
| `grenades.casualties` | 6 | 6 | 0 | 5 | 3 | 2 | 1 |
| `grenades.suppressed` | 29 | 38 | 0.45 | 7 | 5 | 2 | 0.4531 |
| `grenades.friendlyWounded` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 1 | 10 | 0.45 | 8 | 7 | 1 | 0.0703 |
| `movementStalls.length` | 0 | 1 | 0.05 | 1 | 1 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 96 | 14 | -4.1 | 19 | 0 | 19 | 0 |
| `loopAlerts.length` | 359 | 1011 | 32.6 | 20 | 18 | 2 | 0.0004 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 61 | 166 | 5.25 | 18 | 18 | 0 | 0 |
| `stallOutcomes.wakes` | 3 | 5 | 0.1 | 8 | 5 | 3 | 0.7266 |
| `stallOutcomes.repeats` | 0 | 1 | 0.05 | 1 | 1 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 1 | 0.05 | 1 | 1 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 6 | 0.3 | 1 | 1 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 1 | 0.05 | 1 | 1 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 6 | 0.3 | 1 | 1 | 0 | 1 |
| `recon.orders` | 600 | 530 | -3.5 | 18 | 3 | 15 | 0.0075 |
| `recon.contacts` | 23 | 46 | 1.15 | 17 | 13 | 4 | 0.049 |
| `recon.noContact` | 383 | 319 | -3.2 | 17 | 2 | 15 | 0.0023 |
| `recon.timeouts` | 5 | 7 | 0.1 | 8 | 5 | 3 | 0.7266 |
| `recon.cancelled` | 166 | 138 | -1.4 | 17 | 6 | 11 | 0.3323 |
| `recon.reportsDelivered` | 74 | 202 | 6.4 | 19 | 12 | 7 | 0.3593 |
| `recon.retriggerBlocked` | 460 | 444 | -0.8 | 18 | 8 | 10 | 0.8145 |
| `squadPerformance.meanOverall` | 1596.8 | 1555.5000000000002 | -2.065 | 20 | 2 | 18 | 0.0004 |
| `squadPerformance.p10Overall` | 1491.1000000000001 | 1483.3 | -0.39 | 12 | 5 | 7 | 0.7744 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1252.3 | 1144.4999999999998 | -5.39 | 20 | 3 | 17 | 0.0026 |
| `squadPerformance.meanMovement` | 1995 | 1991.6 | -0.17 | 16 | 2 | 14 | 0.0042 |
| `squadPerformance.meanControl` | 1850.8 | 1750.6 | -5.01 | 20 | 1 | 19 | 0 |
| `squadPerformance.meanCohesion` | 1809.7 | 1800.9999999999998 | -0.435 | 20 | 5 | 15 | 0.0414 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

844-fresh-20261201-0001 0.15 s (timeline) · 844-fresh-20261201-0002 0.15 s (timeline) · 844-fresh-20261201-0003 0.15 s (timeline) · 844-fresh-20261201-0004 0.15 s (timeline) · 844-fresh-20261201-0005 0.15 s (timeline) · 844-fresh-20261201-0006 0.15 s (timeline) · 844-fresh-20261201-0007 0.15 s (timeline) · 844-fresh-20261201-0008 0.15 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1879&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1879`); it opens the seed that parts earliest, and the dropdowns choose another.

