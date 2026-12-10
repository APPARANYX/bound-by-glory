# Benchmark run #1948 · 60 seeds from `887t-fresh-20261209` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&fleeContact=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-5839y5 @ 5a12af5 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48548402068) · build v29-dev

## Verdict

**MOVED: 60 of 60 pairs changed (median first part 287.1 s); 2 of 42 counters under p 0.05 (about 2.1 by chance), 1 under 0.0012; casualties +4.3% (p 0.1038)**

- Clears the Bonferroni line (p < 0.0012): squadPerformance.meanOverall 4834.700000000002 to 4859.999999999999 (+0.5%, p 0.0001).
- Under 0.05 only: squadPerformance.p10Overall 4470.499999999999 to 4494.099999999999 (+0.5%, p 0.0201).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.971 (gate 1.25)
- the 59 changed records first part at simulated second: min 156, p10 199.05, median 287.1, p90 375, max 456

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2244 | 2341 | 1.6167 | 46 | 29 | 17 | 0.1038 |
| `usKills` | 1047 | 1081 | 0.5667 | 44 | 22 | 22 | 1 |
| `geKills` | 1197 | 1260 | 1.05 | 44 | 26 | 18 | 0.2912 |
| `fire.total` | 67589 | 67121 | -7.8 | 50 | 23 | 27 | 0.6718 |
| `fire.hits` | 5120 | 5465 | 5.75 | 46 | 27 | 19 | 0.302 |
| `retreatSamples` | 114674 | 111477 | -53.2833 | 50 | 24 | 26 | 0.8877 |
| `movementResolver.changes` | 314181 | 321382 | 120.0167 | 50 | 25 | 25 | 1 |
| `grenades.throws` | 126 | 122 | -0.0667 | 20 | 8 | 12 | 0.5034 |
| `grenades.bursts` | 126 | 120 | -0.1 | 21 | 8 | 13 | 0.3833 |
| `grenades.wounded` | 89 | 83 | -0.1 | 16 | 5 | 11 | 0.2101 |
| `grenades.casualties` | 30 | 32 | 0.0333 | 13 | 6 | 7 | 1 |
| `grenades.suppressed` | 187 | 193 | 0.1 | 21 | 11 | 10 | 1 |
| `grenades.friendlyWounded` | 1 | 3 | 0.0333 | 4 | 3 | 1 | 0.625 |
| `grenades.friendlyCasualties` | 0 | 3 | 0.05 | 3 | 3 | 0 | 0.25 |
| `grenades.aborted` | 23 | 13 | -0.1667 | 10 | 3 | 7 | 0.3438 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 19 | 17 | -0.0333 | 13 | 7 | 6 | 1 |
| `loopAlerts.length` | 2000 | 2025 | 0.4167 | 45 | 26 | 19 | 0.3713 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 387 | 386 | -0.0167 | 44 | 22 | 22 | 1 |
| `stallOutcomes.wakes` | 5 | 2 | -0.05 | 5 | 1 | 4 | 0.375 |
| `stallOutcomes.repeats` | 2 | 0 | -0.0333 | 2 | 0 | 2 | 0.5 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3422 | 3375 | -0.7833 | 48 | 18 | 30 | 0.1114 |
| `recon.contacts` | 858 | 813 | -0.75 | 42 | 21 | 21 | 1 |
| `recon.noContact` | 817 | 859 | 0.7 | 34 | 23 | 11 | 0.0576 |
| `recon.timeouts` | 117 | 109 | -0.1333 | 24 | 11 | 13 | 0.8388 |
| `recon.cancelled` | 1565 | 1533 | -0.5333 | 48 | 18 | 30 | 0.1114 |
| `recon.reportsDelivered` | 3241 | 3038 | -3.3833 | 44 | 17 | 27 | 0.1742 |
| `recon.retriggerBlocked` | 1057 | 1088 | 0.5167 | 42 | 27 | 15 | 0.0884 |
| `squadPerformance.meanOverall` | 4834.700000000002 | 4859.999999999999 | 0.4217 | 55 | 42 | 13 | 0.0001 |
| `squadPerformance.p10Overall` | 4470.499999999999 | 4494.099999999999 | 0.3933 | 32 | 23 | 9 | 0.0201 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3788.1999999999994 | 3829.9999999999995 | 0.6967 | 48 | 30 | 18 | 0.1114 |
| `squadPerformance.meanMovement` | 5987.300000000002 | 5986.200000000001 | -0.0183 | 28 | 10 | 18 | 0.1849 |
| `squadPerformance.meanControl` | 5515.199999999998 | 5518.400000000001 | 0.0533 | 48 | 24 | 24 | 1 |
| `squadPerformance.meanCohesion` | 5412.6 | 5394.6 | -0.3 | 50 | 21 | 29 | 0.3222 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

887t-fresh-20261209-0037 156 s (timeline) · 887t-fresh-20261209-0041 168 s (timeline) · 887t-fresh-20261209-0047 177 s (timeline) · 887t-fresh-20261209-0011 187.05 s (timeline) · 887t-fresh-20261209-0060 191.1 s (timeline) · 887t-fresh-20261209-0002 199.05 s (timeline) · 887t-fresh-20261209-0033 204 s (timeline) · 887t-fresh-20261209-0014 212.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1948&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1948`); it opens the seed that parts earliest, and the dropdowns choose another.

