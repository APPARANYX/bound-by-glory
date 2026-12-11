# Benchmark run #1965 · 60 seeds from `907-fresh-20261210` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&orderDirections=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-21i9dp @ 2ecd5cf · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48699722591) · build v29-dev

## Verdict

**QUIET: 60 of 60 pairs changed (median first part 153 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties -1.1% (p 0.7914)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.991 (gate 1.25)
- the 60 changed records first part at simulated second: min 94.05, p10 108, median 153, p90 191.1, max 235.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2564 | 2536 | -0.4667 | 57 | 30 | 27 | 0.7914 |
| `usKills` | 1042 | 948 | -1.5667 | 55 | 26 | 29 | 0.7877 |
| `geKills` | 1522 | 1588 | 1.1 | 56 | 32 | 24 | 0.3497 |
| `fire.total` | 68376 | 63650 | -78.7667 | 60 | 26 | 34 | 0.3663 |
| `fire.hits` | 5858 | 5650 | -3.4667 | 58 | 27 | 31 | 0.694 |
| `retreatSamples` | 126943 | 122633 | -71.8333 | 60 | 32 | 28 | 0.6989 |
| `movementResolver.changes` | 250059 | 246747 | -55.2 | 60 | 25 | 35 | 0.2451 |
| `grenades.throws` | 180 | 169 | -0.1833 | 37 | 17 | 20 | 0.7428 |
| `grenades.bursts` | 178 | 169 | -0.15 | 37 | 17 | 20 | 0.7428 |
| `grenades.wounded` | 126 | 124 | -0.0333 | 26 | 12 | 14 | 0.845 |
| `grenades.casualties` | 54 | 50 | -0.0667 | 21 | 8 | 13 | 0.3833 |
| `grenades.suppressed` | 331 | 350 | 0.3167 | 32 | 15 | 17 | 0.8601 |
| `grenades.friendlyWounded` | 11 | 5 | -0.1 | 11 | 5 | 6 | 1 |
| `grenades.friendlyCasualties` | 5 | 0 | -0.0833 | 3 | 0 | 3 | 0.25 |
| `grenades.aborted` | 31 | 29 | -0.0333 | 23 | 11 | 12 | 1 |
| `movementStalls.length` | 0 | 2 | 0.0333 | 1 | 1 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 11 | 5 | -0.1 | 12 | 3 | 9 | 0.146 |
| `loopAlerts.length` | 1871 | 1823 | -0.8 | 58 | 26 | 32 | 0.5118 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 340 | 329 | -0.1833 | 54 | 30 | 24 | 0.4966 |
| `stallOutcomes.wakes` | 8 | 7 | -0.0167 | 10 | 5 | 5 | 1 |
| `stallOutcomes.repeats` | 0 | 2 | 0.0333 | 2 | 2 | 0 | 0.5 |
| `timeline.stalledOnsets` | 0 | 2 | 0.0333 | 1 | 1 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 151 | 2.5167 | 1 | 1 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 2 | 0.0333 | 1 | 1 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 151 | 2.5167 | 1 | 1 | 0 | 1 |
| `recon.orders` | 3486 | 3437 | -0.8167 | 58 | 30 | 28 | 0.8957 |
| `recon.contacts` | 834 | 754 | -1.3333 | 58 | 28 | 30 | 0.8957 |
| `recon.noContact` | 948 | 923 | -0.4167 | 53 | 20 | 33 | 0.0984 |
| `recon.timeouts` | 139 | 150 | 0.1833 | 45 | 27 | 18 | 0.2327 |
| `recon.cancelled` | 1503 | 1546 | 0.7167 | 57 | 29 | 28 | 1 |
| `recon.reportsDelivered` | 3124 | 3001 | -2.05 | 59 | 33 | 26 | 0.435 |
| `recon.retriggerBlocked` | 1078 | 1091 | 0.2167 | 54 | 25 | 29 | 0.6835 |
| `squadPerformance.meanOverall` | 4848.1 | 4853 | 0.0817 | 60 | 33 | 27 | 0.519 |
| `squadPerformance.p10Overall` | 4485.8 | 4488.699999999999 | 0.0483 | 44 | 24 | 20 | 0.6516 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3776.5999999999995 | 3800.400000000001 | 0.3967 | 60 | 32 | 28 | 0.6989 |
| `squadPerformance.meanMovement` | 5989.599999999999 | 5987.9000000000015 | -0.0283 | 34 | 13 | 21 | 0.2295 |
| `squadPerformance.meanControl` | 5526.2 | 5512.699999999997 | -0.225 | 60 | 30 | 30 | 1 |
| `squadPerformance.meanCohesion` | 5476.000000000002 | 5450.3 | -0.4283 | 59 | 27 | 32 | 0.6029 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

907-fresh-20261210-0032 94.05 s (timeline) · 907-fresh-20261210-0028 106.05 s (timeline) · 907-fresh-20261210-0046 107.1 s (timeline) · 907-fresh-20261210-0017 108 s (timeline) · 907-fresh-20261210-0039 108 s (timeline) · 907-fresh-20261210-0040 108 s (timeline) · 907-fresh-20261210-0043 121.05 s (timeline) · 907-fresh-20261210-0001 124.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1965&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1965`); it opens the seed that parts earliest, and the dropdowns choose another.

