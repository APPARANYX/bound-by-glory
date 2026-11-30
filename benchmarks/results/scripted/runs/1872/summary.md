# Benchmark run #1872 · 60 seeds from `815-accept-20261110` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&controllerStructureChain=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ d6c4d62 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/46470212918) · build v29-dev

## Verdict

**WEAK: 60 of 60 pairs changed (median first part 259.05 s); 4 of 42 counters under p 0.05 (about 2.1 by chance); casualties +3.5% (p 0.5901)**

- Under 0.05 only: recon.cancelled 552 to 506 (-8.3%, p 0.0026); recon.retriggerBlocked 1327 to 1240 (-6.6%, p 0.0026); recon.noContact 851 to 815 (-4.2%, p 0.0115); recon.orders 1570 to 1458 (-7.1%, p 0.0444).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.064 (gate 1.25)
- the 59 changed records first part at simulated second: min 185.1, p10 208.05, median 259.05, p90 426, max 500.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2215 | 2293 | 1.3 | 55 | 30 | 25 | 0.5901 |
| `usKills` | 1013 | 999 | -0.2333 | 52 | 21 | 31 | 0.2116 |
| `geKills` | 1202 | 1294 | 1.5333 | 54 | 34 | 20 | 0.0759 |
| `fire.total` | 74975 | 74124 | -14.1833 | 57 | 29 | 28 | 1 |
| `fire.hits` | 5109 | 5286 | 2.95 | 56 | 31 | 25 | 0.5044 |
| `retreatSamples` | 105801 | 107796 | 33.25 | 58 | 29 | 29 | 1 |
| `movementResolver.changes` | 410805 | 407430 | -56.25 | 58 | 26 | 32 | 0.5118 |
| `grenades.throws` | 60 | 60 | 0 | 21 | 10 | 11 | 1 |
| `grenades.bursts` | 60 | 59 | -0.0167 | 21 | 10 | 11 | 1 |
| `grenades.wounded` | 43 | 35 | -0.1333 | 14 | 4 | 10 | 0.1796 |
| `grenades.casualties` | 18 | 12 | -0.1 | 11 | 3 | 8 | 0.2266 |
| `grenades.suppressed` | 79 | 53 | -0.4333 | 14 | 3 | 11 | 0.0574 |
| `grenades.friendlyWounded` | 1 | 0 | -0.0167 | 1 | 0 | 1 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 10 | 8 | -0.0333 | 7 | 3 | 4 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 45 | 52 | 0.1167 | 34 | 20 | 14 | 0.3915 |
| `loopAlerts.length` | 2866 | 2905 | 0.65 | 54 | 28 | 26 | 0.8919 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 385 | 422 | 0.6167 | 51 | 29 | 22 | 0.4011 |
| `stallOutcomes.wakes` | 13 | 10 | -0.05 | 13 | 5 | 8 | 0.5811 |
| `stallOutcomes.repeats` | 3 | 6 | 0.05 | 5 | 4 | 1 | 0.375 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1570 | 1458 | -1.8667 | 49 | 17 | 32 | 0.0444 |
| `recon.contacts` | 96 | 75 | -0.35 | 40 | 14 | 26 | 0.0807 |
| `recon.noContact` | 851 | 815 | -0.6 | 41 | 12 | 29 | 0.0115 |
| `recon.timeouts` | 13 | 11 | -0.0333 | 12 | 5 | 7 | 0.7744 |
| `recon.cancelled` | 552 | 506 | -0.7667 | 50 | 14 | 36 | 0.0026 |
| `recon.reportsDelivered` | 430 | 357 | -1.2167 | 39 | 15 | 24 | 0.1996 |
| `recon.retriggerBlocked` | 1327 | 1240 | -1.45 | 50 | 14 | 36 | 0.0026 |
| `squadPerformance.meanOverall` | 4631.699999999999 | 4630.4 | -0.0217 | 57 | 28 | 29 | 1 |
| `squadPerformance.p10Overall` | 4434.099999999999 | 4432.900000000001 | -0.02 | 26 | 10 | 16 | 0.3269 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3398.7 | 3393.2999999999997 | -0.09 | 53 | 25 | 28 | 0.7838 |
| `squadPerformance.meanMovement` | 5973.999999999997 | 5976.499999999999 | 0.0417 | 39 | 26 | 13 | 0.0533 |
| `squadPerformance.meanControl` | 5273.600000000001 | 5291.9000000000015 | 0.305 | 58 | 31 | 27 | 0.694 |
| `squadPerformance.meanCohesion` | 5356.999999999999 | 5359.400000000001 | 0.04 | 57 | 30 | 27 | 0.7914 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

815-accept-20261110-0032 185.1 s (timeline) · 815-accept-20261110-0025 195 s (timeline) · 815-accept-20261110-0008 200.1 s (timeline) · 815-accept-20261110-0044 201 s (timeline) · 815-accept-20261110-0010 206.1 s (timeline) · 815-accept-20261110-0007 208.05 s (timeline) · 815-accept-20261110-0054 209.1 s (timeline) · 815-accept-20261110-0027 210 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1872&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1872`); it opens the seed that parts earliest, and the dropdowns choose another.

