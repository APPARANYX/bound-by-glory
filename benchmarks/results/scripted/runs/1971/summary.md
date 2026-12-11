# Benchmark run #1971 · 60 seeds from `916-fresh-20261211` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&personalRetreat=0` · **ON** flags: `strategicInterception=0`
- claude/spec004-s3-cut-off-179698817513253 @ 0614e7b · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48849575158) · build v29-dev

## Verdict

**MOVED: 60 of 60 pairs changed (median first part 265.05 s); 9 of 42 counters under p 0.05 (about 2.1 by chance), 5 under 0.0012; casualties +6.2% (p 0.1849)**

- Clears the Bonferroni line (p < 0.0012): retreatSamples 117894 to 150681 (+27.8%, p 0); recon.orders 1887 to 1666 (-11.7%, p 0); squadPerformance.meanMission 3474.2 to 3330.7999999999993 (-4.1%, p 0); squadPerformance.meanMovement 5976.8 to 5982.400000000002 (+0.1%, p 0); squadPerformance.meanControl 5230.7 to 5410.000000000001 (+3.4%, p 0).
- Under 0.05 only: recon.retriggerBlocked 1473 to 1370 (-7.0%, p 0.0012); movementResolver.changes 289186 to 277919 (-3.9%, p 0.0062); recon.noContact 1052 to 977 (-7.1%, p 0.0094); recon.cancelled 609 to 536 (-12.0%, p 0.0186).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.07 (gate 1.25)
- the 60 changed records first part at simulated second: min 71.1, p10 214.05, median 265.05, p90 309, max 326.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2418 | 2568 | 2.5 | 57 | 34 | 23 | 0.1849 |
| `usKills` | 1170 | 1202 | 0.5333 | 58 | 32 | 26 | 0.5118 |
| `geKills` | 1248 | 1366 | 1.9667 | 57 | 32 | 25 | 0.427 |
| `fire.total` | 65812 | 66088 | 4.6 | 60 | 33 | 27 | 0.519 |
| `fire.hits` | 5479 | 6192 | 11.8833 | 60 | 38 | 22 | 0.0519 |
| `retreatSamples` | 117894 | 150681 | 546.45 | 58 | 49 | 9 | 0 |
| `movementResolver.changes` | 289186 | 277919 | -187.7833 | 60 | 19 | 41 | 0.0062 |
| `grenades.throws` | 98 | 117 | 0.3167 | 41 | 22 | 19 | 0.7552 |
| `grenades.bursts` | 98 | 117 | 0.3167 | 41 | 22 | 19 | 0.7552 |
| `grenades.wounded` | 70 | 73 | 0.05 | 20 | 9 | 11 | 0.8238 |
| `grenades.casualties` | 26 | 26 | 0 | 15 | 8 | 7 | 1 |
| `grenades.suppressed` | 148 | 136 | -0.2 | 30 | 15 | 15 | 1 |
| `grenades.friendlyWounded` | 1 | 5 | 0.0667 | 4 | 4 | 0 | 0.125 |
| `grenades.friendlyCasualties` | 0 | 2 | 0.0333 | 2 | 2 | 0 | 0.5 |
| `grenades.aborted` | 26 | 29 | 0.05 | 15 | 7 | 8 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 61 | 80 | 0.3167 | 40 | 23 | 17 | 0.4296 |
| `loopAlerts.length` | 2765 | 2605 | -2.6667 | 56 | 28 | 28 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 378 | 442 | 1.0667 | 52 | 30 | 22 | 0.3317 |
| `stallOutcomes.wakes` | 4 | 10 | 0.1 | 9 | 7 | 2 | 0.1797 |
| `stallOutcomes.repeats` | 2 | 4 | 0.0333 | 5 | 4 | 1 | 0.375 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1887 | 1666 | -3.6833 | 55 | 10 | 45 | 0 |
| `recon.contacts` | 125 | 102 | -0.3833 | 45 | 20 | 25 | 0.5515 |
| `recon.noContact` | 1052 | 977 | -1.25 | 49 | 15 | 34 | 0.0094 |
| `recon.timeouts` | 15 | 14 | -0.0167 | 16 | 8 | 8 | 1 |
| `recon.cancelled` | 609 | 536 | -1.2167 | 47 | 15 | 32 | 0.0186 |
| `recon.reportsDelivered` | 589 | 508 | -1.35 | 49 | 23 | 26 | 0.7754 |
| `recon.retriggerBlocked` | 1473 | 1370 | -1.7167 | 52 | 14 | 38 | 0.0012 |
| `squadPerformance.meanOverall` | 4678.199999999999 | 4670.1 | -0.135 | 57 | 21 | 36 | 0.0627 |
| `squadPerformance.p10Overall` | 4465.299999999999 | 4462.599999999999 | -0.045 | 31 | 12 | 19 | 0.281 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3474.2 | 3330.7999999999993 | -2.39 | 58 | 11 | 47 | 0 |
| `squadPerformance.meanMovement` | 5976.8 | 5982.400000000002 | 0.0933 | 44 | 36 | 8 | 0 |
| `squadPerformance.meanControl` | 5230.7 | 5410.000000000001 | 2.9883 | 59 | 48 | 11 | 0 |
| `squadPerformance.meanCohesion` | 5530.7 | 5564.999999999998 | 0.5717 | 58 | 35 | 23 | 0.148 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

916-fresh-20261211-0014 71.1 s (timeline) · 916-fresh-20261211-0059 126 s (timeline) · 916-fresh-20261211-0029 202.05 s (timeline) · 916-fresh-20261211-0003 204 s (timeline) · 916-fresh-20261211-0007 212.1 s (timeline) · 916-fresh-20261211-0002 214.05 s (timeline) · 916-fresh-20261211-0046 215.1 s (timeline) · 916-fresh-20261211-0006 216 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1971&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1971`); it opens the seed that parts earliest, and the dropdowns choose another.

