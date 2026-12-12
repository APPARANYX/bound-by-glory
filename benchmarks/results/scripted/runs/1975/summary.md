# Benchmark run #1975 · 60 seeds from `916-fresh-20261211` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&personalRetreat=0` · **ON** flags: `strategicInterception=0`
- claude/spec004-s3-cut-off-179698817513253 @ 1554a84 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48906875158) · build v29-dev

## Verdict

**MOVED: 60 of 60 pairs changed (median first part 204.525 s); 4 of 42 counters under p 0.05 (about 2.1 by chance), 3 under 0.0012; casualties +0.2% (p 0.5966)**

- Clears the Bonferroni line (p < 0.0012): retreatSamples 135566 to 162440 (+19.8%, p 0); squadPerformance.meanMission 3732.2 to 3602.5999999999995 (-3.5%, p 0); squadPerformance.meanOverall 4852.5 to 4815.399999999998 (-0.8%, p 0.001).
- Under 0.05 only: recon.noContact 880 to 848 (-3.6%, p 0.0489).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.053 (gate 1.25)
- the 60 changed records first part at simulated second: min 87, p10 104.1, median 204.525, p90 287.1, max 324

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2385 | 2389 | 0.0667 | 57 | 31 | 26 | 0.5966 |
| `usKills` | 1326 | 1279 | -0.7833 | 57 | 26 | 31 | 0.5966 |
| `geKills` | 1059 | 1110 | 0.85 | 54 | 28 | 26 | 0.8919 |
| `fire.total` | 70102 | 73333 | 53.85 | 60 | 31 | 29 | 0.8974 |
| `fire.hits` | 5929 | 6066 | 2.2833 | 59 | 30 | 29 | 1 |
| `retreatSamples` | 135566 | 162440 | 447.9 | 60 | 48 | 12 | 0 |
| `movementResolver.changes` | 249462 | 241818 | -127.4 | 60 | 26 | 34 | 0.3663 |
| `grenades.throws` | 120 | 122 | 0.0333 | 33 | 17 | 16 | 1 |
| `grenades.bursts` | 118 | 118 | 0 | 33 | 17 | 16 | 1 |
| `grenades.wounded` | 80 | 58 | -0.3667 | 20 | 8 | 12 | 0.5034 |
| `grenades.casualties` | 20 | 19 | -0.0167 | 13 | 6 | 7 | 1 |
| `grenades.suppressed` | 159 | 151 | -0.1333 | 28 | 16 | 12 | 0.5716 |
| `grenades.friendlyWounded` | 4 | 4 | 0 | 7 | 3 | 4 | 1 |
| `grenades.friendlyCasualties` | 0 | 3 | 0.05 | 2 | 2 | 0 | 0.5 |
| `grenades.aborted` | 17 | 12 | -0.0833 | 13 | 4 | 9 | 0.2668 |
| `movementStalls.length` | 3 | 3 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 18 | 29 | 0.1833 | 20 | 13 | 7 | 0.2632 |
| `loopAlerts.length` | 2068 | 2088 | 0.3333 | 60 | 33 | 27 | 0.519 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 287 | 381 | 1.5667 | 54 | 34 | 20 | 0.0759 |
| `stallOutcomes.wakes` | 6 | 14 | 0.1333 | 15 | 11 | 4 | 0.1185 |
| `stallOutcomes.repeats` | 2 | 1 | -0.0167 | 3 | 1 | 2 | 1 |
| `timeline.stalledOnsets` | 3 | 3 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 204 | 880 | 11.2667 | 1 | 1 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 3 | 3 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 204 | 880 | 11.2667 | 1 | 1 | 0 | 1 |
| `recon.orders` | 3269 | 3199 | -1.1667 | 58 | 26 | 32 | 0.5118 |
| `recon.contacts` | 793 | 800 | 0.1167 | 58 | 29 | 29 | 1 |
| `recon.noContact` | 880 | 848 | -0.5333 | 51 | 18 | 33 | 0.0489 |
| `recon.timeouts` | 113 | 106 | -0.1167 | 48 | 22 | 26 | 0.6655 |
| `recon.cancelled` | 1411 | 1389 | -0.3667 | 55 | 25 | 30 | 0.5901 |
| `recon.reportsDelivered` | 2907 | 2885 | -0.3667 | 59 | 30 | 29 | 1 |
| `recon.retriggerBlocked` | 1092 | 1056 | -0.6 | 55 | 24 | 31 | 0.4188 |
| `squadPerformance.meanOverall` | 4852.5 | 4815.399999999998 | -0.6183 | 55 | 15 | 40 | 0.001 |
| `squadPerformance.p10Overall` | 4500.6 | 4477.8 | -0.38 | 45 | 18 | 27 | 0.2327 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3732.2 | 3602.5999999999995 | -2.16 | 60 | 14 | 46 | 0 |
| `squadPerformance.meanMovement` | 5986.799999999998 | 5987.599999999999 | 0.0133 | 24 | 14 | 10 | 0.5413 |
| `squadPerformance.meanControl` | 5561.699999999999 | 5574.0999999999985 | 0.2067 | 59 | 35 | 24 | 0.1925 |
| `squadPerformance.meanCohesion` | 5537.800000000001 | 5554.199999999998 | 0.2733 | 59 | 33 | 26 | 0.435 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

916-fresh-20261211-0011 87 s (timeline) · 916-fresh-20261211-0030 92.1 s (timeline) · 916-fresh-20261211-0024 97.05 s (timeline) · 916-fresh-20261211-0003 102 s (timeline) · 916-fresh-20261211-0058 102 s (timeline) · 916-fresh-20261211-0042 104.1 s (timeline) · 916-fresh-20261211-0013 106.05 s (timeline) · 916-fresh-20261211-0041 109.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1975&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1975`); it opens the seed that parts earliest, and the dropdowns choose another.

