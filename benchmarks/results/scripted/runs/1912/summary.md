# Benchmark run #1912 · 60 seeds from `spec004-866-retest-b8ac` (ge-defend), windows `0+600`

- **OFF** flags: `suppressionMuzzleCover=0&grenadeRifleRecovery=0` · **ON** flags: `none`
- work/spec004-soldier-lab @ b8ac2d9 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48055600157) · build v29-dev

## Verdict

**QUIET: 5 of 19 pairs changed (median first part 374.1 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties -5.1% (p 1)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **19** pairs (unpaired: off 0, on 0) · identical in every field: **14** · runtime errors off 0 / on 0 · wall time on/off x0.991 (gate 1.25)
- the 5 changed records first part at simulated second: min 246, p10 246, median 374.1, p90 599.1, max 599.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 372 | 353 | -1 | 3 | 1 | 2 | 1 |
| `usKills` | 147 | 125 | -1.1579 | 2 | 0 | 2 | 0.5 |
| `geKills` | 225 | 228 | 0.1579 | 3 | 2 | 1 | 1 |
| `fire.total` | 15014 | 14434 | -30.5263 | 5 | 0 | 5 | 0.0625 |
| `fire.hits` | 774 | 706 | -3.5789 | 4 | 0 | 4 | 0.125 |
| `retreatSamples` | 19144 | 18743 | -21.1053 | 3 | 1 | 2 | 1 |
| `movementResolver.changes` | 36217 | 35977 | -12.6316 | 5 | 3 | 2 | 1 |
| `grenades.throws` | 4 | 1 | -0.1579 | 3 | 0 | 3 | 0.25 |
| `grenades.bursts` | 4 | 1 | -0.1579 | 3 | 0 | 3 | 0.25 |
| `grenades.wounded` | 1 | 0 | -0.0526 | 1 | 0 | 1 | 1 |
| `grenades.casualties` | 1 | 0 | -0.0526 | 1 | 0 | 1 | 1 |
| `grenades.suppressed` | 4 | 0 | -0.2105 | 2 | 0 | 2 | 0.5 |
| `grenades.friendlyWounded` | 1 | 0 | -0.0526 | 1 | 0 | 1 | 1 |
| `grenades.friendlyCasualties` | 1 | 0 | -0.0526 | 1 | 0 | 1 | 1 |
| `grenades.aborted` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 18 | 25 | 0.3684 | 2 | 2 | 0 | 0.5 |
| `routeStalls.length` | 4 | 4 | 0 | 2 | 1 | 1 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 15 | 18 | 0.1579 | 2 | 2 | 0 | 0.5 |
| `loopAlerts.length` | 341 | 334 | -0.3684 | 2 | 0 | 2 | 0.5 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 52 | 53 | 0.0526 | 1 | 1 | 0 | 1 |
| `stallOutcomes.wakes` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 24 | 34 | 0.5263 | 2 | 2 | 0 | 0.5 |
| `timeline.stalledSamples` | 155 | 206 | 2.6842 | 2 | 2 | 0 | 0.5 |
| `timeline.stalledOnsetsRepeated` | 24 | 34 | 0.5263 | 2 | 2 | 0 | 0.5 |
| `timeline.stalledSamplesRepeated` | 155 | 206 | 2.6842 | 2 | 2 | 0 | 0.5 |
| `recon.orders` | 427 | 439 | 0.6316 | 3 | 2 | 1 | 1 |
| `recon.contacts` | 71 | 74 | 0.1579 | 2 | 2 | 0 | 0.5 |
| `recon.noContact` | 110 | 110 | 0 | 0 | 0 | 0 | 1 |
| `recon.timeouts` | 78 | 77 | -0.0526 | 1 | 0 | 1 | 1 |
| `recon.cancelled` | 156 | 165 | 0.4737 | 2 | 2 | 0 | 0.5 |
| `recon.reportsDelivered` | 328 | 350 | 1.1579 | 3 | 3 | 0 | 0.25 |
| `recon.retriggerBlocked` | 192 | 198 | 0.3158 | 2 | 2 | 0 | 0.5 |
| `squadPerformance.meanOverall` | 1595.7 | 1595.9 | 0.0105 | 4 | 3 | 1 | 0.625 |
| `squadPerformance.p10Overall` | 1429.2 | 1431.3 | 0.1105 | 1 | 1 | 0 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1311.8999999999999 | 1310.6 | -0.0684 | 3 | 1 | 2 | 1 |
| `squadPerformance.meanMovement` | 1869.1 | 1866.6999999999998 | -0.1263 | 2 | 0 | 2 | 0.5 |
| `squadPerformance.meanControl` | 1784.5 | 1784.3 | -0.0105 | 3 | 1 | 2 | 1 |
| `squadPerformance.meanCohesion` | 1785.8 | 1783.1000000000001 | -0.1421 | 4 | 2 | 2 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 5 seeds that part earliest (simulated seconds)

spec004-866-retest-b8ac-0002 246 s (timeline) · spec004-866-retest-b8ac-0006 297 s (timeline) · spec004-866-retest-b8ac-0014 374.1 s (timeline) · spec004-866-retest-b8ac-0010 412.05 s (stress) · spec004-866-retest-b8ac-0013 599.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1912&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec004-soldier-lab/ai_flow_live.html?bench=1912&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1912`); it opens the seed that parts earliest, and the dropdowns choose another.

