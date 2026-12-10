# Benchmark run #1957 · 60 seeds from `907-fresh-20261210` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&orderDirections=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-21i9dp @ de31904 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48629725820) · build v29-dev

## Verdict

**QUIET: 19 of 19 pairs changed (median first part 220.05 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties +3.3% (p 0.8036)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **19** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.97 (gate 1.25)
- the 19 changed records first part at simulated second: min 139.05, p10 142.05, median 220.05, p90 356.1, max 442.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 748 | 773 | 1.3158 | 16 | 9 | 7 | 0.8036 |
| `usKills` | 401 | 386 | -0.7895 | 17 | 9 | 8 | 1 |
| `geKills` | 347 | 387 | 2.1053 | 15 | 8 | 7 | 1 |
| `fire.total` | 24013 | 22802 | -63.7368 | 18 | 5 | 13 | 0.0963 |
| `fire.hits` | 1717 | 1712 | -0.2632 | 17 | 8 | 9 | 1 |
| `retreatSamples` | 44902 | 44819 | -4.3684 | 18 | 8 | 10 | 0.8145 |
| `movementResolver.changes` | 80021 | 79854 | -8.7895 | 18 | 9 | 9 | 1 |
| `grenades.throws` | 32 | 30 | -0.1053 | 14 | 6 | 8 | 0.7905 |
| `grenades.bursts` | 31 | 30 | -0.0526 | 14 | 6 | 8 | 0.7905 |
| `grenades.wounded` | 15 | 12 | -0.1579 | 7 | 4 | 3 | 1 |
| `grenades.casualties` | 12 | 8 | -0.2105 | 6 | 3 | 3 | 1 |
| `grenades.suppressed` | 36 | 31 | -0.2632 | 6 | 3 | 3 | 1 |
| `grenades.friendlyWounded` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 6 | 3 | -0.1579 | 3 | 0 | 3 | 0.25 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 8 | 8 | 0 | 6 | 3 | 3 | 1 |
| `loopAlerts.length` | 534 | 597 | 3.3158 | 17 | 11 | 6 | 0.3323 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 100 | 89 | -0.5789 | 17 | 5 | 12 | 0.1435 |
| `stallOutcomes.wakes` | 5 | 4 | -0.0526 | 3 | 1 | 2 | 1 |
| `stallOutcomes.repeats` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1091 | 1094 | 0.1579 | 16 | 7 | 9 | 0.8036 |
| `recon.contacts` | 264 | 256 | -0.4211 | 15 | 8 | 7 | 1 |
| `recon.noContact` | 286 | 299 | 0.6842 | 15 | 7 | 8 | 1 |
| `recon.timeouts` | 32 | 34 | 0.1053 | 10 | 5 | 5 | 1 |
| `recon.cancelled` | 484 | 482 | -0.1053 | 17 | 8 | 9 | 1 |
| `recon.reportsDelivered` | 943 | 909 | -1.7895 | 18 | 9 | 9 | 1 |
| `recon.retriggerBlocked` | 366 | 367 | 0.0526 | 15 | 8 | 7 | 1 |
| `squadPerformance.meanOverall` | 1532.6000000000001 | 1534.3 | 0.0895 | 18 | 8 | 10 | 0.8145 |
| `squadPerformance.p10Overall` | 1422.2000000000003 | 1419.7 | -0.1316 | 11 | 5 | 6 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1171.5 | 1182.7 | 0.5895 | 18 | 11 | 7 | 0.4807 |
| `squadPerformance.meanMovement` | 1897.1000000000004 | 1896.5000000000002 | -0.0316 | 8 | 2 | 6 | 0.2891 |
| `squadPerformance.meanControl` | 1768.2999999999997 | 1761.2 | -0.3737 | 17 | 7 | 10 | 0.6291 |
| `squadPerformance.meanCohesion` | 1756.8999999999999 | 1749.8999999999999 | -0.3684 | 18 | 9 | 9 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

907-fresh-20261210-0019 139.05 s (timeline) · 907-fresh-20261210-0013 142.05 s (timeline) · 907-fresh-20261210-0020 146.1 s (timeline) · 907-fresh-20261210-0014 149.1 s (timeline) · 907-fresh-20261210-0016 151.05 s (timeline) · 907-fresh-20261210-0002 160.05 s (timeline) · 907-fresh-20261210-0004 183 s (timeline) · 907-fresh-20261210-0010 198 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1957&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1957`); it opens the seed that parts earliest, and the dropdowns choose another.

