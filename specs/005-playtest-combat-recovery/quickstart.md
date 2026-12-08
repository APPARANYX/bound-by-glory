# Quickstart: Validate combat ownership recovery

**Feature**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md)

All commands run from the repository root. These are the intended validation entry points; the new checks are added by the corresponding story before its implementation. A check that does not yet exist is **Planned**, not passing evidence.

## 1. Baseline and documentation checks

```bash
python3 scripts/run_sim_checks.py --all
python3 scripts/check_agent_docs.py
node tools/ai-sim-harness/agent-bridge-check.js
```

Expected after implementation: all pass on the exact PR head. Before implementation, the new story checks below must fail for the stated reason on `fba67dea`.

## 2. R1 — target-holder chooses fire (`contactTargetFire`)

```bash
node tools/ai-sim-harness/contact-target-fire-check.js
```

Validate:

- eligible target-holders choose `fire` and reach orient/engage when their line opens;
- targetless men retain suppression/watch;
- pinned/reacting/preparing/moving men keep their higher-priority behavior;
- `?contactTargetFire=0` restores the old role choices and same-seed snapshots.

## 3. R2 — terminal flee contact (`fleeContact`)

```bash
node tools/ai-sim-harness/fled-man-check.js
node tools/ai-sim-harness/reconstitution-check.js
```

Validate a terminal fled man's target does not hold `inContact`; actual incoming fire still does; at-base/rearm/pooling completes; off restores the old lockout.

## 4. R3 — passenger condition (`passengerCondition`)

```bash
node tools/ai-sim-harness/soldier-mind-check.js
node tools/ai-sim-harness/stress-memory-check.js
```

Validate 20 simulated passenger seconds produce 20 seconds of condition/band accounting, unrelated `beforeSoldier` extensions remain skipped, dismount has no long-gap jump, and off restores current behavior.

## 5. R4/R5 — movement authority (`stableStandDown`, `orderLifetime`)

```bash
node tools/ai-sim-harness/tactical-march-provider-check.js
node tools/ai-sim-harness/order-churn-population-check.js
node tools/ai-sim-harness/movement-authority-lifetime-check.js
node tools/ai-sim-harness/movement-arrival-adoption-check.js
```

Validate transient contact flaps preserve adopted movement identity, release/replacement keys match, stale orders are rejected before signature update, stable retreat does not synthesize destination churn, and each off flag restores current behavior.

## 6. R6 — diagnostics (`loopDiagnostics`)

```bash
node tools/ai-sim-harness/loop-alert-classification-check.js
node tools/ai-sim-harness/stance-ownership-check.js
node tools/ai-sim-harness/forward-progress-check.js
```

Validate straight survival withdrawal is classified separately, stable retreat is not destination-cycling, genuine oscillation still alerts with provenance, and same-seed gameplay state is identical with diagnostics on or off.

## 7. R7 — nerve contract (`nerveGainContract`)

```bash
node tools/ai-sim-harness/nerve-gain-contract-check.js
```

Validate leaderless, isolated and contagion gains use the documented nerve divisor and off restores current gains.

## 8. One-seed causal probes

Use a probe for a specific mechanism, not as a multi-seed benchmark arm. Example investigations after the corresponding fix:

```bash
node scripts/run_probe.cjs --help
```

Choose the existing `loop-alerts`, `backward-orders`, `move-stalls`, `stall-onsets`, `regroup-episodes`, `lfp`, or `experience` probe and pin the exact seed, flags, and output in the PR. For the former −100% cases, inspect seed 16 `us-2` around t=190-310; for destination cycling, inspect seed 19 `us-4`.

## 9. Physical and paired gates

For each behavior slice, the implementing agent prepares a Muse/Kit handoff containing the exact head SHA, control SHA, URL/build, seeds, flags, acceptance and raw artifacts. Muse/Kit runs Skills Lab and the agent-bridge playtest; the implementing agent does not substitute its own browser run.

The merge gate is the repository's standard paired benchmark over meeting, US-defend and GE-defend, plus causal-inaction and the playtester probe pack, flag off vs on on the same head. Record wall numbers.

## 10. Final regression comparison

After the independent slices and Spec 004 S1 are present, replay seeds 13-24 on the fixed 0.15 s clock through the approved browser-testing route. Compare:

- target-holder to `fire`/`engage` conversion;
- contacted-squad target participation;
- useful-cover use (only with Spec 004 S1 present);
- suppression/pinned/cower/flee/withdraw distributions;
- order-handoff, destination-cycling, posture and forward-progress alert subtypes;
- writer conflicts, stalls, runtime errors and wall time.

Same-seed comparisons are regression evidence, not independent statistical samples.
