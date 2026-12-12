# Benchmark run #1976 · 60 seeds from `916-fresh-20261211` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&personalRetreat=0` · **ON** flags: `strategicInterception=0`
- claude/spec004-s3-cut-off-179698817513253 @ 1554a84 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48906892195) · build v29-dev

## Verdict

**MOVED: 19 of 19 pairs changed (median first part 203.1 s); 2 of 42 counters under p 0.05 (about 2.1 by chance), 1 under 0.0012; casualties -0.2% (p 1)**

- Clears the Bonferroni line (p < 0.0012): squadPerformance.meanControl 1742.2999999999997 to 1764.6999999999998 (+1.3%, p 0.0007).
- Under 0.05 only: recon.noContact 285 to 249 (-12.6%, p 0.0129).

## Paired comparison (off against on)

- **19** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.97 (gate 1.25)
- the 19 changed records first part at simulated second: min 89.1, p10 103.05, median 203.1, p90 270, max 301.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 849 | 847 | -0.1053 | 19 | 10 | 9 | 1 |
| `usKills` | 356 | 322 | -1.7895 | 18 | 6 | 12 | 0.2379 |
| `geKills` | 493 | 525 | 1.6842 | 19 | 9 | 10 | 1 |
| `fire.total` | 21607 | 22757 | 60.5263 | 19 | 12 | 7 | 0.3593 |
| `fire.hits` | 2012 | 2110 | 5.1579 | 19 | 11 | 8 | 0.6476 |
| `retreatSamples` | 40906 | 46237 | 280.5789 | 19 | 14 | 5 | 0.0636 |
| `movementResolver.changes` | 79119 | 75524 | -189.2105 | 19 | 5 | 14 | 0.0636 |
| `grenades.throws` | 43 | 41 | -0.1053 | 12 | 7 | 5 | 0.7744 |
| `grenades.bursts` | 43 | 41 | -0.1053 | 12 | 7 | 5 | 0.7744 |
| `grenades.wounded` | 35 | 24 | -0.5789 | 9 | 5 | 4 | 1 |
| `grenades.casualties` | 6 | 7 | 0.0526 | 5 | 3 | 2 | 1 |
| `grenades.suppressed` | 72 | 54 | -0.9474 | 12 | 7 | 5 | 0.7744 |
| `grenades.friendlyWounded` | 1 | 6 | 0.2632 | 3 | 3 | 0 | 0.25 |
| `grenades.friendlyCasualties` | 0 | 1 | 0.0526 | 1 | 1 | 0 | 1 |
| `grenades.aborted` | 12 | 7 | -0.2632 | 5 | 1 | 4 | 0.375 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 3 | 2 | -0.0526 | 3 | 1 | 2 | 1 |
| `loopAlerts.length` | 621 | 581 | -2.1053 | 18 | 9 | 9 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 92 | 78 | -0.7368 | 15 | 6 | 9 | 0.6072 |
| `stallOutcomes.wakes` | 1 | 2 | 0.0526 | 3 | 2 | 1 | 1 |
| `stallOutcomes.repeats` | 1 | 1 | 0 | 2 | 1 | 1 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1035 | 1026 | -0.4737 | 17 | 7 | 10 | 0.6291 |
| `recon.contacts` | 214 | 241 | 1.4211 | 16 | 9 | 7 | 0.8036 |
| `recon.noContact` | 285 | 249 | -1.8947 | 14 | 2 | 12 | 0.0129 |
| `recon.timeouts` | 26 | 36 | 0.5263 | 11 | 8 | 3 | 0.2266 |
| `recon.cancelled` | 496 | 481 | -0.7895 | 18 | 8 | 10 | 0.8145 |
| `recon.reportsDelivered` | 772 | 937 | 8.6842 | 19 | 10 | 9 | 1 |
| `recon.retriggerBlocked` | 358 | 346 | -0.6316 | 17 | 6 | 11 | 0.3323 |
| `squadPerformance.meanOverall` | 1540.1 | 1536.8999999999999 | -0.1684 | 17 | 8 | 9 | 1 |
| `squadPerformance.p10Overall` | 1423.2 | 1428.1 | 0.2579 | 11 | 8 | 3 | 0.2266 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1193 | 1169.6 | -1.2316 | 19 | 6 | 13 | 0.1671 |
| `squadPerformance.meanMovement` | 1896.9 | 1896.6 | -0.0158 | 10 | 5 | 5 | 1 |
| `squadPerformance.meanControl` | 1742.2999999999997 | 1764.6999999999998 | 1.1789 | 19 | 17 | 2 | 0.0007 |
| `squadPerformance.meanCohesion` | 1762.1000000000001 | 1758.9999999999998 | -0.1632 | 19 | 10 | 9 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

916-fresh-20261211-0018 89.1 s (timeline) · 916-fresh-20261211-0003 103.05 s (timeline) · 916-fresh-20261211-0011 104.1 s (timeline) · 916-fresh-20261211-0013 109.05 s (timeline) · 916-fresh-20261211-0019 123 s (timeline) · 916-fresh-20261211-0012 140.1 s (timeline) · 916-fresh-20261211-0002 184.05 s (timeline) · 916-fresh-20261211-0014 188.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1976&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1976`); it opens the seed that parts earliest, and the dropdowns choose another.

