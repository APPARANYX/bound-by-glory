# Benchmark run #1955 · 60 seeds from `907-fresh-20261210` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&orderDirections=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-21i9dp @ 511b38e · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48592692118) · build v29-dev

## Verdict

**QUIET: 54 of 60 pairs changed (median first part 278.1 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties -0.9% (p 0.5224)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **6** · runtime errors off 0 / on 0 · wall time on/off x0.972 (gate 1.25)
- the 49 changed records first part at simulated second: min 133.05, p10 184.05, median 278.1, p90 502.05, max 591.15

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2481 | 2458 | -0.3833 | 39 | 22 | 17 | 0.5224 |
| `usKills` | 1054 | 1050 | -0.0667 | 37 | 19 | 18 | 1 |
| `geKills` | 1427 | 1408 | -0.3167 | 35 | 15 | 20 | 0.4996 |
| `fire.total` | 65341 | 65104 | -3.95 | 42 | 19 | 23 | 0.644 |
| `fire.hits` | 5753 | 5584 | -2.8167 | 38 | 18 | 20 | 0.8714 |
| `retreatSamples` | 115327 | 119975 | 77.4667 | 42 | 26 | 16 | 0.1641 |
| `movementResolver.changes` | 283679 | 283529 | -2.5 | 46 | 28 | 18 | 0.1839 |
| `grenades.throws` | 179 | 160 | -0.3167 | 23 | 12 | 11 | 1 |
| `grenades.bursts` | 179 | 160 | -0.3167 | 23 | 12 | 11 | 1 |
| `grenades.wounded` | 144 | 139 | -0.0833 | 11 | 4 | 7 | 0.5488 |
| `grenades.casualties` | 51 | 54 | 0.05 | 8 | 5 | 3 | 0.7266 |
| `grenades.suppressed` | 400 | 364 | -0.6 | 15 | 7 | 8 | 1 |
| `grenades.friendlyWounded` | 8 | 3 | -0.0833 | 6 | 2 | 4 | 0.6875 |
| `grenades.friendlyCasualties` | 2 | 1 | -0.0167 | 1 | 0 | 1 | 1 |
| `grenades.aborted` | 34 | 24 | -0.1667 | 11 | 4 | 7 | 0.5488 |
| `movementStalls.length` | 7 | 7 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 7 | 8 | 0.0167 | 4 | 2 | 2 | 1 |
| `loopAlerts.length` | 1994 | 2017 | 0.3833 | 38 | 18 | 20 | 0.8714 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 383 | 369 | -0.2333 | 30 | 14 | 16 | 0.8555 |
| `stallOutcomes.wakes` | 13 | 8 | -0.0833 | 5 | 1 | 4 | 0.375 |
| `stallOutcomes.repeats` | 1 | 0 | -0.0167 | 1 | 0 | 1 | 1 |
| `timeline.stalledOnsets` | 10 | 10 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 128 | 127 | -0.0167 | 1 | 0 | 1 | 1 |
| `timeline.stalledOnsetsRepeated` | 10 | 10 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 128 | 127 | -0.0167 | 1 | 0 | 1 | 1 |
| `recon.orders` | 3557 | 3560 | 0.05 | 40 | 22 | 18 | 0.6358 |
| `recon.contacts` | 825 | 805 | -0.3333 | 36 | 20 | 16 | 0.6177 |
| `recon.noContact` | 924 | 916 | -0.1333 | 28 | 13 | 15 | 0.8506 |
| `recon.timeouts` | 172 | 164 | -0.1333 | 26 | 13 | 13 | 1 |
| `recon.cancelled` | 1568 | 1600 | 0.5333 | 37 | 24 | 13 | 0.0989 |
| `recon.reportsDelivered` | 3404 | 3429 | 0.4167 | 38 | 21 | 17 | 0.6271 |
| `recon.retriggerBlocked` | 1113 | 1109 | -0.0667 | 35 | 20 | 15 | 0.4996 |
| `squadPerformance.meanOverall` | 4870.1 | 4854.599999999999 | -0.2583 | 37 | 14 | 23 | 0.1877 |
| `squadPerformance.p10Overall` | 4519.099999999999 | 4512.499999999999 | -0.11 | 29 | 13 | 16 | 0.7111 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3816.2000000000003 | 3779.5000000000005 | -0.6117 | 42 | 16 | 26 | 0.1641 |
| `squadPerformance.meanMovement` | 5989.000000000002 | 5989.000000000001 | 0 | 15 | 10 | 5 | 0.3018 |
| `squadPerformance.meanControl` | 5505.999999999999 | 5509.700000000001 | 0.0617 | 41 | 21 | 20 | 1 |
| `squadPerformance.meanCohesion` | 5489.199999999998 | 5500.5 | 0.1883 | 41 | 20 | 21 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

907-fresh-20261210-0039 133.05 s (timeline) · 907-fresh-20261210-0007 148.05 s (timeline) · 907-fresh-20261210-0028 148.05 s (timeline) · 907-fresh-20261210-0016 173.1 s (timeline) · 907-fresh-20261210-0055 184.05 s (timeline) · 907-fresh-20261210-0034 187.05 s (timeline) · 907-fresh-20261210-0046 191.1 s (timeline) · 907-fresh-20261210-0053 191.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1955&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1955`); it opens the seed that parts earliest, and the dropdowns choose another.

