# Benchmark run #1942 · 60 seeds from `887t-fresh-20261209` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&receiptRelease=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-5839y5-receipt-release @ 61d0765 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48535895438) · build v29-dev

## Verdict

**WEAK: 60 of 60 pairs changed (median first part 10.05 s); 2 of 42 counters under p 0.05 (about 2.1 by chance); casualties +7.5% (p 0.0814)**

- Under 0.05 only: movementResolver.changes 282586 to 263654 (-6.7%, p 0.0027); recon.noContact 861 to 902 (+4.8%, p 0.027).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.015 (gate 1.25)
- the 60 changed records first part at simulated second: min 4.05, p10 10.05, median 10.05, p90 11.1, max 29.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2445 | 2629 | 3.0667 | 56 | 35 | 21 | 0.0814 |
| `usKills` | 1181 | 1305 | 2.0667 | 58 | 29 | 29 | 1 |
| `geKills` | 1264 | 1324 | 1 | 58 | 31 | 27 | 0.694 |
| `fire.total` | 69406 | 72533 | 52.1167 | 60 | 33 | 27 | 0.519 |
| `fire.hits` | 5679 | 6131 | 7.5333 | 60 | 35 | 25 | 0.2451 |
| `retreatSamples` | 136383 | 136022 | -6.0167 | 60 | 29 | 31 | 0.8974 |
| `movementResolver.changes` | 282586 | 263654 | -315.5333 | 60 | 18 | 42 | 0.0027 |
| `grenades.throws` | 128 | 108 | -0.3333 | 34 | 13 | 21 | 0.2295 |
| `grenades.bursts` | 128 | 108 | -0.3333 | 34 | 13 | 21 | 0.2295 |
| `grenades.wounded` | 100 | 92 | -0.1333 | 26 | 13 | 13 | 1 |
| `grenades.casualties` | 40 | 31 | -0.15 | 19 | 8 | 11 | 0.6476 |
| `grenades.suppressed` | 221 | 183 | -0.6333 | 30 | 16 | 14 | 0.8555 |
| `grenades.friendlyWounded` | 4 | 5 | 0.0167 | 7 | 3 | 4 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 24 | 27 | 0.05 | 21 | 10 | 11 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 9 | 19 | 0.1667 | 18 | 12 | 6 | 0.2379 |
| `loopAlerts.length` | 2153 | 2187 | 0.5667 | 57 | 33 | 24 | 0.2892 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 339 | 389 | 0.8333 | 52 | 31 | 21 | 0.2116 |
| `stallOutcomes.wakes` | 9 | 8 | -0.0167 | 16 | 7 | 9 | 0.8036 |
| `stallOutcomes.repeats` | 3 | 2 | -0.0167 | 5 | 2 | 3 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3378 | 3536 | 2.6333 | 58 | 32 | 26 | 0.5118 |
| `recon.contacts` | 791 | 761 | -0.5 | 56 | 25 | 31 | 0.5044 |
| `recon.noContact` | 861 | 902 | 0.6833 | 53 | 35 | 18 | 0.027 |
| `recon.timeouts` | 114 | 108 | -0.1 | 45 | 20 | 25 | 0.5515 |
| `recon.cancelled` | 1543 | 1695 | 2.5333 | 57 | 34 | 23 | 0.1849 |
| `recon.reportsDelivered` | 3012 | 2708 | -5.0667 | 58 | 22 | 36 | 0.0869 |
| `recon.retriggerBlocked` | 1097 | 1130 | 0.55 | 55 | 30 | 25 | 0.5901 |
| `squadPerformance.meanOverall` | 4828.2 | 4822.999999999999 | -0.0867 | 59 | 29 | 30 | 1 |
| `squadPerformance.p10Overall` | 4460 | 4461.099999999999 | 0.0183 | 30 | 15 | 15 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3714.7000000000003 | 3741.5000000000005 | 0.4467 | 60 | 33 | 27 | 0.519 |
| `squadPerformance.meanMovement` | 5989.500000000001 | 5988.300000000002 | -0.02 | 28 | 10 | 18 | 0.1849 |
| `squadPerformance.meanControl` | 5544.099999999999 | 5520.1 | -0.4 | 58 | 25 | 33 | 0.3581 |
| `squadPerformance.meanCohesion` | 5510.999999999998 | 5502.699999999999 | -0.1383 | 59 | 26 | 33 | 0.435 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

887t-fresh-20261209-0036 4.05 s (timeline) · 887t-fresh-20261209-0058 4.05 s (timeline) · 887t-fresh-20261209-0031 9 s (timeline) · 887t-fresh-20261209-0001 10.05 s (timeline) · 887t-fresh-20261209-0002 10.05 s (timeline) · 887t-fresh-20261209-0003 10.05 s (timeline) · 887t-fresh-20261209-0004 10.05 s (timeline) · 887t-fresh-20261209-0005 10.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1942&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1942`); it opens the seed that parts earliest, and the dropdowns choose another.

