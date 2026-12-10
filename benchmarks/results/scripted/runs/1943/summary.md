# Benchmark run #1943 · 60 seeds from `887t-fresh-20261209` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&receiptRelease=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-5839y5-receipt-release @ 61d0765 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48535918891) · build v29-dev

## Verdict

**MOVED: 60 of 60 pairs changed (median first part 10.575 s); 3 of 42 counters under p 0.05 (about 2.1 by chance), 1 under 0.0012; casualties +6.0% (p 0.0627)**

- Clears the Bonferroni line (p < 0.0012): movementResolver.changes 284358 to 247722 (-12.9%, p 0).
- Under 0.05 only: squadPerformance.meanControl 5488.600000000002 to 5539.300000000001 (+0.9%, p 0.0183); fire.hits 5258 to 5867 (+11.6%, p 0.0331).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.986 (gate 1.25)
- the 60 changed records first part at simulated second: min 3, p10 5.1, median 10.575, p90 12, max 16.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2366 | 2508 | 2.3667 | 57 | 36 | 21 | 0.0627 |
| `usKills` | 901 | 981 | 1.3333 | 58 | 33 | 25 | 0.3581 |
| `geKills` | 1465 | 1527 | 1.0333 | 57 | 29 | 28 | 1 |
| `fire.total` | 58298 | 62997 | 78.3167 | 60 | 36 | 24 | 0.155 |
| `fire.hits` | 5258 | 5867 | 10.15 | 57 | 37 | 20 | 0.0331 |
| `retreatSamples` | 122351 | 130921 | 142.8333 | 60 | 33 | 27 | 0.519 |
| `movementResolver.changes` | 284358 | 247722 | -610.6 | 60 | 11 | 49 | 0 |
| `grenades.throws` | 105 | 104 | -0.0167 | 37 | 18 | 19 | 1 |
| `grenades.bursts` | 104 | 104 | 0 | 37 | 18 | 19 | 1 |
| `grenades.wounded` | 42 | 53 | 0.1833 | 21 | 10 | 11 | 1 |
| `grenades.casualties` | 14 | 20 | 0.1 | 15 | 9 | 6 | 0.6072 |
| `grenades.suppressed` | 127 | 142 | 0.25 | 25 | 11 | 14 | 0.69 |
| `grenades.friendlyWounded` | 9 | 3 | -0.1 | 9 | 3 | 6 | 0.5078 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 16 | 29 | 0.2167 | 22 | 16 | 6 | 0.0525 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 4 | 6 | 0.0333 | 9 | 6 | 3 | 0.5078 |
| `loopAlerts.length` | 1971 | 1747 | -3.7333 | 58 | 22 | 36 | 0.0869 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 284 | 283 | -0.0167 | 49 | 21 | 28 | 0.3916 |
| `stallOutcomes.wakes` | 3 | 4 | 0.0167 | 7 | 4 | 3 | 1 |
| `stallOutcomes.repeats` | 2 | 1 | -0.0167 | 3 | 1 | 2 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3468 | 3480 | 0.2 | 60 | 32 | 28 | 0.6989 |
| `recon.contacts` | 893 | 867 | -0.4333 | 56 | 28 | 28 | 1 |
| `recon.noContact` | 832 | 861 | 0.4833 | 49 | 28 | 21 | 0.3916 |
| `recon.timeouts` | 155 | 132 | -0.3833 | 49 | 21 | 28 | 0.3916 |
| `recon.cancelled` | 1523 | 1558 | 0.5833 | 57 | 30 | 27 | 0.7914 |
| `recon.reportsDelivered` | 3910 | 3489 | -7.0167 | 60 | 26 | 34 | 0.3663 |
| `recon.retriggerBlocked` | 1067 | 1097 | 0.5 | 56 | 29 | 27 | 0.8939 |
| `squadPerformance.meanOverall` | 4851.599999999999 | 4851.399999999998 | -0.0033 | 57 | 30 | 27 | 0.7914 |
| `squadPerformance.p10Overall` | 4471.499999999999 | 4470 | -0.025 | 39 | 18 | 21 | 0.7493 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3821.900000000001 | 3809 | -0.215 | 60 | 30 | 30 | 1 |
| `squadPerformance.meanMovement` | 5989.100000000001 | 5989.099999999999 | 0 | 34 | 19 | 15 | 0.6076 |
| `squadPerformance.meanControl` | 5488.600000000002 | 5539.300000000001 | 0.845 | 59 | 39 | 20 | 0.0183 |
| `squadPerformance.meanCohesion` | 5469.299999999997 | 5484.700000000003 | 0.2567 | 59 | 33 | 26 | 0.435 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

887t-fresh-20261209-0049 3 s (timeline) · 887t-fresh-20261209-0003 4.05 s (timeline) · 887t-fresh-20261209-0009 4.05 s (timeline) · 887t-fresh-20261209-0005 5.1 s (timeline) · 887t-fresh-20261209-0012 5.1 s (timeline) · 887t-fresh-20261209-0015 5.1 s (timeline) · 887t-fresh-20261209-0018 5.1 s (timeline) · 887t-fresh-20261209-0021 5.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1943&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1943`); it opens the seed that parts earliest, and the dropdowns choose another.

