# Benchmark run #1884 · 60 seeds from `846-fresh-20261202` (ge-defend), windows `0+600`

- **OFF** flags: `strategicInterception=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ fdda0f8 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/46917931270) · build v29-dev

## Verdict

**MOVED: 60 of 60 pairs changed (median first part 1.05 s); 5 of 42 counters under p 0.05 (about 2.1 by chance), 2 under 0.0012; casualties +0.4% (p 0.8919)**

- Clears the Bonferroni line (p < 0.0012): recon.noContact 696 to 839 (+20.5%, p 0); recon.cancelled 2054 to 1665 (-18.9%, p 0).
- Under 0.05 only: recon.orders 4002 to 3627 (-9.4%, p 0.0022); recon.contacts 1019 to 891 (-12.6%, p 0.044); squadPerformance.meanMovement 5988.300000000002 to 5986.700000000001 (-0.0%, p 0.047).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.985 (gate 1.25)
- the 60 changed records first part at simulated second: min 1.05, p10 1.05, median 1.05, p90 1.05, max 1.05

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2087 | 2095 | 0.1333 | 54 | 28 | 26 | 0.8919 |
| `usKills` | 823 | 840 | 0.2833 | 57 | 33 | 24 | 0.2892 |
| `geKills` | 1264 | 1255 | -0.15 | 56 | 29 | 27 | 0.8939 |
| `fire.total` | 64502 | 65518 | 16.9333 | 60 | 32 | 28 | 0.6989 |
| `fire.hits` | 4695 | 4807 | 1.8667 | 59 | 32 | 27 | 0.6029 |
| `retreatSamples` | 117412 | 119349 | 32.2833 | 60 | 30 | 30 | 1 |
| `movementResolver.changes` | 312267 | 302039 | -170.4667 | 60 | 23 | 37 | 0.0925 |
| `grenades.throws` | 102 | 126 | 0.4 | 32 | 17 | 15 | 0.8601 |
| `grenades.bursts` | 101 | 125 | 0.4 | 30 | 16 | 14 | 0.8555 |
| `grenades.wounded` | 72 | 84 | 0.2 | 17 | 12 | 5 | 0.1435 |
| `grenades.casualties` | 27 | 25 | -0.0333 | 12 | 6 | 6 | 1 |
| `grenades.suppressed` | 158 | 208 | 0.8333 | 19 | 14 | 5 | 0.0636 |
| `grenades.friendlyWounded` | 1 | 3 | 0.0333 | 2 | 1 | 1 | 1 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 21 | 14 | -0.1167 | 18 | 8 | 10 | 0.8145 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 8 | 12 | 0.0667 | 16 | 10 | 6 | 0.4545 |
| `loopAlerts.length` | 1883 | 1826 | -0.95 | 58 | 25 | 33 | 0.3581 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 322 | 296 | -0.4333 | 52 | 27 | 25 | 0.8899 |
| `stallOutcomes.wakes` | 4 | 6 | 0.0333 | 10 | 6 | 4 | 0.7539 |
| `stallOutcomes.repeats` | 0 | 2 | 0.0333 | 2 | 2 | 0 | 0.5 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 4002 | 3627 | -6.25 | 58 | 17 | 41 | 0.0022 |
| `recon.contacts` | 1019 | 891 | -2.1333 | 56 | 20 | 36 | 0.044 |
| `recon.noContact` | 696 | 839 | 2.3833 | 52 | 46 | 6 | 0 |
| `recon.timeouts` | 145 | 158 | 0.2167 | 43 | 25 | 18 | 0.3604 |
| `recon.cancelled` | 2054 | 1665 | -6.4833 | 60 | 11 | 49 | 0 |
| `recon.reportsDelivered` | 4103 | 3518 | -9.75 | 59 | 25 | 34 | 0.2976 |
| `recon.retriggerBlocked` | 1105 | 1057 | -0.8 | 51 | 19 | 32 | 0.0919 |
| `squadPerformance.meanOverall` | 4830.100000000002 | 4832.6 | 0.0417 | 59 | 31 | 28 | 0.7948 |
| `squadPerformance.p10Overall` | 4465.5 | 4466.4 | 0.015 | 38 | 18 | 20 | 0.8714 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3757.2000000000007 | 3743.9 | -0.2217 | 60 | 28 | 32 | 0.6989 |
| `squadPerformance.meanMovement` | 5988.300000000002 | 5986.700000000001 | -0.0267 | 37 | 12 | 25 | 0.047 |
| `squadPerformance.meanControl` | 5546.400000000001 | 5547.999999999997 | 0.0267 | 60 | 29 | 31 | 0.8974 |
| `squadPerformance.meanCohesion` | 5376.099999999999 | 5383.999999999998 | 0.1317 | 60 | 32 | 28 | 0.6989 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

846-fresh-20261202-0001 1.05 s (timeline) · 846-fresh-20261202-0002 1.05 s (timeline) · 846-fresh-20261202-0003 1.05 s (timeline) · 846-fresh-20261202-0004 1.05 s (timeline) · 846-fresh-20261202-0005 1.05 s (timeline) · 846-fresh-20261202-0006 1.05 s (timeline) · 846-fresh-20261202-0007 1.05 s (timeline) · 846-fresh-20261202-0008 1.05 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1884&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1884`); it opens the seed that parts earliest, and the dropdowns choose another.

