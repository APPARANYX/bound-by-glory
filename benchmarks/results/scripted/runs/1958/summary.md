# Benchmark run #1958 · 60 seeds from `907-fresh-20261210` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&orderDirections=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-21i9dp @ de31904 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48629748586) · build v29-dev

## Verdict

**WEAK: 57 of 60 pairs changed (median first part 213 s); 2 of 42 counters under p 0.05 (about 2.1 by chance); casualties -1.8% (p 0.2327)**

- Under 0.05 only: grenades.wounded 126 to 106 (-15.9%, p 0.0213); squadPerformance.p10Overall 4485.8 to 4507.4 (+0.5%, p 0.0315).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **3** · runtime errors off 0 / on 0 · wall time on/off x1.005 (gate 1.25)
- the 57 changed records first part at simulated second: min 146.1, p10 159, median 213, p90 363, max 444

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2564 | 2517 | -0.7833 | 45 | 18 | 27 | 0.2327 |
| `usKills` | 1042 | 970 | -1.2 | 42 | 18 | 24 | 0.4408 |
| `geKills` | 1522 | 1547 | 0.4167 | 48 | 27 | 21 | 0.4709 |
| `fire.total` | 68376 | 65026 | -55.8333 | 51 | 19 | 32 | 0.0919 |
| `fire.hits` | 5858 | 5793 | -1.0833 | 50 | 26 | 24 | 0.8877 |
| `retreatSamples` | 126943 | 125411 | -25.5333 | 50 | 21 | 29 | 0.3222 |
| `movementResolver.changes` | 250059 | 248328 | -28.85 | 53 | 25 | 28 | 0.7838 |
| `grenades.throws` | 180 | 167 | -0.2167 | 26 | 10 | 16 | 0.3269 |
| `grenades.bursts` | 178 | 165 | -0.2167 | 26 | 10 | 16 | 0.3269 |
| `grenades.wounded` | 126 | 106 | -0.3333 | 16 | 3 | 13 | 0.0213 |
| `grenades.casualties` | 54 | 41 | -0.2167 | 13 | 4 | 9 | 0.2668 |
| `grenades.suppressed` | 331 | 322 | -0.15 | 18 | 9 | 9 | 1 |
| `grenades.friendlyWounded` | 11 | 6 | -0.0833 | 3 | 0 | 3 | 0.25 |
| `grenades.friendlyCasualties` | 5 | 3 | -0.0333 | 2 | 0 | 2 | 0.5 |
| `grenades.aborted` | 31 | 23 | -0.1333 | 13 | 6 | 7 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 11 | 12 | 0.0167 | 10 | 5 | 5 | 1 |
| `loopAlerts.length` | 1871 | 1805 | -1.1 | 49 | 24 | 25 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 340 | 337 | -0.05 | 35 | 18 | 17 | 1 |
| `stallOutcomes.wakes` | 8 | 7 | -0.0167 | 7 | 3 | 4 | 1 |
| `stallOutcomes.repeats` | 0 | 1 | 0.0167 | 1 | 1 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3486 | 3421 | -1.0833 | 51 | 19 | 32 | 0.0919 |
| `recon.contacts` | 834 | 765 | -1.15 | 46 | 19 | 27 | 0.302 |
| `recon.noContact` | 948 | 954 | 0.1 | 33 | 17 | 16 | 1 |
| `recon.timeouts` | 139 | 148 | 0.15 | 28 | 17 | 11 | 0.3449 |
| `recon.cancelled` | 1503 | 1492 | -0.1833 | 45 | 23 | 22 | 1 |
| `recon.reportsDelivered` | 3124 | 3006 | -1.9667 | 47 | 19 | 28 | 0.243 |
| `recon.retriggerBlocked` | 1078 | 1101 | 0.3833 | 41 | 21 | 20 | 1 |
| `squadPerformance.meanOverall` | 4848.1 | 4858.9 | 0.18 | 49 | 30 | 19 | 0.1524 |
| `squadPerformance.p10Overall` | 4485.8 | 4507.4 | 0.36 | 43 | 29 | 14 | 0.0315 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3776.5999999999995 | 3784.2000000000007 | 0.1267 | 50 | 29 | 21 | 0.3222 |
| `squadPerformance.meanMovement` | 5989.599999999999 | 5989.699999999999 | 0.0017 | 25 | 13 | 12 | 1 |
| `squadPerformance.meanControl` | 5526.2 | 5529.7 | 0.0583 | 49 | 25 | 24 | 1 |
| `squadPerformance.meanCohesion` | 5476.000000000002 | 5478.500000000001 | 0.0417 | 51 | 26 | 25 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

907-fresh-20261210-0016 146.1 s (timeline) · 907-fresh-20261210-0007 150 s (timeline) · 907-fresh-20261210-0023 151.05 s (timeline) · 907-fresh-20261210-0052 156 s (timeline) · 907-fresh-20261210-0015 157.05 s (timeline) · 907-fresh-20261210-0029 159 s (timeline) · 907-fresh-20261210-0049 159 s (timeline) · 907-fresh-20261210-0048 162 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1958&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1958`); it opens the seed that parts earliest, and the dropdowns choose another.

