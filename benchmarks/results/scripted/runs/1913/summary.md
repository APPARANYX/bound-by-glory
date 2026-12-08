# Benchmark run #1913 · 60 seeds from `spec004-866-retest-b8ac` (us-defend), windows `0+600`

- **OFF** flags: `suppressionMuzzleCover=0&grenadeRifleRecovery=0` · **ON** flags: `none`
- work/spec004-soldier-lab @ b8ac2d9 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48055623976) · build v29-dev

## Verdict

**WEAK: 24 of 60 pairs changed (median first part 341.025 s); 1 of 42 counters under p 0.05 (about 2.1 by chance); casualties +0.4% (p 0.6072)**

- Under 0.05 only: fire.total 38123 to 41306 (+8.3%, p 0.0414).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **36** · runtime errors off 0 / on 0 · wall time on/off x0.977 (gate 1.25)
- the 20 changed records first part at simulated second: min 164.1, p10 168, median 341.025, p90 547.05, max 575.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 1114 | 1119 | 0.0833 | 15 | 9 | 6 | 0.6072 |
| `usKills` | 501 | 522 | 0.35 | 15 | 10 | 5 | 0.3018 |
| `geKills` | 613 | 597 | -0.2667 | 15 | 7 | 8 | 1 |
| `fire.total` | 38123 | 41306 | 53.05 | 20 | 15 | 5 | 0.0414 |
| `fire.hits` | 2588 | 2627 | 0.65 | 19 | 11 | 8 | 0.6476 |
| `retreatSamples` | 55377 | 54370 | -16.7833 | 15 | 7 | 8 | 1 |
| `movementResolver.changes` | 106951 | 108399 | 24.1333 | 19 | 10 | 9 | 1 |
| `grenades.throws` | 15 | 15 | 0 | 7 | 4 | 3 | 1 |
| `grenades.bursts` | 15 | 15 | 0 | 7 | 4 | 3 | 1 |
| `grenades.wounded` | 4 | 3 | -0.0167 | 1 | 0 | 1 | 1 |
| `grenades.casualties` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 4 | 4 | 0 | 2 | 1 | 1 | 1 |
| `grenades.friendlyWounded` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 93 | 85 | -0.1333 | 6 | 1 | 5 | 0.2188 |
| `routeStalls.length` | 7 | 6 | -0.0167 | 1 | 0 | 1 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 70 | 65 | -0.0833 | 7 | 2 | 5 | 0.4531 |
| `loopAlerts.length` | 1096 | 1110 | 0.2333 | 17 | 10 | 7 | 0.6291 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 208 | 218 | 0.1667 | 11 | 6 | 5 | 1 |
| `stallOutcomes.wakes` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 115 | 105 | -0.1667 | 7 | 1 | 6 | 0.125 |
| `timeline.stalledSamples` | 747 | 706 | -0.6833 | 6 | 1 | 5 | 0.2188 |
| `timeline.stalledOnsetsRepeated` | 115 | 105 | -0.1667 | 7 | 1 | 6 | 0.125 |
| `timeline.stalledSamplesRepeated` | 747 | 706 | -0.6833 | 6 | 1 | 5 | 0.2188 |
| `recon.orders` | 1496 | 1493 | -0.05 | 16 | 8 | 8 | 1 |
| `recon.contacts` | 225 | 245 | 0.3333 | 14 | 9 | 5 | 0.424 |
| `recon.noContact` | 392 | 385 | -0.1167 | 8 | 2 | 6 | 0.2891 |
| `recon.timeouts` | 260 | 249 | -0.1833 | 10 | 3 | 7 | 0.3438 |
| `recon.cancelled` | 565 | 564 | -0.0167 | 12 | 7 | 5 | 0.7744 |
| `recon.reportsDelivered` | 1002 | 1131 | 2.15 | 12 | 8 | 4 | 0.3877 |
| `recon.retriggerBlocked` | 714 | 704 | -0.1667 | 12 | 5 | 7 | 0.7744 |
| `squadPerformance.meanOverall` | 5061.399999999999 | 5069.5999999999985 | 0.1367 | 18 | 10 | 8 | 0.8145 |
| `squadPerformance.p10Overall` | 4543.799999999999 | 4546.299999999999 | 0.0417 | 10 | 5 | 5 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 4209.5 | 4221.599999999999 | 0.2017 | 18 | 9 | 9 | 1 |
| `squadPerformance.meanMovement` | 5879.399999999999 | 5884.399999999998 | 0.0833 | 15 | 10 | 5 | 0.3018 |
| `squadPerformance.meanControl` | 5563.6 | 5564.4 | 0.0133 | 17 | 7 | 10 | 0.6291 |
| `squadPerformance.meanCohesion` | 5710.100000000002 | 5709.900000000001 | -0.0033 | 17 | 6 | 11 | 0.3323 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

spec004-866-retest-b8ac-0043 164.1 s (timeline) · spec004-866-retest-b8ac-0024 168 s (timeline) · spec004-866-retest-b8ac-0002 219 s (timeline) · spec004-866-retest-b8ac-0009 223.05 s (timeline) · spec004-866-retest-b8ac-0049 281.1 s (timeline) · spec004-866-retest-b8ac-0010 320.1 s (timeline) · spec004-866-retest-b8ac-0013 326.1 s (timeline) · spec004-866-retest-b8ac-0050 327 s (stress)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1913&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec004-soldier-lab/ai_flow_live.html?bench=1913&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1913`); it opens the seed that parts earliest, and the dropdowns choose another.

