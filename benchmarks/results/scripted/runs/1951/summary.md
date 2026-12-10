# Benchmark run #1951 · 60 seeds from `887t-fresh-20261209` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&receiptRelease=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-5839y5-receipt-release @ c110542 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48582057476) · build v29-dev

## Verdict

**WEAK: 60 of 60 pairs changed (median first part 10.05 s); 3 of 42 counters under p 0.05 (about 2.1 by chance); casualties +7.9% (p 0.0814)**

- Under 0.05 only: recon.noContact 861 to 902 (+4.8%, p 0.027); movementResolver.changes 282586 to 263642 (-6.7%, p 0.0273); recon.reportsDelivered 3012 to 2724 (-9.6%, p 0.0363).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.993 (gate 1.25)
- the 60 changed records first part at simulated second: min 4.05, p10 10.05, median 10.05, p90 11.1, max 29.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2445 | 2639 | 3.2333 | 56 | 35 | 21 | 0.0814 |
| `usKills` | 1181 | 1324 | 2.3833 | 56 | 29 | 27 | 0.8939 |
| `geKills` | 1264 | 1315 | 0.85 | 59 | 32 | 27 | 0.6029 |
| `fire.total` | 69406 | 71629 | 37.05 | 60 | 31 | 29 | 0.8974 |
| `fire.hits` | 5679 | 6095 | 6.9333 | 60 | 36 | 24 | 0.155 |
| `retreatSamples` | 136383 | 137548 | 19.4167 | 60 | 29 | 31 | 0.8974 |
| `movementResolver.changes` | 282586 | 263642 | -315.7333 | 60 | 21 | 39 | 0.0273 |
| `grenades.throws` | 128 | 108 | -0.3333 | 31 | 12 | 19 | 0.281 |
| `grenades.bursts` | 128 | 108 | -0.3333 | 31 | 12 | 19 | 0.281 |
| `grenades.wounded` | 100 | 105 | 0.0833 | 23 | 11 | 12 | 1 |
| `grenades.casualties` | 40 | 38 | -0.0333 | 18 | 8 | 10 | 0.8145 |
| `grenades.suppressed` | 221 | 203 | -0.3 | 26 | 14 | 12 | 0.845 |
| `grenades.friendlyWounded` | 4 | 13 | 0.15 | 9 | 5 | 4 | 1 |
| `grenades.friendlyCasualties` | 0 | 2 | 0.0333 | 1 | 1 | 0 | 1 |
| `grenades.aborted` | 24 | 25 | 0.0167 | 20 | 9 | 11 | 0.8238 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 9 | 16 | 0.1167 | 17 | 10 | 7 | 0.6291 |
| `loopAlerts.length` | 2153 | 2190 | 0.6167 | 57 | 32 | 25 | 0.427 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 339 | 350 | 0.1833 | 52 | 29 | 23 | 0.4885 |
| `stallOutcomes.wakes` | 9 | 10 | 0.0167 | 19 | 10 | 9 | 1 |
| `stallOutcomes.repeats` | 3 | 2 | -0.0167 | 5 | 2 | 3 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3378 | 3465 | 1.45 | 58 | 31 | 27 | 0.694 |
| `recon.contacts` | 791 | 751 | -0.6667 | 60 | 23 | 37 | 0.0925 |
| `recon.noContact` | 861 | 902 | 0.6833 | 53 | 35 | 18 | 0.027 |
| `recon.timeouts` | 114 | 103 | -0.1833 | 42 | 19 | 23 | 0.644 |
| `recon.cancelled` | 1543 | 1633 | 1.5 | 57 | 32 | 25 | 0.427 |
| `recon.reportsDelivered` | 3012 | 2724 | -4.8 | 59 | 21 | 38 | 0.0363 |
| `recon.retriggerBlocked` | 1097 | 1135 | 0.6333 | 53 | 29 | 24 | 0.5831 |
| `squadPerformance.meanOverall` | 4828.2 | 4823.800000000001 | -0.0733 | 58 | 26 | 32 | 0.5118 |
| `squadPerformance.p10Overall` | 4460 | 4461.000000000002 | 0.0167 | 33 | 17 | 16 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3714.7000000000003 | 3744.2000000000003 | 0.4917 | 59 | 32 | 27 | 0.6029 |
| `squadPerformance.meanMovement` | 5989.500000000001 | 5988.200000000001 | -0.0217 | 33 | 12 | 21 | 0.1628 |
| `squadPerformance.meanControl` | 5544.099999999999 | 5521.5 | -0.3767 | 58 | 23 | 35 | 0.148 |
| `squadPerformance.meanCohesion` | 5510.999999999998 | 5503.499999999999 | -0.125 | 59 | 25 | 34 | 0.2976 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

887t-fresh-20261209-0036 4.05 s (timeline) · 887t-fresh-20261209-0058 4.05 s (timeline) · 887t-fresh-20261209-0031 9 s (timeline) · 887t-fresh-20261209-0001 10.05 s (timeline) · 887t-fresh-20261209-0002 10.05 s (timeline) · 887t-fresh-20261209-0003 10.05 s (timeline) · 887t-fresh-20261209-0004 10.05 s (timeline) · 887t-fresh-20261209-0005 10.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1951&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1951`); it opens the seed that parts earliest, and the dropdowns choose another.

