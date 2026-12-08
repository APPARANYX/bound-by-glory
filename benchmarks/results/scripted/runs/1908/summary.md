# Benchmark run #1908 · 60 seeds from `867-fresh-20261207` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0&contactTargetFire=0` · **ON** flags: `strategicInterception=0`
- work/playtest-root-cause-fixes @ acfd20c · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/47981682378) · build v29-dev

## Verdict

**QUIET: 60 of 60 pairs changed (median first part 233.1 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties -1.1% (p 0.7914)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.998 (gate 1.25)
- the 60 changed records first part at simulated second: min 193.05, p10 205.05, median 233.1, p90 278.1, max 330.15

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2162 | 2139 | -0.3833 | 57 | 30 | 27 | 0.7914 |
| `usKills` | 974 | 903 | -1.1833 | 54 | 29 | 25 | 0.6835 |
| `geKills` | 1188 | 1236 | 0.8 | 54 | 27 | 27 | 1 |
| `fire.total` | 71218 | 72852 | 27.2333 | 60 | 30 | 30 | 1 |
| `fire.hits` | 5039 | 4956 | -1.3833 | 58 | 25 | 33 | 0.3581 |
| `retreatSamples` | 106720 | 99294 | -123.7667 | 60 | 22 | 38 | 0.0519 |
| `movementResolver.changes` | 403016 | 405817 | 46.6833 | 60 | 37 | 23 | 0.0925 |
| `grenades.throws` | 79 | 89 | 0.1667 | 32 | 16 | 16 | 1 |
| `grenades.bursts` | 78 | 89 | 0.1833 | 31 | 16 | 15 | 1 |
| `grenades.wounded` | 49 | 54 | 0.0833 | 17 | 9 | 8 | 1 |
| `grenades.casualties` | 17 | 14 | -0.05 | 9 | 4 | 5 | 1 |
| `grenades.suppressed` | 90 | 101 | 0.1833 | 21 | 13 | 8 | 0.3833 |
| `grenades.friendlyWounded` | 2 | 3 | 0.0167 | 5 | 3 | 2 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 20 | 18 | -0.0333 | 19 | 8 | 11 | 0.6476 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 44 | 36 | -0.1333 | 32 | 16 | 16 | 1 |
| `loopAlerts.length` | 2831 | 2872 | 0.6833 | 60 | 29 | 31 | 0.8974 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 467 | 452 | -0.25 | 54 | 28 | 26 | 0.8919 |
| `stallOutcomes.wakes` | 9 | 11 | 0.0333 | 14 | 8 | 6 | 0.7905 |
| `stallOutcomes.repeats` | 5 | 5 | 0 | 6 | 3 | 3 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1463 | 1506 | 0.7167 | 57 | 30 | 27 | 0.7914 |
| `recon.contacts` | 117 | 109 | -0.1333 | 49 | 23 | 26 | 0.7754 |
| `recon.noContact` | 921 | 936 | 0.25 | 45 | 28 | 17 | 0.1352 |
| `recon.timeouts` | 15 | 15 | 0 | 15 | 8 | 7 | 1 |
| `recon.cancelled` | 373 | 405 | 0.5333 | 53 | 30 | 23 | 0.4101 |
| `recon.reportsDelivered` | 498 | 485 | -0.2167 | 53 | 26 | 27 | 1 |
| `recon.retriggerBlocked` | 1250 | 1284 | 0.5667 | 52 | 30 | 22 | 0.3317 |
| `squadPerformance.meanOverall` | 4653.700000000001 | 4655.2 | 0.025 | 59 | 29 | 30 | 1 |
| `squadPerformance.p10Overall` | 4438.599999999999 | 4448.600000000001 | 0.1667 | 30 | 18 | 12 | 0.3616 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3406.5999999999995 | 3424.4000000000005 | 0.2967 | 60 | 36 | 24 | 0.155 |
| `squadPerformance.meanMovement` | 5974.100000000001 | 5974.300000000002 | 0.0033 | 35 | 17 | 18 | 1 |
| `squadPerformance.meanControl` | 5297.399999999999 | 5278.500000000003 | -0.315 | 59 | 26 | 33 | 0.435 |
| `squadPerformance.meanCohesion` | 5422.299999999999 | 5381.400000000001 | -0.6817 | 59 | 23 | 36 | 0.1175 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

867-fresh-20261207-0028 193.05 s (timeline) · 867-fresh-20261207-0047 198 s (timeline) · 867-fresh-20261207-0058 198 s (timeline) · 867-fresh-20261207-0015 199.05 s (timeline) · 867-fresh-20261207-0039 203.1 s (timeline) · 867-fresh-20261207-0029 205.05 s (timeline) · 867-fresh-20261207-0021 208.05 s (timeline) · 867-fresh-20261207-0044 208.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1908&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/playtest-root-cause-fixes/ai_flow_live.html?bench=1908&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1908`); it opens the seed that parts earliest, and the dropdowns choose another.

