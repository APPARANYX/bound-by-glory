# BRAID #905 handoff (stuck-gate work)

Branch `experiment/braid-solid-world-handoff` is `experiment/braid-solid-world` (#905 head `13f4addf`) plus this folder only. It changes no runtime file and merges into #905 as a fast-forward. #905 is a draft and must never be merged into `main`.

Commits on #905 end in `[skip ci]`. There is no CI and no Kit testing request.

## State at handoff

### Done and on #905 (head `13f4addf`)

The runtime equals `b31f50d8`. The only difference is the `lab.html` formatting from `6a7ef62d`.

| SHA | What |
|---|---|
| `64040a64` → `773fe9ec` | `remoteCover` trial, then its revert. It missed: 13 battles 57/33 → 66/37 against a predicted ≤ 51 / ≤ 30. |
| `b7b212bf` | `braid-stuck-trace.js` is observe-only: it restores the `f.contactAt` write from `Tactics.context`. `--verify` passes on all 20 sampled traces. |
| `b31f50d8` | `boundLateral`. The new `beyondPlace` helper makes the bound hold and the squad arrival count require him within 13 m across the bound line (review of `9cbfae50`). Off flag replays `c41578d1`. |
| `eaa20e61` → `6a7ef62d` → `13f4addf` | `withdrawCover` candidate, then Prettier on `lab.html` (review of `b31f50d8`, finding 2), then the `withdrawCover` revert. It missed in both pairs. |

Comments on #905:
- part 1: 7664665669
- part 2: 7665422701
- `withdrawCover` prediction: 7665637131
- result and noise floor: 7666034004

### Kit's decisions, comment 7666079094

1. **Replica method adopted.** The strict gate is unchanged.
2. **Re-test `withdrawCover`** under the replica method, with a fresh prediction posted first. **Not started.**
3. **Next cause:** order changes that reverse a man's direction. Inspect it, post the mechanism and prediction, then run it under the replica method. **Not started.** Start the `withdrawCover` replica runs first, and inspect this cause while they run.

After the gate, the structure split comes next (tactics by force/squad/soldier, then world by terrain/movement/fire), tick-identical, per comments 7665863190 and 7665897289. Respawns come after that.

### Later directions that change the order (read these before resuming)

- **A second developer thread ("Braid Dev")** took the structure split on `experiment/braid-solid-world` (7666143233).
  - Kit accepted its baseline in 7666343946: head stays tick-identical at 59/28; `boundLateral:false` stays at 57/33; paired replay is identical.
  - As of this handoff, that thread has pushed nothing to #905, whose head is still `13f4addf`.
- **Ivan, 7666423211 and 7666464276: genome trace first.** This is an observer-only trace for each stuck or frozen man that records:
  - what was called and when;
  - his last call, or the silence;
  - competing writers on goal or action (cover vs squad task vs nerve);
  - the last writer and the competing writer;
  - whether the case is absorbing or a writer fight.

  It must prove identity, then a 13-battle batch shows the strict count is unchanged. The structure split comes after the trace evidence.
- **Ivan, 7666515221:** hard stop and hand off to Opus.
- **This developer thread did not write the genome trace and ran no genome batch.** If the Braid Dev thread has genome work, it will be on its own handoff branch.
  - `braid-stuck-trace.js` (observe-only, `--verify`) already names the issuing `tactics.js` call site for each intent. It is the natural base for the genome trace.
- **Sequencing is unconfirmed.** Kit's 7666079094 put the `withdrawCover` replica re-test and the next-cause inspection first. The later genome directions put the trace first. Confirm the order with Kit before running either.
- **Reviewer, 7666392469** (review of `6a7ef62d`): it agrees with the revert and suggests keeping both cover candidates out unless new evidence comes. Kit's 7666079094 already asks for a fresh replica re-test of `withdrawCover`, which is that new evidence. The reviewer's 7666423364 has no new findings at `13f4addf`.

### Gate at head (strict, still red)

**59 stuck / 28 frozen, 2 of 13 battles passing** (countryside 11 at 1/0, trench at 2/0).

## The replica method (adopted)

- **Each arm** gets 6 runs on all 33 battles: unperturbed, plus one living soldier nudged 1 mm east at 250 s, for soldier index NK = 0, 7, 13, 21 and 29 (`tools/noise.js`, env `NT=250 NK=k`, optional `SEED`).
- **The 33 battles** are the 13 canonical ones plus the 20-battle sweep (`node scripts/probes/braid-stuck-classify.js --sweep-jobs`).
- **Keep rule:** pre-state a mean shift for the 13 and the 33. Keep the candidate only if the 33 mean moves by more than 2×SE of the difference (about 3 stuck) and the 13 does not get worse beyond that.
- **Mechanism evidence** stays case-level. A linked man counts only if the rule fired inside his failing window. Records before a battle's first firing must be unchanged.

Baseline arm, already measured at `b31f50d8`:

| Run | 13 stuck/frozen | 33 stuck/frozen | 13 passing |
|---|---|---|---|
| Unperturbed | 59/28 | 142/72 | 2 |
| NK 0 | 61/28 | 149/76 | 2 |
| NK 7 | 66/31 | 147/81 | 0 |
| NK 13 | 66/35 | 148/78 | 1 |
| NK 21 | 61/29 | 149/76 | 2 |
| NK 29 | 65/26 | 149/67 | 2 |
| **Mean (SD)** | **63.0 (3.0) / 29.5 (3.1)** | **147.3 (2.7) / 75.0 (4.9)** | |

The runs are deterministic, so you can regenerate them instead of trusting these numbers.

## Picking up the `withdrawCover` re-test

1. Bring the candidate back with `git cherry-pick eaa20e61`. `braid/lab.html` will conflict. Resolve it by keeping the Prettier-wrapped `no-bound-lateral` option, adding the wrapped `no-withdraw-cover` option after it, and bumping versions to braid v19, tactics v17, world v21, lab v26 (`index.html`: braid, tactics and world). Then run `npx --yes prettier@3.3.3 --check braid/*.js braid/lab.html braid/index.html`.
   - Optional: `cherry-pick --no-commit` and commit with your own message.
2. Check the candidate before running:
   - `node scripts/probes/braid-phase2-check.js` should report 35/35, and the new check must fail on `b31f50d8`;
   - `node scripts/probes/braid-offflag-replay.js --base <b31f50d8 worktree> --off withdrawCover --seconds 600` must be tick-identical.
3. **Post the prediction before running.** Earlier evidence, which is not a prediction:
   - Single runs: 13 battles 59/28 → 54/23; 33 battles 142/72 → 146/72 (the sweep rose from 83 to 92).
   - Baseline prevalence: 82 men over 33 battles, earliest run at 164 s; 5 linked records on the 13 and 7 on the 33.
   - Case 1's loop is gone, but the man fails later at 363 s from a squad order change.
4. Run the treatment arm, 6 runs × 33 battles. Use `tools/wcfire.js` (logs refusals, honours `OFF`/`SEED`), or `tools/noise.js` plus refusal logging. Score with `tools/wcan.js`-style linkage. Always confirm the instrumented runs equal plain runs: 0 id mismatches, as I checked each time.
5. Report per the method, keep or revert, post on #905, then deploy and send the ntfy (commands below).

## Next cause: order changes that reverse direction

Candidates from the 20-man inspection of `c41578d1` (`inspection-sample-c41578d1.tsv`; traces via `node scripts/probes/braid-stuck-trace.js --case <c> --id <man> --t <s> --verify`):
- **#2 and #8:** `support.run` walks toward a far formation point while the squad bounds. The bound token then sends him back.
- **#9 and #16:** a `bound` or `displace` takeover before the displacement completes.
- **Case 1 under `withdrawCover`** (countryside 1, `us-s2-m5`, 359.8–367 s): the squad switches from withdraw to bound, so `regroup.run` walks him 86 m one way, and then `support.run` walks him 172 m back north.

Astra's independent table (comment 7665168944, at `9cbfae50`) has the same families. Run a baseline-prevalence count before any prediction (see `tools/wdprev.js` for the pattern).

## Tools (`tools/`, scratch, copied from the sandbox's untracked `.pto/`)

These are not probes and not reviewed. Many hard-code `/projects/sandbox/bound-by-glory`, the `.pto/...` output dirs, and baseline worktrees `../.bc4` (`c41578d1`) and `../.bb3` (`b31f50d8`). Fix the paths, or run them from a `.pto/` copy in the repo root.

| File | Purpose |
|---|---|
| `pair.sh <basewt> <name>` | Paired 13-battle stuck audit, base worktree against the working tree. |
| `pairsum.js` | Per-battle table, resolved and new men. |
| `batch2.sh <name>` | Classifier on the 13 plus the 20 sweep (`ROOT=` sets the code root). |
| `stoff.js` | Audit wrapper with `OFF=a,b`, `SEED=n` and `ROOT=`. |
| `caoff.js` | The same wrapper for the combat audit. |
| `troff.js` | The same wrapper for the trace probe. |
| `noise.js` | 1 mm nudge replica wrapper (`NT`, `NK`, `SEED`). |
| `rcfire.js`, `wcfire.js` | Log every think where a flag refused cover the old rule would have taken. They call the score twice and are verified faithful. |
| `rcan.js`, `wcan.js` | Linkage analysis of those logs. |
| `wdprev.js`, `wdan.js` | Baseline prevalence and linkage for a rule (flag off, observe-only). |
| `brk2.js` | Breaks, cover-action time and kills per case (`ROOT=`, `OFF=`). |
| `bob.js <root> <scen> <seed> <squads>` | Posture changes per rush-minute. |
| `live.js "lab desktop"|"lab phone"|index` | Playwright console-error check on the preview. It uses sandbox-specific Chromium paths. |
| `trace-norestore.js` | The pre-fix trace probe, kept as the observer-effect control. |
| others | Older one-off diagnostics from earlier slices. See their header comments. |

## Item 2 (reinforcements): parked WIP

`item2-reinforce-wip.patch` is the parked spawnSquad refactor. It is the same as the sandbox `git stash` entry, and its base is `ebfbf5f6`.
- **It no longer applies to head:** `braid/world.js:129` conflicts.
- Reinforcements stay parked until the gate is green or exceptions are approved. Respawns follow the structure split.

## Still open, for Ivan or Kit

- the all-pairs `stack` metric definition;
- the seven unflagged movement edits in `d67b9dbe`, `bce418be` and `4fbe2831`;
- player fire while sprinting;
- the prone-friend lane rule removed in `7d493f6b`;
- whether break frequency, which is morale, is in scope.

## Conventions and gotchas

- **Off flags:** every behaviour change gets its own off flag: `opts.X !== false` in `world.js`, a default in `braid.js` `this.flags`, and a `lab.js`/`lab.html` "B: … (old)" variant. With it off, `braid-offflag-replay.js` must replay the previous head tick for tick. A refinement of an existing flag needs its own new flag.
- **Prettier 3.3.3** on `braid/*.js`, `braid/lab.html`, `braid/index.html` and any probe you touch. Other probes are unformatted at base.
- **Results:** report only measured results, pinned to a SHA. Classifier relabelling is not progress, and the gate stays strict.
- **Audit caps:** the audit keeps at most 12 failure records per battle, so linkage counts from `failures` are lower bounds.
- **Preview deploy:** `gh api -X POST repos/APPARANYX/bound-by-glory/actions/workflows/deploy-50webs-preview.yml/dispatches -f ref='experiment/braid-solid-world' -f 'inputs[ref]=experiment/braid-solid-world' -f 'inputs[lab_qa]=false'`. Preview: https://test.ivandpopov.com/bound-by-glory/preview/experiment-braid-solid-world/braid/lab.html
- **ntfy:** `https://ntfy.sh/ww2battlesim`. Use `Title`, `Tags: white_check_mark` and `Click: <preview>` headers.
- **Reviewer:** a BRAID reviewer agent posts signed reviews of each #905 head. Address its findings.
