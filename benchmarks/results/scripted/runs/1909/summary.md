# Benchmark run #1909 · 60 seeds from `867-fresh-20261207` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&contactTargetFire=0` · **ON** flags: `strategicInterception=0`
- work/playtest-root-cause-fixes @ acfd20c · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/47982029082) · build v29-dev

## Verdict

**QUIET: 60 of 60 pairs changed (median first part 177.525 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties -1.9% (p 0.7914)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.009 (gate 1.25)
- the 60 changed records first part at simulated second: min 133.05, p10 144, median 177.525, p90 231, max 269.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2122 | 2081 | -0.6833 | 57 | 30 | 27 | 0.7914 |
| `usKills` | 744 | 751 | 0.1167 | 56 | 30 | 26 | 0.6889 |
| `geKills` | 1378 | 1330 | -0.8 | 57 | 30 | 27 | 0.7914 |
| `fire.total` | 62690 | 65683 | 49.8833 | 60 | 33 | 27 | 0.519 |
| `fire.hits` | 4837 | 4698 | -2.3167 | 60 | 27 | 33 | 0.519 |
| `retreatSamples` | 109187 | 107763 | -23.7333 | 60 | 31 | 29 | 0.8974 |
| `movementResolver.changes` | 307416 | 301830 | -93.1 | 60 | 29 | 31 | 0.8974 |
| `grenades.throws` | 116 | 93 | -0.3833 | 33 | 13 | 20 | 0.2962 |
| `grenades.bursts` | 114 | 91 | -0.3833 | 33 | 13 | 20 | 0.2962 |
| `grenades.wounded` | 87 | 54 | -0.55 | 18 | 5 | 13 | 0.0963 |
| `grenades.casualties` | 32 | 22 | -0.1667 | 11 | 2 | 9 | 0.0654 |
| `grenades.suppressed` | 208 | 131 | -1.2833 | 21 | 7 | 14 | 0.1892 |
| `grenades.friendlyWounded` | 11 | 1 | -0.1667 | 5 | 1 | 4 | 0.375 |
| `grenades.friendlyCasualties` | 5 | 1 | -0.0667 | 4 | 1 | 3 | 0.625 |
| `grenades.aborted` | 14 | 27 | 0.2167 | 13 | 9 | 4 | 0.2668 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 6 | 6 | 0 | 11 | 6 | 5 | 1 |
| `loopAlerts.length` | 1790 | 1763 | -0.45 | 58 | 30 | 28 | 0.8957 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 297 | 287 | -0.1667 | 53 | 24 | 29 | 0.5831 |
| `stallOutcomes.wakes` | 11 | 8 | -0.05 | 15 | 7 | 8 | 1 |
| `stallOutcomes.repeats` | 5 | 2 | -0.05 | 7 | 2 | 5 | 0.4531 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3741 | 3676 | -1.0833 | 58 | 23 | 35 | 0.148 |
| `recon.contacts` | 1004 | 961 | -0.7167 | 57 | 24 | 33 | 0.2892 |
| `recon.noContact` | 860 | 849 | -0.1833 | 49 | 21 | 28 | 0.3916 |
| `recon.timeouts` | 148 | 131 | -0.2833 | 39 | 17 | 22 | 0.5224 |
| `recon.cancelled` | 1645 | 1666 | 0.35 | 55 | 28 | 27 | 1 |
| `recon.reportsDelivered` | 4147 | 3722 | -7.0833 | 58 | 24 | 34 | 0.237 |
| `recon.retriggerBlocked` | 1062 | 1066 | 0.0667 | 55 | 30 | 25 | 0.5901 |
| `squadPerformance.meanOverall` | 4843.899999999999 | 4847.3 | 0.0567 | 59 | 31 | 28 | 0.7948 |
| `squadPerformance.p10Overall` | 4468.499999999999 | 4469.799999999999 | 0.0217 | 42 | 16 | 26 | 0.1641 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3803.2999999999997 | 3815.2000000000003 | 0.1983 | 59 | 31 | 28 | 0.7948 |
| `squadPerformance.meanMovement` | 5988.000000000001 | 5987.300000000002 | -0.0117 | 36 | 17 | 19 | 0.8679 |
| `squadPerformance.meanControl` | 5534.399999999999 | 5522.800000000001 | -0.1933 | 58 | 26 | 32 | 0.5118 |
| `squadPerformance.meanCohesion` | 5384.200000000002 | 5369.899999999999 | -0.2383 | 59 | 27 | 32 | 0.6029 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

867-fresh-20261207-0032 133.05 s (timeline) · 867-fresh-20261207-0048 133.05 s (timeline) · 867-fresh-20261207-0001 135 s (timeline) · 867-fresh-20261207-0058 136.05 s (timeline) · 867-fresh-20261207-0044 141 s (timeline) · 867-fresh-20261207-0034 144 s (timeline) · 867-fresh-20261207-0046 145.05 s (timeline) · 867-fresh-20261207-0060 147 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1909&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/playtest-root-cause-fixes/ai_flow_live.html?bench=1909&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1909`); it opens the seed that parts earliest, and the dropdowns choose another.

