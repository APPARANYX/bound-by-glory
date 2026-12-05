# Benchmark run #1899 · 3 seeds from `phase-c-natural-20261012` (us-defend), windows `contact+60,every60`

- **OFF** flags: `none` · **ON** flags: `localPlan=1&localAmbush=1&localManeuver=1&coveredBounds=1`
- work/phase-e-e3b-20261204 @ 2005a90 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/47532770466) · build v29-dev

## Verdict

**MOVED: 21 of 21 pairs changed (median first part 257.1 s); 5 of 42 counters under p 0.05 (about 2.1 by chance), 3 under 0.0012; casualties -17.7% (p 0.0923)**

- Clears the Bonferroni line (p < 0.0012): recon.orders 383 to 306 (-20.1%, p 0); recon.cancelled 139 to 95 (-31.7%, p 0); geKills 92 to 61 (-33.7%, p 0.0005).
- Under 0.05 only: squadPerformance.meanCohesion 2013.0000000000002 to 1987.1 (-1.3%, p 0.0063); recon.contacts 49 to 29 (-40.8%, p 0.0313).

## Paired comparison (off against on)

- **21** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.976 (gate 1.25)
- the 17 changed records first part at simulated second: min 168, p10 168, median 257.1, p90 518.1, max 518.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 237 | 195 | -2 | 13 | 3 | 10 | 0.0923 |
| `usKills` | 145 | 134 | -0.5238 | 14 | 8 | 6 | 0.7905 |
| `geKills` | 92 | 61 | -1.4762 | 12 | 0 | 12 | 0.0005 |
| `fire.total` | 2563 | 2884 | 15.2857 | 16 | 7 | 9 | 0.8036 |
| `fire.hits` | 168 | 167 | -0.0476 | 13 | 5 | 8 | 0.5811 |
| `retreatSamples` | 3356 | 2975 | -18.1429 | 13 | 5 | 8 | 0.5811 |
| `movementResolver.changes` | 17647 | 17828 | 8.619 | 17 | 7 | 10 | 0.6291 |
| `grenades.throws` | 2 | 0 | -0.0952 | 1 | 0 | 1 | 1 |
| `grenades.bursts` | 2 | 0 | -0.0952 | 1 | 0 | 1 | 1 |
| `grenades.wounded` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.casualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyWounded` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 1 | 2 | 0.0476 | 1 | 1 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `loopAlerts.length` | 52 | 72 | 0.9524 | 11 | 7 | 4 | 0.5488 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 5 | 8 | 0.1429 | 3 | 3 | 0 | 0.25 |
| `stallOutcomes.wakes` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 1 | 2 | 0.0476 | 1 | 1 | 0 | 1 |
| `timeline.stalledSamples` | 7 | 8 | 0.0476 | 1 | 1 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 3 | 4 | 0.0476 | 1 | 1 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 21 | 22 | 0.0476 | 1 | 1 | 0 | 1 |
| `recon.orders` | 383 | 306 | -3.6667 | 18 | 0 | 18 | 0 |
| `recon.contacts` | 49 | 29 | -0.9524 | 6 | 0 | 6 | 0.0313 |
| `recon.noContact` | 83 | 75 | -0.381 | 3 | 0 | 3 | 0.25 |
| `recon.timeouts` | 59 | 56 | -0.1429 | 3 | 0 | 3 | 0.25 |
| `recon.cancelled` | 139 | 95 | -2.0952 | 18 | 0 | 18 | 0 |
| `recon.reportsDelivered` | 263 | 153 | -5.2381 | 8 | 2 | 6 | 0.2891 |
| `recon.retriggerBlocked` | 140 | 138 | -0.0952 | 10 | 6 | 4 | 0.7539 |
| `squadPerformance.meanOverall` | 1867.8 | 1868.3000000000002 | 0.0238 | 16 | 7 | 9 | 0.8036 |
| `squadPerformance.p10Overall` | 1692 | 1701.6999999999996 | 0.4619 | 13 | 7 | 6 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1582.3000000000002 | 1605.9 | 1.1238 | 15 | 8 | 7 | 1 |
| `squadPerformance.meanMovement` | 2021.0999999999997 | 2038.5 | 0.8286 | 14 | 11 | 3 | 0.0574 |
| `squadPerformance.meanControl` | 2070.3 | 2058.7000000000003 | -0.5524 | 13 | 7 | 6 | 1 |
| `squadPerformance.meanCohesion` | 2013.0000000000002 | 1987.1 | -1.2333 | 12 | 1 | 11 | 0.0063 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 3 seeds that part earliest (simulated seconds)

phase-c-natural-20261012-0002 168 s (timeline) · phase-c-natural-20261012-0001 257.1 s (timeline) · phase-c-natural-20261012-0003 518.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1899&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/phase-e-e3b-20261204/ai_flow_live.html?bench=1899&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1899`); it opens the seed that parts earliest, and the dropdowns choose another.

