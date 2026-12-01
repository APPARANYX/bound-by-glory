# Benchmark run #1881 · 20 seeds from `844-fresh-20261201` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&tacticalController=legacy` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ 3c7479d · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/46760663052) · build v29-dev

## Verdict

**MOVED: 20 of 20 pairs changed (median first part 0.15 s); 13 of 42 counters under p 0.05 (about 2.1 by chance), 8 under 0.0012; casualties -25.5% (p 0.0004)**

- Clears the Bonferroni line (p < 0.0012): fire.total 14446 to 21635 (+49.8%, p 0); movementResolver.changes 67184 to 101189 (+50.6%, p 0); recon.orders 631 to 1258 (+99.4%, p 0); recon.contacts 109 to 311 (+185.3%, p 0); recon.cancelled 181 to 587 (+224.3%, p 0); recon.reportsDelivered 485 to 1343 (+176.9%, p 0); recon.retriggerBlocked 284 to 361 (+27.1%, p 0); casualties 945 to 704 (-25.5%, p 0.0004).
- Under 0.05 only: squadPerformance.meanMission 1301.6000000000001 to 1248.2999999999997 (-4.1%, p 0.0026); vacantObjectiveStalls.length 31 to 2 (-93.5%, p 0.0034); fire.hits 2056 to 1590 (-22.7%, p 0.0118); loopAlerts.length 372 to 603 (+62.1%, p 0.0118); squadPerformance.meanControl 1904.5 to 1859.4 (-2.4%, p 0.0118).
- Wall time on/off x1.577 is over the 1.25 gate.

## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.577 (gate 1.25)
- the 20 changed records first part at simulated second: min 0.15, p10 0.15, median 0.15, p90 0.15, max 0.15

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 945 | 704 | -12.05 | 20 | 2 | 18 | 0.0004 |
| `usKills` | 381 | 252 | -6.45 | 20 | 6 | 14 | 0.1153 |
| `geKills` | 564 | 452 | -5.6 | 19 | 5 | 14 | 0.0636 |
| `fire.total` | 14446 | 21635 | 359.45 | 20 | 19 | 1 | 0 |
| `fire.hits` | 2056 | 1590 | -23.3 | 20 | 4 | 16 | 0.0118 |
| `retreatSamples` | 42304 | 37848 | -222.8 | 20 | 6 | 14 | 0.1153 |
| `movementResolver.changes` | 67184 | 101189 | 1700.25 | 20 | 20 | 0 | 0 |
| `grenades.throws` | 15 | 14 | -0.05 | 7 | 4 | 3 | 1 |
| `grenades.bursts` | 15 | 14 | -0.05 | 7 | 4 | 3 | 1 |
| `grenades.wounded` | 8 | 4 | -0.2 | 3 | 1 | 2 | 1 |
| `grenades.casualties` | 3 | 1 | -0.1 | 4 | 1 | 3 | 0.625 |
| `grenades.suppressed` | 23 | 9 | -0.7 | 4 | 1 | 3 | 0.625 |
| `grenades.friendlyWounded` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 0 | 6 | 0.3 | 3 | 3 | 0 | 0.25 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 31 | 2 | -1.45 | 13 | 1 | 12 | 0.0034 |
| `loopAlerts.length` | 372 | 603 | 11.55 | 20 | 16 | 4 | 0.0118 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 65 | 95 | 1.5 | 16 | 10 | 6 | 0.4545 |
| `stallOutcomes.wakes` | 5 | 3 | -0.1 | 6 | 3 | 3 | 1 |
| `stallOutcomes.repeats` | 0 | 2 | 0.1 | 2 | 2 | 0 | 0.5 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 631 | 1258 | 31.35 | 20 | 20 | 0 | 0 |
| `recon.contacts` | 109 | 311 | 10.1 | 20 | 20 | 0 | 0 |
| `recon.noContact` | 302 | 298 | -0.2 | 16 | 6 | 10 | 0.4545 |
| `recon.timeouts` | 22 | 39 | 0.85 | 13 | 10 | 3 | 0.0923 |
| `recon.cancelled` | 181 | 587 | 20.3 | 20 | 20 | 0 | 0 |
| `recon.reportsDelivered` | 485 | 1343 | 42.9 | 20 | 20 | 0 | 0 |
| `recon.retriggerBlocked` | 284 | 361 | 3.85 | 17 | 17 | 0 | 0 |
| `squadPerformance.meanOverall` | 1631.6000000000001 | 1611.0000000000005 | -1.03 | 19 | 6 | 13 | 0.1671 |
| `squadPerformance.p10Overall` | 1491.8 | 1488.8999999999999 | -0.145 | 12 | 5 | 7 | 0.7744 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1301.6000000000001 | 1248.2999999999997 | -2.665 | 20 | 3 | 17 | 0.0026 |
| `squadPerformance.meanMovement` | 1997.2000000000003 | 1996.6 | -0.03 | 16 | 6 | 10 | 0.4545 |
| `squadPerformance.meanControl` | 1904.5 | 1859.4 | -2.255 | 20 | 4 | 16 | 0.0118 |
| `squadPerformance.meanCohesion` | 1814.8 | 1799.1999999999998 | -0.78 | 20 | 10 | 10 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

844-fresh-20261201-0001 0.15 s (timeline) · 844-fresh-20261201-0002 0.15 s (timeline) · 844-fresh-20261201-0003 0.15 s (timeline) · 844-fresh-20261201-0004 0.15 s (timeline) · 844-fresh-20261201-0005 0.15 s (timeline) · 844-fresh-20261201-0006 0.15 s (timeline) · 844-fresh-20261201-0007 0.15 s (timeline) · 844-fresh-20261201-0008 0.15 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1881&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1881`); it opens the seed that parts earliest, and the dropdowns choose another.

