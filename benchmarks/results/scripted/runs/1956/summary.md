# Benchmark run #1956 · 60 seeds from `907-fresh-20261210` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&orderDirections=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-21i9dp @ de31904 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48629710467) · build v29-dev

## Verdict

**QUIET: 42 of 60 pairs changed (median first part 328.05 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties -0.6% (p 1)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **18** · runtime errors off 0 / on 0 · wall time on/off x1 (gate 1.25)
- the 33 changed records first part at simulated second: min 178.05, p10 206.1, median 328.05, p90 477, max 587.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2475 | 2459 | -0.2667 | 29 | 14 | 15 | 1 |
| `usKills` | 1095 | 1084 | -0.1833 | 28 | 15 | 13 | 0.8506 |
| `geKills` | 1380 | 1375 | -0.0833 | 25 | 10 | 15 | 0.4244 |
| `fire.total` | 66556 | 66121 | -7.25 | 31 | 14 | 17 | 0.7201 |
| `fire.hits` | 5562 | 5580 | 0.3 | 29 | 15 | 14 | 1 |
| `retreatSamples` | 128760 | 130575 | 30.25 | 30 | 19 | 11 | 0.2005 |
| `movementResolver.changes` | 289195 | 286795 | -40 | 33 | 12 | 21 | 0.1628 |
| `grenades.throws` | 82 | 97 | 0.25 | 10 | 7 | 3 | 0.3438 |
| `grenades.bursts` | 82 | 97 | 0.25 | 10 | 7 | 3 | 0.3438 |
| `grenades.wounded` | 58 | 78 | 0.3333 | 6 | 5 | 1 | 0.2188 |
| `grenades.casualties` | 17 | 23 | 0.1 | 5 | 4 | 1 | 0.375 |
| `grenades.suppressed` | 130 | 173 | 0.7167 | 9 | 5 | 4 | 1 |
| `grenades.friendlyWounded` | 2 | 1 | -0.0167 | 1 | 0 | 1 | 1 |
| `grenades.friendlyCasualties` | 1 | 1 | 0 | 2 | 1 | 1 | 1 |
| `grenades.aborted` | 13 | 16 | 0.05 | 4 | 3 | 1 | 0.625 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 55 | 62 | 0.1167 | 14 | 9 | 5 | 0.424 |
| `loopAlerts.length` | 2570 | 2500 | -1.1667 | 27 | 12 | 15 | 0.7011 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 375 | 363 | -0.2 | 26 | 13 | 13 | 1 |
| `stallOutcomes.wakes` | 6 | 5 | -0.0167 | 5 | 2 | 3 | 1 |
| `stallOutcomes.repeats` | 1 | 1 | 0 | 2 | 1 | 1 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1808 | 1815 | 0.1167 | 27 | 13 | 14 | 1 |
| `recon.contacts` | 125 | 121 | -0.0667 | 21 | 10 | 11 | 1 |
| `recon.noContact` | 1040 | 1045 | 0.0833 | 22 | 11 | 11 | 1 |
| `recon.timeouts` | 8 | 14 | 0.1 | 5 | 5 | 0 | 0.0625 |
| `recon.cancelled` | 578 | 567 | -0.1833 | 19 | 11 | 8 | 0.6476 |
| `recon.reportsDelivered` | 607 | 581 | -0.4333 | 22 | 11 | 11 | 1 |
| `recon.retriggerBlocked` | 1445 | 1441 | -0.0667 | 20 | 12 | 8 | 0.5034 |
| `squadPerformance.meanOverall` | 4667.000000000001 | 4664 | -0.05 | 27 | 13 | 14 | 1 |
| `squadPerformance.p10Overall` | 4452.6 | 4452.4 | -0.0033 | 18 | 9 | 9 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3394.500000000001 | 3385.7000000000007 | -0.1467 | 30 | 12 | 18 | 0.3616 |
| `squadPerformance.meanMovement` | 5978.1 | 5978.700000000001 | 0.01 | 18 | 11 | 7 | 0.4807 |
| `squadPerformance.meanControl` | 5315.1 | 5322.199999999999 | 0.1183 | 31 | 14 | 17 | 0.7201 |
| `squadPerformance.meanCohesion` | 5569.000000000002 | 5572.300000000001 | 0.055 | 31 | 18 | 13 | 0.4731 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

907-fresh-20261210-0034 178.05 s (timeline) · 907-fresh-20261210-0033 202.05 s (timeline) · 907-fresh-20261210-0051 203.1 s (timeline) · 907-fresh-20261210-0048 206.1 s (timeline) · 907-fresh-20261210-0047 211.05 s (timeline) · 907-fresh-20261210-0012 240 s (timeline) · 907-fresh-20261210-0037 241.05 s (timeline) · 907-fresh-20261210-0057 244.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1956&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1956`); it opens the seed that parts earliest, and the dropdowns choose another.

