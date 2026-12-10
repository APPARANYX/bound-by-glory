# Benchmark run #1945 · 60 seeds from `887t-fresh-20261209` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&fleeContact=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-5839y5 @ 5a12af5 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48541393681) · build v29-dev

## Verdict

**MOVED: 17 of 17 pairs changed (median first part 6 s); 4 of 42 counters under p 0.05 (about 2.1 by chance), 1 under 0.0012; casualties +0.4% (p 0.6072)**

- Clears the Bonferroni line (p < 0.0012): movementResolver.changes 96743 to 118586 (+22.6%, p 0).
- Under 0.05 only: recon.cancelled 180 to 116 (-35.6%, p 0.0127); squadPerformance.meanCohesion 1564.8 to 1526.7 (-2.4%, p 0.0127); vacantObjectiveStalls.length 26 to 10 (-61.5%, p 0.0225).

## Paired comparison (off against on)

- **17** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.977 (gate 1.25)
- the 17 changed records first part at simulated second: min 5.1, p10 5.1, median 6, p90 7.05, max 7.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 673 | 676 | 0.1765 | 15 | 9 | 6 | 0.6072 |
| `usKills` | 293 | 300 | 0.4118 | 16 | 9 | 7 | 0.8036 |
| `geKills` | 380 | 376 | -0.2353 | 16 | 7 | 9 | 0.8036 |
| `fire.total` | 17827 | 17309 | -30.4706 | 17 | 8 | 9 | 1 |
| `fire.hits` | 1557 | 1525 | -1.8824 | 17 | 10 | 7 | 0.6291 |
| `retreatSamples` | 30264 | 27929 | -137.3529 | 17 | 6 | 11 | 0.3323 |
| `movementResolver.changes` | 96743 | 118586 | 1284.8824 | 17 | 17 | 0 | 0 |
| `grenades.throws` | 28 | 31 | 0.1765 | 14 | 8 | 6 | 0.7905 |
| `grenades.bursts` | 28 | 31 | 0.1765 | 14 | 8 | 6 | 0.7905 |
| `grenades.wounded` | 22 | 24 | 0.1176 | 6 | 2 | 4 | 0.6875 |
| `grenades.casualties` | 6 | 11 | 0.2941 | 5 | 2 | 3 | 1 |
| `grenades.suppressed` | 41 | 50 | 0.5294 | 7 | 3 | 4 | 1 |
| `grenades.friendlyWounded` | 0 | 2 | 0.1176 | 2 | 2 | 0 | 0.5 |
| `grenades.friendlyCasualties` | 0 | 1 | 0.0588 | 1 | 1 | 0 | 1 |
| `grenades.aborted` | 4 | 4 | 0 | 4 | 2 | 2 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 26 | 10 | -0.9412 | 13 | 2 | 11 | 0.0225 |
| `loopAlerts.length` | 784 | 809 | 1.4706 | 17 | 8 | 9 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 147 | 123 | -1.4118 | 15 | 7 | 8 | 1 |
| `stallOutcomes.wakes` | 1 | 2 | 0.0588 | 3 | 2 | 1 | 1 |
| `stallOutcomes.repeats` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 564 | 479 | -5 | 17 | 5 | 12 | 0.1435 |
| `recon.contacts` | 45 | 41 | -0.2353 | 13 | 7 | 6 | 1 |
| `recon.noContact` | 310 | 297 | -0.7647 | 15 | 7 | 8 | 1 |
| `recon.timeouts` | 5 | 7 | 0.1176 | 9 | 6 | 3 | 0.5078 |
| `recon.cancelled` | 180 | 116 | -3.7647 | 17 | 3 | 14 | 0.0127 |
| `recon.reportsDelivered` | 249 | 163 | -5.0588 | 16 | 6 | 10 | 0.4545 |
| `recon.retriggerBlocked` | 439 | 402 | -2.1765 | 14 | 5 | 9 | 0.424 |
| `squadPerformance.meanOverall` | 1321.2 | 1320.8999999999999 | -0.0176 | 17 | 11 | 6 | 0.3323 |
| `squadPerformance.p10Overall` | 1260.1999999999998 | 1262.5 | 0.1353 | 14 | 7 | 7 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 982.5 | 979.3000000000001 | -0.1882 | 17 | 9 | 8 | 1 |
| `squadPerformance.meanMovement` | 1693.8000000000004 | 1692.9000000000003 | -0.0529 | 13 | 5 | 8 | 0.5811 |
| `squadPerformance.meanControl` | 1467.8999999999999 | 1483.4000000000003 | 0.9118 | 17 | 9 | 8 | 1 |
| `squadPerformance.meanCohesion` | 1564.8 | 1526.7 | -2.2412 | 17 | 3 | 14 | 0.0127 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

887t-fresh-20261209-0001 5.1 s (timeline) · 887t-fresh-20261209-0009 5.1 s (timeline) · 887t-fresh-20261209-0012 5.1 s (timeline) · 887t-fresh-20261209-0004 6 s (timeline) · 887t-fresh-20261209-0005 6 s (timeline) · 887t-fresh-20261209-0006 6 s (timeline) · 887t-fresh-20261209-0007 6 s (timeline) · 887t-fresh-20261209-0008 6 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1945&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1945`); it opens the seed that parts earliest, and the dropdowns choose another.

