# Benchmark run #1977 · 60 seeds from `916-fresh-20261211` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&personalRetreat=0` · **ON** flags: `strategicInterception=0`
- claude/spec004-s3-cut-off-179698817513253 @ 1554a84 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48911828007) · build v29-dev

## Verdict

**MOVED: 60 of 60 pairs changed (median first part 182.025 s); 4 of 42 counters under p 0.05 (about 2.1 by chance), 1 under 0.0012; casualties +0.9% (p 0.7948)**

- Clears the Bonferroni line (p < 0.0012): squadPerformance.meanMission 3764.4999999999995 to 3670.1 (-2.5%, p 0.0011).
- Under 0.05 only: squadPerformance.meanControl 5519.400000000001 to 5573.3 (+1.0%, p 0.0086); recon.retriggerBlocked 1095 to 1032 (-5.8%, p 0.0127); movementResolver.changes 247005 to 237963 (-3.7%, p 0.0135).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.007 (gate 1.25)
- the 60 changed records first part at simulated second: min 83.1, p10 103.05, median 182.025, p90 266.1, max 301.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2554 | 2576 | 0.3667 | 59 | 31 | 28 | 0.7948 |
| `usKills` | 978 | 971 | -0.1167 | 57 | 27 | 30 | 0.7914 |
| `geKills` | 1576 | 1605 | 0.4833 | 59 | 26 | 33 | 0.435 |
| `fire.total` | 62533 | 65455 | 48.7 | 60 | 37 | 23 | 0.0925 |
| `fire.hits` | 5864 | 6011 | 2.45 | 60 | 35 | 25 | 0.2451 |
| `retreatSamples` | 132170 | 148304 | 268.9 | 60 | 37 | 23 | 0.0925 |
| `movementResolver.changes` | 247005 | 237963 | -150.7 | 60 | 20 | 40 | 0.0135 |
| `grenades.throws` | 155 | 143 | -0.2 | 35 | 16 | 19 | 0.7359 |
| `grenades.bursts` | 154 | 142 | -0.2 | 35 | 16 | 19 | 0.7359 |
| `grenades.wounded` | 111 | 93 | -0.3 | 21 | 11 | 10 | 1 |
| `grenades.casualties` | 32 | 28 | -0.0667 | 14 | 7 | 7 | 1 |
| `grenades.suppressed` | 277 | 219 | -0.9667 | 24 | 14 | 10 | 0.5413 |
| `grenades.friendlyWounded` | 2 | 8 | 0.1 | 5 | 4 | 1 | 0.375 |
| `grenades.friendlyCasualties` | 0 | 1 | 0.0167 | 1 | 1 | 0 | 1 |
| `grenades.aborted` | 30 | 20 | -0.1667 | 16 | 5 | 11 | 0.2101 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 9 | 14 | 0.0833 | 14 | 8 | 6 | 0.7905 |
| `loopAlerts.length` | 1860 | 1855 | -0.0833 | 59 | 34 | 25 | 0.2976 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 354 | 356 | 0.0333 | 49 | 26 | 23 | 0.7754 |
| `stallOutcomes.wakes` | 7 | 6 | -0.0167 | 12 | 6 | 6 | 1 |
| `stallOutcomes.repeats` | 2 | 1 | -0.0167 | 3 | 1 | 2 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3271 | 3412 | 2.35 | 55 | 29 | 26 | 0.7877 |
| `recon.contacts` | 719 | 815 | 1.6 | 54 | 33 | 21 | 0.1337 |
| `recon.noContact` | 887 | 839 | -0.8 | 50 | 20 | 30 | 0.2026 |
| `recon.timeouts` | 124 | 146 | 0.3667 | 39 | 22 | 17 | 0.5224 |
| `recon.cancelled` | 1483 | 1551 | 1.1333 | 54 | 29 | 25 | 0.6835 |
| `recon.reportsDelivered` | 2786 | 3299 | 8.55 | 60 | 37 | 23 | 0.0925 |
| `recon.retriggerBlocked` | 1095 | 1032 | -1.05 | 53 | 17 | 36 | 0.0127 |
| `squadPerformance.meanOverall` | 4846.700000000002 | 4833.4 | -0.2217 | 58 | 22 | 36 | 0.0869 |
| `squadPerformance.p10Overall` | 4502.700000000001 | 4492.800000000001 | -0.165 | 45 | 22 | 23 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3764.4999999999995 | 3670.1 | -1.5733 | 60 | 17 | 43 | 0.0011 |
| `squadPerformance.meanMovement` | 5989.200000000001 | 5988.9000000000015 | -0.005 | 32 | 17 | 15 | 0.8601 |
| `squadPerformance.meanControl` | 5519.400000000001 | 5573.3 | 0.8983 | 59 | 40 | 19 | 0.0086 |
| `squadPerformance.meanCohesion` | 5513.900000000001 | 5523.800000000002 | 0.165 | 60 | 31 | 29 | 0.8974 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

916-fresh-20261211-0033 83.1 s (timeline) · 916-fresh-20261211-0028 85.05 s (timeline) · 916-fresh-20261211-0042 86.1 s (timeline) · 916-fresh-20261211-0018 89.1 s (timeline) · 916-fresh-20261211-0003 103.05 s (timeline) · 916-fresh-20261211-0021 103.05 s (timeline) · 916-fresh-20261211-0011 104.1 s (timeline) · 916-fresh-20261211-0058 104.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1977&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1977`); it opens the seed that parts earliest, and the dropdowns choose another.

