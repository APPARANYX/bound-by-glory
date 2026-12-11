# Benchmark run #1964 · 60 seeds from `907-fresh-20261210` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&orderDirections=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-21i9dp @ 2ecd5cf · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48699708627) · build v29-dev

## Verdict

**WEAK: 60 of 60 pairs changed (median first part 149.55 s); 1 of 42 counters under p 0.05 (about 2.1 by chance); casualties +3.5% (p 0.1112)**

- Under 0.05 only: stallOutcomes.wakes 11 to 2 (-81.8%, p 0.0117).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.003 (gate 1.25)
- the 60 changed records first part at simulated second: min 81, p10 116.1, median 149.55, p90 190.05, max 229.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2411 | 2495 | 1.4 | 57 | 35 | 22 | 0.1112 |
| `usKills` | 1295 | 1322 | 0.45 | 59 | 34 | 25 | 0.2976 |
| `geKills` | 1116 | 1173 | 0.95 | 56 | 30 | 26 | 0.6889 |
| `fire.total` | 75079 | 71931 | -52.4667 | 60 | 32 | 28 | 0.6989 |
| `fire.hits` | 5710 | 5809 | 1.65 | 60 | 35 | 25 | 0.2451 |
| `retreatSamples` | 143180 | 137381 | -96.65 | 60 | 26 | 34 | 0.3663 |
| `movementResolver.changes` | 252640 | 254389 | 29.15 | 60 | 27 | 33 | 0.519 |
| `grenades.throws` | 91 | 107 | 0.2667 | 34 | 16 | 18 | 0.8642 |
| `grenades.bursts` | 90 | 104 | 0.2333 | 31 | 14 | 17 | 0.7201 |
| `grenades.wounded` | 45 | 67 | 0.3667 | 25 | 14 | 11 | 0.69 |
| `grenades.casualties` | 24 | 20 | -0.0667 | 16 | 8 | 8 | 1 |
| `grenades.suppressed` | 112 | 173 | 1.0167 | 26 | 14 | 12 | 0.845 |
| `grenades.friendlyWounded` | 1 | 0 | -0.0167 | 1 | 0 | 1 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 11 | 21 | 0.1667 | 17 | 11 | 6 | 0.3323 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 22 | 11 | -0.1833 | 17 | 7 | 10 | 0.6291 |
| `loopAlerts.length` | 1915 | 1991 | 1.2667 | 58 | 31 | 27 | 0.694 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 295 | 336 | 0.6833 | 53 | 30 | 23 | 0.4101 |
| `stallOutcomes.wakes` | 11 | 2 | -0.15 | 11 | 1 | 10 | 0.0117 |
| `stallOutcomes.repeats` | 2 | 1 | -0.0167 | 3 | 1 | 2 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3338 | 3241 | -1.6167 | 58 | 28 | 30 | 0.8957 |
| `recon.contacts` | 760 | 782 | 0.3667 | 52 | 25 | 27 | 0.8899 |
| `recon.noContact` | 905 | 918 | 0.2167 | 50 | 25 | 25 | 1 |
| `recon.timeouts` | 117 | 100 | -0.2833 | 44 | 18 | 26 | 0.2912 |
| `recon.cancelled` | 1482 | 1390 | -1.5333 | 58 | 27 | 31 | 0.694 |
| `recon.reportsDelivered` | 2733 | 3077 | 5.7333 | 59 | 31 | 28 | 0.7948 |
| `recon.retriggerBlocked` | 1114 | 1088 | -0.4333 | 48 | 20 | 28 | 0.3123 |
| `squadPerformance.meanOverall` | 4830.4 | 4833.1 | 0.045 | 59 | 32 | 27 | 0.6029 |
| `squadPerformance.p10Overall` | 4487.1 | 4476.599999999999 | -0.175 | 36 | 14 | 22 | 0.243 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3690.4999999999995 | 3753 | 1.0417 | 59 | 37 | 22 | 0.0674 |
| `squadPerformance.meanMovement` | 5989.3 | 5989.3 | 0 | 34 | 14 | 20 | 0.3915 |
| `squadPerformance.meanControl` | 5563.600000000003 | 5508.799999999998 | -0.9133 | 60 | 23 | 37 | 0.0925 |
| `squadPerformance.meanCohesion` | 5536.399999999999 | 5515.600000000001 | -0.3467 | 59 | 25 | 34 | 0.2976 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

907-fresh-20261210-0048 81 s (timeline) · 907-fresh-20261210-0026 95.1 s (timeline) · 907-fresh-20261210-0051 105 s (timeline) · 907-fresh-20261210-0025 106.05 s (timeline) · 907-fresh-20261210-0023 113.1 s (timeline) · 907-fresh-20261210-0027 116.1 s (timeline) · 907-fresh-20261210-0059 116.1 s (timeline) · 907-fresh-20261210-0022 118.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1964&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1964`); it opens the seed that parts earliest, and the dropdowns choose another.

