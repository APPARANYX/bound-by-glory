# Benchmark run #1985 · 60 seeds from `918-fresh-20261212` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&workPlacement=0` · **ON** flags: `strategicInterception=0`
- claude/414-work-placement @ 519d642 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48988180390) · build v29-dev

## Verdict

**WEAK: 60 of 60 pairs changed (median first part 58.125 s); 2 of 42 counters under p 0.05 (about 2.1 by chance); casualties +0.5% (p 0.237)**

- Under 0.05 only: squadPerformance.meanControl 5591.100000000001 to 5558.200000000001 (-0.6%, p 0.0247); stallOutcomes.wakes 5 to 13 (+160.0%, p 0.0386).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.011 (gate 1.25)
- the 60 changed records first part at simulated second: min 13.05, p10 17.1, median 58.125, p90 153, max 193.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2474 | 2486 | 0.2 | 58 | 34 | 24 | 0.237 |
| `usKills` | 854 | 951 | 1.6167 | 57 | 31 | 26 | 0.5966 |
| `geKills` | 1620 | 1535 | -1.4167 | 56 | 23 | 33 | 0.2288 |
| `fire.total` | 63896 | 67191 | 54.9167 | 60 | 37 | 23 | 0.0925 |
| `fire.hits` | 5767 | 5982 | 3.5833 | 59 | 35 | 24 | 0.1925 |
| `retreatSamples` | 156494 | 152095 | -73.3167 | 60 | 28 | 32 | 0.6989 |
| `movementResolver.changes` | 240469 | 241977 | 25.1333 | 60 | 31 | 29 | 0.8974 |
| `grenades.throws` | 129 | 119 | -0.1667 | 41 | 19 | 22 | 0.7552 |
| `grenades.bursts` | 127 | 118 | -0.15 | 40 | 19 | 21 | 0.8746 |
| `grenades.wounded` | 96 | 88 | -0.1333 | 19 | 7 | 12 | 0.3593 |
| `grenades.casualties` | 26 | 26 | 0 | 14 | 5 | 9 | 0.424 |
| `grenades.suppressed` | 216 | 191 | -0.4167 | 23 | 9 | 14 | 0.4049 |
| `grenades.friendlyWounded` | 5 | 6 | 0.0167 | 7 | 4 | 3 | 1 |
| `grenades.friendlyCasualties` | 1 | 1 | 0 | 2 | 1 | 1 | 1 |
| `grenades.aborted` | 22 | 22 | 0 | 18 | 8 | 10 | 0.8145 |
| `movementStalls.length` | 0 | 4 | 0.0667 | 1 | 1 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 16 | 10 | -0.1 | 14 | 5 | 9 | 0.424 |
| `loopAlerts.length` | 1788 | 1916 | 2.1333 | 58 | 35 | 23 | 0.148 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 437 | 393 | -0.7333 | 53 | 27 | 26 | 1 |
| `stallOutcomes.wakes` | 5 | 13 | 0.1333 | 12 | 10 | 2 | 0.0386 |
| `stallOutcomes.repeats` | 3 | 4 | 0.0167 | 6 | 4 | 2 | 0.6875 |
| `timeline.stalledOnsets` | 0 | 3 | 0.05 | 1 | 1 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 53 | 0.8833 | 1 | 1 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 3 | 0.05 | 1 | 1 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 53 | 0.8833 | 1 | 1 | 0 | 1 |
| `recon.orders` | 3488 | 3436 | -0.8667 | 58 | 23 | 35 | 0.148 |
| `recon.contacts` | 790 | 800 | 0.1667 | 56 | 26 | 30 | 0.6889 |
| `recon.noContact` | 924 | 938 | 0.2333 | 52 | 32 | 20 | 0.1263 |
| `recon.timeouts` | 156 | 144 | -0.2 | 49 | 18 | 31 | 0.0854 |
| `recon.cancelled` | 1555 | 1478 | -1.2833 | 58 | 27 | 31 | 0.694 |
| `recon.reportsDelivered` | 2955 | 2954 | -0.0167 | 60 | 32 | 28 | 0.6989 |
| `recon.retriggerBlocked` | 1044 | 1092 | 0.8 | 57 | 34 | 23 | 0.1849 |
| `squadPerformance.meanOverall` | 4811.700000000003 | 4824.299999999999 | 0.21 | 54 | 31 | 23 | 0.3409 |
| `squadPerformance.p10Overall` | 4485 | 4488.799999999999 | 0.0633 | 43 | 17 | 26 | 0.2221 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3634.300000000001 | 3683.3999999999996 | 0.8183 | 58 | 35 | 23 | 0.148 |
| `squadPerformance.meanMovement` | 5989.2 | 5988.500000000001 | -0.0117 | 33 | 14 | 19 | 0.4869 |
| `squadPerformance.meanControl` | 5591.100000000001 | 5558.200000000001 | -0.5483 | 58 | 20 | 38 | 0.0247 |
| `squadPerformance.meanCohesion` | 5503 | 5479.200000000001 | -0.3967 | 59 | 25 | 34 | 0.2976 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

918-fresh-20261212-0044 13.05 s (timeline) · 918-fresh-20261212-0036 14.1 s (timeline) · 918-fresh-20261212-0040 14.1 s (timeline) · 918-fresh-20261212-0057 15 s (timeline) · 918-fresh-20261212-0054 16.05 s (timeline) · 918-fresh-20261212-0018 17.1 s (timeline) · 918-fresh-20261212-0020 17.1 s (timeline) · 918-fresh-20261212-0022 17.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1985&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1985`); it opens the seed that parts earliest, and the dropdowns choose another.

