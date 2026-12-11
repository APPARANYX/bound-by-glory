# Benchmark run #1969 · 60 seeds from `916-fresh-20261211` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&personalRetreat=0` · **ON** flags: `strategicInterception=0`
- claude/spec004-s3-cut-off-179698817513253 @ 41dbc95 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48783679329) · build v29-dev

## Verdict

**MOVED: 60 of 60 pairs changed (median first part 182.025 s); 6 of 42 counters under p 0.05 (about 2.1 by chance), 2 under 0.0012; casualties +0.2% (p 0.7948)**

- Clears the Bonferroni line (p < 0.0012): squadPerformance.meanMission 3764.4999999999995 to 3634.900000000001 (-3.4%, p 0.0004); retreatSamples 132170 to 153747 (+16.3%, p 0.0011).
- Under 0.05 only: squadPerformance.meanControl 5519.400000000001 to 5586.599999999999 (+1.2%, p 0.0054); squadPerformance.meanOverall 4846.700000000002 to 4823.299999999999 (-0.5%, p 0.0247); recon.reportsDelivered 2786 to 3038 (+9.0%, p 0.0273); squadPerformance.p10Overall 4502.700000000001 to 4478.699999999999 (-0.5%, p 0.0436).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.113 (gate 1.25)
- the 60 changed records first part at simulated second: min 83.1, p10 103.05, median 182.025, p90 266.1, max 301.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2554 | 2560 | 0.1 | 59 | 28 | 31 | 0.7948 |
| `usKills` | 978 | 964 | -0.2333 | 58 | 27 | 31 | 0.694 |
| `geKills` | 1576 | 1596 | 0.3333 | 55 | 26 | 29 | 0.7877 |
| `fire.total` | 62533 | 61904 | -10.4833 | 60 | 30 | 30 | 1 |
| `fire.hits` | 5864 | 6228 | 6.0667 | 60 | 32 | 28 | 0.6989 |
| `retreatSamples` | 132170 | 153747 | 359.6167 | 60 | 43 | 17 | 0.0011 |
| `movementResolver.changes` | 247005 | 244866 | -35.65 | 60 | 26 | 34 | 0.3663 |
| `grenades.throws` | 155 | 167 | 0.2 | 37 | 21 | 16 | 0.5114 |
| `grenades.bursts` | 154 | 166 | 0.2 | 37 | 21 | 16 | 0.5114 |
| `grenades.wounded` | 111 | 101 | -0.1667 | 22 | 11 | 11 | 1 |
| `grenades.casualties` | 32 | 40 | 0.1333 | 14 | 9 | 5 | 0.424 |
| `grenades.suppressed` | 277 | 280 | 0.05 | 25 | 14 | 11 | 0.69 |
| `grenades.friendlyWounded` | 2 | 7 | 0.0833 | 3 | 3 | 0 | 0.25 |
| `grenades.friendlyCasualties` | 0 | 1 | 0.0167 | 1 | 1 | 0 | 1 |
| `grenades.aborted` | 30 | 30 | 0 | 19 | 9 | 10 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 9 | 21 | 0.2 | 16 | 11 | 5 | 0.2101 |
| `loopAlerts.length` | 1860 | 2125 | 4.4167 | 58 | 26 | 32 | 0.5118 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 354 | 293 | -1.0167 | 51 | 21 | 30 | 0.2624 |
| `stallOutcomes.wakes` | 7 | 14 | 0.1167 | 18 | 13 | 5 | 0.0963 |
| `stallOutcomes.repeats` | 2 | 2 | 0 | 4 | 2 | 2 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3271 | 3396 | 2.0833 | 57 | 33 | 24 | 0.2892 |
| `recon.contacts` | 719 | 787 | 1.1333 | 56 | 34 | 22 | 0.1409 |
| `recon.noContact` | 887 | 860 | -0.45 | 50 | 24 | 26 | 0.8877 |
| `recon.timeouts` | 124 | 155 | 0.5167 | 42 | 26 | 16 | 0.1641 |
| `recon.cancelled` | 1483 | 1525 | 0.7 | 60 | 32 | 28 | 0.6989 |
| `recon.reportsDelivered` | 2786 | 3038 | 4.2 | 60 | 39 | 21 | 0.0273 |
| `recon.retriggerBlocked` | 1095 | 1042 | -0.8833 | 52 | 21 | 31 | 0.2116 |
| `squadPerformance.meanOverall` | 4846.700000000002 | 4823.299999999999 | -0.39 | 58 | 20 | 38 | 0.0247 |
| `squadPerformance.p10Overall` | 4502.700000000001 | 4478.699999999999 | -0.4 | 42 | 14 | 28 | 0.0436 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3764.4999999999995 | 3634.900000000001 | -2.16 | 60 | 16 | 44 | 0.0004 |
| `squadPerformance.meanMovement` | 5989.200000000001 | 5990.600000000001 | 0.0233 | 24 | 17 | 7 | 0.0639 |
| `squadPerformance.meanControl` | 5519.400000000001 | 5586.599999999999 | 1.12 | 58 | 40 | 18 | 0.0054 |
| `squadPerformance.meanCohesion` | 5513.900000000001 | 5537.000000000001 | 0.385 | 59 | 31 | 28 | 0.7948 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

916-fresh-20261211-0033 83.1 s (timeline) · 916-fresh-20261211-0028 85.05 s (timeline) · 916-fresh-20261211-0042 86.1 s (timeline) · 916-fresh-20261211-0018 89.1 s (timeline) · 916-fresh-20261211-0003 103.05 s (timeline) · 916-fresh-20261211-0021 103.05 s (timeline) · 916-fresh-20261211-0011 104.1 s (timeline) · 916-fresh-20261211-0058 104.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1969&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1969`); it opens the seed that parts earliest, and the dropdowns choose another.

