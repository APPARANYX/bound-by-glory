# Benchmark run #1896 · 60 seeds from `851-fresh-20261204` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0` · **ON** flags: `strategicInterception=0`
- work/phase-e-e3b-20261204 @ a125f6b · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/47452203088) · build v29-dev

## Verdict

**WEAK: 60 of 60 pairs changed (median first part 169.05 s); 1 of 42 counters under p 0.05 (about 2.1 by chance); casualties +0.4% (p 1)**

- Under 0.05 only: squadPerformance.meanCohesion 5442.6 to 5477.5999999999985 (+0.6%, p 0.0479).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.989 (gate 1.25)
- the 60 changed records first part at simulated second: min 135, p10 145.05, median 169.05, p90 232.05, max 322.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2156 | 2165 | 0.15 | 59 | 29 | 30 | 1 |
| `usKills` | 972 | 1047 | 1.25 | 56 | 35 | 21 | 0.0814 |
| `geKills` | 1184 | 1118 | -1.1 | 57 | 27 | 30 | 0.7914 |
| `fire.total` | 70601 | 71170 | 9.4833 | 60 | 30 | 30 | 1 |
| `fire.hits` | 4832 | 4996 | 2.7333 | 59 | 31 | 28 | 0.7948 |
| `retreatSamples` | 120813 | 126303 | 91.5 | 60 | 33 | 27 | 0.519 |
| `movementResolver.changes` | 315890 | 308138 | -129.2 | 60 | 25 | 35 | 0.2451 |
| `grenades.throws` | 96 | 92 | -0.0667 | 32 | 19 | 13 | 0.3771 |
| `grenades.bursts` | 96 | 88 | -0.1333 | 32 | 19 | 13 | 0.3771 |
| `grenades.wounded` | 59 | 53 | -0.1 | 17 | 10 | 7 | 0.6291 |
| `grenades.casualties` | 17 | 20 | 0.05 | 12 | 6 | 6 | 1 |
| `grenades.suppressed` | 130 | 120 | -0.1667 | 23 | 13 | 10 | 0.6776 |
| `grenades.friendlyWounded` | 7 | 8 | 0.0167 | 5 | 3 | 2 | 1 |
| `grenades.friendlyCasualties` | 3 | 3 | 0 | 2 | 1 | 1 | 1 |
| `grenades.aborted` | 17 | 26 | 0.15 | 14 | 9 | 5 | 0.424 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 16 | 14 | -0.0333 | 16 | 9 | 7 | 0.8036 |
| `loopAlerts.length` | 1891 | 1950 | 0.9833 | 60 | 35 | 25 | 0.2451 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 353 | 345 | -0.1333 | 52 | 26 | 26 | 1 |
| `stallOutcomes.wakes` | 10 | 5 | -0.0833 | 10 | 3 | 7 | 0.3438 |
| `stallOutcomes.repeats` | 2 | 0 | -0.0333 | 2 | 0 | 2 | 0.5 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3229 | 3140 | -1.4833 | 59 | 30 | 29 | 1 |
| `recon.contacts` | 797 | 764 | -0.55 | 54 | 28 | 26 | 0.8919 |
| `recon.noContact` | 817 | 806 | -0.1833 | 48 | 23 | 25 | 0.8854 |
| `recon.timeouts` | 106 | 98 | -0.1333 | 34 | 13 | 21 | 0.2295 |
| `recon.cancelled` | 1443 | 1399 | -0.7333 | 56 | 26 | 30 | 0.6889 |
| `recon.reportsDelivered` | 3224 | 3244 | 0.3333 | 58 | 33 | 25 | 0.3581 |
| `recon.retriggerBlocked` | 1041 | 1030 | -0.1833 | 47 | 20 | 27 | 0.3817 |
| `squadPerformance.meanOverall` | 4844.7 | 4831.499999999999 | -0.22 | 58 | 29 | 29 | 1 |
| `squadPerformance.p10Overall` | 4472 | 4459.4 | -0.21 | 29 | 9 | 20 | 0.0614 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3768.100000000001 | 3731.2000000000007 | -0.615 | 59 | 24 | 35 | 0.1925 |
| `squadPerformance.meanMovement` | 5988.000000000003 | 5987.200000000002 | -0.0133 | 37 | 15 | 22 | 0.324 |
| `squadPerformance.meanControl` | 5555.9 | 5567.7 | 0.1967 | 60 | 36 | 24 | 0.155 |
| `squadPerformance.meanCohesion` | 5442.6 | 5477.5999999999985 | 0.5833 | 58 | 37 | 21 | 0.0479 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

851-fresh-20261204-0001 135 s (timeline) · 851-fresh-20261204-0055 136.05 s (timeline) · 851-fresh-20261204-0019 137.1 s (timeline) · 851-fresh-20261204-0040 139.05 s (timeline) · 851-fresh-20261204-0011 143.1 s (timeline) · 851-fresh-20261204-0033 145.05 s (timeline) · 851-fresh-20261204-0048 145.05 s (timeline) · 851-fresh-20261204-0054 145.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1896&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/phase-e-e3b-20261204/ai_flow_live.html?bench=1896&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1896`); it opens the seed that parts earliest, and the dropdowns choose another.

