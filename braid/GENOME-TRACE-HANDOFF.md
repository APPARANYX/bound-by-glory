# Soldier genome trace and structure-split handoff

Branch point: `13f4addf` (`experiment/braid-solid-world`)

This handoff records the observer-only soldier writer trace requested before further structure work. It also parks the first tactics extraction checkpoint. No world split or gameplay predicate was started.

## Observer method

The existing `scripts/probes/braid-stuck-trace.js --verify` observer was used for one current strict-audit subject from each of the 13 canonical battles. Each trace covered the failing eight-second window and recorded:

- the last movement/hold caller;
- competing action or branch writers;
- silence since the last call; and
- whether the failure was an absorbing stable goal or a writer fight.

All 13 traced runs passed observer-on/off identity. The traced soldier's positions and every body's final state were identical with and without the observer.

Every extracted implementation file currently retains the basename `tactics.js`, so the existing trace stack matcher still attributes movement writers without modifying the probe outside `braid/`.

## Per-battle sample

| Battle / soldier | Strict kind | Last writer | Competing writer or branch | Last-call silence | Classification |
|---|---|---|---|---:|---|
| countryside-1 / `ge-s2-m4` | frozen | cover, `moveTo:927<run:1322` | break, `run:1085` | 0.1 s | writer fight |
| countryside-7 / `us-s2-m5` | frozen | displace, `run:1858` | break and alternate displace branch | 0.1 s | writer fight |
| countryside-11 / `ge-s2-m0` | stuck | advance, `run:1639` | fallback and regroup | 0.1 s | writer fight |
| countryside-42 / `us-s3-m3` | frozen | advance corner check, `cornerCheck:753<run:1638` | cover and other advance/corner branches | 0.1 s | writer fight |
| meeting-3 / `ge-s0-m2` | frozen | advance, `run:1639` | cover and hold | 0.1 s | writer fight |
| meeting-7 / `ge-s1-m0` | frozen | cover, `run:1322` | break, `run:1085` | 0.1 s | writer fight |
| defense-7-5v5 / `ge-s1-m7` | frozen | clear, `run:1404` | alternate clear stack/room branch, `run:1485` | 0.2 s | writer fight |
| village-7-3v3 / `us-s1-m5` | frozen | displace, `run:1858` | cover and alternate displace branch | 0.0 s | writer fight |
| strongpoint-7-3v3 / `us-s2-m4` | frozen | cover, `run:1322` | support, `run:1681` | 0.1 s | writer fight |
| trench-7-2v2 / `us-s0-m0` | stuck | advance, `run:1639` | cover, `run:1322` | 0.1 s | writer fight |
| duel-7-1v1 / `us-s0-m5` | frozen | displace, `run:1858` | none; one stable goal | 0.1 s | absorbing |
| open-cover-7-1v1 / `ge-s0-m1` | frozen | clear, `run:1485` | break, `run:1085` | 0.0 s | writer fight |
| cutoff-7-1v2 / `ge-s1-m0` | stuck | bound, `run:1605` | advance, `run:1639` | 0.2 s | writer fight |

Result: 12 of 13 sampled failures were writer fights. One was absorbing. No sample was silent or abandoned: each received a movement or hold call within 0.2 seconds of the failure-window endpoint.

## Canonical battle batch

The current first-pass tactics split produced:

| Battle | Stuck | Frozen |
|---|---:|---:|
| countryside-1 | 6 | 4 |
| countryside-7 | 6 | 1 |
| countryside-11 | 1 | 0 |
| countryside-42 | 4 | 2 |
| meeting-3 | 2 | 1 |
| meeting-7 | 8 | 4 |
| defense-7-5v5 | 9 | 6 |
| village-7-3v3 | 7 | 4 |
| strongpoint-7-3v3 | 8 | 3 |
| trench-7-2v2 | 2 | 0 |
| duel-7-1v1 | 2 | 2 |
| open-cover-7-1v1 | 1 | 1 |
| cutoff-7-1v2 | 3 | 0 |
| **Total** | **59** | **28** |

Frozen remained a subset of stuck. `still` and unreachable `crawl` were both zero.

The same 13-battle batch was run with the unsplit `HEAD:braid/tactics.js` loaded into Node's module cache. It also produced exactly 59 stuck / 28 frozen and the same per-battle vector:

```text
6/4, 6/1, 1/0, 4/2, 2/1, 8/4, 9/6,
7/4, 8/3, 2/0, 2/2, 1/1, 3/0
```

The accepted historical off-form was also established before the split: `boundLateral:false` produces 57 stuck / 33 frozen, while normal head produces 59/28.

## Parked tactics extraction

The uncommitted structure work was stopped after its first coherent checkpoint and is committed on the handoff branch as requested:

- `braid/tactics.js` is now a thin public facade.
- `braid/tactics/core/tactics.js` owns doctrine, shared utilities, context, and currently communication helpers.
- `braid/tactics/fire/tactics.js` owns shared firing/smoke read predicates.
- `braid/tactics/soldier/tactics.js` owns soldier policy and still contains tightly coupled terrain, movement, and care helpers.
- `braid/tactics/squad/tactics.js` owns squad tasking and bounding.
- `braid/tactics/force/tactics.js` owns force allocation and intention planning.
- `braid/tactics/post/tactics.js` owns post-processing, estimates, and recording.
- `braid/index.html` and `braid/lab.html` load the internal browser modules before the public facade.

CommonJS loading, browser-global ordering, syntax checks, exact action-table order, phase-2 contracts, foundation/care/intention/open-contract checks, and `git diff --check` passed during the checkpoint. A focused 60-second seeded comparison also matched the unsplit implementation.

## Incomplete work and pickup order

The requested concern-axis split is incomplete:

1. communication still needs extraction from core;
2. soldier terrain/cover, movement, and care still need explicit concern boundaries;
3. tactical fire/posture should move intact from post-processing into the fire concern;
4. the world split has not started;
5. the full six-case, 600-second before/after paired replay has not run against this handoff;
6. the strict 59/28 normal and 57/33 `boundLateral:false` acceptance arms must be rerun after each resumed checkpoint.

The trace evidence argues against adding movement-writer indirection during extraction. Preserve the exact action/table/call order and keep the tightly coupled cover/building/house-entry/movement group together until a mechanical boundary is proven tick-identical.

No `remoteCover` or `withdrawCover` behavior was restored. In this structure slice, Astra's remote-cover fold-in remains audit-only attribution; behavioral candidates remain separate future slices.
