# Benchmark run #1901 · 3 seeds from `phase-c-natural-20261012` (meeting), windows `contact+60,every60`

- **OFF** flags: `none` · **ON** flags: `localPlan=1&localAmbush=1&localManeuver=1&coveredBounds=1`
- work/phase-e-e3b-20261204 @ 2005a90 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/47532771436) · build v29-dev

## Verdict

**WEAK: 19 of 19 pairs changed (median first part 326.1 s); 5 of 42 counters under p 0.05 (about 2.1 by chance); casualties +2.2% (p 1)**

- Under 0.05 only: recon.orders 232 to 202 (-12.9%, p 0.0039); usKills 76 to 86 (+13.2%, p 0.0156); recon.contacts 29 to 21 (-27.6%, p 0.0156); recon.cancelled 73 to 45 (-38.4%, p 0.0156); recon.retriggerBlocked 84 to 71 (-15.5%, p 0.0156).

## Paired comparison (off against on)

- **19** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1 (gate 1.25)
- the 11 changed records first part at simulated second: min 326.1, p10 326.1, median 326.1, p90 345, max 345

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 223 | 228 | 0.2632 | 9 | 5 | 4 | 1 |
| `usKills` | 76 | 86 | 0.5263 | 7 | 7 | 0 | 0.0156 |
| `geKills` | 147 | 142 | -0.2632 | 9 | 5 | 4 | 1 |
| `fire.total` | 2729 | 2721 | -0.4211 | 9 | 4 | 5 | 1 |
| `fire.hits` | 120 | 116 | -0.2105 | 9 | 5 | 4 | 1 |
| `retreatSamples` | 5368 | 4956 | -21.6842 | 7 | 4 | 3 | 1 |
| `movementResolver.changes` | 17215 | 17617 | 21.1579 | 11 | 8 | 3 | 0.2266 |
| `grenades.throws` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.bursts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.wounded` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.casualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyWounded` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 4 | 4 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 6 | 5 | -0.0526 | 1 | 0 | 1 | 1 |
| `loopAlerts.length` | 36 | 39 | 0.1579 | 5 | 2 | 3 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 22 | 19 | -0.1579 | 2 | 0 | 2 | 0.5 |
| `stallOutcomes.wakes` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 232 | 202 | -1.5789 | 9 | 0 | 9 | 0.0039 |
| `recon.contacts` | 29 | 21 | -0.4211 | 7 | 0 | 7 | 0.0156 |
| `recon.noContact` | 36 | 36 | 0 | 6 | 3 | 3 | 1 |
| `recon.timeouts` | 53 | 58 | 0.2632 | 4 | 4 | 0 | 0.125 |
| `recon.cancelled` | 73 | 45 | -1.4737 | 7 | 0 | 7 | 0.0156 |
| `recon.reportsDelivered` | 94 | 87 | -0.3684 | 4 | 1 | 3 | 0.625 |
| `recon.retriggerBlocked` | 84 | 71 | -0.6842 | 7 | 0 | 7 | 0.0156 |
| `squadPerformance.meanOverall` | 1616.5 | 1616.8 | 0.0158 | 9 | 5 | 4 | 1 |
| `squadPerformance.p10Overall` | 1446.4999999999998 | 1437.2999999999997 | -0.4842 | 7 | 3 | 4 | 1 |
| `squadPerformance.lowScoreSquads` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1216.5 | 1218.7 | 0.1158 | 9 | 4 | 5 | 1 |
| `squadPerformance.meanMovement` | 1824.5 | 1819.7 | -0.2526 | 8 | 3 | 5 | 0.7266 |
| `squadPerformance.meanControl` | 1882.5 | 1880.3 | -0.1158 | 7 | 3 | 4 | 1 |
| `squadPerformance.meanCohesion` | 1824.8999999999996 | 1823.6999999999998 | -0.0632 | 8 | 5 | 3 | 0.7266 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 2 seeds that part earliest (simulated seconds)

phase-c-natural-20261012-0001 326.1 s (timeline) · phase-c-natural-20261012-0002 345 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1901&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/phase-e-e3b-20261204/ai_flow_live.html?bench=1901&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1901`); it opens the seed that parts earliest, and the dropdowns choose another.

