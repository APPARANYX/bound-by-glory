# Benchmark run #1978 · 60 seeds from `917-fresh-20261211` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&survivalReception=0` · **ON** flags: `strategicInterception=0`
- claude/s3-b2-survival-reception @ b8b83d9 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48928014698) · build v29-dev

## Verdict

**QUIET: 19 of 19 pairs changed (median first part 249 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties -4.0% (p 1)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **19** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.989 (gate 1.25)
- the 19 changed records first part at simulated second: min 203.1, p10 204, median 249, p90 286.05, max 291

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 778 | 747 | -1.6316 | 18 | 9 | 9 | 1 |
| `usKills` | 359 | 332 | -1.4211 | 17 | 8 | 9 | 1 |
| `geKills` | 419 | 415 | -0.2105 | 16 | 9 | 7 | 0.8036 |
| `fire.total` | 22161 | 20549 | -84.8421 | 19 | 9 | 10 | 1 |
| `fire.hits` | 1833 | 1801 | -1.6842 | 18 | 8 | 10 | 0.8145 |
| `retreatSamples` | 41782 | 38575 | -168.7895 | 18 | 7 | 11 | 0.4807 |
| `movementResolver.changes` | 85938 | 86403 | 24.4737 | 19 | 11 | 8 | 0.6476 |
| `grenades.throws` | 16 | 21 | 0.2632 | 8 | 4 | 4 | 1 |
| `grenades.bursts` | 16 | 21 | 0.2632 | 8 | 4 | 4 | 1 |
| `grenades.wounded` | 3 | 9 | 0.3158 | 4 | 4 | 0 | 0.125 |
| `grenades.casualties` | 2 | 2 | 0 | 2 | 1 | 1 | 1 |
| `grenades.suppressed` | 10 | 21 | 0.5789 | 3 | 2 | 1 | 1 |
| `grenades.friendlyWounded` | 0 | 1 | 0.0526 | 1 | 1 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 1 | 0.0526 | 1 | 1 | 0 | 1 |
| `grenades.aborted` | 1 | 1 | 0 | 2 | 1 | 1 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 20 | 18 | -0.1053 | 13 | 6 | 7 | 1 |
| `loopAlerts.length` | 768 | 683 | -4.4737 | 18 | 7 | 11 | 0.4807 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 173 | 130 | -2.2632 | 16 | 4 | 12 | 0.0768 |
| `stallOutcomes.wakes` | 9 | 6 | -0.1579 | 6 | 3 | 3 | 1 |
| `stallOutcomes.repeats` | 6 | 5 | -0.0526 | 5 | 2 | 3 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 516 | 533 | 0.8947 | 17 | 11 | 6 | 0.3323 |
| `recon.contacts` | 48 | 39 | -0.4737 | 17 | 6 | 11 | 0.3323 |
| `recon.noContact` | 291 | 303 | 0.6316 | 16 | 11 | 5 | 0.2101 |
| `recon.timeouts` | 4 | 6 | 0.1053 | 5 | 3 | 2 | 1 |
| `recon.cancelled` | 162 | 172 | 0.5263 | 12 | 8 | 4 | 0.3877 |
| `recon.reportsDelivered` | 245 | 179 | -3.4737 | 17 | 7 | 10 | 0.6291 |
| `recon.retriggerBlocked` | 422 | 425 | 0.1579 | 17 | 11 | 6 | 0.3323 |
| `squadPerformance.meanOverall` | 1487.3999999999999 | 1495.3000000000002 | 0.4158 | 18 | 12 | 6 | 0.2379 |
| `squadPerformance.p10Overall` | 1422.4999999999998 | 1425.8000000000002 | 0.1737 | 10 | 5 | 5 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1086.5 | 1105.1000000000001 | 0.9789 | 17 | 9 | 8 | 1 |
| `squadPerformance.meanMovement` | 1894.1999999999998 | 1894.2999999999997 | 0.0053 | 11 | 5 | 6 | 1 |
| `squadPerformance.meanControl` | 1700.9999999999998 | 1703.6 | 0.1368 | 18 | 9 | 9 | 1 |
| `squadPerformance.meanCohesion` | 1745.6999999999998 | 1751.7 | 0.3158 | 16 | 9 | 7 | 0.8036 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

917-fresh-20261211-0020 203.1 s (timeline) · 917-fresh-20261211-0019 204 s (timeline) · 917-fresh-20261211-0010 216 s (stress) · 917-fresh-20261211-0016 224.1 s (timeline) · 917-fresh-20261211-0012 227.1 s (timeline) · 917-fresh-20261211-0017 230.1 s (timeline) · 917-fresh-20261211-0015 237 s (timeline) · 917-fresh-20261211-0018 242.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1978&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1978`); it opens the seed that parts earliest, and the dropdowns choose another.

