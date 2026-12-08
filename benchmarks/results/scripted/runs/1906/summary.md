# Benchmark run #1906 · 60 seeds from `pr866-flags` (us-defend), windows `0+600`

- **OFF** flags: `suppressionMuzzleCover=0&grenadeRifleRecovery=0` · **ON** flags: `none`
- work/spec004-soldier-lab @ 20f87b0 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/47974506517) · build v29-dev

## Verdict

**WEAK: 18 of 60 pairs changed (median first part 344.025 s); 2 of 42 counters under p 0.05 (about 2.1 by chance); casualties -3.2% (p 0.3877)**

- Under 0.05 only: timeline.stalledSamples 2122 to 2530 (+19.2%, p 0.0313); timeline.stalledSamplesRepeated 2122 to 2530 (+19.2%, p 0.0313).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **42** · runtime errors off 0 / on 0 · wall time on/off x0.985 (gate 1.25)
- the 14 changed records first part at simulated second: min 235.05, p10 241.05, median 344.025, p90 528, max 564

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 1070 | 1036 | -0.5667 | 12 | 4 | 8 | 0.3877 |
| `usKills` | 503 | 464 | -0.65 | 10 | 3 | 7 | 0.3438 |
| `geKills` | 567 | 572 | 0.0833 | 12 | 5 | 7 | 0.7744 |
| `fire.total` | 35356 | 34956 | -6.6667 | 12 | 6 | 6 | 1 |
| `fire.hits` | 2301 | 2230 | -1.1833 | 12 | 3 | 9 | 0.146 |
| `retreatSamples` | 47142 | 46624 | -8.6333 | 12 | 3 | 9 | 0.146 |
| `movementResolver.changes` | 102702 | 103413 | 11.85 | 13 | 6 | 7 | 1 |
| `grenades.throws` | 22 | 19 | -0.05 | 7 | 4 | 3 | 1 |
| `grenades.bursts` | 21 | 17 | -0.0667 | 6 | 3 | 3 | 1 |
| `grenades.wounded` | 0 | 1 | 0.0167 | 1 | 1 | 0 | 1 |
| `grenades.casualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 6 | 9 | 0.05 | 2 | 2 | 0 | 0.5 |
| `grenades.friendlyWounded` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 110 | 128 | 0.3 | 6 | 5 | 1 | 0.2188 |
| `routeStalls.length` | 11 | 10 | -0.0167 | 1 | 0 | 1 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 88 | 88 | 0 | 3 | 2 | 1 | 1 |
| `loopAlerts.length` | 1134 | 1119 | -0.25 | 14 | 6 | 8 | 0.7905 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 213 | 226 | 0.2167 | 9 | 7 | 2 | 0.1797 |
| `stallOutcomes.wakes` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 141 | 162 | 0.35 | 6 | 5 | 1 | 0.2188 |
| `timeline.stalledSamples` | 2122 | 2530 | 6.8 | 6 | 6 | 0 | 0.0313 |
| `timeline.stalledOnsetsRepeated` | 141 | 162 | 0.35 | 6 | 5 | 1 | 0.2188 |
| `timeline.stalledSamplesRepeated` | 2122 | 2530 | 6.8 | 6 | 6 | 0 | 0.0313 |
| `recon.orders` | 1518 | 1527 | 0.15 | 11 | 7 | 4 | 0.5488 |
| `recon.contacts` | 239 | 233 | -0.1 | 10 | 3 | 7 | 0.3438 |
| `recon.noContact` | 398 | 396 | -0.0333 | 8 | 2 | 6 | 0.2891 |
| `recon.timeouts` | 256 | 250 | -0.1 | 6 | 2 | 4 | 0.6875 |
| `recon.cancelled` | 562 | 582 | 0.3333 | 11 | 9 | 2 | 0.0654 |
| `recon.reportsDelivered` | 1208 | 1159 | -0.8167 | 11 | 2 | 9 | 0.0654 |
| `recon.retriggerBlocked` | 722 | 733 | 0.1833 | 8 | 5 | 3 | 0.7266 |
| `squadPerformance.meanOverall` | 5066.500000000001 | 5073.400000000002 | 0.115 | 13 | 6 | 7 | 1 |
| `squadPerformance.p10Overall` | 4544 | 4553.999999999999 | 0.1667 | 6 | 4 | 2 | 0.6875 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 4186.099999999999 | 4202.0999999999985 | 0.2667 | 13 | 7 | 6 | 1 |
| `squadPerformance.meanMovement` | 5877.300000000002 | 5868.500000000001 | -0.1467 | 8 | 1 | 7 | 0.0703 |
| `squadPerformance.meanControl` | 5564.6 | 5563.099999999999 | -0.025 | 13 | 8 | 5 | 0.5811 |
| `squadPerformance.meanCohesion` | 5727.800000000001 | 5721.200000000001 | -0.11 | 13 | 4 | 9 | 0.2668 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

pr866-flags-0046 235.05 s (timeline) · pr866-flags-0035 241.05 s (stress) · pr866-flags-0019 250.05 s (timeline) · pr866-flags-0059 294 s (timeline) · pr866-flags-0008 302.1 s (stress) · pr866-flags-0017 320.1 s (timeline) · pr866-flags-0005 336 s (timeline) · pr866-flags-0007 352.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1906&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec004-soldier-lab/ai_flow_live.html?bench=1906&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1906`); it opens the seed that parts earliest, and the dropdowns choose another.

