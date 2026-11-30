# Benchmark run #1870 · 60 seeds from `815-accept-20261110` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&controllerTakeNew=0&controllerRetreatReask=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ 11b4214 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/46366255785) · build v29-dev

## Verdict

**WEAK: 60 of 60 pairs changed (median first part 304.125 s); 1 of 42 counters under p 0.05 (about 2.1 by chance); casualties +0.6% (p 0.7709)**

- Under 0.05 only: writerConflicts 18 to 0 (-100.0%, p 0.0078).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.992 (gate 1.25)
- the 52 changed records first part at simulated second: min 165, p10 213, median 304.125, p90 455.1, max 585.15

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2062 | 2074 | 0.2 | 47 | 25 | 22 | 0.7709 |
| `usKills` | 1071 | 1076 | 0.0833 | 45 | 25 | 20 | 0.5515 |
| `geKills` | 991 | 998 | 0.1167 | 44 | 25 | 19 | 0.4514 |
| `fire.total` | 74808 | 72761 | -34.1167 | 49 | 25 | 24 | 1 |
| `fire.hits` | 5016 | 4952 | -1.0667 | 47 | 25 | 22 | 0.7709 |
| `retreatSamples` | 120872 | 118818 | -34.2333 | 49 | 23 | 26 | 0.7754 |
| `movementResolver.changes` | 303329 | 302638 | -11.5167 | 52 | 23 | 29 | 0.4885 |
| `grenades.throws` | 40 | 43 | 0.05 | 15 | 7 | 8 | 1 |
| `grenades.bursts` | 40 | 42 | 0.0333 | 14 | 6 | 8 | 0.7905 |
| `grenades.wounded` | 11 | 14 | 0.05 | 3 | 3 | 0 | 0.25 |
| `grenades.casualties` | 5 | 6 | 0.0167 | 1 | 1 | 0 | 1 |
| `grenades.suppressed` | 30 | 30 | 0 | 6 | 3 | 3 | 1 |
| `grenades.friendlyWounded` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 3 | 7 | 0.0667 | 3 | 3 | 0 | 0.25 |
| `movementStalls.length` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 13 | 5 | -0.1333 | 11 | 4 | 7 | 0.5488 |
| `loopAlerts.length` | 2057 | 1948 | -1.8167 | 48 | 23 | 25 | 0.8854 |
| `writerConflicts` | 18 | 0 | -0.3 | 8 | 0 | 8 | 0.0078 |
| `regroups.entries` | 328 | 328 | 0 | 35 | 15 | 20 | 0.4996 |
| `stallOutcomes.wakes` | 7 | 9 | 0.0333 | 5 | 3 | 2 | 1 |
| `stallOutcomes.repeats` | 2 | 3 | 0.0167 | 2 | 1 | 1 | 1 |
| `timeline.stalledOnsets` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 6 | 6 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 6 | 6 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3498 | 3521 | 0.3833 | 46 | 21 | 25 | 0.6587 |
| `recon.contacts` | 866 | 913 | 0.7833 | 39 | 26 | 13 | 0.0533 |
| `recon.noContact` | 768 | 745 | -0.3833 | 31 | 11 | 20 | 0.1496 |
| `recon.timeouts` | 124 | 125 | 0.0167 | 25 | 13 | 12 | 1 |
| `recon.cancelled` | 1679 | 1690 | 0.1833 | 43 | 18 | 25 | 0.3604 |
| `recon.reportsDelivered` | 3380 | 3587 | 3.45 | 45 | 27 | 18 | 0.2327 |
| `recon.retriggerBlocked` | 1036 | 1025 | -0.1833 | 41 | 20 | 21 | 1 |
| `squadPerformance.meanOverall` | 4827.2 | 4832.099999999999 | 0.0817 | 48 | 27 | 21 | 0.4709 |
| `squadPerformance.p10Overall` | 4463.400000000001 | 4474.9 | 0.1917 | 24 | 17 | 7 | 0.0639 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3734.2000000000007 | 3744.2999999999997 | 0.1683 | 47 | 25 | 22 | 0.7709 |
| `squadPerformance.meanMovement` | 5987.500000000002 | 5987.000000000002 | -0.0083 | 16 | 7 | 9 | 0.8036 |
| `squadPerformance.meanControl` | 5538.6 | 5556.1 | 0.2917 | 46 | 28 | 18 | 0.1839 |
| `squadPerformance.meanCohesion` | 5424.5999999999985 | 5420.999999999998 | -0.06 | 48 | 22 | 26 | 0.6655 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

815-accept-20261110-0027 165 s (timeline) · 815-accept-20261110-0016 166.05 s (timeline) · 815-accept-20261110-0031 172.05 s (timeline) · 815-accept-20261110-0054 197.1 s (timeline) · 815-accept-20261110-0015 200.1 s (timeline) · 815-accept-20261110-0038 213 s (timeline) · 815-accept-20261110-0043 235.05 s (timeline) · 815-accept-20261110-0050 242.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1870&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1870`); it opens the seed that parts earliest, and the dropdowns choose another.

