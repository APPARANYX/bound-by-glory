# Benchmark run #1928 · 60 seeds from `885-fresh-20261209` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&orderLifetime=0` · **ON** flags: `strategicInterception=0`
- work/spec005-r5-receipt-rework @ 5e1850c · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48348178858) · build v29-dev

## Verdict

**QUIET: 60 of 60 pairs changed (median first part 508.575 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties +0.0% (p 1)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.967 (gate 1.25)
- the 2 changed records first part at simulated second: min 474.15, p10 474.15, median 508.575, p90 543, max 543

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2180 | 2180 | 0 | 0 | 0 | 0 | 1 |
| `usKills` | 897 | 897 | 0 | 0 | 0 | 0 | 1 |
| `geKills` | 1283 | 1283 | 0 | 0 | 0 | 0 | 1 |
| `fire.total` | 66769 | 66769 | 0 | 0 | 0 | 0 | 1 |
| `fire.hits` | 4892 | 4892 | 0 | 0 | 0 | 0 | 1 |
| `retreatSamples` | 117772 | 117772 | 0 | 0 | 0 | 0 | 1 |
| `movementResolver.changes` | 302506 | 302520 | 0.2333 | 1 | 1 | 0 | 1 |
| `grenades.throws` | 89 | 89 | 0 | 0 | 0 | 0 | 1 |
| `grenades.bursts` | 89 | 89 | 0 | 0 | 0 | 0 | 1 |
| `grenades.wounded` | 62 | 62 | 0 | 0 | 0 | 0 | 1 |
| `grenades.casualties` | 25 | 25 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 133 | 133 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyWounded` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 15 | 15 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 11 | 11 | 0 | 0 | 0 | 0 | 1 |
| `loopAlerts.length` | 1770 | 1770 | 0 | 0 | 0 | 0 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 351 | 351 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.wakes` | 11 | 11 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 4 | 4 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3311 | 3311 | 0 | 0 | 0 | 0 | 1 |
| `recon.contacts` | 805 | 805 | 0 | 0 | 0 | 0 | 1 |
| `recon.noContact` | 850 | 850 | 0 | 0 | 0 | 0 | 1 |
| `recon.timeouts` | 126 | 126 | 0 | 0 | 0 | 0 | 1 |
| `recon.cancelled` | 1462 | 1462 | 0 | 0 | 0 | 0 | 1 |
| `recon.reportsDelivered` | 3314 | 3314 | 0 | 0 | 0 | 0 | 1 |
| `recon.retriggerBlocked` | 1019 | 1019 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanOverall` | 4837.2 | 4837.2 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.p10Overall` | 4470.9 | 4470.9 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3772.5 | 3772.5 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMovement` | 5987.600000000002 | 5987.600000000002 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanControl` | 5551.000000000002 | 5551.000000000002 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanCohesion` | 5387.9 | 5387.9 | 0 | 0 | 0 | 0 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 2 seeds that part earliest (simulated seconds)

885-fresh-20261209-0018 474.15 s (timeline) · 885-fresh-20261209-0054 543 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1928&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec005-r5-receipt-rework/ai_flow_live.html?bench=1928&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1928`); it opens the seed that parts earliest, and the dropdowns choose another.

