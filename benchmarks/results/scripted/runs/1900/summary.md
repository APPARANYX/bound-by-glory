# Benchmark run #1900 · 3 seeds from `phase-c-natural-20261012` (ge-defend), windows `contact+60,every60`

- **OFF** flags: `none` · **ON** flags: `localPlan=1&localAmbush=1&localManeuver=1&coveredBounds=1`
- work/phase-e-e3b-20261204 @ 2005a90 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/47532771337) · build v29-dev

## Verdict

**MOVED: 23 of 23 pairs changed (median first part 297 s); 2 of 42 counters under p 0.05 (about 2.1 by chance), 2 under 0.0012; casualties +11.2% (p 0.0923)**

- Clears the Bonferroni line (p < 0.0012): recon.reportsDelivered 369 to 192 (-48.0%, p 0.0001); recon.orders 361 to 289 (-19.9%, p 0.0003).

## Paired comparison (off against on)

- **23** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.008 (gate 1.25)
- the 19 changed records first part at simulated second: min 191.1, p10 191.1, median 297, p90 360, max 360

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 277 | 308 | 1.3478 | 13 | 10 | 3 | 0.0923 |
| `usKills` | 93 | 105 | 0.5217 | 7 | 5 | 2 | 0.4531 |
| `geKills` | 184 | 203 | 0.8261 | 12 | 9 | 3 | 0.146 |
| `fire.total` | 3720 | 2665 | -45.8696 | 16 | 6 | 10 | 0.4545 |
| `fire.hits` | 145 | 195 | 2.1739 | 12 | 6 | 6 | 1 |
| `retreatSamples` | 2046 | 2278 | 10.087 | 13 | 7 | 6 | 1 |
| `movementResolver.changes` | 21179 | 21963 | 34.087 | 19 | 11 | 8 | 0.6476 |
| `grenades.throws` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.bursts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.wounded` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.casualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyWounded` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 4 | 2 | -0.087 | 2 | 1 | 1 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 0 | 1 | 0.0435 | 1 | 1 | 0 | 1 |
| `loopAlerts.length` | 43 | 43 | 0 | 12 | 7 | 5 | 0.7744 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 22 | 20 | -0.087 | 4 | 1 | 3 | 0.625 |
| `stallOutcomes.wakes` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 6 | 3 | -0.1304 | 2 | 1 | 1 | 1 |
| `timeline.stalledSamples` | 25 | 20 | -0.2174 | 3 | 2 | 1 | 1 |
| `timeline.stalledOnsetsRepeated` | 16 | 6 | -0.4348 | 5 | 2 | 3 | 1 |
| `timeline.stalledSamplesRepeated` | 69 | 39 | -1.3043 | 5 | 2 | 3 | 1 |
| `recon.orders` | 361 | 289 | -3.1304 | 17 | 1 | 16 | 0.0003 |
| `recon.contacts` | 57 | 41 | -0.6957 | 13 | 4 | 9 | 0.2668 |
| `recon.noContact` | 90 | 74 | -0.6957 | 10 | 5 | 5 | 1 |
| `recon.timeouts` | 46 | 49 | 0.1304 | 5 | 4 | 1 | 0.375 |
| `recon.cancelled` | 120 | 75 | -1.9565 | 17 | 5 | 12 | 0.1435 |
| `recon.reportsDelivered` | 369 | 192 | -7.6957 | 14 | 0 | 14 | 0.0001 |
| `recon.retriggerBlocked` | 143 | 133 | -0.4348 | 15 | 7 | 8 | 1 |
| `squadPerformance.meanOverall` | 2062.1000000000004 | 2049.2 | -0.5609 | 15 | 6 | 9 | 0.6072 |
| `squadPerformance.p10Overall` | 1845.2 | 1819.5000000000002 | -1.1174 | 13 | 3 | 10 | 0.0923 |
| `squadPerformance.lowScoreSquads` | 0 | 1 | 0.0435 | 1 | 1 | 0 | 1 |
| `squadPerformance.meanMission` | 1847.6 | 1817.3 | -1.3174 | 16 | 6 | 10 | 0.4545 |
| `squadPerformance.meanMovement` | 2221.2999999999997 | 2222.9000000000005 | 0.0696 | 15 | 8 | 7 | 1 |
| `squadPerformance.meanControl` | 2270.7999999999997 | 2269 | -0.0783 | 14 | 5 | 9 | 0.424 |
| `squadPerformance.meanCohesion` | 2037.5 | 2019.2 | -0.7957 | 16 | 8 | 8 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 3 seeds that part earliest (simulated seconds)

phase-c-natural-20261012-0002 191.1 s (timeline) · phase-c-natural-20261012-0001 297 s (timeline) · phase-c-natural-20261012-0003 360 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1900&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/phase-e-e3b-20261204/ai_flow_live.html?bench=1900&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1900`); it opens the seed that parts earliest, and the dropdowns choose another.

