# Benchmark run #1871 · 60 seeds from `815-accept-20261110` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&controllerTakeNew=0&controllerRetreatReask=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ 11b4214 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/46366266785) · build v29-dev

## Verdict

**WEAK: 60 of 60 pairs changed (median first part 343.05 s); 2 of 42 counters under p 0.05 (about 2.1 by chance); casualties +1.8% (p 0.2912)**

- Under 0.05 only: writerConflicts 18 to 0 (-100.0%, p 0.0156); recon.orders 4125 to 3938 (-4.5%, p 0.0186).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.996 (gate 1.25)
- the 52 changed records first part at simulated second: min 156, p10 225, median 343.05, p90 434.1, max 578.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2074 | 2112 | 0.6333 | 44 | 26 | 18 | 0.2912 |
| `usKills` | 759 | 772 | 0.2167 | 45 | 24 | 21 | 0.766 |
| `geKills` | 1315 | 1340 | 0.4167 | 42 | 24 | 18 | 0.4408 |
| `fire.total` | 64260 | 65572 | 21.8667 | 52 | 26 | 26 | 1 |
| `fire.hits` | 4569 | 4670 | 1.6833 | 49 | 26 | 23 | 0.7754 |
| `retreatSamples` | 106419 | 109445 | 50.4333 | 52 | 32 | 20 | 0.1263 |
| `movementResolver.changes` | 310554 | 310904 | 5.8333 | 52 | 26 | 26 | 1 |
| `grenades.throws` | 76 | 93 | 0.2833 | 23 | 15 | 8 | 0.21 |
| `grenades.bursts` | 76 | 93 | 0.2833 | 23 | 15 | 8 | 0.21 |
| `grenades.wounded` | 57 | 51 | -0.1 | 10 | 5 | 5 | 1 |
| `grenades.casualties` | 20 | 18 | -0.0333 | 4 | 1 | 3 | 0.625 |
| `grenades.suppressed` | 155 | 140 | -0.25 | 10 | 5 | 5 | 1 |
| `grenades.friendlyWounded` | 3 | 2 | -0.0167 | 3 | 1 | 2 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 12 | 24 | 0.2 | 11 | 7 | 4 | 0.5488 |
| `movementStalls.length` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 8 | 10 | 0.0333 | 9 | 5 | 4 | 1 |
| `loopAlerts.length` | 1742 | 1772 | 0.5 | 47 | 24 | 23 | 1 |
| `writerConflicts` | 18 | 0 | -0.3 | 7 | 0 | 7 | 0.0156 |
| `regroups.entries` | 332 | 348 | 0.2667 | 37 | 21 | 16 | 0.5114 |
| `stallOutcomes.wakes` | 12 | 9 | -0.05 | 5 | 1 | 4 | 0.375 |
| `stallOutcomes.repeats` | 2 | 2 | 0 | 2 | 1 | 1 | 1 |
| `timeline.stalledOnsets` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 5 | 6 | 0.0167 | 1 | 1 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 5 | 6 | 0.0167 | 1 | 1 | 0 | 1 |
| `recon.orders` | 4125 | 3938 | -3.1167 | 47 | 15 | 32 | 0.0186 |
| `recon.contacts` | 1034 | 991 | -0.7167 | 44 | 17 | 27 | 0.1742 |
| `recon.noContact` | 746 | 743 | -0.05 | 32 | 17 | 15 | 0.8601 |
| `recon.timeouts` | 141 | 140 | -0.0167 | 36 | 19 | 17 | 0.8679 |
| `recon.cancelled` | 2126 | 1997 | -2.15 | 50 | 19 | 31 | 0.1189 |
| `recon.reportsDelivered` | 4102 | 4102 | 0 | 49 | 23 | 26 | 0.7754 |
| `recon.retriggerBlocked` | 1100 | 1092 | -0.1333 | 38 | 16 | 22 | 0.4177 |
| `squadPerformance.meanOverall` | 4847.7 | 4847.099999999999 | -0.01 | 42 | 22 | 20 | 0.8776 |
| `squadPerformance.p10Overall` | 4477.099999999999 | 4472.3 | -0.08 | 19 | 5 | 14 | 0.0636 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3822.9000000000005 | 3817.7999999999997 | -0.085 | 47 | 23 | 24 | 1 |
| `squadPerformance.meanMovement` | 5987.300000000002 | 5986.400000000002 | -0.015 | 22 | 9 | 13 | 0.5235 |
| `squadPerformance.meanControl` | 5522.300000000001 | 5532.900000000001 | 0.1767 | 49 | 28 | 21 | 0.3916 |
| `squadPerformance.meanCohesion` | 5333 | 5336.899999999998 | 0.065 | 50 | 30 | 20 | 0.2026 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

815-accept-20261110-0057 156 s (timeline) · 815-accept-20261110-0051 157.05 s (timeline) · 815-accept-20261110-0024 181.05 s (timeline) · 815-accept-20261110-0046 210 s (timeline) · 815-accept-20261110-0041 222 s (timeline) · 815-accept-20261110-0020 225 s (timeline) · 815-accept-20261110-0053 251.1 s (timeline) · 815-accept-20261110-0018 260.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1871&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1871`); it opens the seed that parts earliest, and the dropdowns choose another.

