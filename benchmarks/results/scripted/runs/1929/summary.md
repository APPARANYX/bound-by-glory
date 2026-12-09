# Benchmark run #1929 · 60 seeds from `887-fresh-20261209` (meeting), windows `0+600`

- **OFF** flags: `stableStandDown=0` · **ON** flags: `none`
- work/spec005-r4-review-fixes @ c18301c · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48382697855) · build v29-dev

## Verdict

**MOVED: 60 of 60 pairs changed (median first part 183 s); 3 of 42 counters under p 0.05 (about 2.1 by chance), 2 under 0.0012; casualties +5.2% (p 0.2976)**

- Clears the Bonferroni line (p < 0.0012): fire.total 56059 to 37179 (-33.7%, p 0); movementResolver.changes 120147 to 158044 (+31.5%, p 0).
- Under 0.05 only: usKills 528 to 629 (+19.1%, p 0.0402).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.973 (gate 1.25)
- the 60 changed records first part at simulated second: min 6, p10 51, median 183, p90 211.05, max 239.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 1321 | 1390 | 1.15 | 59 | 34 | 25 | 0.2976 |
| `usKills` | 528 | 629 | 1.6833 | 54 | 35 | 19 | 0.0402 |
| `geKills` | 793 | 761 | -0.5333 | 58 | 30 | 28 | 0.8957 |
| `fire.total` | 56059 | 37179 | -314.6667 | 60 | 14 | 46 | 0 |
| `fire.hits` | 3195 | 3268 | 1.2167 | 58 | 34 | 24 | 0.237 |
| `retreatSamples` | 58101 | 60450 | 39.15 | 60 | 31 | 29 | 0.8974 |
| `movementResolver.changes` | 120147 | 158044 | 631.6167 | 60 | 53 | 7 | 0 |
| `grenades.throws` | 24 | 21 | -0.05 | 7 | 3 | 4 | 1 |
| `grenades.bursts` | 22 | 21 | -0.0167 | 7 | 4 | 3 | 1 |
| `grenades.wounded` | 14 | 14 | 0 | 4 | 2 | 2 | 1 |
| `grenades.casualties` | 3 | 6 | 0.05 | 2 | 1 | 1 | 1 |
| `grenades.suppressed` | 33 | 45 | 0.2 | 6 | 4 | 2 | 0.6875 |
| `grenades.friendlyWounded` | 1 | 0 | -0.0167 | 1 | 0 | 1 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 5 | 4 | -0.0167 | 4 | 2 | 2 | 1 |
| `movementStalls.length` | 45 | 47 | 0.0333 | 17 | 10 | 7 | 0.6291 |
| `routeStalls.length` | 93 | 96 | 0.05 | 6 | 4 | 2 | 0.6875 |
| `targetlessStalls.length` | 2 | 1 | -0.0167 | 3 | 1 | 2 | 1 |
| `vacantObjectiveStalls.length` | 99 | 104 | 0.0833 | 39 | 21 | 18 | 0.7493 |
| `loopAlerts.length` | 1155 | 1250 | 1.5833 | 56 | 31 | 25 | 0.5044 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 177 | 183 | 0.1 | 32 | 17 | 15 | 0.8601 |
| `stallOutcomes.wakes` | 2 | 0 | -0.0333 | 2 | 0 | 2 | 0.5 |
| `stallOutcomes.repeats` | 2 | 0 | -0.0333 | 2 | 0 | 2 | 0.5 |
| `timeline.stalledOnsets` | 54 | 55 | 0.0167 | 20 | 10 | 10 | 1 |
| `timeline.stalledSamples` | 6739 | 7065 | 5.4333 | 21 | 13 | 8 | 0.3833 |
| `timeline.stalledOnsetsRepeated` | 54 | 55 | 0.0167 | 20 | 10 | 10 | 1 |
| `timeline.stalledSamplesRepeated` | 6739 | 7065 | 5.4333 | 21 | 13 | 8 | 0.3833 |
| `recon.orders` | 1253 | 1216 | -0.6167 | 56 | 28 | 28 | 1 |
| `recon.contacts` | 223 | 193 | -0.5 | 52 | 22 | 30 | 0.3317 |
| `recon.noContact` | 244 | 257 | 0.2167 | 46 | 27 | 19 | 0.302 |
| `recon.timeouts` | 200 | 202 | 0.0333 | 32 | 15 | 17 | 0.8601 |
| `recon.cancelled` | 490 | 498 | 0.1333 | 52 | 27 | 25 | 0.8899 |
| `recon.reportsDelivered` | 970 | 947 | -0.3833 | 54 | 24 | 30 | 0.4966 |
| `recon.retriggerBlocked` | 590 | 612 | 0.3667 | 53 | 30 | 23 | 0.4101 |
| `squadPerformance.meanOverall` | 4944.300000000001 | 4940.9 | -0.0567 | 59 | 31 | 28 | 0.7948 |
| `squadPerformance.p10Overall` | 4472.8 | 4475.099999999999 | 0.0383 | 35 | 16 | 19 | 0.7359 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3778.4 | 3797.099999999999 | 0.3117 | 60 | 30 | 30 | 1 |
| `squadPerformance.meanMovement` | 5875.700000000001 | 5870.5 | -0.0867 | 56 | 26 | 30 | 0.6889 |
| `squadPerformance.meanControl` | 5617.600000000001 | 5596 | -0.36 | 59 | 28 | 31 | 0.7948 |
| `squadPerformance.meanCohesion` | 5853.4 | 5824.8 | -0.4767 | 60 | 25 | 35 | 0.2451 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

887-fresh-20261209-0030 6 s (timeline) · 887-fresh-20261209-0056 6 s (timeline) · 887-fresh-20261209-0038 48 s (timeline) · 887-fresh-20261209-0028 50.1 s (timeline) · 887-fresh-20261209-0051 50.1 s (timeline) · 887-fresh-20261209-0020 51 s (timeline) · 887-fresh-20261209-0036 158.1 s (timeline) · 887-fresh-20261209-0045 158.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1929&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec005-r4-review-fixes/ai_flow_live.html?bench=1929&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1929`); it opens the seed that parts earliest, and the dropdowns choose another.

