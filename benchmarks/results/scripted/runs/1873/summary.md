# Benchmark run #1873 · 20 seeds from `815-accept-20261110` (us-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&controllerStructureChain=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ d6c4d62 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/46470243578) · build v29-dev

## Verdict

**MOVED: 20 of 20 pairs changed (median first part 156.075 s); 5 of 42 counters under p 0.05 (about 2.1 by chance), 2 under 0.0012; casualties +3.3% (p 1)**

- Clears the Bonferroni line (p < 0.0012): recon.orders 1151 to 689 (-40.1%, p 0); recon.cancelled 566 to 247 (-56.4%, p 0).
- Under 0.05 only: recon.contacts 284 to 141 (-50.4%, p 0.0026); recon.retriggerBlocked 329 to 294 (-10.6%, p 0.0042); recon.reportsDelivered 1125 to 604 (-46.3%, p 0.0118).

## Paired comparison (off against on)

- **20** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.061 (gate 1.25)
- the 20 changed records first part at simulated second: min 119.1, p10 132, median 156.075, p90 220.05, max 225

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 663 | 685 | 1.1 | 19 | 10 | 9 | 1 |
| `usKills` | 354 | 327 | -1.35 | 19 | 8 | 11 | 0.6476 |
| `geKills` | 309 | 358 | 2.45 | 20 | 13 | 7 | 0.2632 |
| `fire.total` | 25520 | 24835 | -34.25 | 20 | 7 | 13 | 0.2632 |
| `fire.hits` | 1725 | 1594 | -6.55 | 20 | 8 | 12 | 0.5034 |
| `retreatSamples` | 38756 | 42019 | 163.15 | 20 | 13 | 7 | 0.2632 |
| `movementResolver.changes` | 97729 | 100587 | 142.9 | 20 | 13 | 7 | 0.2632 |
| `grenades.throws` | 17 | 17 | 0 | 8 | 4 | 4 | 1 |
| `grenades.bursts` | 17 | 16 | -0.05 | 8 | 4 | 4 | 1 |
| `grenades.wounded` | 5 | 4 | -0.05 | 5 | 2 | 3 | 1 |
| `grenades.casualties` | 0 | 1 | 0.05 | 1 | 1 | 0 | 1 |
| `grenades.suppressed` | 6 | 6 | 0 | 7 | 3 | 4 | 1 |
| `grenades.friendlyWounded` | 2 | 0 | -0.1 | 2 | 0 | 2 | 0.5 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 3 | 1 | -0.1 | 1 | 0 | 1 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 3 | 9 | 0.3 | 11 | 8 | 3 | 0.2266 |
| `loopAlerts.length` | 631 | 745 | 5.7 | 19 | 14 | 5 | 0.0636 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 101 | 133 | 1.6 | 18 | 11 | 7 | 0.4807 |
| `stallOutcomes.wakes` | 3 | 1 | -0.1 | 4 | 1 | 3 | 0.625 |
| `stallOutcomes.repeats` | 1 | 0 | -0.05 | 1 | 0 | 1 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1151 | 689 | -23.1 | 20 | 0 | 20 | 0 |
| `recon.contacts` | 284 | 141 | -7.15 | 20 | 3 | 17 | 0.0026 |
| `recon.noContact` | 244 | 242 | -0.1 | 18 | 8 | 10 | 0.8145 |
| `recon.timeouts` | 43 | 40 | -0.15 | 16 | 8 | 8 | 1 |
| `recon.cancelled` | 566 | 247 | -15.95 | 20 | 0 | 20 | 0 |
| `recon.reportsDelivered` | 1125 | 604 | -26.05 | 20 | 4 | 16 | 0.0118 |
| `recon.retriggerBlocked` | 329 | 294 | -1.75 | 16 | 2 | 14 | 0.0042 |
| `squadPerformance.meanOverall` | 1609.3000000000004 | 1603.0000000000002 | -0.315 | 20 | 9 | 11 | 0.8238 |
| `squadPerformance.p10Overall` | 1486.4 | 1482.3 | -0.205 | 9 | 4 | 5 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 1255.7999999999997 | 1232 | -1.19 | 20 | 8 | 12 | 0.5034 |
| `squadPerformance.meanMovement` | 1995.5000000000002 | 1995.8999999999996 | 0.02 | 13 | 7 | 6 | 1 |
| `squadPerformance.meanControl` | 1850.8999999999999 | 1846.3 | -0.23 | 20 | 8 | 12 | 0.5034 |
| `squadPerformance.meanCohesion` | 1805.9 | 1809.7 | 0.19 | 18 | 9 | 9 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

815-accept-20261110-0012 119.1 s (timeline) · 815-accept-20261110-0004 132 s (timeline) · 815-accept-20261110-0015 132 s (timeline) · 815-accept-20261110-0007 145.05 s (timeline) · 815-accept-20261110-0014 146.1 s (timeline) · 815-accept-20261110-0011 149.1 s (timeline) · 815-accept-20261110-0016 153 s (timeline) · 815-accept-20261110-0009 154.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1873&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1873`); it opens the seed that parts earliest, and the dropdowns choose another.

