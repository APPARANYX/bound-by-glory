# Benchmark run #1954 · 60 seeds from `907-fresh-20261210` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&orderDirections=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-21i9dp @ 511b38e · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48592668942) · build v29-dev

## Verdict

**QUIET: 52 of 60 pairs changed (median first part 257.1 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties +0.9% (p 0.3604)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **8** · runtime errors off 0 / on 0 · wall time on/off x1.007 (gate 1.25)
- the 47 changed records first part at simulated second: min 126, p10 159, median 257.1, p90 530.1, max 599.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2424 | 2446 | 0.3667 | 43 | 25 | 18 | 0.3604 |
| `usKills` | 1209 | 1181 | -0.4667 | 38 | 15 | 23 | 0.2559 |
| `geKills` | 1215 | 1265 | 0.8333 | 43 | 27 | 16 | 0.1263 |
| `fire.total` | 70969 | 70683 | -4.7667 | 44 | 19 | 25 | 0.4514 |
| `fire.hits` | 5741 | 5746 | 0.0833 | 40 | 24 | 16 | 0.2682 |
| `retreatSamples` | 145719 | 145567 | -2.5333 | 43 | 21 | 22 | 1 |
| `movementResolver.changes` | 279942 | 279903 | -0.65 | 46 | 21 | 25 | 0.6587 |
| `grenades.throws` | 78 | 91 | 0.2167 | 20 | 11 | 9 | 0.8238 |
| `grenades.bursts` | 76 | 90 | 0.2333 | 19 | 11 | 8 | 0.6476 |
| `grenades.wounded` | 43 | 42 | -0.0167 | 11 | 6 | 5 | 1 |
| `grenades.casualties` | 10 | 13 | 0.05 | 6 | 3 | 3 | 1 |
| `grenades.suppressed` | 101 | 108 | 0.1167 | 14 | 5 | 9 | 0.424 |
| `grenades.friendlyWounded` | 1 | 4 | 0.05 | 4 | 3 | 1 | 0.625 |
| `grenades.friendlyCasualties` | 1 | 1 | 0 | 2 | 1 | 1 | 1 |
| `grenades.aborted` | 11 | 15 | 0.0667 | 7 | 5 | 2 | 0.4531 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 13 | 15 | 0.0333 | 7 | 4 | 3 | 1 |
| `loopAlerts.length` | 2116 | 2060 | -0.9333 | 45 | 19 | 26 | 0.3713 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 299 | 330 | 0.5167 | 29 | 19 | 10 | 0.136 |
| `stallOutcomes.wakes` | 4 | 2 | -0.0333 | 2 | 0 | 2 | 0.5 |
| `stallOutcomes.repeats` | 1 | 0 | -0.0167 | 1 | 0 | 1 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3304 | 3339 | 0.5833 | 42 | 23 | 19 | 0.644 |
| `recon.contacts` | 766 | 783 | 0.2833 | 38 | 20 | 18 | 0.8714 |
| `recon.noContact` | 872 | 885 | 0.2167 | 30 | 15 | 15 | 1 |
| `recon.timeouts` | 123 | 122 | -0.0167 | 22 | 10 | 12 | 0.8318 |
| `recon.cancelled` | 1479 | 1496 | 0.2833 | 41 | 23 | 18 | 0.5327 |
| `recon.reportsDelivered` | 2911 | 2901 | -0.1667 | 40 | 23 | 17 | 0.4296 |
| `recon.retriggerBlocked` | 1078 | 1109 | 0.5167 | 32 | 18 | 14 | 0.5966 |
| `squadPerformance.meanOverall` | 4840.200000000002 | 4837.000000000001 | -0.0533 | 45 | 21 | 24 | 0.766 |
| `squadPerformance.p10Overall` | 4502 | 4491.9 | -0.1683 | 21 | 7 | 14 | 0.1892 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3711.5 | 3710.6000000000013 | -0.015 | 45 | 21 | 24 | 0.766 |
| `squadPerformance.meanMovement` | 5989.5999999999985 | 5989.9 | 0.005 | 18 | 8 | 10 | 0.8145 |
| `squadPerformance.meanControl` | 5534.600000000004 | 5532.700000000001 | -0.0317 | 44 | 22 | 22 | 1 |
| `squadPerformance.meanCohesion` | 5552.100000000002 | 5551.200000000001 | -0.015 | 41 | 20 | 21 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

907-fresh-20261210-0013 126 s (timeline) · 907-fresh-20261210-0026 145.05 s (timeline) · 907-fresh-20261210-0046 153 s (timeline) · 907-fresh-20261210-0010 154.05 s (timeline) · 907-fresh-20261210-0027 159 s (timeline) · 907-fresh-20261210-0002 161.1 s (timeline) · 907-fresh-20261210-0060 171 s (timeline) · 907-fresh-20261210-0032 174 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1954&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1954`); it opens the seed that parts earliest, and the dropdowns choose another.

