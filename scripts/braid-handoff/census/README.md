# BRAID #905 census and replica tools (Braid Dev, 2026-12-13)

This folder holds the headless tools behind the gate-wide transition census and the `breakHide` trial on #905. They change no runtime file: every observer is checked byte-identical against a run without it. #905 is a draft and must never be merged into `main`.

## History on this branch

| SHA         | What                                                                                                                                                          |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `861b35a5`  | #905 head: routeShout with both review fixes (reviewer: no new findings, 7672995971).                                                                         |
| `c121e3a`   | `breakHide` candidate: a broken man reaches the prone hide his break chose before calming ends the break. Off flag `breakHide:false`. Prediction: 7672953867. |
| `e4bb602`   | `breakHide` missed: 33 stuck +16.5 (z +3.65), 33 frozen +19.0 (z +6.36) against `861b35a5` over 6 replicas; 13 battles unchanged. Runtime equals `861b35a5`.  |
| this folder | The tools below.                                                                                                                                              |

## Tools

| File                         | What                                                                                                                                                                                                                         |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nudge.js`                   | Replica wrapper (port of `scripts/braid-handoff/tools/noise.js` on `experiment/braid-solid-world-handoff`). `NK` = the NK-th living soldier (kind 0, by rt index), moved 1 mm east at 250 s. `SEED` overrides the case seed. |
| `replica-job.sh`             | One stuck-audit run of one replica: `replica-job.sh ROOT OUTDIR NK CASE [SEED]`, `NK` is `_` for unperturbed.                                                                                                                |
| `replica-stats.js`           | Six-replica comparison of two arms (means, difference, SE, z, strict-gate passes on the 13).                                                                                                                                 |
| `transition-log.js`          | Observer-only change log per soldier: action, order, move goal with its soldier-tactics call site, hold.                                                                                                                     |
| `census-job.sh`              | One census battle: uncapped stuck audit with the log, the same audit without it, and the byte comparison (`same`/`DIFF`).                                                                                                    |
| `transition-census.js`       | Classifies every stuck/frozen record by what happened in its 8 s window: survival, order, action, entry, none; and the reversal cosine at the first transition.                                                              |
| `break-cycles.js`            | For break-start survival records: breaks within 60 s, first break of the battle, next goal back where he broke.                                                                                                              |
| `cases13.txt`, `sweep20.txt` | The 33 battles: 13 audit cases, and 20 sweep battles (`braid-stuck-classify.js --sweep-jobs`) as case and seed.                                                                                                              |

## Running

Use a separate worktree per arm. Feed jobs with `while read` or `xargs -L1`, and never write a job line that ends in a blank: `xargs -L1` joins it to the next line.

```sh
T=scripts/braid-handoff/census
# 6 x 33 replicas of one arm
for nk in _ 0 7 13 21 29; do
  sed "s/^/$nk /" $T/cases13.txt; sed "s/^/$nk /" $T/sweep20.txt
done | xargs -P4 -L1 $T/replica-job.sh /tmp/wt-ctl /tmp/runs/ctl
node $T/replica-stats.js /tmp/runs/ctl /tmp/runs/cand

# transition census of one arm (unperturbed)
(cat $T/cases13.txt; cat $T/sweep20.txt) | xargs -P4 -L1 $T/census-job.sh /tmp/wt-ctl /tmp/census-ctl
node $T/transition-census.js /tmp/census-ctl
```

`transition-census.js` finds the room-entry goals by soldier-tactics line number (`CENSUS_ENTRY_LINES`, default for `861b35a5`). Check them after any edit to `braid/tactics/soldier/tactics.js`.

## Results so far

- Gate-wide census at `ad32358b` (7672953867): survival 61 stuck / 29 frozen (break start 50/25), action 29/14, order 26/10, none 20/10, entry 1/1. Break exit mid-move followed by a reversal: 42/22.
- `breakHide` (this branch, reverted; 7674285107): the break now ends at the hide, but the reversal stays. The reversal is the hand-off from break to cover: with no cover in reach, `break.run` crawls him to a point 6 m back in the open (`coverKind` 1); once he is calm, `cover.run` walks him to it, and within 1.3 m its open-point rule drops it and sends him to real cover the other way (break > cover reversals: 18 / 3 at `861b35a5`, all 26 / 14 at the candidate).
