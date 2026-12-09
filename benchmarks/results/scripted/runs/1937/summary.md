# Benchmark run #1937 · 60 seeds from `887t-fresh-20261209` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&stableStandDown=0` · **ON** flags: `strategicInterception=0`
- work/spec005-r4-rollback-order @ 8c4430c · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48422900706) · build v29-dev

## Verdict

**MOVED: 60 of 60 pairs changed (median first part 6 s); 6 of 42 counters under p 0.05 (about 2.1 by chance), 1 under 0.0012; casualties +2.5% (p 0.5118)**

- Clears the Bonferroni line (p < 0.0012): movementResolver.changes 311469 to 356693 (+14.5%, p 0).
- Under 0.05 only: recon.orders 3761 to 3393 (-9.8%, p 0.0032); recon.contacts 1025 to 875 (-14.6%, p 0.0163); recon.reportsDelivered 4221 to 3626 (-14.1%, p 0.0163); recon.retriggerBlocked 1093 to 1021 (-6.6%, p 0.0222); loopAlerts.length 1869 to 2131 (+14.0%, p 0.0479).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.979 (gate 1.25)
- the 60 changed records first part at simulated second: min 3, p10 5.1, median 6, p90 6, max 11.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2147 | 2201 | 0.9 | 58 | 32 | 26 | 0.5118 |
| `usKills` | 826 | 818 | -0.1333 | 55 | 27 | 28 | 1 |
| `geKills` | 1321 | 1383 | 1.0333 | 55 | 30 | 25 | 0.5901 |
| `fire.total` | 57693 | 59092 | 23.3167 | 60 | 36 | 24 | 0.155 |
| `fire.hits` | 4849 | 4948 | 1.65 | 59 | 32 | 27 | 0.6029 |
| `retreatSamples` | 105173 | 106194 | 17.0167 | 60 | 34 | 26 | 0.3663 |
| `movementResolver.changes` | 311469 | 356693 | 753.7333 | 60 | 53 | 7 | 0 |
| `grenades.throws` | 137 | 107 | -0.5 | 32 | 15 | 17 | 0.8601 |
| `grenades.bursts` | 137 | 106 | -0.5167 | 31 | 14 | 17 | 0.7201 |
| `grenades.wounded` | 64 | 43 | -0.35 | 18 | 7 | 11 | 0.4807 |
| `grenades.casualties` | 29 | 14 | -0.25 | 13 | 3 | 10 | 0.0923 |
| `grenades.suppressed` | 183 | 111 | -1.2 | 23 | 8 | 15 | 0.21 |
| `grenades.friendlyWounded` | 4 | 4 | 0 | 3 | 1 | 2 | 1 |
| `grenades.friendlyCasualties` | 2 | 1 | -0.0167 | 3 | 1 | 2 | 1 |
| `grenades.aborted` | 17 | 20 | 0.05 | 21 | 10 | 11 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 6 | 11 | 0.0833 | 10 | 6 | 4 | 0.7539 |
| `loopAlerts.length` | 1869 | 2131 | 4.3667 | 58 | 37 | 21 | 0.0479 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 362 | 353 | -0.15 | 55 | 28 | 27 | 1 |
| `stallOutcomes.wakes` | 3 | 5 | 0.0333 | 8 | 5 | 3 | 0.7266 |
| `stallOutcomes.repeats` | 2 | 0 | -0.0333 | 2 | 0 | 2 | 0.5 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3761 | 3393 | -6.1333 | 57 | 17 | 40 | 0.0032 |
| `recon.contacts` | 1025 | 875 | -2.5 | 57 | 19 | 38 | 0.0163 |
| `recon.noContact` | 814 | 794 | -0.3333 | 50 | 23 | 27 | 0.6718 |
| `recon.timeouts` | 120 | 133 | 0.2167 | 39 | 19 | 20 | 1 |
| `recon.cancelled` | 1709 | 1528 | -3.0167 | 56 | 23 | 33 | 0.2288 |
| `recon.reportsDelivered` | 4221 | 3626 | -9.9167 | 57 | 19 | 38 | 0.0163 |
| `recon.retriggerBlocked` | 1093 | 1021 | -1.2 | 56 | 19 | 37 | 0.0222 |
| `squadPerformance.meanOverall` | 4847.000000000001 | 4834.500000000002 | -0.2083 | 56 | 22 | 34 | 0.1409 |
| `squadPerformance.p10Overall` | 4462.4 | 4457.4 | -0.0833 | 34 | 14 | 20 | 0.3915 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3841.5999999999985 | 3838.7000000000003 | -0.0483 | 60 | 31 | 29 | 0.8974 |
| `squadPerformance.meanMovement` | 5987.500000000004 | 5986.700000000002 | -0.0133 | 36 | 14 | 22 | 0.243 |
| `squadPerformance.meanControl` | 5495.000000000001 | 5464.8 | -0.5033 | 60 | 23 | 37 | 0.0925 |
| `squadPerformance.meanCohesion` | 5343.500000000002 | 5336.500000000002 | -0.1167 | 58 | 26 | 32 | 0.5118 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

887t-fresh-20261209-0049 3 s (timeline) · 887t-fresh-20261209-0003 4.05 s (timeline) · 887t-fresh-20261209-0009 4.05 s (timeline) · 887t-fresh-20261209-0005 5.1 s (timeline) · 887t-fresh-20261209-0011 5.1 s (timeline) · 887t-fresh-20261209-0012 5.1 s (timeline) · 887t-fresh-20261209-0015 5.1 s (timeline) · 887t-fresh-20261209-0018 5.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1937&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec005-r4-rollback-order/ai_flow_live.html?bench=1937&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1937`); it opens the seed that parts earliest, and the dropdowns choose another.

