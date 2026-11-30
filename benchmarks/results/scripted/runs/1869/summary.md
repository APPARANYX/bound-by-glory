# Benchmark run #1869 · 60 seeds from `815-accept-20261110` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&controllerTakeNew=0&controllerRetreatReask=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ 11b4214 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/46366244582) · build v29-dev

## Verdict

**QUIET: 60 of 60 pairs changed (median first part 334.57500000000005 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties -1.1% (p 0.8854)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.986 (gate 1.25)
- the 52 changed records first part at simulated second: min 230.1, p10 265.05, median 334.57500000000005, p90 468, max 550.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2240 | 2215 | -0.4167 | 48 | 23 | 25 | 0.8854 |
| `usKills` | 1008 | 1013 | 0.0833 | 45 | 24 | 21 | 0.766 |
| `geKills` | 1232 | 1202 | -0.5 | 48 | 23 | 25 | 0.8854 |
| `fire.total` | 72599 | 74975 | 39.6 | 51 | 30 | 21 | 0.2624 |
| `fire.hits` | 5132 | 5109 | -0.3833 | 50 | 27 | 23 | 0.6718 |
| `retreatSamples` | 103738 | 105801 | 34.3833 | 52 | 31 | 21 | 0.2116 |
| `movementResolver.changes` | 413084 | 410805 | -37.9833 | 52 | 24 | 28 | 0.6778 |
| `grenades.throws` | 58 | 60 | 0.0333 | 20 | 9 | 11 | 0.8238 |
| `grenades.bursts` | 57 | 60 | 0.05 | 19 | 9 | 10 | 1 |
| `grenades.wounded` | 44 | 43 | -0.0167 | 12 | 7 | 5 | 0.7744 |
| `grenades.casualties` | 20 | 18 | -0.0333 | 10 | 5 | 5 | 1 |
| `grenades.suppressed` | 93 | 79 | -0.2333 | 17 | 8 | 9 | 1 |
| `grenades.friendlyWounded` | 1 | 1 | 0 | 2 | 1 | 1 | 1 |
| `grenades.friendlyCasualties` | 1 | 0 | -0.0167 | 1 | 0 | 1 | 1 |
| `grenades.aborted` | 7 | 10 | 0.05 | 9 | 5 | 4 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 40 | 45 | 0.0833 | 30 | 16 | 14 | 0.8555 |
| `loopAlerts.length` | 2922 | 2866 | -0.9333 | 49 | 25 | 24 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 430 | 385 | -0.75 | 39 | 15 | 24 | 0.1996 |
| `stallOutcomes.wakes` | 8 | 13 | 0.0833 | 5 | 5 | 0 | 0.0625 |
| `stallOutcomes.repeats` | 3 | 3 | 0 | 4 | 2 | 2 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1585 | 1570 | -0.25 | 46 | 20 | 26 | 0.4614 |
| `recon.contacts` | 116 | 96 | -0.3333 | 30 | 12 | 18 | 0.3616 |
| `recon.noContact` | 858 | 851 | -0.1167 | 31 | 16 | 15 | 1 |
| `recon.timeouts` | 9 | 13 | 0.0667 | 7 | 5 | 2 | 0.4531 |
| `recon.cancelled` | 555 | 552 | -0.05 | 45 | 19 | 26 | 0.3713 |
| `recon.reportsDelivered` | 500 | 430 | -1.1667 | 31 | 13 | 18 | 0.4731 |
| `recon.retriggerBlocked` | 1341 | 1327 | -0.2333 | 43 | 21 | 22 | 1 |
| `squadPerformance.meanOverall` | 4632.6 | 4631.699999999999 | -0.015 | 51 | 26 | 25 | 1 |
| `squadPerformance.p10Overall` | 4436.700000000001 | 4434.099999999999 | -0.0433 | 28 | 16 | 12 | 0.5716 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3415.8999999999996 | 3398.7 | -0.2867 | 51 | 22 | 29 | 0.4011 |
| `squadPerformance.meanMovement` | 5974.5999999999985 | 5973.999999999997 | -0.01 | 33 | 20 | 13 | 0.2962 |
| `squadPerformance.meanControl` | 5264.700000000003 | 5273.600000000001 | 0.1483 | 51 | 22 | 29 | 0.4011 |
| `squadPerformance.meanCohesion` | 5348.4 | 5356.999999999999 | 0.1433 | 51 | 28 | 23 | 0.5758 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

815-accept-20261110-0005 230.1 s (timeline) · 815-accept-20261110-0041 236.1 s (timeline) · 815-accept-20261110-0032 237 s (timeline) · 815-accept-20261110-0055 247.05 s (timeline) · 815-accept-20261110-0053 263.1 s (timeline) · 815-accept-20261110-0033 265.05 s (timeline) · 815-accept-20261110-0018 270 s (timeline) · 815-accept-20261110-0050 271.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1869&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1869`); it opens the seed that parts earliest, and the dropdowns choose another.

