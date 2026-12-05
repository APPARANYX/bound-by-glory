# Benchmark run #1898 · 60 seeds from `851-fresh-20261204` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0` · **ON** flags: `strategicInterception=0`
- work/phase-e-e3b-20261204 @ a125f6b · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/47452216419) · build v29-dev

## Verdict

**QUIET: 60 of 60 pairs changed (median first part 182.025 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties +3.5% (p 0.4885)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.981 (gate 1.25)
- the 60 changed records first part at simulated second: min 112.05, p10 147, median 182.025, p90 223.05, max 289.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2033 | 2105 | 1.2 | 52 | 29 | 23 | 0.4885 |
| `usKills` | 760 | 774 | 0.2333 | 54 | 28 | 26 | 0.8919 |
| `geKills` | 1273 | 1331 | 0.9667 | 51 | 31 | 20 | 0.1608 |
| `fire.total` | 60943 | 64994 | 67.5167 | 59 | 32 | 27 | 0.6029 |
| `fire.hits` | 4520 | 4594 | 1.2333 | 58 | 25 | 33 | 0.3581 |
| `retreatSamples` | 113920 | 111299 | -43.6833 | 59 | 31 | 28 | 0.7948 |
| `movementResolver.changes` | 310309 | 310819 | 8.5 | 59 | 30 | 29 | 1 |
| `grenades.throws` | 98 | 116 | 0.3 | 30 | 19 | 11 | 0.2005 |
| `grenades.bursts` | 95 | 116 | 0.35 | 30 | 19 | 11 | 0.2005 |
| `grenades.wounded` | 51 | 72 | 0.35 | 17 | 10 | 7 | 0.6291 |
| `grenades.casualties` | 20 | 26 | 0.1 | 14 | 8 | 6 | 0.7905 |
| `grenades.suppressed` | 128 | 192 | 1.0667 | 23 | 12 | 11 | 1 |
| `grenades.friendlyWounded` | 1 | 1 | 0 | 2 | 1 | 1 | 1 |
| `grenades.friendlyCasualties` | 0 | 1 | 0.0167 | 1 | 1 | 0 | 1 |
| `grenades.aborted` | 9 | 14 | 0.0833 | 12 | 7 | 5 | 0.7744 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 7 | 6 | -0.0167 | 7 | 3 | 4 | 1 |
| `loopAlerts.length` | 1781 | 1759 | -0.3667 | 52 | 25 | 27 | 0.8899 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 277 | 269 | -0.1333 | 48 | 24 | 24 | 1 |
| `stallOutcomes.wakes` | 5 | 7 | 0.0333 | 7 | 4 | 3 | 1 |
| `stallOutcomes.repeats` | 1 | 1 | 0 | 2 | 1 | 1 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3588 | 3590 | 0.0333 | 57 | 33 | 24 | 0.2892 |
| `recon.contacts` | 855 | 833 | -0.3667 | 54 | 25 | 29 | 0.6835 |
| `recon.noContact` | 866 | 852 | -0.2333 | 49 | 21 | 28 | 0.3916 |
| `recon.timeouts` | 134 | 134 | 0 | 37 | 17 | 20 | 0.7428 |
| `recon.cancelled` | 1675 | 1704 | 0.4833 | 55 | 32 | 23 | 0.2806 |
| `recon.reportsDelivered` | 3762 | 3660 | -1.7 | 57 | 27 | 30 | 0.7914 |
| `recon.retriggerBlocked` | 1050 | 1053 | 0.05 | 54 | 30 | 24 | 0.4966 |
| `squadPerformance.meanOverall` | 4847.600000000002 | 4855.799999999997 | 0.1367 | 57 | 32 | 25 | 0.427 |
| `squadPerformance.p10Overall` | 4467.500000000001 | 4473.399999999999 | 0.0983 | 34 | 21 | 13 | 0.2295 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3802.3999999999996 | 3833.7 | 0.5217 | 59 | 31 | 28 | 0.7948 |
| `squadPerformance.meanMovement` | 5988.9000000000015 | 5987.700000000002 | -0.02 | 34 | 13 | 21 | 0.2295 |
| `squadPerformance.meanControl` | 5547.000000000001 | 5527.999999999999 | -0.3167 | 57 | 24 | 33 | 0.2892 |
| `squadPerformance.meanCohesion` | 5393.500000000001 | 5362.9000000000015 | -0.51 | 59 | 30 | 29 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

851-fresh-20261204-0012 112.05 s (timeline) · 851-fresh-20261204-0056 116.1 s (timeline) · 851-fresh-20261204-0043 124.05 s (timeline) · 851-fresh-20261204-0047 138 s (timeline) · 851-fresh-20261204-0032 141 s (timeline) · 851-fresh-20261204-0035 147 s (timeline) · 851-fresh-20261204-0018 148.05 s (timeline) · 851-fresh-20261204-0052 148.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1898&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/phase-e-e3b-20261204/ai_flow_live.html?bench=1898&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1898`); it opens the seed that parts earliest, and the dropdowns choose another.

