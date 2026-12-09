# Benchmark run #1922 · 60 seeds from `882-fresh-20261209` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0&orderLifetime=0` · **ON** flags: `strategicInterception=0`
- work/spec005-r5-order-lifetime @ f6fb73d · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/48253242311) · build v29-dev

## Verdict

**QUIET: 60 of 60 pairs changed (median first part 473.1 s); 0 of 42 counters under p 0.05 (about 2.1 by chance); casualties -0.0% (p 1)**

- No counter has a sign test under 0.05: no detectable effect on these counters at this many seeds.

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.983 (gate 1.25)
- the 2 changed records first part at simulated second: min 350.1, p10 350.1, median 473.1, p90 596.1, max 596.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2069 | 2068 | -0.0167 | 1 | 0 | 1 | 1 |
| `usKills` | 736 | 734 | -0.0333 | 1 | 0 | 1 | 1 |
| `geKills` | 1333 | 1334 | 0.0167 | 1 | 1 | 0 | 1 |
| `fire.total` | 59645 | 59660 | 0.25 | 1 | 1 | 0 | 1 |
| `fire.hits` | 4651 | 4644 | -0.1167 | 1 | 0 | 1 | 1 |
| `retreatSamples` | 112177 | 112116 | -1.0167 | 1 | 0 | 1 | 1 |
| `movementResolver.changes` | 305522 | 305557 | 0.5833 | 2 | 2 | 0 | 0.5 |
| `grenades.throws` | 87 | 87 | 0 | 0 | 0 | 0 | 1 |
| `grenades.bursts` | 87 | 87 | 0 | 0 | 0 | 0 | 1 |
| `grenades.wounded` | 47 | 47 | 0 | 0 | 0 | 0 | 1 |
| `grenades.casualties` | 22 | 22 | 0 | 0 | 0 | 0 | 1 |
| `grenades.suppressed` | 120 | 120 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyWounded` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 25 | 25 | 0 | 0 | 0 | 0 | 1 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 8 | 8 | 0 | 0 | 0 | 0 | 1 |
| `loopAlerts.length` | 1707 | 1703 | -0.0667 | 1 | 0 | 1 | 1 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 350 | 349 | -0.0167 | 1 | 0 | 1 | 1 |
| `stallOutcomes.wakes` | 9 | 9 | 0 | 0 | 0 | 0 | 1 |
| `stallOutcomes.repeats` | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 3592 | 3591 | -0.0167 | 1 | 0 | 1 | 1 |
| `recon.contacts` | 994 | 998 | 0.0667 | 1 | 1 | 0 | 1 |
| `recon.noContact` | 762 | 763 | 0.0167 | 1 | 1 | 0 | 1 |
| `recon.timeouts` | 151 | 152 | 0.0167 | 1 | 1 | 0 | 1 |
| `recon.cancelled` | 1606 | 1600 | -0.1 | 1 | 0 | 1 | 1 |
| `recon.reportsDelivered` | 4071 | 4079 | 0.1333 | 1 | 1 | 0 | 1 |
| `recon.retriggerBlocked` | 1002 | 1000 | -0.0333 | 1 | 0 | 1 | 1 |
| `squadPerformance.meanOverall` | 4842.6 | 4842.3 | -0.005 | 1 | 0 | 1 | 1 |
| `squadPerformance.p10Overall` | 4462.500000000001 | 4462.500000000001 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3781 | 3781.6 | 0.01 | 1 | 1 | 0 | 1 |
| `squadPerformance.meanMovement` | 5987.600000000002 | 5987.600000000002 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanControl` | 5540.000000000001 | 5540.200000000001 | 0.0033 | 1 | 1 | 0 | 1 |
| `squadPerformance.meanCohesion` | 5365.799999999999 | 5364.2 | -0.0267 | 1 | 0 | 1 | 1 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 2 seeds that part earliest (simulated seconds)

882-fresh-20261209-0008 350.1 s (timeline) · 882-fresh-20261209-0026 596.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1922&repo=APPARANYX%2Fbound-by-glory&view=brain3d) · [the same on this branch's viewer](https://test.ivandpopov.com/grasstex/preview/spec005-r5-order-lifetime/ai_flow_live.html?bench=1922&repo=APPARANYX%2Fbound-by-glory&view=brain3d) (it has the change before it reaches main)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1922`); it opens the seed that parts earliest, and the dropdowns choose another.

