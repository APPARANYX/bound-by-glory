# Benchmark run #1887 · 20 seeds from `846-fresh-20261202` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&tacticalController=legacy` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ fdda0f8 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/46917967120) · build v29-dev

## Verdict

**MOVED: 20 of 20 pairs changed (median first part 0.15 s); 17 of 42 counters under p 0.05 (about 2.1 by chance), 6 under 0.0012; casualties -32.2% (p 0.0026)**

- Clears the Bonferroni line (p < 0.0012): movementResolver.changes 64210 to 98613 (+53.6%, p 0); recon.orders 664 to 1157 (+74.2%, p 0); recon.contacts 106 to 278 (+162.3%, p 0); recon.cancelled 204 to 540 (+164.7%, p 0); recon.reportsDelivered 432 to 1052 (+143.5%, p 0.0007); squadPerformance.meanControl 1918.6 to 1860.5 (-3.0%, p 0.0007).
- Under 0.05 only: vacantObjectiveStalls.length 24 to 2 (-91.7%, p 0.002); casualties 970 to 658 (-32.2%, p 0.0026); fire.total 13625 to 21703 (+59.3%, p 0.0026); fire.hits 2078 to 1512 (-27.2%, p 0.0026); squadPerformance.meanOverall 1628.6000000000001 to 1604.4999999999998 (-1.5%, p 0.0026); squadPerformance.meanMission 1301.7 to 1224.8 (-5.9%, p 0.0026); geKills 599 to 404 (-32.6%, p 0.0118); loopAlerts.length 255 to 563 (+120.8%, p 0.0118); recon.timeouts 24 to 45 (+87.5%, p 0.0213); squadPerformance.meanMovement 1996.4000000000005 to 1995.6999999999998 (-0.0%, p 0.0213); usKills 371 to 254 (-31.5%, p 0.0414).
- Wall time on/off x1.68 is over the 1.25 gate.

## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.68 (gate 1.25)
- the 20 changed records first part at simulated second: min 0.15, p10 0.15, median 0.15, p90 0.15, max 0.15

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 970 | 658 | -15.6 | 20 | 3 | 17 | 0.0026 |
| `usKills` | 371 | 254 | -5.85 | 20 | 5 | 15 | 0.0414 |
| `geKills` | 599 | 404 | -9.75 | 20 | 4 | 16 | 0.0118 |
| `fire.total` | 13625 | 21703 | 403.9 | 20 | 17 | 3 | 0.0026 |
| `fire.hits` | 2078 | 1512 | -28.3 | 20 | 3 | 17 | 0.0026 |
| `retreatSamples` | 45309 | 44767 | -27.1 | 20 | 10 | 10 | 1 |
| `movementResolver.changes` | 64210 | 98613 | 1720.15 | 20 | 20 | 0 | 0 |
| `grenades.throws` | 2 | 27 | 1.25 | 5 | 5 | 0 | 0.0625 |
| `grenades.bursts` | 1 | 27 | 1.3 | 5 | 5 | 0 | 0.0625 |
| `grenades.wounded` | 0 | 14 | 0.7 | 4 | 4 | 0 | 0.125 |
| `grenades.casualties` | 0 | 4 | 0.2 | 1 | 1 | 0 | 1 |
| `grenades.suppressed` | 0 | 29 | 1.45 | 4 | 4 | 0 | 0.125 |
| `grenades.friendlyWounded` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 0 | 5 | 0.25 | 3 | 3 | 0 | 0.25 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 24 | 2 | -1.1 | 10 | 0 | 10 | 0.002 |
| `loopAlerts.length` | 255 | 563 | 15.4 | 20 | 16 | 4 | 0.0118 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 92 | 119 | 1.35 | 18 | 12 | 6 | 0.2379 |
| `stallOutcomes.wakes` | 6 | 5 | -0.05 | 7 | 4 | 3 | 1 |
| `stallOutcomes.repeats` | 3 | 2 | -0.05 | 2 | 1 | 1 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 664 | 1157 | 24.65 | 20 | 20 | 0 | 0 |
| `recon.contacts` | 106 | 278 | 8.6 | 20 | 19 | 1 | 0 |
| `recon.noContact` | 308 | 270 | -1.9 | 18 | 6 | 12 | 0.2379 |
| `recon.timeouts` | 24 | 45 | 1.05 | 16 | 13 | 3 | 0.0213 |
| `recon.cancelled` | 204 | 540 | 16.8 | 20 | 20 | 0 | 0 |
| `recon.reportsDelivered` | 432 | 1052 | 31 | 19 | 17 | 2 | 0.0007 |
| `recon.retriggerBlocked` | 281 | 334 | 2.65 | 18 | 13 | 5 | 0.0963 |
| `squadPerformance.meanOverall` | 1628.6000000000001 | 1604.4999999999998 | -1.205 | 20 | 3 | 17 | 0.0026 |
| `squadPerformance.p10Overall` | 1494.2 | 1489.5 | -0.235 | 13 | 6 | 7 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1301.7 | 1224.8 | -3.845 | 20 | 3 | 17 | 0.0026 |
| `squadPerformance.meanMovement` | 1996.4000000000005 | 1995.6999999999998 | -0.035 | 16 | 3 | 13 | 0.0213 |
| `squadPerformance.meanControl` | 1918.6 | 1860.5 | -2.905 | 19 | 2 | 17 | 0.0007 |
| `squadPerformance.meanCohesion` | 1808.1 | 1799.2000000000005 | -0.445 | 20 | 8 | 12 | 0.5034 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

846-fresh-20261202-0001 0.15 s (timeline) · 846-fresh-20261202-0002 0.15 s (timeline) · 846-fresh-20261202-0003 0.15 s (timeline) · 846-fresh-20261202-0004 0.15 s (timeline) · 846-fresh-20261202-0005 0.15 s (timeline) · 846-fresh-20261202-0006 0.15 s (timeline) · 846-fresh-20261202-0007 0.15 s (timeline) · 846-fresh-20261202-0008 0.15 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1887&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1887`); it opens the seed that parts earliest, and the dropdowns choose another.

