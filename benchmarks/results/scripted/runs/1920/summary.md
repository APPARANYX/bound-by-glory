# Benchmark run #1920 · 60 seeds from `882-fresh-20261209` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&orderLifetime=0` · **ON** flags: `strategicInterception=0`
- work/spec005-r5-order-lifetime @ f6fb73d · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48253215605) · build v29-dev

## Verdict

**QUIET: 60 of 60 pairs changed (median first part 569.1 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties +0.0% (p 1)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.991 (gate 1.25)
- the 3 changed records first part at simulated second: min 564.15, p10 564.15, median 569.1, p90 581.1, max 581.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2246 | 2246 | 0 | 0 | 0 | 0 | 1 |
| `usKills` | 959 | 959 | 0 | 0 | 0 | 0 | 1 |
| `geKills` | 1287 | 1287 | 0 | 0 | 0 | 0 | 1 |
| `fire.total` | 68388 | 68388 | 0 | 0 | 0 | 0 | 1 |
| `fire.hits` | 5209 | 5209 | 0 | 0 | 0 | 0 | 1 |
| `retreatSamples` | 101790 | 101793 | 0.05 | 2 | 2 | 0 | 0.5 |
| `movementResolver.changes` | 407843 | 407836 | -0.1167 | 3 | 1 | 2 | 1 |
| `grenades.throws` | 86 | 86 | 0 | 0 | 0 | 0 | 1 |
| `grenades.bursts` | 85 | 85 | 0 | 0 | 0 | 0 | 1 |
| `grenades.wounded` | 50 | 50 | 0 | 0 | 0 | 0 | 1 |
| `grenades.casualties` | 11 | 11 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 103 | 103 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyWounded` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 14 | 14 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 56 | 56 | 0 | 0 | 0 | 0 | 1 |
| `loopAlerts.length` | 2803 | 2803 | 0 | 0 | 0 | 0 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 507 | 507 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.wakes` | 12 | 12 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 5 | 5 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1524 | 1523 | -0.0167 | 1 | 0 | 1 | 1 |
| `recon.contacts` | 92 | 92 | 0 | 0 | 0 | 0 | 1 |
| `recon.noContact` | 977 | 977 | 0 | 0 | 0 | 0 | 1 |
| `recon.timeouts` | 16 | 16 | 0 | 0 | 0 | 0 | 1 |
| `recon.cancelled` | 389 | 389 | 0 | 0 | 0 | 0 | 1 |
| `recon.reportsDelivered` | 367 | 367 | 0 | 0 | 0 | 0 | 1 |
| `recon.retriggerBlocked` | 1296 | 1296 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanOverall` | 4643.299999999999 | 4643.299999999999 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.p10Overall` | 4432.8 | 4432.8 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3435.2000000000007 | 3435.2000000000007 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMovement` | 5973.099999999998 | 5973.099999999998 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanControl` | 5246.9 | 5246.9 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanCohesion` | 5336.200000000001 | 5336.200000000001 | 0 | 0 | 0 | 0 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 3 seeds that part earliest (simulated seconds)

882-fresh-20261209-0043 564.15 s (timeline) · 882-fresh-20261209-0035 569.1 s (timeline) · 882-fresh-20261209-0051 581.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1920&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec005-r5-order-lifetime/ai_flow_live.html?bench=1920&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1920`); it opens the seed that parts earliest, and the dropdowns choose another.

