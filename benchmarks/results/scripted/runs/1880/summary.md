# Benchmark run #1880 · 20 seeds from `844-fresh-20261201` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&tacticalController=legacy` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ 3c7479d · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/46760369264) · build v29-dev

## Verdict

**MOVED: 20 of 20 pairs changed (median first part 0.15 s); 17 of 42 counters under p 0.05 (about 2.1 by chance), 10 under 0.0012; casualties -22.7% (p 0.0004)**

- Clears the Bonferroni line (p < 0.0012): movementResolver.changes 68980 to 105374 (+52.8%, p 0); recon.orders 657 to 1194 (+81.7%, p 0); recon.cancelled 175 to 578 (+230.3%, p 0); recon.reportsDelivered 405 to 1215 (+200.0%, p 0); squadPerformance.meanOverall 1634.1 to 1605.3 (-1.8%, p 0); geKills 584 to 383 (-34.4%, p 0.0001); vacantObjectiveStalls.length 59 to 7 (-88.1%, p 0.0001); recon.contacts 88 to 279 (+217.0%, p 0.0001); casualties 1016 to 785 (-22.7%, p 0.0004); squadPerformance.meanControl 1909.7000000000003 to 1838.9 (-3.7%, p 0.0004).
- Under 0.05 only: squadPerformance.meanMovement 1997.0000000000005 to 1995.3000000000002 (-0.1%, p 0.0018); fire.total 15447 to 21829 (+41.3%, p 0.0026); fire.hits 2214 to 1711 (-22.7%, p 0.0026); recon.noContact 356 to 268 (-24.7%, p 0.0026); squadPerformance.meanMission 1323.3 to 1250 (-5.5%, p 0.0026); recon.timeouts 25 to 48 (+92.0%, p 0.0074); loopAlerts.length 346 to 721 (+108.4%, p 0.0118).
- Wall time on/off x1.626 is over the 1.25 gate.

## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.626 (gate 1.25)
- the 20 changed records first part at simulated second: min 0.15, p10 0.15, median 0.15, p90 0.15, max 0.15

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 1016 | 785 | -11.55 | 20 | 2 | 18 | 0.0004 |
| `usKills` | 432 | 402 | -1.5 | 20 | 7 | 13 | 0.2632 |
| `geKills` | 584 | 383 | -10.05 | 19 | 1 | 18 | 0.0001 |
| `fire.total` | 15447 | 21829 | 319.1 | 20 | 17 | 3 | 0.0026 |
| `fire.hits` | 2214 | 1711 | -25.15 | 20 | 3 | 17 | 0.0026 |
| `retreatSamples` | 46133 | 39345 | -339.4 | 20 | 7 | 13 | 0.2632 |
| `movementResolver.changes` | 68980 | 105374 | 1819.7 | 20 | 20 | 0 | 0 |
| `grenades.throws` | 26 | 22 | -0.2 | 11 | 8 | 3 | 0.2266 |
| `grenades.bursts` | 23 | 22 | -0.05 | 10 | 8 | 2 | 0.1094 |
| `grenades.wounded` | 11 | 10 | -0.05 | 6 | 3 | 3 | 1 |
| `grenades.casualties` | 4 | 3 | -0.05 | 3 | 1 | 2 | 1 |
| `grenades.suppressed` | 47 | 24 | -1.15 | 6 | 3 | 3 | 1 |
| `grenades.friendlyWounded` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 6 | 2 | -0.2 | 3 | 2 | 1 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 59 | 7 | -2.6 | 19 | 1 | 18 | 0.0001 |
| `loopAlerts.length` | 346 | 721 | 18.75 | 20 | 16 | 4 | 0.0118 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 77 | 109 | 1.6 | 16 | 11 | 5 | 0.2101 |
| `stallOutcomes.wakes` | 5 | 1 | -0.2 | 5 | 1 | 4 | 0.375 |
| `stallOutcomes.repeats` | 1 | 1 | 0 | 2 | 1 | 1 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 657 | 1194 | 26.85 | 20 | 20 | 0 | 0 |
| `recon.contacts` | 88 | 279 | 9.55 | 19 | 18 | 1 | 0.0001 |
| `recon.noContact` | 356 | 268 | -4.4 | 20 | 3 | 17 | 0.0026 |
| `recon.timeouts` | 25 | 48 | 1.15 | 15 | 13 | 2 | 0.0074 |
| `recon.cancelled` | 175 | 578 | 20.15 | 20 | 20 | 0 | 0 |
| `recon.reportsDelivered` | 405 | 1215 | 40.5 | 20 | 19 | 1 | 0 |
| `recon.retriggerBlocked` | 334 | 364 | 1.5 | 18 | 11 | 7 | 0.4807 |
| `squadPerformance.meanOverall` | 1634.1 | 1605.3 | -1.44 | 20 | 1 | 19 | 0 |
| `squadPerformance.p10Overall` | 1486.8000000000002 | 1488.4 | 0.08 | 8 | 4 | 4 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1323.3 | 1250 | -3.665 | 20 | 3 | 17 | 0.0026 |
| `squadPerformance.meanMovement` | 1997.0000000000005 | 1995.3000000000002 | -0.085 | 14 | 1 | 13 | 0.0018 |
| `squadPerformance.meanControl` | 1909.7000000000003 | 1838.9 | -3.54 | 20 | 2 | 18 | 0.0004 |
| `squadPerformance.meanCohesion` | 1810.6000000000004 | 1812.5 | 0.095 | 20 | 10 | 10 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

844-fresh-20261201-0001 0.15 s (timeline) · 844-fresh-20261201-0002 0.15 s (timeline) · 844-fresh-20261201-0003 0.15 s (timeline) · 844-fresh-20261201-0004 0.15 s (timeline) · 844-fresh-20261201-0005 0.15 s (timeline) · 844-fresh-20261201-0006 0.15 s (timeline) · 844-fresh-20261201-0007 0.15 s (timeline) · 844-fresh-20261201-0008 0.15 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1880&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1880`); it opens the seed that parts earliest, and the dropdowns choose another.

