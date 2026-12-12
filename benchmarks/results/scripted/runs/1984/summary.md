# Benchmark run #1984 · 60 seeds from `918-fresh-20261212` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&workPlacement=0` · **ON** flags: `strategicInterception=0`
- claude/414-work-placement @ 519d642 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48988164687) · build v29-dev

## Verdict

**QUIET: 60 of 60 pairs changed (median first part 115.05 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties +0.4% (p 1)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.033 (gate 1.25)
- the 60 changed records first part at simulated second: min 18, p10 28.05, median 115.05, p90 171, max 211.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2470 | 2479 | 0.15 | 59 | 29 | 30 | 1 |
| `usKills` | 1296 | 1308 | 0.2 | 56 | 30 | 26 | 0.6889 |
| `geKills` | 1174 | 1171 | -0.05 | 56 | 28 | 28 | 1 |
| `fire.total` | 73498 | 72415 | -18.05 | 59 | 31 | 28 | 0.7948 |
| `fire.hits` | 5795 | 5907 | 1.8667 | 60 | 29 | 31 | 0.8974 |
| `retreatSamples` | 153325 | 151054 | -37.85 | 60 | 29 | 31 | 0.8974 |
| `movementResolver.changes` | 246866 | 246459 | -6.7833 | 60 | 31 | 29 | 0.8974 |
| `grenades.throws` | 146 | 129 | -0.2833 | 39 | 17 | 22 | 0.5224 |
| `grenades.bursts` | 145 | 129 | -0.2667 | 39 | 17 | 22 | 0.5224 |
| `grenades.wounded` | 128 | 102 | -0.4333 | 22 | 11 | 11 | 1 |
| `grenades.casualties` | 48 | 34 | -0.2333 | 20 | 9 | 11 | 0.8238 |
| `grenades.suppressed` | 289 | 244 | -0.75 | 25 | 13 | 12 | 1 |
| `grenades.friendlyWounded` | 7 | 2 | -0.0833 | 3 | 1 | 2 | 1 |
| `grenades.friendlyCasualties` | 2 | 0 | -0.0333 | 1 | 0 | 1 | 1 |
| `grenades.aborted` | 21 | 17 | -0.0667 | 18 | 9 | 9 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 17 | 26 | 0.15 | 25 | 16 | 9 | 0.2295 |
| `loopAlerts.length` | 1863 | 2003 | 2.3333 | 57 | 35 | 22 | 0.1112 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 340 | 367 | 0.45 | 57 | 29 | 28 | 1 |
| `stallOutcomes.wakes` | 5 | 9 | 0.0667 | 10 | 7 | 3 | 0.3438 |
| `stallOutcomes.repeats` | 1 | 3 | 0.0333 | 4 | 3 | 1 | 0.625 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3280 | 3209 | -1.1833 | 60 | 25 | 35 | 0.2451 |
| `recon.contacts` | 827 | 753 | -1.2333 | 56 | 26 | 30 | 0.6889 |
| `recon.noContact` | 871 | 863 | -0.1333 | 49 | 20 | 29 | 0.2529 |
| `recon.timeouts` | 103 | 116 | 0.2167 | 47 | 27 | 20 | 0.3817 |
| `recon.cancelled` | 1420 | 1420 | 0 | 58 | 28 | 30 | 0.8957 |
| `recon.reportsDelivered` | 3023 | 2584 | -7.3167 | 60 | 24 | 36 | 0.155 |
| `recon.retriggerBlocked` | 1056 | 1038 | -0.3 | 55 | 27 | 28 | 1 |
| `squadPerformance.meanOverall` | 4827.699999999999 | 4816.7 | -0.1833 | 59 | 26 | 33 | 0.435 |
| `squadPerformance.p10Overall` | 4487.700000000001 | 4472.3 | -0.2567 | 42 | 20 | 22 | 0.8776 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3667.199999999999 | 3639.9000000000005 | -0.455 | 59 | 31 | 28 | 0.7948 |
| `squadPerformance.meanMovement` | 5988.1 | 5988.200000000001 | 0.0017 | 37 | 17 | 20 | 0.7428 |
| `squadPerformance.meanControl` | 5586.799999999999 | 5581.799999999999 | -0.0833 | 60 | 26 | 34 | 0.3663 |
| `squadPerformance.meanCohesion` | 5518.600000000001 | 5523.200000000002 | 0.0767 | 59 | 27 | 32 | 0.6029 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

918-fresh-20261212-0028 18 s (timeline) · 918-fresh-20261212-0026 24 s (timeline) · 918-fresh-20261212-0027 24 s (timeline) · 918-fresh-20261212-0009 24.15 s (timeline) · 918-fresh-20261212-0022 26.1 s (timeline) · 918-fresh-20261212-0007 28.05 s (stress) · 918-fresh-20261212-0036 29.1 s (timeline) · 918-fresh-20261212-0015 33 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1984&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1984`); it opens the seed that parts earliest, and the dropdowns choose another.

