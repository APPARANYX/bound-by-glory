# Benchmark run #1883 · 60 seeds from `846-fresh-20261202` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ fdda0f8 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/46917925551) · build v29-dev

## Verdict

**QUIET: 60 of 60 pairs changed (median first part 1.05 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties +1.3% (p 0.3581)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1 (gate 1.25)
- the 60 changed records first part at simulated second: min 1.05, p10 1.05, median 1.05, p90 1.05, max 1.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2209 | 2237 | 0.4667 | 58 | 33 | 25 | 0.3581 |
| `usKills` | 1046 | 1078 | 0.5333 | 53 | 28 | 25 | 0.7838 |
| `geKills` | 1163 | 1159 | -0.0667 | 56 | 27 | 29 | 0.8939 |
| `fire.total` | 71888 | 71866 | -0.3667 | 60 | 28 | 32 | 0.6989 |
| `fire.hits` | 4993 | 5143 | 2.5 | 60 | 33 | 27 | 0.519 |
| `retreatSamples` | 123036 | 125910 | 47.9 | 60 | 31 | 29 | 0.8974 |
| `movementResolver.changes` | 315510 | 316599 | 18.15 | 60 | 29 | 31 | 0.8974 |
| `grenades.throws` | 128 | 83 | -0.75 | 30 | 11 | 19 | 0.2005 |
| `grenades.bursts` | 128 | 83 | -0.75 | 30 | 11 | 19 | 0.2005 |
| `grenades.wounded` | 99 | 39 | -1 | 20 | 6 | 14 | 0.1153 |
| `grenades.casualties` | 39 | 13 | -0.4333 | 11 | 2 | 9 | 0.0654 |
| `grenades.suppressed` | 262 | 113 | -2.4833 | 23 | 8 | 15 | 0.21 |
| `grenades.friendlyWounded` | 6 | 2 | -0.0667 | 7 | 2 | 5 | 0.4531 |
| `grenades.friendlyCasualties` | 2 | 1 | -0.0167 | 3 | 1 | 2 | 1 |
| `grenades.aborted` | 21 | 18 | -0.05 | 16 | 9 | 7 | 0.8036 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 16 | 15 | -0.0167 | 19 | 8 | 11 | 0.6476 |
| `loopAlerts.length` | 1943 | 1817 | -2.1 | 59 | 26 | 33 | 0.435 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 325 | 321 | -0.0667 | 52 | 25 | 27 | 0.8899 |
| `stallOutcomes.wakes` | 6 | 7 | 0.0167 | 9 | 5 | 4 | 1 |
| `stallOutcomes.repeats` | 2 | 2 | 0 | 4 | 2 | 2 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3551 | 3496 | -0.9167 | 59 | 28 | 31 | 0.7948 |
| `recon.contacts` | 818 | 927 | 1.8167 | 58 | 33 | 25 | 0.3581 |
| `recon.noContact` | 817 | 829 | 0.2 | 46 | 24 | 22 | 0.883 |
| `recon.timeouts` | 99 | 96 | -0.05 | 43 | 24 | 19 | 0.5424 |
| `recon.cancelled` | 1755 | 1567 | -3.1333 | 57 | 21 | 36 | 0.0627 |
| `recon.reportsDelivered` | 3133 | 3549 | 6.9333 | 59 | 34 | 25 | 0.2976 |
| `recon.retriggerBlocked` | 1086 | 1064 | -0.3667 | 49 | 22 | 27 | 0.5682 |
| `squadPerformance.meanOverall` | 4836.5 | 4835.3 | -0.02 | 60 | 31 | 29 | 0.8974 |
| `squadPerformance.p10Overall` | 4469.5 | 4474.199999999999 | 0.0783 | 34 | 18 | 16 | 0.8642 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3744.999999999999 | 3739.9999999999995 | -0.0833 | 59 | 28 | 31 | 0.7948 |
| `squadPerformance.meanMovement` | 5988.400000000001 | 5988.000000000003 | -0.0067 | 32 | 17 | 15 | 0.8601 |
| `squadPerformance.meanControl` | 5561.8 | 5571.699999999999 | 0.165 | 59 | 29 | 30 | 1 |
| `squadPerformance.meanCohesion` | 5417.799999999999 | 5429.600000000001 | 0.1967 | 60 | 35 | 25 | 0.2451 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

846-fresh-20261202-0001 1.05 s (timeline) · 846-fresh-20261202-0002 1.05 s (timeline) · 846-fresh-20261202-0003 1.05 s (timeline) · 846-fresh-20261202-0004 1.05 s (timeline) · 846-fresh-20261202-0005 1.05 s (timeline) · 846-fresh-20261202-0006 1.05 s (timeline) · 846-fresh-20261202-0007 1.05 s (timeline) · 846-fresh-20261202-0008 1.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1883&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1883`); it opens the seed that parts earliest, and the dropdowns choose another.

