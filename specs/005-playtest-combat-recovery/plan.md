# Implementation Plan: Restore soldier combat ownership after the playtest

**Branch**: `work/playtest-root-cause-fixes` for the specification; one branch/PR per implementation slice | **Date**: 2026-12-08 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/005-playtest-combat-recovery/spec.md`; root-cause evidence in [research.md](research.md)

## Summary

Repair the broken ownership chains exposed by the playtests without tuning outcomes: eligible target-holders choose the existing fire drill; terminal fleeing men stop manufacturing combat contact; passengers receive condition-only updates; transient controller stand-downs preserve movement identity; stale resolver orders cannot survive plan changes; diagnostics distinguish withdrawal/regression from real authority churn. Own cover remains the separately authorized Spec 004 S1 slice.

## Technical Context

**Language/Version**: browser JavaScript (ES5-style IIFE modules under `battle/`), Node 22 for the offline harness

**Primary Dependencies**: tactical contact skills (`13d`), soldier policy (`13k`), Engagement (`engagement.js`), Perception (`squad-ai.js`), Soldier Mind (`17`), transport (`58`), tactical march (`13c`), Squad Leader (`16`, `15k`, `22`), Movement Resolver (`movement-resolver.js`), forward progress (`43`), Loop Watch (`32`), timeline (`97`), bridge (`99z`)

**Storage**: N/A

**Testing**: `tools/ai-sim-harness/*-check.js` and `scripts/run_sim_checks.py`; one-seed `scripts/run_probe.cjs` investigations; Muse/Kit Skills Lab and agent-bridge playtests; GitHub standard paired benchmark

**Target Platform**: the battle page, desktop primary and phone secondary

**Project Type**: simulation game (single repository)

**Performance Goals**: neutral or explained against current `main`; wall numbers recorded, not hidden

**Constraints**: deterministic, no combat-RNG draws for tactics, no omniscience, one owner per mutable capability, no new movement writer, no second cover owner, behavior and diagnostics changes in separate PRs

**Scale/Scope**: about 100 soldiers per battle, 0.15 s soldier tick, seven independent fix slices plus Spec 004 S1 as a cover dependency

## Constitution Check

| Principle             | How this plan meets it                                                                                                                                                   |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| I Evidence            | Every story gets a deterministic check that fails on `fba67dea`, CI on its exact head, Kit physical validation and the paired gate before ready.                         |
| II Equivalence        | Each off flag restores its subsystem's current behavior on same-seed snapshots; diagnostics on/off leaves gameplay identical.                                            |
| III One owner         | Contact role: 13d/13k. Contact report: Engagement. Condition: 17. Stand-down: 13c/16. Order lifetime: resolver + 16/Command Reception. Alert classification: 32/43/97. Cover: Spec 004 S1 only. |
| IV Knowledge          | No target sharing and no enemy-truth shortcuts; terminal flee keeps knowledge but stops counting it as combat capability.                                                |
| V Physical validation | Kit Skills Lab and agent-bridge playtests on exact heads; a final fixed-step seed 13-24 replay compares behavior, not staged counters alone.                             |
| VI Benchmarks         | Standard paired benchmark, flag off vs on on the same head, three maps; causal-inaction and probe pack read; same-seed reruns are not independent samples.               |
| VII Performance       | Reuse existing policy/condition/resolver paths and cadences. Record wall numbers and explain regressions.                                                                |
| VIII Coordination     | One tracking record (#863 links the spec), one branch and PR per slice, exact-SHA handoffs to Kit.                                                                       |
| IX Authorization      | This spec requires Ivan's go before implementation. Every behavior slice has its own off flag; each merge needs Ivan naming its PR.                                      |
| X Traceability        | FR-001..FR-020 map to tasks and evidence in `tasks.md`; each story has `[EV]` tasks.                                                                                     |

Gate: passes after this specification is approved. No constitution exception is requested.

## Design

### Slice R1 — Eligible target-holder chooses fire (US1, FR-001..004)

- Extend 13d's role facts with an explicit personal-combat-threat-target-in-range fact; 13k chooses `fire` for an eligible in-range target-holder even when instantaneous `canFire` is false.
- Preserve pinned, prepare, grenade, stress reaction, retreat, station and moving-task precedence. Keep targetless suppression/watch behavior unchanged.
- Let the existing `drill.fire` / `engage()` observing and physical fire gates handle a blocked line. Do not touch `stillTracking()` or `decide()`.
- Off flag: `?contactTargetFire=0`.

### Slice R2 — Terminal flee stops manufacturing contact (US2, FR-005..007)

- In Engagement's squad report, require a man not be in terminal `fledPhase` for his target to increment combat contact. Audit `preparingContact` so terminal first-hand memory cannot hold it.
- Keep incoming-fire contact independent and keep Perception's target for flee/trouble behavior.
- Off flag: `?fleeContact=0`.

### Slice R3 — Passenger condition-only tick (US3, FR-008..010)

- Add a narrow Soldier Mind entry point for condition integration and call it before the passenger return in `SquadAI.updateSoldier()`. Do not run the full `beforeSoldier` chain.
- Track elapsed condition/band time across transport without a long integration jump on dismount. Reuse existing transport phase checks.
- Off flag: `?passengerCondition=0`.

### Slice R4 — Stable controller stand-down (US4, FR-011..013)

- Latch a transient contact stand-down in the existing 13c per-squad skill state instead of repeatedly finishing and recreating the same movement action. Resume the same adopted identity when the same owner/lease remains valid. `contact-skill` is a real locomotion handoff, checked before the transient latch so it cannot resource-conflict with the retained movement action. A final-leg `movement.hold` is kept through a bare contact flap; a real contact-skill handoff still ends it.
- Make 16's release/adoption key handling symmetric. During a genuine stand-down or release, the resolver holds current/stable authority rather than manufacturing a new `squad-orders/formation` destination from stale fields. A token-bearing transient stand-down that retains the adopted key and a live order point is parked authority, not order population; a token-less `order-released` hold ends authority and counts as a lost order in Loop Watch. Destination changes are still compared across transient parked gaps.
- Anchor-stride slot updates keep the same controller action/order key and publish the new point under that key, so the old adopted order remains until the replacement is received. `?controllerAnchorUpdate=0` restores the old finish/re-ask path; the update is also gated by `?stableStandDown=0` so R4 rollback restores prior behavior.
- Do not add a second movement writer, a resolver cooldown, or a new timer.
- Off flag: `?stableStandDown=0`.

### Slice R5 — Receipt-based resolver order lifetime (US5, FR-014..016)

- Never re-stamp an adopted order in `resolve()`. A plan-serial change alone neither kills nor re-signs it; the man keeps the order until its replacement or release is received.
- Match pending/adopted release and replacement keys explicitly with 16. The old order drives while the replacement is pending and ends when the replacement's receipt adopts it; no newer pending order is shadowed. Keep the existing arrival-adoption safeguard and stable regroup targets.
- Off flag: `?orderLifetime=0`.
- Named follow-ups before #879: receipt-gated controller release (13a/13b) and orderless autonomy (Spec 004 S2/S3). R5's receipt guarantee is at the resolver/16 boundary; controller replacements still release the old action before receipt.

### Slice R6 — Honest loop diagnostics (US6, FR-017..019)

- Module 43 classifies survival/withdrawal regression separately from ordinary marching low-progress. Loop Watch does not label stable retreat-only movement as destination cycling.
- Module 97 retains goal kind, efficiency, sequence, stance reasons, goal writers and order-population provenance for loop events. Real oscillation and writer conflicts still alert.
- Diagnostics mode flag: `?loopDiagnostics=0` restores prior output; same-seed gameplay must be identical either way. No gameplay code changes in this PR.

### Slice R7 — Nerve-scaling contract (US7, FR-020)

- Apply the existing documented nerve divisor to leaderless, isolated and contagion gains. Leave flee weights, rally tuning and permanent-floor design unchanged.
- Off flag: `?nerveGainContract=0`.

### External dependency — Spec 004 S1 own cover

Spec 004 S1 owns `take-cover`, `?soldierCover=0`, cover reservation and `cover-bound`. R1 can increase the supply of genuine supporting shooters, so it should land before the S1 physical/benchmark gate when practical. R1-R7 do not edit the cover owner. Final environment-realism claims require S1 on the tested head.

**Integration check (2026-12-08):** R1 and PR #868's S1 branch were combined on local branch `work/integration-r1-s1` at `3f691177` (including #866's Skills Lab base). There is no runtime-file overlap. R1 contact-target-fire 6/6, tactical contact 28/28, soldier-skills manifest 9/9, native cover/fire lab, cover positions 13/13, and stance ownership 21/21 passed; the full combined suite passed 301/303, with only the two sandbox PHP `libgd.so.3` failures. Recommendation: keep the PRs separate and combine them for final validation. #868's own CI and Kit gates remain independent and were still pending at that head.

## Delivery order

1. R1 (contact role) and R2 (terminal-flee contact): small, independent Micro corrections.
2. Spec 004 S1 (own cover), with R1 present if available, to address the environment-score gap.
3. R3 (passenger condition) and R5 (resolver order lifetime): independent correctness fixes.
4. R4 (stable stand-down), after R5's authority-lifetime contract is available.
5. R6 (diagnostics) and R7 (nerve contract), then the fixed-step seed 13-24 comparison and convergence.

Each slice is independently revertible and reviewable. No slice is merged without Ivan naming its PR.

## Project Structure

### Documentation (this feature)

```text
specs/005-playtest-combat-recovery/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── README.md
├── tasks.md
└── checklists/
    └── requirements.md
```

### Source Code (repository root)

```text
battle/
├── engagement.js                              # R1 dispatch facts, R2 contact report
├── squad-ai.js                                # R3 passenger gate
├── movement-resolver.js                       # R4 stable fallback, R5 order validity
└── modules/
    ├── 13d-tactical-contact-skills.js         # R1 role facts
    ├── 13k-tactical-soldier-policy.js         # R1 fire role
    ├── 13c-tactical-march-provider.js         # R4 stand-down identity
    ├── 16-squad-plan-stability.js             # R4/R5 publication and release keys
    ├── 17-soldier-mind.js                     # R3 condition entry, R7 nerve contract
    ├── 32-ai-loop-watch.js                    # R6 classification
    ├── 43-squad-forward-progress.js           # R6 progress classification
    └── 97-ai-timeline-recorder.js                # R6 provenance
tools/ai-sim-harness/
├── contact-target-fire-check.js               # R1
├── fled-man-check.js                          # R2 extension
├── soldier-mind-check.js                      # R3 extension
├── tactical-march-provider-check.js           # R4 extension
├── movement-authority-lifetime-check.js       # R5
├── loop-alert-classification-check.js         # R6
└── nerve-gain-contract-check.js               # R7
```

**Structure Decision**: extend the existing owners and checks. No new runtime module is required. The only new files are offline regression checks; runtime changes stay in the current owner modules.

## Complexity Tracking

No constitution violations to justify. The main complexity risk is cross-owner coupling between R4 and R5; their shared release/adoption contract is specified before either implementation starts, and they remain separate PRs with separate rollback flags.
