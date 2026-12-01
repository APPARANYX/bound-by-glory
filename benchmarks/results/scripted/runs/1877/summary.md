# Benchmark run #1877 · 60 seeds from `844-fresh-20261201` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ 3c7479d · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/46760293678) · build v29-dev

## Verdict

**WEAK: 60 of 60 pairs changed (median first part 2.1 s); 1 of 42 counters under p 0.05 (about 2.1 by chance); casualties -0.1% (p 0.7948)**

- Under 0.05 only: recon.orders 3538 to 3337 (-5.7%, p 0.0331).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.969 (gate 1.25)
- the 60 changed records first part at simulated second: min 1.05, p10 2.1, median 2.1, p90 3, max 5.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2213 | 2211 | -0.0333 | 59 | 31 | 28 | 0.7948 |
| `usKills` | 1047 | 1045 | -0.0333 | 57 | 30 | 27 | 0.7914 |
| `geKills` | 1166 | 1166 | 0 | 57 | 29 | 28 | 1 |
| `fire.total` | 73789 | 72598 | -19.85 | 59 | 31 | 28 | 0.7948 |
| `fire.hits` | 5229 | 4982 | -4.1167 | 60 | 23 | 37 | 0.0925 |
| `retreatSamples` | 118322 | 117146 | -19.6 | 60 | 28 | 32 | 0.6989 |
| `movementResolver.changes` | 310409 | 310672 | 4.3833 | 60 | 29 | 31 | 0.8974 |
| `grenades.throws` | 86 | 88 | 0.0333 | 27 | 11 | 16 | 0.4421 |
| `grenades.bursts` | 86 | 85 | -0.0167 | 27 | 11 | 16 | 0.4421 |
| `grenades.wounded` | 49 | 54 | 0.0833 | 19 | 10 | 9 | 1 |
| `grenades.casualties` | 22 | 20 | -0.0333 | 16 | 6 | 10 | 0.4545 |
| `grenades.suppressed` | 112 | 115 | 0.05 | 18 | 7 | 11 | 0.4807 |
| `grenades.friendlyWounded` | 2 | 2 | 0 | 3 | 1 | 2 | 1 |
| `grenades.friendlyCasualties` | 1 | 1 | 0 | 2 | 1 | 1 | 1 |
| `grenades.aborted` | 19 | 12 | -0.1167 | 16 | 6 | 10 | 0.4545 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 18 | 15 | -0.05 | 17 | 8 | 9 | 1 |
| `loopAlerts.length` | 1867 | 1997 | 2.1667 | 60 | 35 | 25 | 0.2451 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 316 | 332 | 0.2667 | 53 | 31 | 22 | 0.2717 |
| `stallOutcomes.wakes` | 5 | 9 | 0.0667 | 10 | 6 | 4 | 0.7539 |
| `stallOutcomes.repeats` | 1 | 3 | 0.0333 | 2 | 2 | 0 | 0.5 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3538 | 3337 | -3.35 | 57 | 20 | 37 | 0.0331 |
| `recon.contacts` | 821 | 748 | -1.2167 | 56 | 21 | 35 | 0.0814 |
| `recon.noContact` | 778 | 789 | 0.1833 | 50 | 27 | 23 | 0.6718 |
| `recon.timeouts` | 105 | 112 | 0.1167 | 44 | 22 | 22 | 1 |
| `recon.cancelled` | 1764 | 1631 | -2.2167 | 59 | 24 | 35 | 0.1925 |
| `recon.reportsDelivered` | 3438 | 3015 | -7.05 | 60 | 22 | 38 | 0.0519 |
| `recon.retriggerBlocked` | 1059 | 1071 | 0.2 | 48 | 26 | 22 | 0.6655 |
| `squadPerformance.meanOverall` | 4842 | 4835.700000000003 | -0.105 | 59 | 28 | 31 | 0.7948 |
| `squadPerformance.p10Overall` | 4456.299999999999 | 4462.6 | 0.105 | 25 | 14 | 11 | 0.69 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3770.1 | 3780.2000000000007 | 0.1683 | 58 | 32 | 26 | 0.5118 |
| `squadPerformance.meanMovement` | 5987.800000000003 | 5986.799999999999 | -0.0167 | 36 | 16 | 20 | 0.6177 |
| `squadPerformance.meanControl` | 5560.499999999998 | 5540.4 | -0.335 | 60 | 29 | 31 | 0.8974 |
| `squadPerformance.meanCohesion` | 5424.5 | 5435.199999999999 | 0.1783 | 58 | 28 | 30 | 0.8957 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

844-fresh-20261201-0036 1.05 s (timeline) · 844-fresh-20261201-0054 1.05 s (timeline) · 844-fresh-20261201-0002 2.1 s (timeline) · 844-fresh-20261201-0003 2.1 s (timeline) · 844-fresh-20261201-0004 2.1 s (timeline) · 844-fresh-20261201-0005 2.1 s (timeline) · 844-fresh-20261201-0006 2.1 s (timeline) · 844-fresh-20261201-0007 2.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1877&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1877`); it opens the seed that parts earliest, and the dropdowns choose another.

