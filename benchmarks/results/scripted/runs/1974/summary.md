# Benchmark run #1974 · 60 seeds from `916-fresh-20261211` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&personalRetreat=0` · **ON** flags: `strategicInterception=0`
- claude/spec004-s3-cut-off-179698817513253 @ 1554a84 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48906866524) · build v29-dev

## Verdict

**MOVED: 60 of 60 pairs changed (median first part 267.525 s); 10 of 42 counters under p 0.05 (about 2.1 by chance), 3 under 0.0012; casualties +4.1% (p 0.5044)**

- Clears the Bonferroni line (p < 0.0012): squadPerformance.meanControl 5230.7 to 5356.3 (+2.4%, p 0.0001); movementResolver.changes 289186 to 274863 (-5.0%, p 0.0004); recon.retriggerBlocked 1473 to 1358 (-7.8%, p 0.0004).
- Under 0.05 only: recon.noContact 1052 to 965 (-8.3%, p 0.0014); squadPerformance.meanMovement 5976.8 to 5980.500000000002 (+0.1%, p 0.0026); recon.orders 1887 to 1707 (-9.5%, p 0.0046); squadPerformance.meanMission 3474.2 to 3384.0999999999985 (-2.6%, p 0.0086); squadPerformance.p10Overall 4465.299999999999 to 4459.999999999999 (-0.1%, p 0.0167); retreatSamples 117894 to 140748 (+19.4%, p 0.0247); recon.cancelled 609 to 546 (-10.3%, p 0.0402).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.043 (gate 1.25)
- the 60 changed records first part at simulated second: min 71.1, p10 214.05, median 267.525, p90 312.15, max 326.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2418 | 2517 | 1.65 | 56 | 31 | 25 | 0.5044 |
| `usKills` | 1170 | 1210 | 0.6667 | 59 | 32 | 27 | 0.6029 |
| `geKills` | 1248 | 1307 | 0.9833 | 57 | 31 | 26 | 0.5966 |
| `fire.total` | 65812 | 66278 | 7.7667 | 60 | 38 | 22 | 0.0519 |
| `fire.hits` | 5479 | 5978 | 8.3167 | 59 | 36 | 23 | 0.1175 |
| `retreatSamples` | 117894 | 140748 | 380.9 | 58 | 38 | 20 | 0.0247 |
| `movementResolver.changes` | 289186 | 274863 | -238.7167 | 60 | 16 | 44 | 0.0004 |
| `grenades.throws` | 98 | 97 | -0.0167 | 37 | 19 | 18 | 1 |
| `grenades.bursts` | 98 | 97 | -0.0167 | 37 | 19 | 18 | 1 |
| `grenades.wounded` | 70 | 60 | -0.1667 | 18 | 9 | 9 | 1 |
| `grenades.casualties` | 26 | 21 | -0.0833 | 13 | 6 | 7 | 1 |
| `grenades.suppressed` | 148 | 118 | -0.5 | 28 | 14 | 14 | 1 |
| `grenades.friendlyWounded` | 1 | 4 | 0.05 | 3 | 3 | 0 | 0.25 |
| `grenades.friendlyCasualties` | 0 | 1 | 0.0167 | 1 | 1 | 0 | 1 |
| `grenades.aborted` | 26 | 16 | -0.1667 | 11 | 3 | 8 | 0.2266 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 61 | 84 | 0.3833 | 44 | 28 | 16 | 0.0961 |
| `loopAlerts.length` | 2765 | 2601 | -2.7333 | 55 | 23 | 32 | 0.2806 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 378 | 411 | 0.55 | 52 | 27 | 25 | 0.8899 |
| `stallOutcomes.wakes` | 4 | 11 | 0.1167 | 10 | 8 | 2 | 0.1094 |
| `stallOutcomes.repeats` | 2 | 6 | 0.0667 | 5 | 4 | 1 | 0.375 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1887 | 1707 | -3 | 56 | 17 | 39 | 0.0046 |
| `recon.contacts` | 125 | 106 | -0.3167 | 42 | 20 | 22 | 0.8776 |
| `recon.noContact` | 1052 | 965 | -1.45 | 49 | 13 | 36 | 0.0014 |
| `recon.timeouts` | 15 | 21 | 0.1 | 20 | 12 | 8 | 0.5034 |
| `recon.cancelled` | 609 | 546 | -1.05 | 54 | 19 | 35 | 0.0402 |
| `recon.reportsDelivered` | 589 | 515 | -1.2333 | 46 | 24 | 22 | 0.883 |
| `recon.retriggerBlocked` | 1473 | 1358 | -1.9167 | 55 | 14 | 41 | 0.0004 |
| `squadPerformance.meanOverall` | 4678.199999999999 | 4665.4 | -0.2133 | 60 | 24 | 36 | 0.155 |
| `squadPerformance.p10Overall` | 4465.299999999999 | 4459.999999999999 | -0.0883 | 35 | 10 | 25 | 0.0167 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3474.2 | 3384.0999999999985 | -1.5017 | 59 | 19 | 40 | 0.0086 |
| `squadPerformance.meanMovement` | 5976.8 | 5980.500000000002 | 0.0617 | 50 | 36 | 14 | 0.0026 |
| `squadPerformance.meanControl` | 5230.7 | 5356.3 | 2.0933 | 58 | 44 | 14 | 0.0001 |
| `squadPerformance.meanCohesion` | 5530.7 | 5541.0999999999985 | 0.1733 | 59 | 36 | 23 | 0.1175 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

916-fresh-20261211-0014 71.1 s (timeline) · 916-fresh-20261211-0059 126 s (timeline) · 916-fresh-20261211-0029 202.05 s (timeline) · 916-fresh-20261211-0003 204 s (timeline) · 916-fresh-20261211-0007 212.1 s (timeline) · 916-fresh-20261211-0002 214.05 s (timeline) · 916-fresh-20261211-0046 215.1 s (timeline) · 916-fresh-20261211-0006 216 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1974&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1974`); it opens the seed that parts earliest, and the dropdowns choose another.

