# Benchmark run #1972 · 60 seeds from `916-fresh-20261211` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&personalRetreat=0` · **ON** flags: `strategicInterception=0`
- claude/spec004-s3-cut-off-179698817513253 @ 0614e7b · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48849581254) · build v29-dev

## Verdict

**MOVED: 60 of 60 pairs changed (median first part 204.525 s); 5 of 42 counters under p 0.05 (about 2.1 by chance), 3 under 0.0012; casualties +3.5% (p 0.5044)**

- Clears the Bonferroni line (p < 0.0012): retreatSamples 135566 to 169407 (+25.0%, p 0); squadPerformance.meanOverall 4852.5 to 4802.1 (-1.0%, p 0); squadPerformance.meanMission 3732.2 to 3571.7000000000007 (-4.3%, p 0).
- Under 0.05 only: squadPerformance.p10Overall 4500.6 to 4466.599999999999 (-0.8%, p 0.0015); squadPerformance.meanControl 5561.699999999999 to 5603.599999999999 (+0.8%, p 0.0363).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.021 (gate 1.25)
- the 60 changed records first part at simulated second: min 87, p10 104.1, median 204.525, p90 287.1, max 324

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2385 | 2468 | 1.3833 | 56 | 31 | 25 | 0.5044 |
| `usKills` | 1326 | 1396 | 1.1667 | 54 | 32 | 22 | 0.2203 |
| `geKills` | 1059 | 1072 | 0.2167 | 57 | 29 | 28 | 1 |
| `fire.total` | 70102 | 72169 | 34.45 | 60 | 34 | 26 | 0.3663 |
| `fire.hits` | 5929 | 6123 | 3.2333 | 58 | 32 | 26 | 0.5118 |
| `retreatSamples` | 135566 | 169407 | 564.0167 | 60 | 51 | 9 | 0 |
| `movementResolver.changes` | 249462 | 242379 | -118.05 | 60 | 26 | 34 | 0.3663 |
| `grenades.throws` | 120 | 118 | -0.0333 | 36 | 17 | 19 | 0.8679 |
| `grenades.bursts` | 118 | 118 | 0 | 36 | 17 | 19 | 0.8679 |
| `grenades.wounded` | 80 | 72 | -0.1333 | 19 | 6 | 13 | 0.1671 |
| `grenades.casualties` | 20 | 19 | -0.0167 | 15 | 6 | 9 | 0.6072 |
| `grenades.suppressed` | 159 | 182 | 0.3833 | 25 | 12 | 13 | 1 |
| `grenades.friendlyWounded` | 4 | 2 | -0.0333 | 4 | 1 | 3 | 0.625 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 17 | 17 | 0 | 14 | 6 | 8 | 0.7905 |
| `movementStalls.length` | 3 | 6 | 0.05 | 1 | 1 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 18 | 20 | 0.0333 | 16 | 8 | 8 | 1 |
| `loopAlerts.length` | 2068 | 1986 | -1.3667 | 60 | 28 | 32 | 0.6989 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 287 | 322 | 0.5833 | 52 | 29 | 23 | 0.4885 |
| `stallOutcomes.wakes` | 6 | 4 | -0.0333 | 6 | 2 | 4 | 0.6875 |
| `stallOutcomes.repeats` | 2 | 0 | -0.0333 | 2 | 0 | 2 | 0.5 |
| `timeline.stalledOnsets` | 3 | 6 | 0.05 | 1 | 1 | 0 | 1 |
| `timeline.stalledSamples` | 204 | 1036 | 13.8667 | 1 | 1 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 3 | 6 | 0.05 | 1 | 1 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 204 | 1036 | 13.8667 | 1 | 1 | 0 | 1 |
| `recon.orders` | 3269 | 3248 | -0.35 | 56 | 26 | 30 | 0.6889 |
| `recon.contacts` | 793 | 795 | 0.0333 | 57 | 26 | 31 | 0.5966 |
| `recon.noContact` | 880 | 869 | -0.1833 | 53 | 22 | 31 | 0.2717 |
| `recon.timeouts` | 113 | 104 | -0.15 | 42 | 21 | 21 | 1 |
| `recon.cancelled` | 1411 | 1420 | 0.15 | 57 | 32 | 25 | 0.427 |
| `recon.reportsDelivered` | 2907 | 2847 | -1 | 59 | 25 | 34 | 0.2976 |
| `recon.retriggerBlocked` | 1092 | 1068 | -0.4 | 52 | 25 | 27 | 0.8899 |
| `squadPerformance.meanOverall` | 4852.5 | 4802.1 | -0.84 | 59 | 10 | 49 | 0 |
| `squadPerformance.p10Overall` | 4500.6 | 4466.599999999999 | -0.5667 | 41 | 10 | 31 | 0.0015 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3732.2 | 3571.7000000000007 | -2.675 | 60 | 11 | 49 | 0 |
| `squadPerformance.meanMovement` | 5986.799999999998 | 5987.800000000002 | 0.0167 | 28 | 17 | 11 | 0.3449 |
| `squadPerformance.meanControl` | 5561.699999999999 | 5603.599999999999 | 0.6983 | 59 | 38 | 21 | 0.0363 |
| `squadPerformance.meanCohesion` | 5537.800000000001 | 5564.3 | 0.4417 | 60 | 38 | 22 | 0.0519 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

916-fresh-20261211-0011 87 s (timeline) · 916-fresh-20261211-0030 92.1 s (timeline) · 916-fresh-20261211-0024 97.05 s (timeline) · 916-fresh-20261211-0003 102 s (timeline) · 916-fresh-20261211-0058 102 s (timeline) · 916-fresh-20261211-0042 104.1 s (timeline) · 916-fresh-20261211-0013 106.05 s (timeline) · 916-fresh-20261211-0041 109.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1972&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1972`); it opens the seed that parts earliest, and the dropdowns choose another.

