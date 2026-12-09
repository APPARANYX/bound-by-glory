# Benchmark run #1921 · 60 seeds from `882-fresh-20261209` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&orderLifetime=0` · **ON** flags: `strategicInterception=0`
- work/spec005-r5-order-lifetime @ f6fb73d · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48253230419) · build v29-dev

## Verdict

**QUIET: 60 of 60 pairs changed; 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties +0.0% (p 1)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.006 (gate 1.25)
- no record has a timeline or stress series that parts

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2179 | 2179 | 0 | 0 | 0 | 0 | 1 |
| `usKills` | 1054 | 1054 | 0 | 0 | 0 | 0 | 1 |
| `geKills` | 1125 | 1125 | 0 | 0 | 0 | 0 | 1 |
| `fire.total` | 69707 | 69707 | 0 | 0 | 0 | 0 | 1 |
| `fire.hits` | 5130 | 5130 | 0 | 0 | 0 | 0 | 1 |
| `retreatSamples` | 118066 | 118066 | 0 | 0 | 0 | 0 | 1 |
| `movementResolver.changes` | 308899 | 308899 | 0 | 0 | 0 | 0 | 1 |
| `grenades.throws` | 107 | 107 | 0 | 0 | 0 | 0 | 1 |
| `grenades.bursts` | 107 | 107 | 0 | 0 | 0 | 0 | 1 |
| `grenades.wounded` | 61 | 61 | 0 | 0 | 0 | 0 | 1 |
| `grenades.casualties` | 18 | 18 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 124 | 124 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyWounded` | 6 | 6 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 17 | 17 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 18 | 18 | 0 | 0 | 0 | 0 | 1 |
| `loopAlerts.length` | 1876 | 1876 | 0 | 0 | 0 | 0 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 356 | 356 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.wakes` | 10 | 10 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3185 | 3185 | 0 | 0 | 0 | 0 | 1 |
| `recon.contacts` | 783 | 783 | 0 | 0 | 0 | 0 | 1 |
| `recon.noContact` | 802 | 802 | 0 | 0 | 0 | 0 | 1 |
| `recon.timeouts` | 107 | 107 | 0 | 0 | 0 | 0 | 1 |
| `recon.cancelled` | 1439 | 1439 | 0 | 0 | 0 | 0 | 1 |
| `recon.reportsDelivered` | 3061 | 3061 | 0 | 0 | 0 | 0 | 1 |
| `recon.retriggerBlocked` | 1007 | 1007 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanOverall` | 4841.800000000001 | 4841.800000000001 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.p10Overall` | 4466.799999999999 | 4466.799999999999 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3776.500000000001 | 3776.500000000001 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMovement` | 5987.600000000002 | 5987.600000000002 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanControl` | 5551.4000000000015 | 5551.4000000000015 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanCohesion` | 5446.4000000000015 | 5446.4000000000015 | 0 | 0 | 0 | 0 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

882-fresh-20261209-0001 (identical) · 882-fresh-20261209-0002 (identical) · 882-fresh-20261209-0003 (identical) · 882-fresh-20261209-0004 (identical) · 882-fresh-20261209-0005 (identical) · 882-fresh-20261209-0006 (identical) · 882-fresh-20261209-0007 (identical) · 882-fresh-20261209-0008 (identical)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1921&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec005-r5-order-lifetime/ai_flow_live.html?bench=1921&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1921`); it opens the seed that parts earliest, and the dropdowns choose another.

