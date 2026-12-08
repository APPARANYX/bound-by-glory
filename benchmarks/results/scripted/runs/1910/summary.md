# Benchmark run #1910 · 60 seeds from `867-fresh-20261207` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&contactTargetFire=0` · **ON** flags: `strategicInterception=0`
- work/playtest-root-cause-fixes @ acfd20c · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/47982033007) · build v29-dev

## Verdict

**WEAK: 60 of 60 pairs changed (median first part 177 s); 1 of 42 counters under p 0.05 (about 2.1 by chance); casualties -0.5% (p 1)**

- Under 0.05 only: squadPerformance.meanMovement 5985.4000000000015 to 5985.5 (+0.0%, p 0.047).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.009 (gate 1.25)
- the 60 changed records first part at simulated second: min 116.1, p10 125.1, median 177, p90 221.1, max 243

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2256 | 2244 | -0.2 | 59 | 29 | 30 | 1 |
| `usKills` | 1119 | 1105 | -0.2333 | 57 | 27 | 30 | 0.7914 |
| `geKills` | 1137 | 1139 | 0.0333 | 59 | 33 | 26 | 0.435 |
| `fire.total` | 72129 | 74450 | 38.6833 | 60 | 34 | 26 | 0.3663 |
| `fire.hits` | 5198 | 5304 | 1.7667 | 60 | 31 | 29 | 0.8974 |
| `retreatSamples` | 123662 | 129202 | 92.3333 | 60 | 34 | 26 | 0.3663 |
| `movementResolver.changes` | 317936 | 310306 | -127.1667 | 60 | 26 | 34 | 0.3663 |
| `grenades.throws` | 93 | 93 | 0 | 38 | 24 | 14 | 0.1433 |
| `grenades.bursts` | 91 | 92 | 0.0167 | 37 | 23 | 14 | 0.1877 |
| `grenades.wounded` | 88 | 55 | -0.55 | 19 | 9 | 10 | 1 |
| `grenades.casualties` | 31 | 17 | -0.2333 | 14 | 7 | 7 | 1 |
| `grenades.suppressed` | 161 | 130 | -0.5167 | 25 | 14 | 11 | 0.69 |
| `grenades.friendlyWounded` | 5 | 0 | -0.0833 | 5 | 0 | 5 | 0.0625 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 21 | 39 | 0.3 | 16 | 9 | 7 | 0.8036 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 14 | 13 | -0.0167 | 18 | 8 | 10 | 0.8145 |
| `loopAlerts.length` | 2060 | 2002 | -0.9667 | 59 | 26 | 33 | 0.435 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 385 | 375 | -0.1667 | 54 | 27 | 27 | 1 |
| `stallOutcomes.wakes` | 3 | 6 | 0.05 | 7 | 5 | 2 | 0.4531 |
| `stallOutcomes.repeats` | 1 | 0 | -0.0167 | 1 | 0 | 1 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3514 | 3492 | -0.3667 | 58 | 27 | 31 | 0.694 |
| `recon.contacts` | 846 | 942 | 1.6 | 55 | 29 | 26 | 0.7877 |
| `recon.noContact` | 818 | 800 | -0.3 | 40 | 19 | 21 | 0.8746 |
| `recon.timeouts` | 100 | 102 | 0.0333 | 38 | 21 | 17 | 0.6271 |
| `recon.cancelled` | 1692 | 1585 | -1.7833 | 54 | 24 | 30 | 0.4966 |
| `recon.reportsDelivered` | 3297 | 3704 | 6.7833 | 59 | 36 | 23 | 0.1175 |
| `recon.retriggerBlocked` | 1084 | 1026 | -0.9667 | 52 | 19 | 33 | 0.0704 |
| `squadPerformance.meanOverall` | 4831.100000000001 | 4829.700000000001 | -0.0233 | 57 | 29 | 28 | 1 |
| `squadPerformance.p10Overall` | 4465.5 | 4467.3 | 0.03 | 35 | 16 | 19 | 0.7359 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3760.3999999999996 | 3731.6 | -0.48 | 58 | 29 | 29 | 1 |
| `squadPerformance.meanMovement` | 5985.4000000000015 | 5985.5 | 0.0017 | 37 | 25 | 12 | 0.047 |
| `squadPerformance.meanControl` | 5536.300000000001 | 5569.6 | 0.555 | 59 | 32 | 27 | 0.6029 |
| `squadPerformance.meanCohesion` | 5422.399999999999 | 5445.899999999999 | 0.3917 | 59 | 33 | 26 | 0.435 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

867-fresh-20261207-0008 116.1 s (timeline) · 867-fresh-20261207-0027 118.05 s (timeline) · 867-fresh-20261207-0057 118.05 s (timeline) · 867-fresh-20261207-0016 120 s (timeline) · 867-fresh-20261207-0041 120 s (timeline) · 867-fresh-20261207-0019 125.1 s (timeline) · 867-fresh-20261207-0022 133.05 s (timeline) · 867-fresh-20261207-0049 139.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1910&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/playtest-root-cause-fixes/ai_flow_live.html?bench=1910&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1910`); it opens the seed that parts earliest, and the dropdowns choose another.

