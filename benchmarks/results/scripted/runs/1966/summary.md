# Benchmark run #1966 · 60 seeds from `907-fresh-20261210` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&orderDirectionsOpen=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-21i9dp @ 2ecd5cf · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48707125775) · build v29-dev

## Verdict

**WEAK: 60 of 60 pairs changed (median first part 151.05 s); 3 of 42 counters under p 0.05 (about 2.1 by chance); casualties +1.3% (p 0.435)**

- Under 0.05 only: grenades.throws 74 to 107 (+44.6%, p 0.006); grenades.bursts 74 to 104 (+40.5%, p 0.0243); grenades.wounded 37 to 67 (+81.1%, p 0.0414).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.016 (gate 1.25)
- the 60 changed records first part at simulated second: min 81, p10 116.1, median 151.05, p90 195, max 229.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2463 | 2495 | 0.5333 | 59 | 33 | 26 | 0.435 |
| `usKills` | 1293 | 1322 | 0.4833 | 58 | 31 | 27 | 0.694 |
| `geKills` | 1170 | 1173 | 0.05 | 56 | 29 | 27 | 0.8939 |
| `fire.total` | 73081 | 71931 | -19.1667 | 60 | 29 | 31 | 0.8974 |
| `fire.hits` | 5697 | 5809 | 1.8667 | 59 | 34 | 25 | 0.2976 |
| `retreatSamples` | 146539 | 137381 | -152.6333 | 60 | 23 | 37 | 0.0925 |
| `movementResolver.changes` | 254961 | 254389 | -9.5333 | 60 | 26 | 34 | 0.3663 |
| `grenades.throws` | 74 | 107 | 0.55 | 35 | 26 | 9 | 0.006 |
| `grenades.bursts` | 74 | 104 | 0.5 | 34 | 24 | 10 | 0.0243 |
| `grenades.wounded` | 37 | 67 | 0.5 | 20 | 15 | 5 | 0.0414 |
| `grenades.casualties` | 15 | 20 | 0.0833 | 12 | 7 | 5 | 0.7744 |
| `grenades.suppressed` | 101 | 173 | 1.2 | 23 | 15 | 8 | 0.21 |
| `grenades.friendlyWounded` | 1 | 0 | -0.0167 | 1 | 0 | 1 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 6 | 21 | 0.25 | 15 | 11 | 4 | 0.1185 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 15 | 11 | -0.0667 | 20 | 8 | 12 | 0.5034 |
| `loopAlerts.length` | 1995 | 1991 | -0.0667 | 60 | 30 | 30 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 301 | 336 | 0.5833 | 52 | 28 | 24 | 0.6778 |
| `stallOutcomes.wakes` | 6 | 2 | -0.0667 | 8 | 2 | 6 | 0.2891 |
| `stallOutcomes.repeats` | 2 | 1 | -0.0167 | 3 | 1 | 2 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3281 | 3241 | -0.6667 | 55 | 25 | 30 | 0.5901 |
| `recon.contacts` | 758 | 782 | 0.4 | 57 | 28 | 29 | 1 |
| `recon.noContact` | 878 | 918 | 0.6667 | 50 | 31 | 19 | 0.1189 |
| `recon.timeouts` | 116 | 100 | -0.2667 | 40 | 18 | 22 | 0.6358 |
| `recon.cancelled` | 1455 | 1390 | -1.0833 | 59 | 28 | 31 | 0.7948 |
| `recon.reportsDelivered` | 2770 | 3077 | 5.1167 | 58 | 33 | 25 | 0.3581 |
| `recon.retriggerBlocked` | 1119 | 1088 | -0.5167 | 53 | 24 | 29 | 0.5831 |
| `squadPerformance.meanOverall` | 4823.6 | 4833.1 | 0.1583 | 57 | 33 | 24 | 0.2892 |
| `squadPerformance.p10Overall` | 4484.4 | 4476.599999999999 | -0.13 | 38 | 14 | 24 | 0.1433 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3691.599999999999 | 3753 | 1.0233 | 58 | 36 | 22 | 0.0869 |
| `squadPerformance.meanMovement` | 5990.400000000001 | 5989.3 | -0.0183 | 32 | 10 | 22 | 0.0501 |
| `squadPerformance.meanControl` | 5553.900000000001 | 5508.799999999998 | -0.7517 | 59 | 22 | 37 | 0.0674 |
| `squadPerformance.meanCohesion` | 5538.399999999999 | 5515.600000000001 | -0.38 | 58 | 26 | 32 | 0.5118 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

907-fresh-20261210-0048 81 s (timeline) · 907-fresh-20261210-0026 95.1 s (timeline) · 907-fresh-20261210-0051 105 s (timeline) · 907-fresh-20261210-0025 106.05 s (timeline) · 907-fresh-20261210-0023 113.1 s (timeline) · 907-fresh-20261210-0027 116.1 s (timeline) · 907-fresh-20261210-0059 116.1 s (timeline) · 907-fresh-20261210-0022 118.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1966&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1966`); it opens the seed that parts earliest, and the dropdowns choose another.

