# Benchmark run #1961 · 60 seeds from `907-fresh-20261210` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&orderDirections=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-21i9dp @ 51e389d · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48652955683) · build v29-dev

## Verdict

**QUIET: 59 of 60 pairs changed (median first part 230.55 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties +2.3% (p 0.5682)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **1** · runtime errors off 0 / on 0 · wall time on/off x1.014 (gate 1.25)
- the 58 changed records first part at simulated second: min 96, p10 149.1, median 230.55, p90 356.1, max 584.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2411 | 2467 | 0.9333 | 49 | 27 | 22 | 0.5682 |
| `usKills` | 1295 | 1276 | -0.3167 | 47 | 25 | 22 | 0.7709 |
| `geKills` | 1116 | 1191 | 1.25 | 49 | 27 | 22 | 0.5682 |
| `fire.total` | 75079 | 73012 | -34.45 | 55 | 23 | 32 | 0.2806 |
| `fire.hits` | 5710 | 5486 | -3.7333 | 52 | 25 | 27 | 0.8899 |
| `retreatSamples` | 143180 | 145248 | 34.4667 | 54 | 26 | 28 | 0.8919 |
| `movementResolver.changes` | 252640 | 254760 | 35.3333 | 55 | 31 | 24 | 0.4188 |
| `grenades.throws` | 91 | 88 | -0.05 | 33 | 11 | 22 | 0.0801 |
| `grenades.bursts` | 90 | 87 | -0.05 | 33 | 11 | 22 | 0.0801 |
| `grenades.wounded` | 45 | 39 | -0.1 | 17 | 7 | 10 | 0.6291 |
| `grenades.casualties` | 24 | 16 | -0.1333 | 12 | 5 | 7 | 0.7744 |
| `grenades.suppressed` | 112 | 112 | 0 | 15 | 7 | 8 | 1 |
| `grenades.friendlyWounded` | 1 | 1 | 0 | 2 | 1 | 1 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 11 | 5 | -0.1 | 8 | 1 | 7 | 0.0703 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 22 | 18 | -0.0667 | 16 | 8 | 8 | 1 |
| `loopAlerts.length` | 1915 | 1935 | 0.3333 | 52 | 30 | 22 | 0.3317 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 295 | 305 | 0.1667 | 43 | 22 | 21 | 1 |
| `stallOutcomes.wakes` | 11 | 9 | -0.0333 | 6 | 2 | 4 | 0.6875 |
| `stallOutcomes.repeats` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3338 | 3325 | -0.2167 | 50 | 25 | 25 | 1 |
| `recon.contacts` | 760 | 778 | 0.3 | 50 | 26 | 24 | 0.8877 |
| `recon.noContact` | 905 | 890 | -0.25 | 43 | 16 | 27 | 0.1263 |
| `recon.timeouts` | 117 | 125 | 0.1333 | 39 | 20 | 19 | 1 |
| `recon.cancelled` | 1482 | 1464 | -0.3 | 49 | 21 | 28 | 0.3916 |
| `recon.reportsDelivered` | 2733 | 2688 | -0.75 | 53 | 30 | 23 | 0.4101 |
| `recon.retriggerBlocked` | 1114 | 1116 | 0.0333 | 39 | 21 | 18 | 0.7493 |
| `squadPerformance.meanOverall` | 4830.4 | 4838.600000000001 | 0.1367 | 55 | 30 | 25 | 0.5901 |
| `squadPerformance.p10Overall` | 4487.1 | 4488.9 | 0.03 | 36 | 19 | 17 | 0.8679 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3690.4999999999995 | 3704.799999999999 | 0.2383 | 53 | 29 | 24 | 0.5831 |
| `squadPerformance.meanMovement` | 5989.3 | 5989.6 | 0.005 | 31 | 14 | 17 | 0.7201 |
| `squadPerformance.meanControl` | 5563.600000000003 | 5561.299999999997 | -0.0383 | 53 | 28 | 25 | 0.7838 |
| `squadPerformance.meanCohesion` | 5536.399999999999 | 5535.999999999999 | -0.0067 | 53 | 31 | 22 | 0.2717 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

907-fresh-20261210-0026 96 s (timeline) · 907-fresh-20261210-0059 123 s (timeline) · 907-fresh-20261210-0019 139.05 s (timeline) · 907-fresh-20261210-0013 142.05 s (timeline) · 907-fresh-20261210-0020 146.1 s (timeline) · 907-fresh-20261210-0014 149.1 s (timeline) · 907-fresh-20261210-0016 151.05 s (timeline) · 907-fresh-20261210-0002 160.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1961&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1961`); it opens the seed that parts earliest, and the dropdowns choose another.

