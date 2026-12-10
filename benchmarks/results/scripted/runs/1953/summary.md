# Benchmark run #1953 · 60 seeds from `907-fresh-20261210` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&orderDirections=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-21i9dp @ 511b38e · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48592636985) · build v29-dev

## Verdict

**QUIET: 10 of 60 pairs changed (median first part 364.05 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties -0.6% (p 0.7266)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **50** · runtime errors off 0 / on 0 · wall time on/off x1.005 (gate 1.25)
- the 9 changed records first part at simulated second: min 305.1, p10 305.1, median 364.05, p90 392.1, max 392.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2390 | 2376 | -0.2333 | 8 | 3 | 5 | 0.7266 |
| `usKills` | 1063 | 1056 | -0.1167 | 7 | 3 | 4 | 1 |
| `geKills` | 1327 | 1320 | -0.1167 | 8 | 2 | 6 | 0.2891 |
| `fire.total` | 63391 | 63065 | -5.4333 | 8 | 4 | 4 | 1 |
| `fire.hits` | 5468 | 5427 | -0.6833 | 8 | 2 | 6 | 0.2891 |
| `retreatSamples` | 118303 | 117115 | -19.8 | 8 | 4 | 4 | 1 |
| `movementResolver.changes` | 325476 | 325650 | 2.9 | 8 | 5 | 3 | 0.7266 |
| `grenades.throws` | 68 | 68 | 0 | 6 | 3 | 3 | 1 |
| `grenades.bursts` | 67 | 67 | 0 | 6 | 3 | 3 | 1 |
| `grenades.wounded` | 45 | 46 | 0.0167 | 2 | 1 | 1 | 1 |
| `grenades.casualties` | 19 | 21 | 0.0333 | 2 | 2 | 0 | 0.5 |
| `grenades.suppressed` | 94 | 94 | 0 | 3 | 1 | 2 | 1 |
| `grenades.friendlyWounded` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 9 | 8 | -0.0167 | 1 | 0 | 1 | 1 |
| `movementStalls.length` | 3 | 3 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 62 | 62 | 0 | 5 | 2 | 3 | 1 |
| `loopAlerts.length` | 2814 | 2795 | -0.3167 | 8 | 2 | 6 | 0.2891 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 440 | 451 | 0.1833 | 7 | 5 | 2 | 0.4531 |
| `stallOutcomes.wakes` | 6 | 9 | 0.05 | 3 | 3 | 0 | 0.25 |
| `stallOutcomes.repeats` | 3 | 5 | 0.0333 | 2 | 2 | 0 | 0.5 |
| `timeline.stalledOnsets` | 4 | 4 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 64 | 64 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 4 | 4 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 64 | 64 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1803 | 1802 | -0.0167 | 7 | 3 | 4 | 1 |
| `recon.contacts` | 123 | 122 | -0.0167 | 7 | 3 | 4 | 1 |
| `recon.noContact` | 1024 | 1027 | 0.05 | 6 | 3 | 3 | 1 |
| `recon.timeouts` | 14 | 16 | 0.0333 | 2 | 2 | 0 | 0.5 |
| `recon.cancelled` | 569 | 565 | -0.0667 | 8 | 2 | 6 | 0.2891 |
| `recon.reportsDelivered` | 596 | 603 | 0.1167 | 5 | 3 | 2 | 1 |
| `recon.retriggerBlocked` | 1430 | 1432 | 0.0333 | 6 | 2 | 4 | 0.6875 |
| `squadPerformance.meanOverall` | 4676.500000000001 | 4675 | -0.025 | 8 | 2 | 6 | 0.2891 |
| `squadPerformance.p10Overall` | 4459.4 | 4458.9 | -0.0083 | 2 | 1 | 1 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3406.500000000001 | 3411.500000000001 | 0.0833 | 8 | 5 | 3 | 0.7266 |
| `squadPerformance.meanMovement` | 5978.099999999999 | 5978.2 | 0.0017 | 3 | 2 | 1 | 1 |
| `squadPerformance.meanControl` | 5279.899999999999 | 5277.899999999999 | -0.0333 | 8 | 5 | 3 | 0.7266 |
| `squadPerformance.meanCohesion` | 5568.5 | 5565.3 | -0.0533 | 8 | 2 | 6 | 0.2891 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

907-fresh-20261210-0002 305.1 s (timeline) · 907-fresh-20261210-0019 314.1 s (timeline) · 907-fresh-20261210-0018 336 s (timeline) · 907-fresh-20261210-0003 359.1 s (timeline) · 907-fresh-20261210-0004 364.05 s (timeline) · 907-fresh-20261210-0029 375 s (timeline) · 907-fresh-20261210-0040 379.05 s (timeline) · 907-fresh-20261210-0012 389.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1953&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1953`); it opens the seed that parts earliest, and the dropdowns choose another.

