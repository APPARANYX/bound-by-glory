# Benchmark run #1940 · 60 seeds from `887t-fresh-20261209` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&stableStandDown=0` · **ON** flags: `strategicInterception=0`
- work/spec005-r4-release-reorder-fix @ a91da30 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48499003645) · build v29-dev

## Verdict

**MOVED: 60 of 60 pairs changed (median first part 6 s); 10 of 42 counters under p 0.05 (about 2.1 by chance), 1 under 0.0012; casualties +10.2% (p 0.0032)**

- Clears the Bonferroni line (p < 0.0012): movementResolver.changes 311469 to 284358 (-8.7%, p 0.0001).
- Under 0.05 only: geKills 1321 to 1465 (+10.9%, p 0.0027); casualties 2147 to 2366 (+10.2%, p 0.0032); recon.cancelled 1709 to 1523 (-10.9%, p 0.0119); squadPerformance.meanCohesion 5343.500000000002 to 5469.299999999997 (+2.4%, p 0.0135); regroups.entries 362 to 284 (-21.5%, p 0.027); retreatSamples 105173 to 122351 (+16.3%, p 0.0273); squadPerformance.meanMovement 5987.500000000004 to 5989.100000000001 (+0.0%, p 0.0336); recon.contacts 1025 to 893 (-12.9%, p 0.0363); recon.orders 3761 to 3468 (-7.8%, p 0.0479).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.985 (gate 1.25)
- the 60 changed records first part at simulated second: min 3, p10 5.1, median 6, p90 7.05, max 11.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2147 | 2366 | 3.65 | 57 | 40 | 17 | 0.0032 |
| `usKills` | 826 | 901 | 1.25 | 55 | 29 | 26 | 0.7877 |
| `geKills` | 1321 | 1465 | 2.4 | 55 | 39 | 16 | 0.0027 |
| `fire.total` | 57693 | 58298 | 10.0833 | 59 | 29 | 30 | 1 |
| `fire.hits` | 4849 | 5258 | 6.8167 | 59 | 32 | 27 | 0.6029 |
| `retreatSamples` | 105173 | 122351 | 286.3 | 60 | 39 | 21 | 0.0273 |
| `movementResolver.changes` | 311469 | 284358 | -451.85 | 60 | 15 | 45 | 0.0001 |
| `grenades.throws` | 137 | 105 | -0.5333 | 31 | 13 | 18 | 0.4731 |
| `grenades.bursts` | 137 | 104 | -0.55 | 32 | 13 | 19 | 0.3771 |
| `grenades.wounded` | 64 | 42 | -0.3667 | 25 | 10 | 15 | 0.4244 |
| `grenades.casualties` | 29 | 14 | -0.25 | 18 | 5 | 13 | 0.0963 |
| `grenades.suppressed` | 183 | 127 | -0.9333 | 27 | 13 | 14 | 1 |
| `grenades.friendlyWounded` | 4 | 9 | 0.0833 | 7 | 5 | 2 | 0.4531 |
| `grenades.friendlyCasualties` | 2 | 0 | -0.0333 | 2 | 0 | 2 | 0.5 |
| `grenades.aborted` | 17 | 16 | -0.0167 | 17 | 6 | 11 | 0.3323 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 6 | 4 | -0.0333 | 9 | 3 | 6 | 0.5078 |
| `loopAlerts.length` | 1869 | 1971 | 1.7 | 57 | 31 | 26 | 0.5966 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 362 | 284 | -1.3 | 53 | 18 | 35 | 0.027 |
| `stallOutcomes.wakes` | 3 | 3 | 0 | 6 | 3 | 3 | 1 |
| `stallOutcomes.repeats` | 2 | 2 | 0 | 4 | 2 | 2 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3761 | 3468 | -4.8833 | 58 | 21 | 37 | 0.0479 |
| `recon.contacts` | 1025 | 893 | -2.2 | 59 | 21 | 38 | 0.0363 |
| `recon.noContact` | 814 | 832 | 0.3 | 47 | 27 | 20 | 0.3817 |
| `recon.timeouts` | 120 | 155 | 0.5833 | 40 | 24 | 16 | 0.2682 |
| `recon.cancelled` | 1709 | 1523 | -3.1 | 58 | 19 | 39 | 0.0119 |
| `recon.reportsDelivered` | 4221 | 3910 | -5.1833 | 60 | 27 | 33 | 0.519 |
| `recon.retriggerBlocked` | 1093 | 1067 | -0.4333 | 56 | 25 | 31 | 0.5044 |
| `squadPerformance.meanOverall` | 4847.000000000001 | 4851.599999999999 | 0.0767 | 59 | 30 | 29 | 1 |
| `squadPerformance.p10Overall` | 4462.4 | 4471.499999999999 | 0.1517 | 37 | 22 | 15 | 0.324 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3841.5999999999985 | 3821.900000000001 | -0.3283 | 59 | 25 | 34 | 0.2976 |
| `squadPerformance.meanMovement` | 5987.500000000004 | 5989.100000000001 | 0.0267 | 38 | 26 | 12 | 0.0336 |
| `squadPerformance.meanControl` | 5495.000000000001 | 5488.600000000002 | -0.1067 | 60 | 31 | 29 | 0.8974 |
| `squadPerformance.meanCohesion` | 5343.500000000002 | 5469.299999999997 | 2.0967 | 60 | 40 | 20 | 0.0135 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

887t-fresh-20261209-0049 3 s (timeline) · 887t-fresh-20261209-0003 4.05 s (timeline) · 887t-fresh-20261209-0009 4.05 s (timeline) · 887t-fresh-20261209-0005 5.1 s (timeline) · 887t-fresh-20261209-0011 5.1 s (timeline) · 887t-fresh-20261209-0012 5.1 s (timeline) · 887t-fresh-20261209-0015 5.1 s (timeline) · 887t-fresh-20261209-0018 5.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1940&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec005-r4-release-reorder-fix/ai_flow_live.html?bench=1940&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1940`); it opens the seed that parts earliest, and the dropdowns choose another.

