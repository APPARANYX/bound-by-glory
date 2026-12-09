# Benchmark run #1927 · 60 seeds from `885-fresh-20261209` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&orderLifetime=0` · **ON** flags: `strategicInterception=0`
- work/spec005-r5-receipt-rework @ 5e1850c · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48348166948) · build v29-dev

## Verdict

**QUIET: 60 of 60 pairs changed (median first part 586.125 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties +0.1% (p 1)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.992 (gate 1.25)
- the 2 changed records first part at simulated second: min 573.15, p10 573.15, median 586.125, p90 599.1, max 599.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2133 | 2135 | 0.0333 | 1 | 1 | 0 | 1 |
| `usKills` | 1081 | 1083 | 0.0333 | 1 | 1 | 0 | 1 |
| `geKills` | 1052 | 1052 | 0 | 0 | 0 | 0 | 1 |
| `fire.total` | 68823 | 68810 | -0.2167 | 1 | 0 | 1 | 1 |
| `fire.hits` | 4935 | 4935 | 0 | 0 | 0 | 0 | 1 |
| `retreatSamples` | 119902 | 119902 | 0 | 0 | 0 | 0 | 1 |
| `movementResolver.changes` | 304470 | 304471 | 0.0167 | 2 | 1 | 1 | 1 |
| `grenades.throws` | 121 | 121 | 0 | 0 | 0 | 0 | 1 |
| `grenades.bursts` | 120 | 120 | 0 | 0 | 0 | 0 | 1 |
| `grenades.wounded` | 70 | 70 | 0 | 0 | 0 | 0 | 1 |
| `grenades.casualties` | 21 | 21 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 193 | 193 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyWounded` | 5 | 5 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 13 | 13 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 16 | 16 | 0 | 0 | 0 | 0 | 1 |
| `loopAlerts.length` | 1961 | 1960 | -0.0167 | 1 | 0 | 1 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 324 | 324 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.wakes` | 9 | 9 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3346 | 3346 | 0 | 0 | 0 | 0 | 1 |
| `recon.contacts` | 912 | 912 | 0 | 0 | 0 | 0 | 1 |
| `recon.noContact` | 885 | 885 | 0 | 0 | 0 | 0 | 1 |
| `recon.timeouts` | 90 | 90 | 0 | 0 | 0 | 0 | 1 |
| `recon.cancelled` | 1394 | 1394 | 0 | 0 | 0 | 0 | 1 |
| `recon.reportsDelivered` | 3585 | 3585 | 0 | 0 | 0 | 0 | 1 |
| `recon.retriggerBlocked` | 1027 | 1027 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanOverall` | 4844.599999999999 | 4844.5 | -0.0017 | 1 | 0 | 1 | 1 |
| `squadPerformance.p10Overall` | 4472.799999999999 | 4472.799999999999 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3777.699999999999 | 3777.5999999999995 | -0.0017 | 1 | 0 | 1 | 1 |
| `squadPerformance.meanMovement` | 5987.100000000003 | 5987.100000000003 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanControl` | 5558.899999999999 | 5558.899999999999 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanCohesion` | 5405.499999999999 | 5405.499999999999 | 0 | 0 | 0 | 0 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 2 seeds that part earliest (simulated seconds)

885-fresh-20261209-0032 573.15 s (timeline) · 885-fresh-20261209-0022 599.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1927&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec005-r5-receipt-rework/ai_flow_live.html?bench=1927&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1927`); it opens the seed that parts earliest, and the dropdowns choose another.

