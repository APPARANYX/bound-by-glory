# Benchmark run #1982 · 60 seeds from `917-fresh-20261211` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&survivalReception=0` · **ON** flags: `strategicInterception=0`
- claude/s3-b2-survival-reception @ b8b83d9 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48929983016) · build v29-dev

## Verdict

**WEAK: 60 of 60 pairs changed (median first part 200.1 s); 1 of 42 counters under p 0.05 (about 2.1 by chance); casualties -1.1% (p 1)**

- Under 0.05 only: recon.noContact 826 to 867 (+5.0%, p 0.0259).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.986 (gate 1.25)
- the 60 changed records first part at simulated second: min 158.1, p10 175.05, median 200.1, p90 267, max 297

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2493 | 2465 | -0.4667 | 57 | 29 | 28 | 1 |
| `usKills` | 1298 | 1318 | 0.3333 | 57 | 25 | 32 | 0.427 |
| `geKills` | 1195 | 1147 | -0.8 | 57 | 26 | 31 | 0.5966 |
| `fire.total` | 70362 | 69627 | -12.25 | 60 | 30 | 30 | 1 |
| `fire.hits` | 5934 | 5848 | -1.4333 | 60 | 29 | 31 | 0.8974 |
| `retreatSamples` | 154854 | 152825 | -33.8167 | 60 | 26 | 34 | 0.3663 |
| `movementResolver.changes` | 242952 | 244770 | 30.3 | 60 | 30 | 30 | 1 |
| `grenades.throws` | 138 | 111 | -0.45 | 36 | 15 | 21 | 0.405 |
| `grenades.bursts` | 138 | 110 | -0.4667 | 36 | 15 | 21 | 0.405 |
| `grenades.wounded` | 90 | 73 | -0.2833 | 28 | 14 | 14 | 1 |
| `grenades.casualties` | 45 | 28 | -0.2833 | 19 | 6 | 13 | 0.1671 |
| `grenades.suppressed` | 220 | 172 | -0.8 | 29 | 13 | 16 | 0.7111 |
| `grenades.friendlyWounded` | 5 | 5 | 0 | 8 | 4 | 4 | 1 |
| `grenades.friendlyCasualties` | 3 | 0 | -0.05 | 3 | 0 | 3 | 0.25 |
| `grenades.aborted` | 16 | 10 | -0.1 | 11 | 4 | 7 | 0.5488 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 30 | 17 | -0.2167 | 19 | 5 | 14 | 0.0636 |
| `loopAlerts.length` | 1984 | 1879 | -1.75 | 59 | 26 | 33 | 0.435 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 339 | 294 | -0.75 | 51 | 23 | 28 | 0.5758 |
| `stallOutcomes.wakes` | 7 | 4 | -0.05 | 11 | 4 | 7 | 0.5488 |
| `stallOutcomes.repeats` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3284 | 3215 | -1.15 | 58 | 24 | 34 | 0.237 |
| `recon.contacts` | 836 | 774 | -1.0333 | 60 | 26 | 34 | 0.3663 |
| `recon.noContact` | 826 | 867 | 0.6833 | 46 | 31 | 15 | 0.0259 |
| `recon.timeouts` | 152 | 134 | -0.3 | 42 | 16 | 26 | 0.1641 |
| `recon.cancelled` | 1408 | 1392 | -0.2667 | 58 | 26 | 32 | 0.5118 |
| `recon.reportsDelivered` | 3172 | 2890 | -4.7 | 58 | 23 | 35 | 0.148 |
| `recon.retriggerBlocked` | 1050 | 1071 | 0.35 | 51 | 26 | 25 | 1 |
| `squadPerformance.meanOverall` | 4807.800000000002 | 4818.799999999997 | 0.1833 | 59 | 32 | 27 | 0.6029 |
| `squadPerformance.p10Overall` | 4481.799999999999 | 4481.7 | -0.0017 | 38 | 23 | 15 | 0.2559 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3641.000000000001 | 3687.9 | 0.7817 | 58 | 35 | 23 | 0.148 |
| `squadPerformance.meanMovement` | 5986.200000000001 | 5988.4000000000015 | 0.0367 | 34 | 18 | 16 | 0.8642 |
| `squadPerformance.meanControl` | 5582.700000000001 | 5578.4000000000015 | -0.0717 | 59 | 28 | 31 | 0.7948 |
| `squadPerformance.meanCohesion` | 5495.8 | 5489.400000000001 | -0.1067 | 60 | 31 | 29 | 0.8974 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

917-fresh-20261211-0047 158.1 s (timeline) · 917-fresh-20261211-0042 163.05 s (timeline) · 917-fresh-20261211-0030 171 s (timeline) · 917-fresh-20261211-0044 171 s (timeline) · 917-fresh-20261211-0026 172.05 s (timeline) · 917-fresh-20261211-0027 175.05 s (timeline) · 917-fresh-20261211-0031 175.05 s (timeline) · 917-fresh-20261211-0018 177 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1982&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1982`); it opens the seed that parts earliest, and the dropdowns choose another.

