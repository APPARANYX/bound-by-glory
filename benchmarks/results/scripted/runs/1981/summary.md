# Benchmark run #1981 · 60 seeds from `917-fresh-20261211` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&survivalReception=0` · **ON** flags: `strategicInterception=0`
- claude/s3-b2-survival-reception @ b8b83d9 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48929171052) · build v29-dev

## Verdict

**QUIET: 60 of 60 pairs changed (median first part 242.1 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties -2.3% (p 1)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.02 (gate 1.25)
- the 60 changed records first part at simulated second: min 175.05, p10 203.1, median 242.1, p90 293.1, max 333

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2521 | 2463 | -0.9667 | 57 | 28 | 29 | 1 |
| `usKills` | 1098 | 1068 | -0.5 | 57 | 28 | 29 | 1 |
| `geKills` | 1423 | 1395 | -0.4667 | 57 | 30 | 27 | 0.7914 |
| `fire.total` | 65978 | 65436 | -9.0333 | 60 | 34 | 26 | 0.3663 |
| `fire.hits` | 5795 | 5676 | -1.9833 | 58 | 24 | 34 | 0.237 |
| `retreatSamples` | 138924 | 135254 | -61.1667 | 59 | 30 | 29 | 1 |
| `movementResolver.changes` | 275722 | 278236 | 41.9 | 60 | 31 | 29 | 0.8974 |
| `grenades.throws` | 92 | 75 | -0.2833 | 31 | 12 | 19 | 0.281 |
| `grenades.bursts` | 92 | 75 | -0.2833 | 31 | 12 | 19 | 0.281 |
| `grenades.wounded` | 57 | 39 | -0.3 | 21 | 8 | 13 | 0.3833 |
| `grenades.casualties` | 20 | 12 | -0.1333 | 11 | 5 | 6 | 1 |
| `grenades.suppressed` | 140 | 96 | -0.7333 | 22 | 6 | 16 | 0.0525 |
| `grenades.friendlyWounded` | 1 | 4 | 0.05 | 3 | 3 | 0 | 0.25 |
| `grenades.friendlyCasualties` | 1 | 2 | 0.0167 | 3 | 2 | 1 | 1 |
| `grenades.aborted` | 15 | 10 | -0.0833 | 12 | 6 | 6 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 81 | 78 | -0.05 | 43 | 18 | 25 | 0.3604 |
| `loopAlerts.length` | 2623 | 2509 | -1.9 | 59 | 26 | 33 | 0.435 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 453 | 442 | -0.1833 | 54 | 22 | 32 | 0.2203 |
| `stallOutcomes.wakes` | 18 | 15 | -0.05 | 15 | 7 | 8 | 1 |
| `stallOutcomes.repeats` | 9 | 9 | 0 | 10 | 4 | 6 | 0.7539 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1707 | 1769 | 1.0333 | 56 | 33 | 23 | 0.2288 |
| `recon.contacts` | 148 | 142 | -0.1 | 44 | 19 | 25 | 0.4514 |
| `recon.noContact` | 953 | 988 | 0.5833 | 51 | 29 | 22 | 0.4011 |
| `recon.timeouts` | 15 | 16 | 0.0167 | 15 | 7 | 8 | 1 |
| `recon.cancelled` | 545 | 566 | 0.35 | 45 | 24 | 21 | 0.766 |
| `recon.reportsDelivered` | 700 | 664 | -0.6 | 50 | 23 | 27 | 0.6718 |
| `recon.retriggerBlocked` | 1387 | 1406 | 0.3167 | 52 | 30 | 22 | 0.3317 |
| `squadPerformance.meanOverall` | 4676.999999999998 | 4672.000000000001 | -0.0833 | 56 | 26 | 30 | 0.6889 |
| `squadPerformance.p10Overall` | 4465.3 | 4457.4 | -0.1317 | 32 | 11 | 21 | 0.1102 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3366.1 | 3390.5000000000005 | 0.4067 | 58 | 31 | 27 | 0.694 |
| `squadPerformance.meanMovement` | 5981.400000000001 | 5981.3 | -0.0017 | 37 | 18 | 19 | 1 |
| `squadPerformance.meanControl` | 5366.799999999999 | 5359.300000000001 | -0.125 | 59 | 28 | 31 | 0.7948 |
| `squadPerformance.meanCohesion` | 5538.8 | 5520.4 | -0.3067 | 57 | 26 | 31 | 0.5966 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

917-fresh-20261211-0060 175.05 s (timeline) · 917-fresh-20261211-0024 190.05 s (timeline) · 917-fresh-20261211-0040 190.05 s (timeline) · 917-fresh-20261211-0022 194.1 s (timeline) · 917-fresh-20261211-0027 201 s (timeline) · 917-fresh-20261211-0020 203.1 s (timeline) · 917-fresh-20261211-0019 204 s (timeline) · 917-fresh-20261211-0025 209.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1981&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1981`); it opens the seed that parts earliest, and the dropdowns choose another.

