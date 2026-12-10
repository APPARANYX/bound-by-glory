# Benchmark run #1949 · 60 seeds from `887t-fresh-20261209` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&fleeContact=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-5839y5 @ 5a12af5 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48548410341) · build v29-dev

## Verdict

**MOVED: 59 of 60 pairs changed (median first part 272.025 s); 3 of 42 counters under p 0.05 (about 2.1 by chance), 2 under 0.0012; casualties +2.0% (p 0.766)**

- Clears the Bonferroni line (p < 0.0012): squadPerformance.meanOverall 4847.000000000001 to 4859.699999999999 (+0.3%, p 0.0005); squadPerformance.p10Overall 4462.4 to 4491.599999999999 (+0.7%, p 0.0005).
- Under 0.05 only: grenades.casualties 29 to 18 (-37.9%, p 0.0156).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **1** · runtime errors off 0 / on 0 · wall time on/off x1.014 (gate 1.25)
- the 58 changed records first part at simulated second: min 166.05, p10 217.05, median 272.025, p90 406.05, max 467.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2147 | 2190 | 0.7167 | 45 | 24 | 21 | 0.766 |
| `usKills` | 826 | 889 | 1.05 | 39 | 25 | 14 | 0.1081 |
| `geKills` | 1321 | 1301 | -0.3333 | 46 | 20 | 26 | 0.4614 |
| `fire.total` | 57693 | 56390 | -21.7167 | 49 | 20 | 29 | 0.2529 |
| `fire.hits` | 4849 | 4920 | 1.1833 | 48 | 26 | 22 | 0.6655 |
| `retreatSamples` | 105173 | 104737 | -7.2667 | 50 | 26 | 24 | 0.8877 |
| `movementResolver.changes` | 311469 | 313370 | 31.6833 | 51 | 28 | 23 | 0.5758 |
| `grenades.throws` | 137 | 130 | -0.1167 | 17 | 6 | 11 | 0.3323 |
| `grenades.bursts` | 137 | 130 | -0.1167 | 17 | 6 | 11 | 0.3323 |
| `grenades.wounded` | 64 | 66 | 0.0333 | 14 | 6 | 8 | 0.7905 |
| `grenades.casualties` | 29 | 18 | -0.1833 | 7 | 0 | 7 | 0.0156 |
| `grenades.suppressed` | 183 | 173 | -0.1667 | 17 | 8 | 9 | 1 |
| `grenades.friendlyWounded` | 4 | 6 | 0.0333 | 1 | 1 | 0 | 1 |
| `grenades.friendlyCasualties` | 2 | 2 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 17 | 25 | 0.1333 | 10 | 6 | 4 | 0.7539 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 6 | 8 | 0.0333 | 7 | 4 | 3 | 1 |
| `loopAlerts.length` | 1869 | 1858 | -0.1833 | 45 | 21 | 24 | 0.766 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 362 | 371 | 0.15 | 34 | 15 | 19 | 0.6076 |
| `stallOutcomes.wakes` | 3 | 5 | 0.0333 | 4 | 3 | 1 | 0.625 |
| `stallOutcomes.repeats` | 2 | 0 | -0.0333 | 2 | 0 | 2 | 0.5 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3761 | 3773 | 0.2 | 46 | 29 | 17 | 0.1038 |
| `recon.contacts` | 1025 | 1069 | 0.7333 | 44 | 27 | 17 | 0.1742 |
| `recon.noContact` | 814 | 815 | 0.0167 | 38 | 18 | 20 | 0.8714 |
| `recon.timeouts` | 120 | 121 | 0.0167 | 21 | 9 | 12 | 0.6636 |
| `recon.cancelled` | 1709 | 1693 | -0.2667 | 46 | 25 | 21 | 0.6587 |
| `recon.reportsDelivered` | 4221 | 4289 | 1.1333 | 50 | 28 | 22 | 0.4799 |
| `recon.retriggerBlocked` | 1093 | 1094 | 0.0167 | 39 | 18 | 21 | 0.7493 |
| `squadPerformance.meanOverall` | 4847.000000000001 | 4859.699999999999 | 0.2117 | 54 | 40 | 14 | 0.0005 |
| `squadPerformance.p10Overall` | 4462.4 | 4491.599999999999 | 0.4867 | 38 | 30 | 8 | 0.0005 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3841.5999999999985 | 3851.0000000000005 | 0.1567 | 50 | 27 | 23 | 0.6718 |
| `squadPerformance.meanMovement` | 5987.500000000004 | 5987.800000000002 | 0.005 | 22 | 13 | 9 | 0.5235 |
| `squadPerformance.meanControl` | 5495.000000000001 | 5490.900000000001 | -0.0683 | 50 | 26 | 24 | 0.8877 |
| `squadPerformance.meanCohesion` | 5343.500000000002 | 5333.200000000001 | -0.1717 | 49 | 21 | 28 | 0.3916 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

887t-fresh-20261209-0055 166.05 s (timeline) · 887t-fresh-20261209-0026 183 s (timeline) · 887t-fresh-20261209-0041 190.05 s (timeline) · 887t-fresh-20261209-0044 208.05 s (timeline) · 887t-fresh-20261209-0005 217.05 s (timeline) · 887t-fresh-20261209-0034 217.05 s (timeline) · 887t-fresh-20261209-0011 218.1 s (timeline) · 887t-fresh-20261209-0023 220.05 s (stress)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1949&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1949`); it opens the seed that parts earliest, and the dropdowns choose another.

