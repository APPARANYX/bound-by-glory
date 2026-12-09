# Benchmark run #1934 · 20 seeds from `887t-fresh-20261209` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&stableStandDown=0` · **ON** flags: `strategicInterception=0`
- work/spec005-r4-review-fixes @ c18301c · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48392441927) · build v29-dev

## Verdict

**MOVED: 20 of 20 pairs changed (median first part 6 s); 2 of 42 counters under p 0.05 (about 2.1 by chance), 1 under 0.0012; casualties +6.5% (p 0.1153)**

- Clears the Bonferroni line (p < 0.0012): movementResolver.changes 102592 to 130686 (+27.4%, p 0).
- Under 0.05 only: recon.timeouts 31 to 50 (+61.3%, p 0.0074).

## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.986 (gate 1.25)
- the 20 changed records first part at simulated second: min 4.05, p10 4.05, median 6, p90 6, max 7.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 709 | 755 | 2.3 | 20 | 14 | 6 | 0.1153 |
| `usKills` | 268 | 312 | 2.2 | 20 | 11 | 9 | 0.8238 |
| `geKills` | 441 | 443 | 0.1 | 16 | 10 | 6 | 0.4545 |
| `fire.total` | 19695 | 17220 | -123.75 | 20 | 8 | 12 | 0.5034 |
| `fire.hits` | 1584 | 1687 | 5.15 | 20 | 11 | 9 | 0.8238 |
| `retreatSamples` | 30348 | 33389 | 152.05 | 20 | 13 | 7 | 0.2632 |
| `movementResolver.changes` | 102592 | 130686 | 1404.7 | 20 | 20 | 0 | 0 |
| `grenades.throws` | 43 | 36 | -0.35 | 10 | 4 | 6 | 0.7539 |
| `grenades.bursts` | 43 | 36 | -0.35 | 10 | 4 | 6 | 0.7539 |
| `grenades.wounded` | 16 | 12 | -0.2 | 6 | 3 | 3 | 1 |
| `grenades.casualties` | 7 | 6 | -0.05 | 3 | 2 | 1 | 1 |
| `grenades.suppressed` | 33 | 40 | 0.35 | 8 | 3 | 5 | 0.7266 |
| `grenades.friendlyWounded` | 2 | 0 | -0.1 | 1 | 0 | 1 | 1 |
| `grenades.friendlyCasualties` | 1 | 0 | -0.05 | 1 | 0 | 1 | 1 |
| `grenades.aborted` | 8 | 6 | -0.1 | 7 | 2 | 5 | 0.4531 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 2 | 2 | 0 | 4 | 2 | 2 | 1 |
| `loopAlerts.length` | 624 | 563 | -3.05 | 17 | 5 | 12 | 0.1435 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 129 | 103 | -1.3 | 16 | 4 | 12 | 0.0768 |
| `stallOutcomes.wakes` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1268 | 1158 | -5.5 | 18 | 6 | 12 | 0.2379 |
| `recon.contacts` | 363 | 315 | -2.4 | 20 | 8 | 12 | 0.5034 |
| `recon.noContact` | 272 | 284 | 0.6 | 18 | 9 | 9 | 1 |
| `recon.timeouts` | 31 | 50 | 0.95 | 15 | 13 | 2 | 0.0074 |
| `recon.cancelled` | 573 | 491 | -4.1 | 18 | 5 | 13 | 0.0963 |
| `recon.reportsDelivered` | 1543 | 1345 | -9.9 | 20 | 8 | 12 | 0.5034 |
| `recon.retriggerBlocked` | 366 | 350 | -0.8 | 19 | 8 | 11 | 0.6476 |
| `squadPerformance.meanOverall` | 1621.3 | 1621.0999999999997 | -0.01 | 20 | 11 | 9 | 0.8238 |
| `squadPerformance.p10Overall` | 1490.6 | 1490.6999999999998 | 0.005 | 15 | 7 | 8 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1294.6 | 1287.3 | -0.365 | 20 | 8 | 12 | 0.5034 |
| `squadPerformance.meanMovement` | 1995.8999999999996 | 1996.7000000000003 | 0.04 | 10 | 7 | 3 | 0.3438 |
| `squadPerformance.meanControl` | 1817.7 | 1832.8999999999999 | 0.76 | 20 | 10 | 10 | 1 |
| `squadPerformance.meanCohesion` | 1792.8999999999996 | 1788.9 | -0.2 | 20 | 10 | 10 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

887t-fresh-20261209-0003 4.05 s (timeline) · 887t-fresh-20261209-0009 4.05 s (timeline) · 887t-fresh-20261209-0005 5.1 s (timeline) · 887t-fresh-20261209-0011 5.1 s (timeline) · 887t-fresh-20261209-0012 5.1 s (timeline) · 887t-fresh-20261209-0015 5.1 s (timeline) · 887t-fresh-20261209-0018 5.1 s (timeline) · 887t-fresh-20261209-0001 6 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1934&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec005-r4-review-fixes/ai_flow_live.html?bench=1934&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1934`); it opens the seed that parts earliest, and the dropdowns choose another.

