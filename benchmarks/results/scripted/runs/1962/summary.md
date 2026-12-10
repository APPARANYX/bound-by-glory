# Benchmark run #1962 · 60 seeds from `907-fresh-20261210` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&orderDirections=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-21i9dp @ 51e389d · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48652969406) · build v29-dev

## Verdict

**WEAK: 57 of 60 pairs changed (median first part 213 s); 2 of 42 counters under p 0.05 (about 2.1 by chance); casualties -1.4% (p 0.4709)**

- Under 0.05 only: grenades.wounded 126 to 102 (-19.0%, p 0.0074); squadPerformance.p10Overall 4485.8 to 4504.5 (+0.4%, p 0.0315).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **3** · runtime errors off 0 / on 0 · wall time on/off x0.991 (gate 1.25)
- the 57 changed records first part at simulated second: min 146.1, p10 159, median 213, p90 363, max 444

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2564 | 2528 | -0.6 | 48 | 21 | 27 | 0.4709 |
| `usKills` | 1042 | 973 | -1.15 | 42 | 18 | 24 | 0.4408 |
| `geKills` | 1522 | 1555 | 0.55 | 48 | 26 | 22 | 0.6655 |
| `fire.total` | 68376 | 66108 | -37.8 | 51 | 22 | 29 | 0.4011 |
| `fire.hits` | 5858 | 5769 | -1.4833 | 51 | 25 | 26 | 1 |
| `retreatSamples` | 126943 | 124780 | -36.05 | 50 | 22 | 28 | 0.4799 |
| `movementResolver.changes` | 250059 | 248063 | -33.2667 | 53 | 24 | 29 | 0.5831 |
| `grenades.throws` | 180 | 160 | -0.3333 | 26 | 9 | 17 | 0.1686 |
| `grenades.bursts` | 178 | 157 | -0.35 | 27 | 9 | 18 | 0.1221 |
| `grenades.wounded` | 126 | 102 | -0.4 | 15 | 2 | 13 | 0.0074 |
| `grenades.casualties` | 54 | 41 | -0.2167 | 13 | 4 | 9 | 0.2668 |
| `grenades.suppressed` | 331 | 310 | -0.35 | 19 | 8 | 11 | 0.6476 |
| `grenades.friendlyWounded` | 11 | 6 | -0.0833 | 3 | 0 | 3 | 0.25 |
| `grenades.friendlyCasualties` | 5 | 3 | -0.0333 | 2 | 0 | 2 | 0.5 |
| `grenades.aborted` | 31 | 21 | -0.1667 | 12 | 5 | 7 | 0.7744 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 11 | 11 | 0 | 9 | 4 | 5 | 1 |
| `loopAlerts.length` | 1871 | 1816 | -0.9167 | 48 | 21 | 27 | 0.4709 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 340 | 335 | -0.0833 | 35 | 19 | 16 | 0.7359 |
| `stallOutcomes.wakes` | 8 | 8 | 0 | 6 | 3 | 3 | 1 |
| `stallOutcomes.repeats` | 0 | 1 | 0.0167 | 1 | 1 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3486 | 3407 | -1.3167 | 51 | 19 | 32 | 0.0919 |
| `recon.contacts` | 834 | 749 | -1.4167 | 46 | 17 | 29 | 0.1038 |
| `recon.noContact` | 948 | 962 | 0.2333 | 34 | 18 | 16 | 0.8642 |
| `recon.timeouts` | 139 | 149 | 0.1667 | 30 | 19 | 11 | 0.2005 |
| `recon.cancelled` | 1503 | 1490 | -0.2167 | 42 | 21 | 21 | 1 |
| `recon.reportsDelivered` | 3124 | 2911 | -3.55 | 47 | 19 | 28 | 0.243 |
| `recon.retriggerBlocked` | 1078 | 1096 | 0.3 | 43 | 22 | 21 | 1 |
| `squadPerformance.meanOverall` | 4848.1 | 4857.2 | 0.1517 | 49 | 31 | 18 | 0.0854 |
| `squadPerformance.p10Overall` | 4485.8 | 4504.5 | 0.3117 | 43 | 29 | 14 | 0.0315 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3776.5999999999995 | 3785.8 | 0.1533 | 50 | 29 | 21 | 0.3222 |
| `squadPerformance.meanMovement` | 5989.599999999999 | 5989.400000000001 | -0.0033 | 25 | 13 | 12 | 1 |
| `squadPerformance.meanControl` | 5526.2 | 5524.699999999999 | -0.025 | 49 | 26 | 23 | 0.7754 |
| `squadPerformance.meanCohesion` | 5476.000000000002 | 5480.7 | 0.0783 | 50 | 24 | 26 | 0.8877 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

907-fresh-20261210-0016 146.1 s (timeline) · 907-fresh-20261210-0007 150 s (timeline) · 907-fresh-20261210-0023 151.05 s (timeline) · 907-fresh-20261210-0052 156 s (timeline) · 907-fresh-20261210-0015 157.05 s (timeline) · 907-fresh-20261210-0029 159 s (timeline) · 907-fresh-20261210-0049 159 s (timeline) · 907-fresh-20261210-0048 162 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1962&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1962`); it opens the seed that parts earliest, and the dropdowns choose another.

