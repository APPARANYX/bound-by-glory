# Offline sequence

1. Local owner supplies flight transitions and observations. Reject replay through the release instant. Squad polls distinct member reports once per observation time. Only bounded aggregate counts and bands cross the boundary. Confirmed losses are separate from transfers, missing men and current reported strength.
2. Replay delivered squad evidence at decision time. Deduplicate source observations by squad, epoch and source second. Current age ≤15 s, trend ≤30 s. Require sustained high stress ≥0.60 spanning ≥10 s with deterioration, or urgent corroborated failure. Carry the episode through silence. Two supported low reports ≤0.40 spanning ≥15 s with stable strength and no new break can restore suitability after 60 s protection. No timer renewal from silence.
3. Project advisory fields into one G2/G4 picture. Local leaders retain rally refusal, panic, fire, route and abort. Only accepted G3 covered exits and G2c helper feasibility may support alternatives. Two distressed squads on an axis return it to the existing arbiter. No second scheduler. Opus binds only after G2, CA, G3–5 and cumulative Kit acceptance.

Future observer follows each episode once including early destruction, refused rallies and lost reporters. Track actual changed effect and expiry, shelter and handover retained at next report, delayed return seconds, garrison gaps and casualties separately. Dispatch and victory alone confer no recovery. Require exact CI, Ergo and Kit before promotion.

# Live wiring (G6L, 2026-12-31)

The offline modules move unchanged into `braid/cohesion.js` (one UMD module the Lab, the game and Defold load); `braid/g6-offline/*.cjs` re-export it, so the offline tests run against the live code.

1. **Squad (FR-001)**, `tactics/post/tactics.js`: each sitrep (every 2 s) carries `Cohesion.poll` of the men the sergeant can hear (45 m). A man out of earshot gives no reply and stays unknown; one he sees fleeing counts a break. Stress is each man's own; isolated is the runtime's cut-off mark; supported is a squadmate within 15 m. Losses are men down or dead since this assignment (the roll he had when it came). Pressure is pinned when half the men he hears are under fire, close when his threat is within 40 m. Transfers are 0 (none exist live).
2. **HQ (FR-002)**, `braid/tactics.js` `forceView`: the HQ keeps the polls its sitreps delivered (30 s) and asks `Cohesion.picture` for each squad on every review, the belief carrying from review to review. Scope: the squad's reported assignment (objective, assignedAt) and `rt.epoch`; transport when over half its men ride. `g2` and `protectedByG2` are passed false: G2's own missions already keep a squad out (effortFit). World checks G2, coordinated assault, G3, G4 and the configured G5 general before permitting reports. The picture’s kit input represents the experiment switch. Actual Kit acceptance remains a separate requirement. A runtime reset clears the HQ books and the local assignment rolls before the new clock starts.
3. **General (FR-003)**, `tactics/force/tactics.js`, its own switch `cohesionHold` (off unless `?cohesionHold=1`; Astra 12-31: settle the general's use with G5): a squad whose picture shows distress or protection joins no new assault (the second effortFit caller, and nextFrom's fit). A squad already in the attack stays. No order is issued and no reserve is spent.

## Current G5 integration (2027-01-01)

Ordinary battles in shared setup and Defold start with G6 off. Use the current general with renewed attacks and sized drops configured. A battle without reinforcements, support points or an available flight still has the same general. Air demonstrations and support scenes stay isolated. A complete G5 opportunity review implies reports unless explicitly disabled. Defold expands `?g5Assessment=1&g5Opportunity=1` into the full review. Shared setup requires the individual strongpoint switches. World checks that the review actually runs before enabling implicit polls. An incomplete review alone leaves G6 off. The hold always needs an explicit request.

1. Run the control with `?cohesionReports=0`. This also disables the hold.
2. Use `?cohesionReports=1` for delivered polls and distress detection. Require identical directives and summary. Missing radio traffic supplies no evidence of recovery. G2 retains immediate protection, withdrawal and relief. Soldiers retain local recovery.
3. Add `&cohesionHold=1` only for the separate readiness test. G4 retains its eligible-power denominator and the existing general alone chooses assignments. Drop the second switch to return to observation.

### Readiness after a reported episode (FR-002 and FR-003)

The 60 s protection deadline permits a review. A new assault still requires evidence that the episode ended. The most recent qualifying poll must be observed at or after the deadline. A delayed earlier poll or a quiet radio cannot release the squad. Repeated losses are assignment totals, so a stable total can support recovery. A change in that total restarts the 15 s evidence window. Keep the reported losses visible.

Apply the same opt-in hold when continuing to a new objective after a capture. Select guards as before and freeze G4’s line power before filtering the new assault. If the remaining share falls below 60%, keep the current plan. Preserve existing assignments, G2 protection and the reserve. Omit `cohesionHold` to observe without changing decisions.

Run `node braid/next-objective-check.cjs`, `node braid/cohesion-live-check.cjs`, `node tools/defold/perf-guard-test.cjs` and the offline tests in spec.md. Kit compares matched G5 runs with radio loss, respawn on/off and trucks 0/2, recording each combination separately. Apply the acceptance criteria in spec.md before any promotion.
