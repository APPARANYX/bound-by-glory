# Benchmark run #1963 · 60 seeds from `907-fresh-20261210` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&orderDirections=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-21i9dp @ 2ecd5cf · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48699708550) · build v29-dev

## Verdict

**MOVED: 58 of 58 pairs changed (median first part 183.525 s); 4 of 42 counters under p 0.05 (about 2.1 by chance), 2 under 0.0012; casualties -2.0% (p 0.6718)**

- Clears the Bonferroni line (p < 0.0012): grenades.throws 82 to 136 (+65.9%, p 0.0011); grenades.bursts 82 to 136 (+65.9%, p 0.0011).
- Under 0.05 only: grenades.suppressed 130 to 254 (+95.4%, p 0.0026); grenades.wounded 58 to 124 (+113.8%, p 0.0072).

## Paired comparison (off against on)

- **58** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x1.029 (gate 1.25)
- the 58 changed records first part at simulated second: min 158.1, p10 165, median 183.525, p90 217.05, max 233.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2395 | 2347 | -0.8276 | 50 | 27 | 23 | 0.6718 |
| `usKills` | 1050 | 1064 | 0.2414 | 54 | 28 | 26 | 0.8919 |
| `geKills` | 1345 | 1283 | -1.069 | 55 | 25 | 30 | 0.5901 |
| `fire.total` | 64197 | 63770 | -7.3621 | 58 | 29 | 29 | 1 |
| `fire.hits` | 5352 | 5517 | 2.8448 | 56 | 34 | 22 | 0.1409 |
| `retreatSamples` | 123401 | 113299 | -174.1724 | 58 | 25 | 33 | 0.3581 |
| `movementResolver.changes` | 279847 | 275344 | -77.6379 | 58 | 24 | 34 | 0.237 |
| `grenades.throws` | 82 | 136 | 0.931 | 39 | 30 | 9 | 0.0011 |
| `grenades.bursts` | 82 | 136 | 0.931 | 39 | 30 | 9 | 0.0011 |
| `grenades.wounded` | 58 | 124 | 1.1379 | 21 | 17 | 4 | 0.0072 |
| `grenades.casualties` | 17 | 30 | 0.2241 | 17 | 10 | 7 | 0.6291 |
| `grenades.suppressed` | 130 | 254 | 2.1379 | 23 | 19 | 4 | 0.0026 |
| `grenades.friendlyWounded` | 2 | 3 | 0.0172 | 2 | 1 | 1 | 1 |
| `grenades.friendlyCasualties` | 1 | 0 | -0.0172 | 1 | 0 | 1 | 1 |
| `grenades.aborted` | 13 | 28 | 0.2586 | 16 | 11 | 5 | 0.2101 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 55 | 68 | 0.2241 | 41 | 23 | 18 | 0.5327 |
| `loopAlerts.length` | 2503 | 2484 | -0.3276 | 58 | 28 | 30 | 0.8957 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 368 | 397 | 0.5 | 52 | 25 | 27 | 0.8899 |
| `stallOutcomes.wakes` | 6 | 10 | 0.069 | 12 | 8 | 4 | 0.3877 |
| `stallOutcomes.repeats` | 1 | 5 | 0.069 | 6 | 5 | 1 | 0.2188 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1750 | 1795 | 0.7759 | 55 | 31 | 24 | 0.4188 |
| `recon.contacts` | 123 | 140 | 0.2931 | 41 | 25 | 16 | 0.211 |
| `recon.noContact` | 1006 | 1008 | 0.0345 | 47 | 23 | 24 | 1 |
| `recon.timeouts` | 8 | 16 | 0.1379 | 13 | 10 | 3 | 0.0923 |
| `recon.cancelled` | 558 | 554 | -0.069 | 48 | 24 | 24 | 1 |
| `recon.reportsDelivered` | 599 | 637 | 0.6552 | 51 | 28 | 23 | 0.5758 |
| `recon.retriggerBlocked` | 1396 | 1437 | 0.7069 | 49 | 30 | 19 | 0.1524 |
| `squadPerformance.meanOverall` | 4511.500000000001 | 4531.499999999999 | 0.3448 | 56 | 32 | 24 | 0.3497 |
| `squadPerformance.p10Overall` | 4302.7 | 4310.6 | 0.1362 | 38 | 21 | 17 | 0.6271 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3285.000000000001 | 3326.0999999999995 | 0.7086 | 58 | 28 | 30 | 0.8957 |
| `squadPerformance.meanMovement` | 5778.700000000001 | 5779.3 | 0.0103 | 45 | 21 | 24 | 0.766 |
| `squadPerformance.meanControl` | 5134.500000000001 | 5113.700000000001 | -0.3586 | 57 | 25 | 32 | 0.427 |
| `squadPerformance.meanCohesion` | 5381.000000000002 | 5359.399999999999 | -0.3724 | 58 | 25 | 33 | 0.3581 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

907-fresh-20261210-0022 158.1 s (timeline) · 907-fresh-20261210-0025 158.1 s (timeline) · 907-fresh-20261210-0013 163.05 s (timeline) · 907-fresh-20261210-0020 164.1 s (timeline) · 907-fresh-20261210-0033 164.1 s (timeline) · 907-fresh-20261210-0015 165 s (timeline) · 907-fresh-20261210-0007 166.05 s (timeline) · 907-fresh-20261210-0035 166.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1963&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1963`); it opens the seed that parts earliest, and the dropdowns choose another.

