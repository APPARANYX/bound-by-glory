# Benchmark run #1897 · 60 seeds from `851-fresh-20261204` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0` · **ON** flags: `strategicInterception=0`
- work/phase-e-e3b-20261204 @ a125f6b · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/47452204524) · build v29-dev

## Verdict

**MOVED: 60 of 60 pairs changed (median first part 226.575 s); 1 of 42 counters under p 0.05 (about 2.1 by chance), 1 under 0.0012; casualties +1.2% (p 0.6835)**

- Clears the Bonferroni line (p < 0.0012): fire.total 71375 to 77109 (+8.0%, p 0.0002).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.018 (gate 1.25)
- the 60 changed records first part at simulated second: min 185.1, p10 196.05, median 226.575, p90 281.1, max 339

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2170 | 2197 | 0.45 | 54 | 29 | 25 | 0.6835 |
| `usKills` | 909 | 1004 | 1.5833 | 54 | 30 | 24 | 0.4966 |
| `geKills` | 1261 | 1193 | -1.1333 | 55 | 23 | 32 | 0.2806 |
| `fire.total` | 71375 | 77109 | 95.5667 | 59 | 44 | 15 | 0.0002 |
| `fire.hits` | 4917 | 5240 | 5.3833 | 58 | 32 | 26 | 0.5118 |
| `retreatSamples` | 100995 | 105149 | 69.2333 | 59 | 33 | 26 | 0.435 |
| `movementResolver.changes` | 410233 | 410248 | 0.25 | 60 | 30 | 30 | 1 |
| `grenades.throws` | 105 | 104 | -0.0167 | 38 | 20 | 18 | 0.8714 |
| `grenades.bursts` | 105 | 104 | -0.0167 | 38 | 20 | 18 | 0.8714 |
| `grenades.wounded` | 77 | 66 | -0.1833 | 23 | 11 | 12 | 1 |
| `grenades.casualties` | 22 | 23 | 0.0167 | 19 | 10 | 9 | 1 |
| `grenades.suppressed` | 191 | 133 | -0.9667 | 25 | 11 | 14 | 0.69 |
| `grenades.friendlyWounded` | 2 | 1 | -0.0167 | 2 | 1 | 1 | 1 |
| `grenades.friendlyCasualties` | 1 | 0 | -0.0167 | 1 | 0 | 1 | 1 |
| `grenades.aborted` | 26 | 25 | -0.0167 | 17 | 10 | 7 | 0.6291 |
| `movementStalls.length` | 1 | 0 | -0.0167 | 1 | 0 | 1 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 65 | 41 | -0.4 | 39 | 14 | 25 | 0.1081 |
| `loopAlerts.length` | 2784 | 2937 | 2.55 | 58 | 36 | 22 | 0.0869 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 428 | 457 | 0.4833 | 53 | 32 | 21 | 0.169 |
| `stallOutcomes.wakes` | 12 | 13 | 0.0167 | 16 | 7 | 9 | 0.8036 |
| `stallOutcomes.repeats` | 4 | 8 | 0.0667 | 9 | 5 | 4 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1516 | 1500 | -0.2667 | 52 | 27 | 25 | 0.8899 |
| `recon.contacts` | 106 | 95 | -0.1833 | 34 | 13 | 21 | 0.2295 |
| `recon.noContact` | 948 | 951 | 0.05 | 43 | 24 | 19 | 0.5424 |
| `recon.timeouts` | 15 | 12 | -0.05 | 6 | 2 | 4 | 0.6875 |
| `recon.cancelled` | 400 | 395 | -0.0833 | 49 | 25 | 24 | 1 |
| `recon.reportsDelivered` | 476 | 460 | -0.2667 | 40 | 20 | 20 | 1 |
| `recon.retriggerBlocked` | 1308 | 1297 | -0.1833 | 51 | 23 | 28 | 0.5758 |
| `squadPerformance.meanOverall` | 4665.900000000001 | 4659.700000000002 | -0.1033 | 52 | 23 | 29 | 0.4885 |
| `squadPerformance.p10Overall` | 4450.099999999999 | 4458.8 | 0.145 | 31 | 19 | 12 | 0.281 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3446.6999999999994 | 3429.3 | -0.29 | 59 | 26 | 33 | 0.435 |
| `squadPerformance.meanMovement` | 5974.499999999998 | 5975.799999999998 | 0.0217 | 45 | 22 | 23 | 1 |
| `squadPerformance.meanControl` | 5288.700000000003 | 5296.2 | 0.125 | 59 | 34 | 25 | 0.2976 |
| `squadPerformance.meanCohesion` | 5379.299999999999 | 5399.400000000002 | 0.335 | 58 | 29 | 29 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

851-fresh-20261204-0054 185.1 s (timeline) · 851-fresh-20261204-0001 188.1 s (timeline) · 851-fresh-20261204-0008 193.05 s (timeline) · 851-fresh-20261204-0049 193.05 s (timeline) · 851-fresh-20261204-0034 194.1 s (timeline) · 851-fresh-20261204-0056 196.05 s (timeline) · 851-fresh-20261204-0022 198 s (timeline) · 851-fresh-20261204-0060 199.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1897&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/phase-e-e3b-20261204/ai_flow_live.html?bench=1897&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1897`); it opens the seed that parts earliest, and the dropdowns choose another.

