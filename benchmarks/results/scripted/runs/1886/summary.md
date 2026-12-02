# Benchmark run #1886 · 20 seeds from `846-fresh-20261202` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&tacticalController=legacy` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ fdda0f8 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/46917954729) · build v29-dev

## Verdict

**MOVED: 20 of 20 pairs changed (median first part 0.15 s); 17 of 42 counters under p 0.05 (about 2.1 by chance), 10 under 0.0012; casualties -21.0% (p 0.0007)**

- Clears the Bonferroni line (p < 0.0012): fire.total 15056 to 24184 (+60.6%, p 0); movementResolver.changes 70386 to 104651 (+48.7%, p 0); recon.orders 628 to 1065 (+69.6%, p 0); recon.cancelled 194 to 483 (+149.0%, p 0); recon.reportsDelivered 360 to 1046 (+190.6%, p 0); recon.contacts 89 to 285 (+220.2%, p 0.0001); squadPerformance.meanOverall 1639.3 to 1614.5 (-1.5%, p 0.0004); squadPerformance.meanMission 1331.8999999999996 to 1243.3999999999999 (-6.6%, p 0.0004); squadPerformance.meanControl 1912.1999999999998 to 1865.5000000000002 (-2.4%, p 0.0004); casualties 963 to 761 (-21.0%, p 0.0007).
- Under 0.05 only: vacantObjectiveStalls.length 44 to 3 (-93.2%, p 0.0013); loopAlerts.length 285 to 552 (+93.7%, p 0.0026); recon.noContact 320 to 256 (-20.0%, p 0.0026); squadPerformance.meanMovement 1995.8000000000004 to 1995.4999999999995 (-0.0%, p 0.0117); usKills 446 to 346 (-22.4%, p 0.0309); fire.hits 2018 to 1743 (-13.6%, p 0.0414); recon.retriggerBlocked 318 to 353 (+11.0%, p 0.049).
- Wall time on/off x1.73 is over the 1.25 gate.

## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.73 (gate 1.25)
- the 20 changed records first part at simulated second: min 0.15, p10 0.15, median 0.15, p90 0.15, max 0.15

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 963 | 761 | -10.1 | 19 | 2 | 17 | 0.0007 |
| `usKills` | 446 | 346 | -5 | 18 | 4 | 14 | 0.0309 |
| `geKills` | 517 | 415 | -5.1 | 20 | 7 | 13 | 0.2632 |
| `fire.total` | 15056 | 24184 | 456.4 | 20 | 19 | 1 | 0 |
| `fire.hits` | 2018 | 1743 | -13.75 | 20 | 5 | 15 | 0.0414 |
| `retreatSamples` | 41379 | 40398 | -49.05 | 20 | 9 | 11 | 0.8238 |
| `movementResolver.changes` | 70386 | 104651 | 1713.25 | 20 | 20 | 0 | 0 |
| `grenades.throws` | 27 | 24 | -0.15 | 8 | 6 | 2 | 0.2891 |
| `grenades.bursts` | 27 | 24 | -0.15 | 8 | 6 | 2 | 0.2891 |
| `grenades.wounded` | 17 | 16 | -0.05 | 5 | 4 | 1 | 0.375 |
| `grenades.casualties` | 5 | 3 | -0.1 | 1 | 0 | 1 | 1 |
| `grenades.suppressed` | 46 | 30 | -0.8 | 5 | 4 | 1 | 0.375 |
| `grenades.friendlyWounded` | 0 | 2 | 0.1 | 2 | 2 | 0 | 0.5 |
| `grenades.friendlyCasualties` | 0 | 1 | 0.05 | 1 | 1 | 0 | 1 |
| `grenades.aborted` | 4 | 5 | 0.05 | 5 | 4 | 1 | 0.375 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 44 | 3 | -2.05 | 18 | 2 | 16 | 0.0013 |
| `loopAlerts.length` | 285 | 552 | 13.35 | 20 | 17 | 3 | 0.0026 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 82 | 138 | 2.8 | 19 | 14 | 5 | 0.0636 |
| `stallOutcomes.wakes` | 2 | 3 | 0.05 | 5 | 3 | 2 | 1 |
| `stallOutcomes.repeats` | 0 | 1 | 0.05 | 1 | 1 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 628 | 1065 | 21.85 | 19 | 19 | 0 | 0 |
| `recon.contacts` | 89 | 285 | 9.8 | 19 | 18 | 1 | 0.0001 |
| `recon.noContact` | 320 | 256 | -3.2 | 20 | 3 | 17 | 0.0026 |
| `recon.timeouts` | 9 | 17 | 0.4 | 10 | 6 | 4 | 0.7539 |
| `recon.cancelled` | 194 | 483 | 14.45 | 20 | 19 | 1 | 0 |
| `recon.reportsDelivered` | 360 | 1046 | 34.3 | 20 | 19 | 1 | 0 |
| `recon.retriggerBlocked` | 318 | 353 | 1.75 | 17 | 13 | 4 | 0.049 |
| `squadPerformance.meanOverall` | 1639.3 | 1614.5 | -1.24 | 20 | 2 | 18 | 0.0004 |
| `squadPerformance.p10Overall` | 1492.3 | 1493.2 | 0.045 | 10 | 6 | 4 | 0.7539 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1331.8999999999996 | 1243.3999999999999 | -4.425 | 20 | 2 | 18 | 0.0004 |
| `squadPerformance.meanMovement` | 1995.8000000000004 | 1995.4999999999995 | -0.015 | 11 | 1 | 10 | 0.0117 |
| `squadPerformance.meanControl` | 1912.1999999999998 | 1865.5000000000002 | -2.335 | 20 | 2 | 18 | 0.0004 |
| `squadPerformance.meanCohesion` | 1803.2999999999997 | 1816.9 | 0.68 | 20 | 11 | 9 | 0.8238 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

846-fresh-20261202-0001 0.15 s (timeline) · 846-fresh-20261202-0002 0.15 s (timeline) · 846-fresh-20261202-0003 0.15 s (timeline) · 846-fresh-20261202-0004 0.15 s (timeline) · 846-fresh-20261202-0005 0.15 s (timeline) · 846-fresh-20261202-0006 0.15 s (timeline) · 846-fresh-20261202-0007 0.15 s (timeline) · 846-fresh-20261202-0008 0.15 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1886&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1886`); it opens the seed that parts earliest, and the dropdowns choose another.

