# Benchmark run #1968 · 60 seeds from `916-fresh-20261211` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&personalRetreat=0` · **ON** flags: `strategicInterception=0`
- claude/spec004-s3-cut-off-179698817513253 @ 41dbc95 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48783659832) · build v29-dev

## Verdict

**MOVED: 60 of 60 pairs changed (median first part 204.525 s); 5 of 42 counters under p 0.05 (about 2.1 by chance), 3 under 0.0012; casualties +1.7% (p 0.7914)**

- Clears the Bonferroni line (p < 0.0012): retreatSamples 135566 to 171665 (+26.6%, p 0); squadPerformance.meanMission 3732.2 to 3561.8999999999996 (-4.6%, p 0); squadPerformance.p10Overall 4500.6 to 4467.200000000001 (-0.7%, p 0.0005).
- Under 0.05 only: squadPerformance.meanOverall 4852.5 to 4802.9 (-1.0%, p 0.0015); regroups.entries 287 to 377 (+31.4%, p 0.0489).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.062 (gate 1.25)
- the 60 changed records first part at simulated second: min 87, p10 104.1, median 204.525, p90 287.1, max 324

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2385 | 2425 | 0.6667 | 57 | 27 | 30 | 0.7914 |
| `usKills` | 1326 | 1319 | -0.1167 | 57 | 28 | 29 | 1 |
| `geKills` | 1059 | 1106 | 0.7833 | 59 | 26 | 33 | 0.435 |
| `fire.total` | 70102 | 70709 | 10.1167 | 60 | 31 | 29 | 0.8974 |
| `fire.hits` | 5929 | 6120 | 3.1833 | 60 | 35 | 25 | 0.2451 |
| `retreatSamples` | 135566 | 171665 | 601.65 | 60 | 50 | 10 | 0 |
| `movementResolver.changes` | 249462 | 247074 | -39.8 | 60 | 30 | 30 | 1 |
| `grenades.throws` | 120 | 126 | 0.1 | 35 | 18 | 17 | 1 |
| `grenades.bursts` | 118 | 125 | 0.1167 | 37 | 20 | 17 | 0.7428 |
| `grenades.wounded` | 80 | 83 | 0.05 | 20 | 10 | 10 | 1 |
| `grenades.casualties` | 20 | 26 | 0.1 | 15 | 7 | 8 | 1 |
| `grenades.suppressed` | 159 | 209 | 0.8333 | 25 | 16 | 9 | 0.2295 |
| `grenades.friendlyWounded` | 4 | 5 | 0.0167 | 8 | 4 | 4 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 17 | 19 | 0.0333 | 23 | 11 | 12 | 1 |
| `movementStalls.length` | 3 | 2 | -0.0167 | 1 | 0 | 1 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 18 | 16 | -0.0333 | 16 | 7 | 9 | 0.8036 |
| `loopAlerts.length` | 2068 | 2108 | 0.6667 | 60 | 36 | 24 | 0.155 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 287 | 377 | 1.5 | 51 | 33 | 18 | 0.0489 |
| `stallOutcomes.wakes` | 6 | 5 | -0.0167 | 6 | 2 | 4 | 0.6875 |
| `stallOutcomes.repeats` | 2 | 0 | -0.0333 | 2 | 0 | 2 | 0.5 |
| `timeline.stalledOnsets` | 3 | 2 | -0.0167 | 1 | 0 | 1 | 1 |
| `timeline.stalledSamples` | 204 | 90 | -1.9 | 1 | 0 | 1 | 1 |
| `timeline.stalledOnsetsRepeated` | 3 | 2 | -0.0167 | 1 | 0 | 1 | 1 |
| `timeline.stalledSamplesRepeated` | 204 | 90 | -1.9 | 1 | 0 | 1 | 1 |
| `recon.orders` | 3269 | 3222 | -0.7833 | 58 | 27 | 31 | 0.694 |
| `recon.contacts` | 793 | 812 | 0.3167 | 56 | 31 | 25 | 0.5044 |
| `recon.noContact` | 880 | 869 | -0.1833 | 53 | 23 | 30 | 0.4101 |
| `recon.timeouts` | 113 | 101 | -0.2 | 39 | 18 | 21 | 0.7493 |
| `recon.cancelled` | 1411 | 1384 | -0.45 | 54 | 23 | 31 | 0.3409 |
| `recon.reportsDelivered` | 2907 | 2890 | -0.2833 | 59 | 31 | 28 | 0.7948 |
| `recon.retriggerBlocked` | 1092 | 1070 | -0.3667 | 53 | 26 | 27 | 1 |
| `squadPerformance.meanOverall` | 4852.5 | 4802.9 | -0.8267 | 59 | 17 | 42 | 0.0015 |
| `squadPerformance.p10Overall` | 4500.6 | 4467.200000000001 | -0.5567 | 38 | 8 | 30 | 0.0005 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3732.2 | 3561.8999999999996 | -2.8383 | 60 | 12 | 48 | 0 |
| `squadPerformance.meanMovement` | 5986.799999999998 | 5986.7 | -0.0017 | 26 | 16 | 10 | 0.3269 |
| `squadPerformance.meanControl` | 5561.699999999999 | 5603.300000000001 | 0.6933 | 60 | 36 | 24 | 0.155 |
| `squadPerformance.meanCohesion` | 5537.800000000001 | 5557.599999999999 | 0.33 | 59 | 30 | 29 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

916-fresh-20261211-0011 87 s (timeline) · 916-fresh-20261211-0030 92.1 s (timeline) · 916-fresh-20261211-0024 97.05 s (timeline) · 916-fresh-20261211-0003 102 s (timeline) · 916-fresh-20261211-0058 102 s (timeline) · 916-fresh-20261211-0042 104.1 s (timeline) · 916-fresh-20261211-0013 106.05 s (timeline) · 916-fresh-20261211-0041 109.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1968&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1968`); it opens the seed that parts earliest, and the dropdowns choose another.

