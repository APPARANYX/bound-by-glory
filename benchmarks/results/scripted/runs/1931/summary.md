# Benchmark run #1931 · 60 seeds from `887-fresh-20261209` (ge-defend), windows `0+600`

- **OFF** flags: `stableStandDown=0` · **ON** flags: `none`
- work/spec005-r4-review-fixes @ c18301c · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48383214087) · build v29-dev

## Verdict

**MOVED: 60 of 60 pairs changed (median first part 12 s); 2 of 42 counters under p 0.05 (about 2.1 by chance), 1 under 0.0012; casualties +9.8% (p 0.0581)**

- Clears the Bonferroni line (p < 0.0012): movementResolver.changes 100863 to 128600 (+27.5%, p 0).
- Under 0.05 only: fire.total 42497 to 33081 (-22.2%, p 0.0027).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.992 (gate 1.25)
- the 60 changed records first part at simulated second: min 7.05, p10 11.1, median 12, p90 54, max 55.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 1218 | 1337 | 1.9833 | 55 | 35 | 20 | 0.0581 |
| `usKills` | 440 | 449 | 0.15 | 51 | 28 | 23 | 0.5758 |
| `geKills` | 778 | 888 | 1.8333 | 54 | 33 | 21 | 0.1337 |
| `fire.total` | 42497 | 33081 | -156.9333 | 60 | 18 | 42 | 0.0027 |
| `fire.hits` | 2701 | 2977 | 4.6 | 59 | 35 | 24 | 0.1925 |
| `retreatSamples` | 53764 | 60975 | 120.1833 | 60 | 33 | 27 | 0.519 |
| `movementResolver.changes` | 100863 | 128600 | 462.2833 | 60 | 51 | 9 | 0 |
| `grenades.throws` | 30 | 32 | 0.0333 | 18 | 11 | 7 | 0.4807 |
| `grenades.bursts` | 28 | 29 | 0.0167 | 16 | 9 | 7 | 0.8036 |
| `grenades.wounded` | 10 | 11 | 0.0167 | 8 | 4 | 4 | 1 |
| `grenades.casualties` | 2 | 6 | 0.0667 | 6 | 4 | 2 | 0.6875 |
| `grenades.suppressed` | 17 | 28 | 0.1833 | 7 | 4 | 3 | 1 |
| `grenades.friendlyWounded` | 0 | 1 | 0.0167 | 1 | 1 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 2 | 5 | 0.05 | 3 | 3 | 0 | 0.25 |
| `movementStalls.length` | 113 | 57 | -0.9333 | 26 | 8 | 18 | 0.0755 |
| `routeStalls.length` | 7 | 12 | 0.0833 | 10 | 6 | 4 | 0.7539 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 74 | 86 | 0.2 | 22 | 13 | 9 | 0.5235 |
| `loopAlerts.length` | 930 | 1005 | 1.25 | 53 | 26 | 27 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 185 | 176 | -0.15 | 42 | 19 | 23 | 0.644 |
| `stallOutcomes.wakes` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 130 | 81 | -0.8167 | 30 | 12 | 18 | 0.3616 |
| `timeline.stalledSamples` | 1731 | 5357 | 60.4333 | 33 | 13 | 20 | 0.2962 |
| `timeline.stalledOnsetsRepeated` | 130 | 81 | -0.8167 | 30 | 12 | 18 | 0.3616 |
| `timeline.stalledSamplesRepeated` | 1731 | 5357 | 60.4333 | 33 | 13 | 20 | 0.2962 |
| `recon.orders` | 1441 | 1456 | 0.25 | 58 | 30 | 28 | 0.8957 |
| `recon.contacts` | 220 | 232 | 0.2 | 49 | 25 | 24 | 1 |
| `recon.noContact` | 363 | 375 | 0.2 | 45 | 28 | 17 | 0.1352 |
| `recon.timeouts` | 227 | 233 | 0.1 | 38 | 20 | 18 | 0.8714 |
| `recon.cancelled` | 565 | 548 | -0.2833 | 57 | 27 | 30 | 0.7914 |
| `recon.reportsDelivered` | 1035 | 1052 | 0.2833 | 53 | 26 | 27 | 1 |
| `recon.retriggerBlocked` | 668 | 668 | 0 | 50 | 27 | 23 | 0.6718 |
| `squadPerformance.meanOverall` | 5058.600000000001 | 5051.900000000001 | -0.1117 | 58 | 28 | 30 | 0.8957 |
| `squadPerformance.p10Overall` | 4543.200000000001 | 4526.300000000001 | -0.2817 | 54 | 26 | 28 | 0.8919 |
| `squadPerformance.lowScoreSquads` | 0 | 1 | 0.0167 | 1 | 1 | 0 | 1 |
| `squadPerformance.meanMission` | 4177.1 | 4151.599999999999 | -0.425 | 59 | 31 | 28 | 0.7948 |
| `squadPerformance.meanMovement` | 5878.299999999999 | 5905.000000000001 | 0.445 | 52 | 31 | 21 | 0.2116 |
| `squadPerformance.meanControl` | 5620.599999999998 | 5620.700000000002 | 0.0017 | 59 | 29 | 30 | 1 |
| `squadPerformance.meanCohesion` | 5672.400000000001 | 5645.9 | -0.4417 | 60 | 22 | 38 | 0.0519 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

887-fresh-20261209-0030 7.05 s (timeline) · 887-fresh-20261209-0056 7.05 s (timeline) · 887-fresh-20261209-0001 11.1 s (timeline) · 887-fresh-20261209-0005 11.1 s (timeline) · 887-fresh-20261209-0006 11.1 s (timeline) · 887-fresh-20261209-0007 11.1 s (timeline) · 887-fresh-20261209-0008 11.1 s (timeline) · 887-fresh-20261209-0014 11.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1931&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec005-r4-review-fixes/ai_flow_live.html?bench=1931&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1931`); it opens the seed that parts earliest, and the dropdowns choose another.

