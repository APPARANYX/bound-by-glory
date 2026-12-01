# Benchmark run #1878 · 60 seeds from `844-fresh-20261201` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ 3c7479d · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/46760312150) · build v29-dev

## Verdict

**MOVED: 60 of 60 pairs changed (median first part 2.1 s); 2 of 42 counters under p 0.05 (about 2.1 by chance), 2 under 0.0012; casualties -0.9% (p 0.435)**

- Clears the Bonferroni line (p < 0.0012): recon.noContact 723 to 857 (+18.5%, p 0.0004); recon.cancelled 2061 to 1778 (-13.7%, p 0.0004).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.002 (gate 1.25)
- the 60 changed records first part at simulated second: min 2.1, p10 2.1, median 2.1, p90 3.15, max 4.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2157 | 2137 | -0.3333 | 59 | 26 | 33 | 0.435 |
| `usKills` | 833 | 808 | -0.4167 | 57 | 26 | 31 | 0.5966 |
| `geKills` | 1324 | 1329 | 0.0833 | 57 | 31 | 26 | 0.5966 |
| `fire.total` | 65948 | 65392 | -9.2667 | 60 | 33 | 27 | 0.519 |
| `fire.hits` | 4896 | 4847 | -0.8167 | 59 | 34 | 25 | 0.2976 |
| `retreatSamples` | 123226 | 113039 | -169.7833 | 60 | 24 | 36 | 0.155 |
| `movementResolver.changes` | 308417 | 310222 | 30.0833 | 60 | 29 | 31 | 0.8974 |
| `grenades.throws` | 66 | 62 | -0.0667 | 26 | 11 | 15 | 0.5572 |
| `grenades.bursts` | 65 | 62 | -0.05 | 25 | 11 | 14 | 0.69 |
| `grenades.wounded` | 26 | 28 | 0.0333 | 16 | 10 | 6 | 0.4545 |
| `grenades.casualties` | 9 | 10 | 0.0167 | 10 | 5 | 5 | 1 |
| `grenades.suppressed` | 55 | 66 | 0.1833 | 20 | 13 | 7 | 0.2632 |
| `grenades.friendlyWounded` | 0 | 1 | 0.0167 | 1 | 1 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 6 | 13 | 0.1167 | 9 | 7 | 2 | 0.1797 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 4 | 11 | 0.1167 | 9 | 6 | 3 | 0.5078 |
| `loopAlerts.length` | 1773 | 1894 | 2.0167 | 55 | 28 | 27 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 381 | 341 | -0.6667 | 51 | 23 | 28 | 0.5758 |
| `stallOutcomes.wakes` | 2 | 9 | 0.1167 | 10 | 8 | 2 | 0.1094 |
| `stallOutcomes.repeats` | 1 | 3 | 0.0333 | 4 | 3 | 1 | 0.625 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3968 | 3872 | -1.6 | 60 | 25 | 35 | 0.2451 |
| `recon.contacts` | 995 | 1028 | 0.55 | 56 | 27 | 29 | 0.8939 |
| `recon.noContact` | 723 | 857 | 2.2333 | 52 | 39 | 13 | 0.0004 |
| `recon.timeouts` | 125 | 129 | 0.0667 | 46 | 22 | 24 | 0.883 |
| `recon.cancelled` | 2061 | 1778 | -4.7167 | 60 | 16 | 44 | 0.0004 |
| `recon.reportsDelivered` | 4009 | 4229 | 3.6667 | 59 | 29 | 30 | 1 |
| `recon.retriggerBlocked` | 1103 | 1089 | -0.2333 | 56 | 25 | 31 | 0.5044 |
| `squadPerformance.meanOverall` | 4825.199999999999 | 4832.599999999998 | 0.1233 | 59 | 32 | 27 | 0.6029 |
| `squadPerformance.p10Overall` | 4455.299999999999 | 4468.7 | 0.2233 | 34 | 20 | 14 | 0.3915 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3728.400000000001 | 3754.2 | 0.43 | 60 | 31 | 29 | 0.8974 |
| `squadPerformance.meanMovement` | 5988.600000000001 | 5988.300000000001 | -0.005 | 25 | 14 | 11 | 0.69 |
| `squadPerformance.meanControl` | 5561.499999999998 | 5545.8 | -0.2617 | 58 | 32 | 26 | 0.5118 |
| `squadPerformance.meanCohesion` | 5398 | 5386.1 | -0.1983 | 60 | 31 | 29 | 0.8974 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

844-fresh-20261201-0001 2.1 s (timeline) · 844-fresh-20261201-0002 2.1 s (timeline) · 844-fresh-20261201-0003 2.1 s (timeline) · 844-fresh-20261201-0004 2.1 s (timeline) · 844-fresh-20261201-0005 2.1 s (timeline) · 844-fresh-20261201-0006 2.1 s (timeline) · 844-fresh-20261201-0007 2.1 s (timeline) · 844-fresh-20261201-0008 2.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1878&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1878`); it opens the seed that parts earliest, and the dropdowns choose another.

