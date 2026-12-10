# Benchmark run #1959 · 60 seeds from `907-fresh-20261210` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&orderDirections=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-21i9dp @ de31904 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48632802746) · build v29-dev

## Verdict

**WEAK: 59 of 60 pairs changed (median first part 230.55 s); 1 of 42 counters under p 0.05 (about 2.1 by chance); casualties +2.9% (p 0.5682)**

- Under 0.05 only: grenades.aborted 11 to 3 (-72.7%, p 0.0156).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **1** · runtime errors off 0 / on 0 · wall time on/off x1.034 (gate 1.25)
- the 58 changed records first part at simulated second: min 96, p10 151.05, median 230.55, p90 356.1, max 584.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2411 | 2481 | 1.1667 | 49 | 27 | 22 | 0.5682 |
| `usKills` | 1295 | 1290 | -0.0833 | 46 | 25 | 21 | 0.6587 |
| `geKills` | 1116 | 1191 | 1.25 | 48 | 27 | 21 | 0.4709 |
| `fire.total` | 75079 | 73541 | -25.6333 | 55 | 25 | 30 | 0.5901 |
| `fire.hits` | 5710 | 5559 | -2.5167 | 52 | 25 | 27 | 0.8899 |
| `retreatSamples` | 143180 | 141754 | -23.7667 | 54 | 24 | 30 | 0.4966 |
| `movementResolver.changes` | 252640 | 255036 | 39.9333 | 55 | 31 | 24 | 0.4188 |
| `grenades.throws` | 91 | 94 | 0.05 | 34 | 14 | 20 | 0.3915 |
| `grenades.bursts` | 90 | 93 | 0.05 | 34 | 14 | 20 | 0.3915 |
| `grenades.wounded` | 45 | 40 | -0.0833 | 18 | 8 | 10 | 0.8145 |
| `grenades.casualties` | 24 | 17 | -0.1167 | 13 | 6 | 7 | 1 |
| `grenades.suppressed` | 112 | 114 | 0.0333 | 16 | 8 | 8 | 1 |
| `grenades.friendlyWounded` | 1 | 1 | 0 | 2 | 1 | 1 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 11 | 3 | -0.1333 | 7 | 0 | 7 | 0.0156 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 22 | 19 | -0.05 | 16 | 8 | 8 | 1 |
| `loopAlerts.length` | 1915 | 1944 | 0.4833 | 52 | 30 | 22 | 0.3317 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 295 | 308 | 0.2167 | 43 | 22 | 21 | 1 |
| `stallOutcomes.wakes` | 11 | 8 | -0.05 | 7 | 2 | 5 | 0.4531 |
| `stallOutcomes.repeats` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3338 | 3339 | 0.0167 | 50 | 24 | 26 | 0.8877 |
| `recon.contacts` | 760 | 796 | 0.6 | 50 | 28 | 22 | 0.4799 |
| `recon.noContact` | 905 | 897 | -0.1333 | 43 | 16 | 27 | 0.1263 |
| `recon.timeouts` | 117 | 118 | 0.0167 | 37 | 20 | 17 | 0.7428 |
| `recon.cancelled` | 1482 | 1456 | -0.4333 | 49 | 19 | 30 | 0.1524 |
| `recon.reportsDelivered` | 2733 | 2742 | 0.15 | 53 | 30 | 23 | 0.4101 |
| `recon.retriggerBlocked` | 1114 | 1119 | 0.0833 | 41 | 22 | 19 | 0.7552 |
| `squadPerformance.meanOverall` | 4830.4 | 4841.300000000002 | 0.1817 | 55 | 31 | 24 | 0.4188 |
| `squadPerformance.p10Overall` | 4487.1 | 4488.4 | 0.0217 | 39 | 21 | 18 | 0.7493 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3690.4999999999995 | 3724.999999999999 | 0.575 | 53 | 32 | 21 | 0.169 |
| `squadPerformance.meanMovement` | 5989.3 | 5989 | -0.005 | 33 | 13 | 20 | 0.2962 |
| `squadPerformance.meanControl` | 5563.600000000003 | 5550.299999999998 | -0.2217 | 53 | 26 | 27 | 1 |
| `squadPerformance.meanCohesion` | 5536.399999999999 | 5527.099999999999 | -0.155 | 53 | 29 | 24 | 0.5831 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

907-fresh-20261210-0026 96 s (timeline) · 907-fresh-20261210-0019 139.05 s (timeline) · 907-fresh-20261210-0013 142.05 s (timeline) · 907-fresh-20261210-0020 146.1 s (timeline) · 907-fresh-20261210-0014 149.1 s (timeline) · 907-fresh-20261210-0016 151.05 s (timeline) · 907-fresh-20261210-0002 160.05 s (timeline) · 907-fresh-20261210-0046 165 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1959&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1959`); it opens the seed that parts earliest, and the dropdowns choose another.

