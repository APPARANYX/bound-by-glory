# Benchmark run #1905 · 60 seeds from `pr866-flags` (meeting), windows `0+600`

- **OFF** flags: `suppressionMuzzleCover=0&grenadeRifleRecovery=0` · **ON** flags: `none`
- work/spec004-soldier-lab @ 20f87b0 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/47974496683) · build v29-dev

## Verdict

**QUIET: 14 of 60 pairs changed (median first part 402 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties +1.8% (p 0.1797)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **46** · runtime errors off 0 / on 0 · wall time on/off x1.008 (gate 1.25)
- the 11 changed records first part at simulated second: min 291, p10 359.1, median 402, p90 546, max 563.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 1086 | 1106 | 0.3333 | 9 | 7 | 2 | 0.1797 |
| `usKills` | 507 | 531 | 0.4 | 8 | 6 | 2 | 0.2891 |
| `geKills` | 579 | 575 | -0.0667 | 8 | 3 | 5 | 0.7266 |
| `fire.total` | 42873 | 43111 | 3.9667 | 11 | 6 | 5 | 1 |
| `fire.hits` | 2591 | 2675 | 1.4 | 11 | 7 | 4 | 0.5488 |
| `retreatSamples` | 52536 | 52471 | -1.0833 | 8 | 5 | 3 | 0.7266 |
| `movementResolver.changes` | 127442 | 128227 | 13.0833 | 11 | 5 | 6 | 1 |
| `grenades.throws` | 36 | 26 | -0.1667 | 5 | 1 | 4 | 0.375 |
| `grenades.bursts` | 36 | 26 | -0.1667 | 5 | 1 | 4 | 0.375 |
| `grenades.wounded` | 43 | 23 | -0.3333 | 3 | 0 | 3 | 0.25 |
| `grenades.casualties` | 22 | 11 | -0.1833 | 3 | 1 | 2 | 1 |
| `grenades.suppressed` | 87 | 42 | -0.75 | 4 | 0 | 4 | 0.125 |
| `grenades.friendlyWounded` | 3 | 1 | -0.0333 | 1 | 0 | 1 | 1 |
| `grenades.friendlyCasualties` | 0 | 1 | 0.0167 | 1 | 1 | 0 | 1 |
| `grenades.aborted` | 4 | 3 | -0.0167 | 2 | 1 | 1 | 1 |
| `movementStalls.length` | 37 | 31 | -0.1 | 2 | 1 | 1 | 1 |
| `routeStalls.length` | 77 | 76 | -0.0167 | 3 | 1 | 2 | 1 |
| `targetlessStalls.length` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 117 | 118 | 0.0167 | 3 | 2 | 1 | 1 |
| `loopAlerts.length` | 1237 | 1220 | -0.2833 | 9 | 2 | 7 | 0.1797 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 191 | 196 | 0.0833 | 3 | 3 | 0 | 0.25 |
| `stallOutcomes.wakes` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 44 | 38 | -0.1 | 2 | 1 | 1 | 1 |
| `timeline.stalledSamples` | 941 | 902 | -0.65 | 2 | 1 | 1 | 1 |
| `timeline.stalledOnsetsRepeated` | 44 | 38 | -0.1 | 2 | 1 | 1 | 1 |
| `timeline.stalledSamplesRepeated` | 941 | 902 | -0.65 | 2 | 1 | 1 | 1 |
| `recon.orders` | 1341 | 1325 | -0.2667 | 10 | 3 | 7 | 0.3438 |
| `recon.contacts` | 222 | 224 | 0.0333 | 7 | 4 | 3 | 1 |
| `recon.noContact` | 287 | 284 | -0.05 | 5 | 3 | 2 | 1 |
| `recon.timeouts` | 205 | 205 | 0 | 5 | 2 | 3 | 1 |
| `recon.cancelled` | 534 | 516 | -0.3 | 7 | 2 | 5 | 0.4531 |
| `recon.reportsDelivered` | 1003 | 1010 | 0.1167 | 8 | 5 | 3 | 0.7266 |
| `recon.retriggerBlocked` | 645 | 634 | -0.1833 | 6 | 1 | 5 | 0.2188 |
| `squadPerformance.meanOverall` | 4960.500000000001 | 4967.100000000001 | 0.11 | 9 | 6 | 3 | 0.5078 |
| `squadPerformance.p10Overall` | 4499.799999999998 | 4496.8 | -0.05 | 7 | 1 | 6 | 0.125 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3879.0000000000005 | 3887.4000000000005 | 0.14 | 7 | 4 | 3 | 1 |
| `squadPerformance.meanMovement` | 5866.300000000002 | 5870.9000000000015 | 0.0767 | 8 | 4 | 4 | 1 |
| `squadPerformance.meanControl` | 5540.100000000004 | 5553.2000000000035 | 0.2183 | 11 | 6 | 5 | 1 |
| `squadPerformance.meanCohesion` | 5790.800000000001 | 5795.4000000000015 | 0.0767 | 7 | 5 | 2 | 0.4531 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

pr866-flags-0005 291 s (timeline) · pr866-flags-0001 359.1 s (stress) · pr866-flags-0043 366 s (stress) · pr866-flags-0028 386.1 s (stress) · pr866-flags-0037 387 s (timeline) · pr866-flags-0015 402 s (timeline) · pr866-flags-0026 456 s (timeline) · pr866-flags-0012 460.05 s (stress)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1905&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec004-soldier-lab/ai_flow_live.html?bench=1905&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1905`); it opens the seed that parts earliest, and the dropdowns choose another.

