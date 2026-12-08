# Benchmark run #1912 · 60 seeds from `spec004-866-retest-b8ac` (ge-defend), windows `0+600`

- **OFF** flags: `suppressionMuzzleCover=0&grenadeRifleRecovery=0` · **ON** flags: `none`
- work/spec004-soldier-lab @ b8ac2d9 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48055600157) · build v29-dev

## Verdict

**WEAK: 23 of 60 pairs changed (median first part 377.1 s); 4 of 42 counters under p 0.05 (about 2.1 by chance); casualties -3.5% (p 0.5488)**

- Under 0.05 only: loopAlerts.length 1116 to 1086 (-2.7%, p 0.0063); squadPerformance.meanMission 4146.199999999999 to 4104.699999999999 (-1.0%, p 0.0225); grenades.throws 16 to 9 (-43.8%, p 0.0313); grenades.bursts 16 to 9 (-43.8%, p 0.0313).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **37** · runtime errors off 0 / on 0 · wall time on/off x1.005 (gate 1.25)
- the 15 changed records first part at simulated second: min 214.05, p10 246, median 377.1, p90 527.1, max 599.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 1161 | 1120 | -0.6833 | 11 | 4 | 7 | 0.5488 |
| `usKills` | 497 | 479 | -0.3 | 10 | 4 | 6 | 0.7539 |
| `geKills` | 664 | 641 | -0.3833 | 11 | 4 | 7 | 0.5488 |
| `fire.total` | 43456 | 42689 | -12.7833 | 15 | 4 | 11 | 0.1185 |
| `fire.hits` | 2403 | 2311 | -1.5333 | 14 | 3 | 11 | 0.0574 |
| `retreatSamples` | 55295 | 56246 | 15.85 | 13 | 7 | 6 | 1 |
| `movementResolver.changes` | 106666 | 106779 | 1.8833 | 15 | 9 | 6 | 0.6072 |
| `grenades.throws` | 16 | 9 | -0.1167 | 6 | 0 | 6 | 0.0313 |
| `grenades.bursts` | 16 | 9 | -0.1167 | 6 | 0 | 6 | 0.0313 |
| `grenades.wounded` | 8 | 3 | -0.0833 | 3 | 1 | 2 | 1 |
| `grenades.casualties` | 8 | 2 | -0.1 | 2 | 0 | 2 | 0.5 |
| `grenades.suppressed` | 18 | 9 | -0.15 | 3 | 0 | 3 | 0.25 |
| `grenades.friendlyWounded` | 1 | 0 | -0.0167 | 1 | 0 | 1 | 1 |
| `grenades.friendlyCasualties` | 1 | 0 | -0.0167 | 1 | 0 | 1 | 1 |
| `grenades.aborted` | 2 | 2 | 0 | 2 | 1 | 1 | 1 |
| `movementStalls.length` | 85 | 93 | 0.1333 | 4 | 3 | 1 | 0.625 |
| `routeStalls.length` | 7 | 6 | -0.0167 | 3 | 1 | 2 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 59 | 67 | 0.1333 | 6 | 5 | 1 | 0.2188 |
| `loopAlerts.length` | 1116 | 1086 | -0.5 | 12 | 1 | 11 | 0.0063 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 188 | 189 | 0.0167 | 4 | 2 | 2 | 1 |
| `stallOutcomes.wakes` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 109 | 118 | 0.15 | 3 | 2 | 1 | 1 |
| `timeline.stalledSamples` | 619 | 663 | 0.7333 | 5 | 3 | 2 | 1 |
| `timeline.stalledOnsetsRepeated` | 109 | 118 | 0.15 | 3 | 2 | 1 | 1 |
| `timeline.stalledSamplesRepeated` | 619 | 663 | 0.7333 | 5 | 3 | 2 | 1 |
| `recon.orders` | 1458 | 1467 | 0.15 | 12 | 7 | 5 | 0.7744 |
| `recon.contacts` | 224 | 219 | -0.0833 | 10 | 5 | 5 | 1 |
| `recon.noContact` | 378 | 381 | 0.05 | 6 | 3 | 3 | 1 |
| `recon.timeouts` | 254 | 251 | -0.05 | 4 | 1 | 3 | 0.625 |
| `recon.cancelled` | 547 | 553 | 0.1 | 10 | 7 | 3 | 0.3438 |
| `recon.reportsDelivered` | 1070 | 1083 | 0.2167 | 11 | 7 | 4 | 0.5488 |
| `recon.retriggerBlocked` | 698 | 703 | 0.0833 | 4 | 3 | 1 | 0.625 |
| `squadPerformance.meanOverall` | 5044.899999999998 | 5036.0999999999985 | -0.1467 | 14 | 7 | 7 | 1 |
| `squadPerformance.p10Overall` | 4532.599999999999 | 4529.099999999999 | -0.0583 | 8 | 4 | 4 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 4146.199999999999 | 4104.699999999999 | -0.6917 | 13 | 2 | 11 | 0.0225 |
| `squadPerformance.meanMovement` | 5904.500000000001 | 5904.100000000001 | -0.0067 | 9 | 6 | 3 | 0.5078 |
| `squadPerformance.meanControl` | 5620.999999999998 | 5632.699999999998 | 0.195 | 13 | 10 | 3 | 0.0923 |
| `squadPerformance.meanCohesion` | 5640.000000000001 | 5643.700000000001 | 0.0617 | 14 | 10 | 4 | 0.1796 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

spec004-866-retest-b8ac-0050 214.05 s (timeline) · spec004-866-retest-b8ac-0002 246 s (timeline) · spec004-866-retest-b8ac-0006 297 s (timeline) · spec004-866-retest-b8ac-0043 319.05 s (timeline) · spec004-866-retest-b8ac-0005 331.05 s (timeline) · spec004-866-retest-b8ac-0021 362.1 s (stress) · spec004-866-retest-b8ac-0014 374.1 s (timeline) · spec004-866-retest-b8ac-0042 377.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1912&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec004-soldier-lab/ai_flow_live.html?bench=1912&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1912`); it opens the seed that parts earliest, and the dropdowns choose another.

