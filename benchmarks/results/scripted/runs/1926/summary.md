# Benchmark run #1926 · 60 seeds from `885-fresh-20261209` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&orderLifetime=0` · **ON** flags: `strategicInterception=0`
- work/spec005-r5-receipt-rework @ 5e1850c · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48348142938) · build v29-dev

## Verdict

**QUIET: 60 of 60 pairs changed (median first part 584.1 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties +0.0% (p 1)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.998 (gate 1.25)
- the 1 changed records first part at simulated second: min 584.1, p10 584.1, median 584.1, p90 584.1, max 584.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2229 | 2229 | 0 | 0 | 0 | 0 | 1 |
| `usKills` | 973 | 973 | 0 | 0 | 0 | 0 | 1 |
| `geKills` | 1256 | 1256 | 0 | 0 | 0 | 0 | 1 |
| `fire.total` | 69787 | 69787 | 0 | 0 | 0 | 0 | 1 |
| `fire.hits` | 5030 | 5030 | 0 | 0 | 0 | 0 | 1 |
| `retreatSamples` | 97873 | 97873 | 0 | 0 | 0 | 0 | 1 |
| `movementResolver.changes` | 404636 | 404640 | 0.0667 | 1 | 1 | 0 | 1 |
| `grenades.throws` | 128 | 128 | 0 | 0 | 0 | 0 | 1 |
| `grenades.bursts` | 126 | 126 | 0 | 0 | 0 | 0 | 1 |
| `grenades.wounded` | 82 | 82 | 0 | 0 | 0 | 0 | 1 |
| `grenades.casualties` | 30 | 30 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 183 | 183 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyWounded` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 28 | 28 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 3 | 3 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 43 | 43 | 0 | 0 | 0 | 0 | 1 |
| `loopAlerts.length` | 2713 | 2713 | 0 | 0 | 0 | 0 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 382 | 382 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.wakes` | 10 | 10 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 5 | 5 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 3 | 3 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 19 | 19 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 3 | 3 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 19 | 19 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1508 | 1508 | 0 | 0 | 0 | 0 | 1 |
| `recon.contacts` | 117 | 117 | 0 | 0 | 0 | 0 | 1 |
| `recon.noContact` | 946 | 946 | 0 | 0 | 0 | 0 | 1 |
| `recon.timeouts` | 11 | 11 | 0 | 0 | 0 | 0 | 1 |
| `recon.cancelled` | 390 | 390 | 0 | 0 | 0 | 0 | 1 |
| `recon.reportsDelivered` | 521 | 521 | 0 | 0 | 0 | 0 | 1 |
| `recon.retriggerBlocked` | 1279 | 1279 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanOverall` | 4656.300000000001 | 4656.300000000001 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.p10Overall` | 4443.900000000001 | 4443.900000000001 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3451.3999999999996 | 3451.3999999999996 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMovement` | 5972.699999999999 | 5972.699999999999 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanControl` | 5277.799999999999 | 5277.799999999999 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanCohesion` | 5381.7 | 5381.7 | 0 | 0 | 0 | 0 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 1 seed that part earliest (simulated seconds)

885-fresh-20261209-0011 584.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1926&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec005-r5-receipt-rework/ai_flow_live.html?bench=1926&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1926`); it opens the seed that parts earliest, and the dropdowns choose another.

