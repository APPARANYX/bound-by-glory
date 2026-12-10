# Benchmark run #1960 · 60 seeds from `907-fresh-20261210` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&orderDirections=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-21i9dp @ 51e389d · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48652936589) · build v29-dev

## Verdict

**QUIET: 42 of 60 pairs changed (median first part 328.05 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties -0.8% (p 0.8506)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **18** · runtime errors off 0 / on 0 · wall time on/off x0.987 (gate 1.25)
- the 33 changed records first part at simulated second: min 178.05, p10 206.1, median 328.05, p90 477, max 587.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2475 | 2454 | -0.35 | 28 | 13 | 15 | 0.8506 |
| `usKills` | 1095 | 1083 | -0.2 | 27 | 15 | 12 | 0.7011 |
| `geKills` | 1380 | 1371 | -0.15 | 24 | 9 | 15 | 0.3075 |
| `fire.total` | 66556 | 66751 | 3.25 | 31 | 16 | 15 | 1 |
| `fire.hits` | 5562 | 5576 | 0.2333 | 28 | 14 | 14 | 1 |
| `retreatSamples` | 128760 | 130380 | 27 | 30 | 18 | 12 | 0.3616 |
| `movementResolver.changes` | 289195 | 286724 | -41.1833 | 33 | 11 | 22 | 0.0801 |
| `grenades.throws` | 82 | 95 | 0.2167 | 10 | 7 | 3 | 0.3438 |
| `grenades.bursts` | 82 | 95 | 0.2167 | 10 | 7 | 3 | 0.3438 |
| `grenades.wounded` | 58 | 76 | 0.3 | 7 | 5 | 2 | 0.4531 |
| `grenades.casualties` | 17 | 25 | 0.1333 | 5 | 4 | 1 | 0.375 |
| `grenades.suppressed` | 130 | 169 | 0.65 | 9 | 4 | 5 | 1 |
| `grenades.friendlyWounded` | 2 | 1 | -0.0167 | 1 | 0 | 1 | 1 |
| `grenades.friendlyCasualties` | 1 | 1 | 0 | 2 | 1 | 1 | 1 |
| `grenades.aborted` | 13 | 14 | 0.0167 | 3 | 2 | 1 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 55 | 62 | 0.1167 | 14 | 9 | 5 | 0.424 |
| `loopAlerts.length` | 2570 | 2504 | -1.1 | 27 | 12 | 15 | 0.7011 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 375 | 369 | -0.1 | 25 | 13 | 12 | 1 |
| `stallOutcomes.wakes` | 6 | 4 | -0.0333 | 4 | 1 | 3 | 0.625 |
| `stallOutcomes.repeats` | 1 | 1 | 0 | 2 | 1 | 1 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1808 | 1815 | 0.1167 | 27 | 14 | 13 | 1 |
| `recon.contacts` | 125 | 121 | -0.0667 | 21 | 10 | 11 | 1 |
| `recon.noContact` | 1040 | 1046 | 0.1 | 22 | 11 | 11 | 1 |
| `recon.timeouts` | 8 | 14 | 0.1 | 5 | 5 | 0 | 0.0625 |
| `recon.cancelled` | 578 | 567 | -0.1833 | 18 | 10 | 8 | 0.8145 |
| `recon.reportsDelivered` | 607 | 584 | -0.3833 | 22 | 11 | 11 | 1 |
| `recon.retriggerBlocked` | 1445 | 1443 | -0.0333 | 22 | 13 | 9 | 0.5235 |
| `squadPerformance.meanOverall` | 4667.000000000001 | 4664.700000000001 | -0.0383 | 27 | 13 | 14 | 1 |
| `squadPerformance.p10Overall` | 4452.6 | 4452.4 | -0.0033 | 18 | 9 | 9 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3394.500000000001 | 3384.6000000000004 | -0.165 | 30 | 12 | 18 | 0.3616 |
| `squadPerformance.meanMovement` | 5978.1 | 5978.800000000001 | 0.0117 | 18 | 11 | 7 | 0.4807 |
| `squadPerformance.meanControl` | 5315.1 | 5324.699999999999 | 0.16 | 31 | 15 | 16 | 1 |
| `squadPerformance.meanCohesion` | 5569.000000000002 | 5573.500000000001 | 0.075 | 30 | 17 | 13 | 0.5847 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

907-fresh-20261210-0034 178.05 s (timeline) · 907-fresh-20261210-0033 202.05 s (timeline) · 907-fresh-20261210-0051 203.1 s (timeline) · 907-fresh-20261210-0048 206.1 s (timeline) · 907-fresh-20261210-0047 211.05 s (timeline) · 907-fresh-20261210-0012 240 s (timeline) · 907-fresh-20261210-0037 241.05 s (timeline) · 907-fresh-20261210-0057 244.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1960&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1960`); it opens the seed that parts earliest, and the dropdowns choose another.

