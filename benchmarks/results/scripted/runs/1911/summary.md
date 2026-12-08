# Benchmark run #1911 · 60 seeds from `spec004-866-retest-b8ac` (meeting), windows `0+600`

- **OFF** flags: `suppressionMuzzleCover=0&grenadeRifleRecovery=0` · **ON** flags: `none`
- work/spec004-soldier-lab @ b8ac2d9 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48055587915) · build v29-dev

## Verdict

**QUIET: 13 of 60 pairs changed (median first part 443.1 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties +0.5% (p 0.7266)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **47** · runtime errors off 0 / on 0 · wall time on/off x1.005 (gate 1.25)
- the 11 changed records first part at simulated second: min 279, p10 325.05, median 443.1, p90 565.05, max 595.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 1173 | 1179 | 0.1 | 8 | 5 | 3 | 0.7266 |
| `usKills` | 496 | 495 | -0.0167 | 8 | 4 | 4 | 1 |
| `geKills` | 677 | 684 | 0.1167 | 7 | 4 | 3 | 1 |
| `fire.total` | 49135 | 49409 | 4.5667 | 10 | 6 | 4 | 0.7539 |
| `fire.hits` | 2712 | 2794 | 1.3667 | 9 | 5 | 4 | 1 |
| `retreatSamples` | 51231 | 51400 | 2.8167 | 9 | 6 | 3 | 0.5078 |
| `movementResolver.changes` | 123648 | 123214 | -7.2333 | 8 | 3 | 5 | 0.7266 |
| `grenades.throws` | 31 | 28 | -0.05 | 3 | 1 | 2 | 1 |
| `grenades.bursts` | 30 | 27 | -0.05 | 3 | 1 | 2 | 1 |
| `grenades.wounded` | 25 | 25 | 0 | 3 | 2 | 1 | 1 |
| `grenades.casualties` | 10 | 12 | 0.0333 | 3 | 2 | 1 | 1 |
| `grenades.suppressed` | 53 | 50 | -0.05 | 4 | 2 | 2 | 1 |
| `grenades.friendlyWounded` | 3 | 0 | -0.05 | 1 | 0 | 1 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 27 | 18 | -0.15 | 1 | 0 | 1 | 1 |
| `routeStalls.length` | 83 | 85 | 0.0333 | 2 | 2 | 0 | 0.5 |
| `targetlessStalls.length` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 121 | 123 | 0.0333 | 3 | 2 | 1 | 1 |
| `loopAlerts.length` | 1229 | 1213 | -0.2667 | 9 | 3 | 6 | 0.5078 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 208 | 214 | 0.1 | 4 | 4 | 0 | 0.125 |
| `stallOutcomes.wakes` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 31 | 22 | -0.15 | 1 | 0 | 1 | 1 |
| `timeline.stalledSamples` | 3555 | 105 | -57.5 | 1 | 0 | 1 | 1 |
| `timeline.stalledOnsetsRepeated` | 31 | 22 | -0.15 | 1 | 0 | 1 | 1 |
| `timeline.stalledSamplesRepeated` | 3555 | 105 | -57.5 | 1 | 0 | 1 | 1 |
| `recon.orders` | 1305 | 1309 | 0.0667 | 8 | 4 | 4 | 1 |
| `recon.contacts` | 219 | 217 | -0.0333 | 6 | 3 | 3 | 1 |
| `recon.noContact` | 302 | 304 | 0.0333 | 2 | 1 | 1 | 1 |
| `recon.timeouts` | 193 | 194 | 0.0167 | 1 | 1 | 0 | 1 |
| `recon.cancelled` | 512 | 512 | 0 | 6 | 3 | 3 | 1 |
| `recon.reportsDelivered` | 1018 | 1003 | -0.25 | 6 | 1 | 5 | 0.2188 |
| `recon.retriggerBlocked` | 654 | 649 | -0.0833 | 5 | 2 | 3 | 1 |
| `squadPerformance.meanOverall` | 4979.699999999999 | 4982.6 | 0.0483 | 9 | 7 | 2 | 0.1797 |
| `squadPerformance.p10Overall` | 4499.400000000001 | 4499.7 | 0.005 | 7 | 3 | 4 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3892.5 | 3893 | 0.0083 | 8 | 4 | 4 | 1 |
| `squadPerformance.meanMovement` | 5877.2 | 5877.2 | 0 | 8 | 4 | 4 | 1 |
| `squadPerformance.meanControl` | 5552.999999999997 | 5554.199999999998 | 0.02 | 9 | 5 | 4 | 1 |
| `squadPerformance.meanCohesion` | 5815.800000000002 | 5814.600000000001 | -0.02 | 9 | 5 | 4 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

spec004-866-retest-b8ac-0048 279 s (timeline) · spec004-866-retest-b8ac-0018 325.05 s (timeline) · spec004-866-retest-b8ac-0013 425.1 s (timeline) · spec004-866-retest-b8ac-0043 438 s (stress) · spec004-866-retest-b8ac-0035 442.05 s (timeline) · spec004-866-retest-b8ac-0019 443.1 s (timeline) · spec004-866-retest-b8ac-0036 479.1 s (timeline) · spec004-866-retest-b8ac-0052 479.1 s (stress)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1911&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec004-soldier-lab/ai_flow_live.html?bench=1911&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1911`); it opens the seed that parts earliest, and the dropdowns choose another.

