# Benchmark run #1963 · 60 seeds from `907-fresh-20261210` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&orderDirections=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-21i9dp @ 2ecd5cf · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48699708550) · build v29-dev

## Verdict

**MOVED: 60 of 60 pairs changed (median first part 183.525 s); 4 of 42 counters under p 0.05 (about 2.1 by chance), 2 under 0.0012; casualties -2.1% (p 0.7798)**

- Clears the Bonferroni line (p < 0.0012): grenades.throws 82 to 136 (+65.9%, p 0.0011); grenades.bursts 82 to 136 (+65.9%, p 0.0011).
- Under 0.05 only: grenades.suppressed 130 to 254 (+95.4%, p 0.0026); grenades.wounded 58 to 124 (+113.8%, p 0.0072).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.023 (gate 1.25)
- the 60 changed records first part at simulated second: min 155.1, p10 164.1, median 183.525, p90 217.05, max 233.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2475 | 2423 | -0.8667 | 51 | 27 | 24 | 0.7798 |
| `usKills` | 1095 | 1107 | 0.2 | 56 | 29 | 27 | 0.8939 |
| `geKills` | 1380 | 1316 | -1.0667 | 57 | 26 | 31 | 0.5966 |
| `fire.total` | 66556 | 65957 | -9.9833 | 60 | 30 | 30 | 1 |
| `fire.hits` | 5562 | 5701 | 2.3167 | 58 | 34 | 24 | 0.237 |
| `retreatSamples` | 128760 | 120259 | -141.6833 | 60 | 27 | 33 | 0.519 |
| `movementResolver.changes` | 289195 | 284342 | -80.8833 | 60 | 24 | 36 | 0.155 |
| `grenades.throws` | 82 | 136 | 0.9 | 39 | 30 | 9 | 0.0011 |
| `grenades.bursts` | 82 | 136 | 0.9 | 39 | 30 | 9 | 0.0011 |
| `grenades.wounded` | 58 | 124 | 1.1 | 21 | 17 | 4 | 0.0072 |
| `grenades.casualties` | 17 | 30 | 0.2167 | 17 | 10 | 7 | 0.6291 |
| `grenades.suppressed` | 130 | 254 | 2.0667 | 23 | 19 | 4 | 0.0026 |
| `grenades.friendlyWounded` | 2 | 3 | 0.0167 | 2 | 1 | 1 | 1 |
| `grenades.friendlyCasualties` | 1 | 0 | -0.0167 | 1 | 0 | 1 | 1 |
| `grenades.aborted` | 13 | 28 | 0.25 | 16 | 11 | 5 | 0.2101 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 55 | 69 | 0.2333 | 42 | 24 | 18 | 0.4408 |
| `loopAlerts.length` | 2570 | 2562 | -0.1333 | 60 | 29 | 31 | 0.8974 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 375 | 411 | 0.6 | 54 | 26 | 28 | 0.8919 |
| `stallOutcomes.wakes` | 6 | 11 | 0.0833 | 13 | 9 | 4 | 0.2668 |
| `stallOutcomes.repeats` | 1 | 5 | 0.0667 | 6 | 5 | 1 | 0.2188 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1808 | 1856 | 0.8 | 57 | 32 | 25 | 0.427 |
| `recon.contacts` | 125 | 144 | 0.3167 | 43 | 26 | 17 | 0.2221 |
| `recon.noContact` | 1040 | 1042 | 0.0333 | 47 | 23 | 24 | 1 |
| `recon.timeouts` | 8 | 16 | 0.1333 | 13 | 10 | 3 | 0.0923 |
| `recon.cancelled` | 578 | 577 | -0.0167 | 50 | 25 | 25 | 1 |
| `recon.reportsDelivered` | 607 | 654 | 0.7833 | 52 | 29 | 23 | 0.4885 |
| `recon.retriggerBlocked` | 1445 | 1486 | 0.6833 | 51 | 31 | 20 | 0.1608 |
| `squadPerformance.meanOverall` | 4667.000000000001 | 4687.399999999999 | 0.34 | 58 | 33 | 25 | 0.3581 |
| `squadPerformance.p10Overall` | 4452.6 | 4458.6 | 0.1 | 39 | 21 | 18 | 0.7493 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3394.500000000001 | 3432.5999999999995 | 0.635 | 60 | 29 | 31 | 0.8974 |
| `squadPerformance.meanMovement` | 5978.1 | 5978.9000000000015 | 0.0133 | 47 | 23 | 24 | 1 |
| `squadPerformance.meanControl` | 5315.1 | 5299.300000000001 | -0.2633 | 59 | 27 | 32 | 0.6029 |
| `squadPerformance.meanCohesion` | 5569.000000000002 | 5549.2 | -0.33 | 60 | 26 | 34 | 0.3663 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

907-fresh-20261210-0046 155.1 s (timeline) · 907-fresh-20261210-0022 158.1 s (timeline) · 907-fresh-20261210-0025 158.1 s (timeline) · 907-fresh-20261210-0013 163.05 s (timeline) · 907-fresh-20261210-0020 164.1 s (timeline) · 907-fresh-20261210-0033 164.1 s (timeline) · 907-fresh-20261210-0015 165 s (timeline) · 907-fresh-20261210-0007 166.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1963&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1963`); it opens the seed that parts earliest, and the dropdowns choose another.

