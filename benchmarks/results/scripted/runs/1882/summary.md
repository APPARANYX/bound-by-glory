# Benchmark run #1882 · 60 seeds from `846-fresh-20261202` (meeting), windows `0+600`

- **OFF** flags: `strategicInterception=0` · **ON** flags: `strategicInterception=0`
- claude/project-thread-9savpi @ fdda0f8 · [run](https://github.com/APPARANYX/bound-by-glory/actions/runs/46917901895) · build v29-dev

## Verdict

**MOVED: 60 of 60 pairs changed (median first part 2.1 s); 5 of 42 counters under p 0.05 (about 2.1 by chance), 1 under 0.0012; casualties +5.3% (p 0.1175)**

- Clears the Bonferroni line (p < 0.0012): recon.noContact 825 to 984 (+19.3%, p 0).
- Under 0.05 only: recon.cancelled 519 to 421 (-18.9%, p 0.0013); geKills 1237 to 1330 (+7.5%, p 0.0086); loopAlerts.length 2992 to 2652 (-11.4%, p 0.0086); squadPerformance.meanOverall 4642.9 to 4652.099999999999 (+0.2%, p 0.0363).

## Paired comparison (off against on)

- **60** pairs (unpaired: off 0, on 0) · identical in every field: **0** · runtime errors off 0 / on 0 · wall time on/off x0.966 (gate 1.25)
- the 60 changed records first part at simulated second: min 1.05, p10 1.05, median 2.1, p90 2.1, max 2.1

| counter | off | on | mean diff per pair | pairs changed | on more | on fewer | sign p |
|---|---:|---:|---:|---:|---:|---:|---:|
| `casualties` | 2169 | 2283 | 1.9 | 59 | 36 | 23 | 0.1175 |
| `usKills` | 932 | 953 | 0.35 | 57 | 26 | 31 | 0.5966 |
| `geKills` | 1237 | 1330 | 1.55 | 59 | 40 | 19 | 0.0086 |
| `fire.total` | 73469 | 73314 | -2.5833 | 60 | 28 | 32 | 0.6989 |
| `fire.hits` | 4733 | 5092 | 5.9833 | 58 | 35 | 23 | 0.148 |
| `retreatSamples` | 99259 | 98867 | -6.5333 | 60 | 27 | 33 | 0.519 |
| `movementResolver.changes` | 411109 | 408407 | -45.0333 | 59 | 29 | 30 | 1 |
| `grenades.throws` | 136 | 108 | -0.4667 | 32 | 11 | 21 | 0.1102 |
| `grenades.bursts` | 136 | 108 | -0.4667 | 32 | 11 | 21 | 0.1102 |
| `grenades.wounded` | 95 | 104 | 0.15 | 28 | 11 | 17 | 0.3449 |
| `grenades.casualties` | 33 | 40 | 0.1167 | 21 | 9 | 12 | 0.6636 |
| `grenades.suppressed` | 218 | 208 | -0.1667 | 32 | 12 | 20 | 0.2153 |
| `grenades.friendlyWounded` | 0 | 4 | 0.0667 | 3 | 3 | 0 | 0.25 |
| `grenades.friendlyCasualties` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `grenades.aborted` | 34 | 32 | -0.0333 | 24 | 13 | 11 | 0.8388 |
| `movementStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `routeStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `targetlessStalls.length` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `vacantObjectiveStalls.length` | 57 | 39 | -0.3 | 35 | 15 | 20 | 0.4996 |
| `loopAlerts.length` | 2992 | 2652 | -5.6667 | 59 | 19 | 40 | 0.0086 |
| `writerConflicts` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `regroups.entries` | 454 | 387 | -1.1167 | 54 | 20 | 34 | 0.0759 |
| `stallOutcomes.wakes` | 17 | 8 | -0.15 | 17 | 5 | 12 | 0.1435 |
| `stallOutcomes.repeats` | 3 | 5 | 0.0333 | 6 | 4 | 2 | 0.6875 |
| `timeline.stalledOnsets` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamples` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledOnsetsRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `timeline.stalledSamplesRepeated` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `recon.orders` | 1527 | 1581 | 0.9 | 57 | 31 | 26 | 0.5966 |
| `recon.contacts` | 113 | 103 | -0.1667 | 46 | 20 | 26 | 0.4614 |
| `recon.noContact` | 825 | 984 | 2.65 | 54 | 45 | 9 | 0 |
| `recon.timeouts` | 24 | 17 | -0.1167 | 25 | 9 | 16 | 0.2295 |
| `recon.cancelled` | 519 | 421 | -1.6333 | 57 | 16 | 41 | 0.0013 |
| `recon.reportsDelivered` | 427 | 411 | -0.2667 | 53 | 24 | 29 | 0.5831 |
| `recon.retriggerBlocked` | 1314 | 1337 | 0.3833 | 52 | 27 | 25 | 0.8899 |
| `squadPerformance.meanOverall` | 4642.9 | 4652.099999999999 | 0.1533 | 59 | 38 | 21 | 0.0363 |
| `squadPerformance.p10Overall` | 4442.1 | 4445.200000000002 | 0.0517 | 37 | 22 | 15 | 0.324 |
| `squadPerformance.lowScoreSquads` | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `squadPerformance.meanMission` | 3433.2000000000007 | 3433.4 | 0.0033 | 58 | 32 | 26 | 0.5118 |
| `squadPerformance.meanMovement` | 5972.699999999998 | 5973.599999999999 | 0.015 | 41 | 25 | 16 | 0.211 |
| `squadPerformance.meanControl` | 5237.499999999999 | 5281.4 | 0.7317 | 60 | 34 | 26 | 0.3663 |
| `squadPerformance.meanCohesion` | 5339.7 | 5368.500000000003 | 0.48 | 58 | 35 | 23 | 0.148 |

With this many counters a p of 0.05 is expected by chance in about one of twenty: read the size and the direction across counters, not one p.

## The 8 seeds that part earliest (simulated seconds)

846-fresh-20261202-0001 1.05 s (timeline) · 846-fresh-20261202-0021 1.05 s (timeline) · 846-fresh-20261202-0037 1.05 s (timeline) · 846-fresh-20261202-0046 1.05 s (timeline) · 846-fresh-20261202-0051 1.05 s (timeline) · 846-fresh-20261202-0053 1.05 s (timeline) · 846-fresh-20261202-0056 1.05 s (timeline) · 846-fresh-20261202-0002 2.1 s (timeline)

## Viewer

[Open both arms in the 3D map](https://test.ivandpopov.com/grasstex/ai_flow_live.html?bench=1882&repo=APPARANYX%2Fbound-by-glory&view=brain3d)

The viewer loads `off.json` and `on.json` from the `benchmark-results` branch (`?bench=1882`); it opens the seed that parts earliest, and the dropdowns choose another.

