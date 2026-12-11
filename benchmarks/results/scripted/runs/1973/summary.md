# Benchmark run #1973 · 60 seeds from `916-fresh-20261211` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&personalRetreat=0` · **ON** flags: `strategicInterception=0`
- claude/spec004-s3-cut-off-179698817513253 @ 0614e7b · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48849601018) · build v29-dev

## Verdict

**MOVED: 60 of 60 pairs changed (median first part 182.025 s); 8 of 42 counters under p 0.05 (about 2.1 by chance), 4 under 0.0012; casualties -1.3% (p 0.237)**

- Clears the Bonferroni line (p < 0.0012): retreatSamples 132170 to 158620 (+20.0%, p 0); squadPerformance.meanControl 5519.400000000001 to 5591.000000000001 (+1.3%, p 0.0001); squadPerformance.meanMission 3764.4999999999995 to 3619.000000000001 (-3.9%, p 0.0003); movementResolver.changes 247005 to 237142 (-4.0%, p 0.0004).
- Under 0.05 only: squadPerformance.meanOverall 4846.700000000002 to 4822.199999999999 (-0.5%, p 0.0027); squadPerformance.p10Overall 4502.700000000001 to 4478.800000000001 (-0.5%, p 0.0029); recon.retriggerBlocked 1095 to 1021 (-6.8%, p 0.0127); recon.reportsDelivered 2786 to 3081 (+10.6%, p 0.0273).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.071 (gate 1.25)
- the 60 changed records first part at simulated second: min 83.1, p10 103.05, median 182.025, p90 266.1, max 301.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2554 | 2521 | -0.55 | 58 | 24 | 34 | 0.237 |
| `usKills` | 978 | 897 | -1.35 | 53 | 22 | 31 | 0.2717 |
| `geKills` | 1576 | 1624 | 0.8 | 56 | 30 | 26 | 0.6889 |
| `fire.total` | 62533 | 64387 | 30.9 | 60 | 37 | 23 | 0.0925 |
| `fire.hits` | 5864 | 6110 | 4.1 | 58 | 31 | 27 | 0.694 |
| `retreatSamples` | 132170 | 158620 | 440.8333 | 60 | 47 | 13 | 0 |
| `movementResolver.changes` | 247005 | 237142 | -164.3833 | 60 | 16 | 44 | 0.0004 |
| `grenades.throws` | 155 | 165 | 0.1667 | 36 | 22 | 14 | 0.243 |
| `grenades.bursts` | 154 | 159 | 0.0833 | 33 | 19 | 14 | 0.4869 |
| `grenades.wounded` | 111 | 90 | -0.35 | 23 | 12 | 11 | 1 |
| `grenades.casualties` | 32 | 29 | -0.05 | 16 | 8 | 8 | 1 |
| `grenades.suppressed` | 277 | 301 | 0.4 | 25 | 15 | 10 | 0.4244 |
| `grenades.friendlyWounded` | 2 | 5 | 0.05 | 3 | 2 | 1 | 1 |
| `grenades.friendlyCasualties` | 0 | 1 | 0.0167 | 1 | 1 | 0 | 1 |
| `grenades.aborted` | 30 | 25 | -0.0833 | 13 | 5 | 8 | 0.5811 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 9 | 19 | 0.1667 | 12 | 8 | 4 | 0.3877 |
| `loopAlerts.length` | 1860 | 1749 | -1.85 | 56 | 25 | 31 | 0.5044 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 354 | 325 | -0.4833 | 52 | 21 | 31 | 0.2116 |
| `stallOutcomes.wakes` | 7 | 10 | 0.05 | 11 | 7 | 4 | 0.5488 |
| `stallOutcomes.repeats` | 2 | 1 | -0.0167 | 3 | 1 | 2 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3271 | 3255 | -0.2667 | 57 | 25 | 32 | 0.427 |
| `recon.contacts` | 719 | 779 | 1 | 56 | 34 | 22 | 0.1409 |
| `recon.noContact` | 887 | 837 | -0.8333 | 50 | 19 | 31 | 0.1189 |
| `recon.timeouts` | 124 | 155 | 0.5167 | 43 | 28 | 15 | 0.066 |
| `recon.cancelled` | 1483 | 1428 | -0.9167 | 58 | 24 | 34 | 0.237 |
| `recon.reportsDelivered` | 2786 | 3081 | 4.9167 | 60 | 39 | 21 | 0.0273 |
| `recon.retriggerBlocked` | 1095 | 1021 | -1.2333 | 53 | 17 | 36 | 0.0127 |
| `squadPerformance.meanOverall` | 4846.700000000002 | 4822.199999999999 | -0.4083 | 55 | 16 | 39 | 0.0027 |
| `squadPerformance.p10Overall` | 4502.700000000001 | 4478.800000000001 | -0.3983 | 42 | 11 | 31 | 0.0029 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3764.4999999999995 | 3619.000000000001 | -2.425 | 58 | 15 | 43 | 0.0003 |
| `squadPerformance.meanMovement` | 5989.200000000001 | 5990.000000000001 | 0.0133 | 30 | 18 | 12 | 0.3616 |
| `squadPerformance.meanControl` | 5519.400000000001 | 5591.000000000001 | 1.1933 | 58 | 44 | 14 | 0.0001 |
| `squadPerformance.meanCohesion` | 5513.900000000001 | 5544.700000000001 | 0.5133 | 59 | 33 | 26 | 0.435 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

916-fresh-20261211-0033 83.1 s (timeline) · 916-fresh-20261211-0028 85.05 s (timeline) · 916-fresh-20261211-0042 86.1 s (timeline) · 916-fresh-20261211-0018 89.1 s (timeline) · 916-fresh-20261211-0003 103.05 s (timeline) · 916-fresh-20261211-0021 103.05 s (timeline) · 916-fresh-20261211-0011 104.1 s (timeline) · 916-fresh-20261211-0058 104.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1973&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1973`); it opens the seed that parts earliest, and the dropdowns choose another.

