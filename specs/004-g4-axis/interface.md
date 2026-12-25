# G4 offline interface

Run `node braid/g4-offline/seam.test.cjs /other/checkout/braid/tactics/force/terrain-ledger.js`
against Astra #1166 at 5639e846677d600a9455685a6a9d8e7a9c442e03.
Without that argument only the contract double runs. The executable example
is sample() in seam.test.cjs with the complete picture in score.test.cjs.

## Ownership and lifetime

`preview(flags, priorComparison, read, view)` takes Astra's view by injection.
Absent view or any of axisScorer, axisLedger, defendObserve, pullBackObserve,
terrainIntel or routeCover other than true returns priorComparison by reference
without evaluating read. These are offline switches. No runtime registration.
The caller must separately wait for Kit, cumulative G2 including relief,
historical CA procedure gates and G3. No flag grants permission to activate.

Opus supplies read() one time per comparison. It returns
`{picture, brief, ledger, approaches}`. All times are source-clock seconds.
Discard the returned object every cycle. On reset the owner clears the ledger,
epochs, old closures, issued approaches and commitment history. There is no
scorer cache, order sink or RNG. After future approval only commitPlan may
select the compatible participating units and existing intent path. A null
choice abstains and leaves protective action with G2. Never replay a stale win.

## Inputs

- ledger is the current unmodified G1 ledger with last keyed by objective.
  approaches is a Map keyed by axis, with one preselected common approach per
  destination in this prototype. Value is {position, direction, mobility,
  approach, origin, reports}. Position includes the originating squad key,
  side, source, observedAt, receivedAt, epoch, x and z. Reports retain all
  unresolved closures. Astra determines passage fromReportedPosition. The
  origin must represent the proposed group. Mixed origins or classes need
  separate verified access upstream or must be withheld.
- picture carries side, now, since (last commitment), focus, consolidating,
  epochs keyed by globally unique opaque IDs, squads, axes and plans.
  Each array row has key, side, source, observedAt, receivedAt and epoch.
  Pass deduplicated **delivered** projections only. For derived facts use the
  oldest contributing source time, retain the evidence chain by source ID.
  Never reconstruct a missing position, count, contact or estimate from truth.
- squads carry axis, effect, role (line, reserve, garrison), size and strength
  (reported roll times fraction), movable, protected, contact, healthyMain and
  distress. Exclude riding from eligibility upstream. One row per squad.
- axes carry active, decisive, culminated, stalled, weakness [0,1] or null,
  contactAt, distance in metres, reliability [0,1]. Supply closedAt and the
  matching G1 record timestamp in changedFor or reopenedAt only after G1
  verifies the changed balance or its one-use consumption. changedAt documents
  consolidation exit. ground, cost, contactShare, held, lost, threat support
  reserve tests. G2/G3 own eyesDuty, safer, disengage, rendezvous, ratio and
  collapseIn (remaining seconds). No direct map or raw terrain shortcut.
- plans are bounded whole-force proposals with course, axis, procedureLegal,
  partner for relief and tasks [{key,axis,effect,name?,focus?,area?,until?}].
  Include the incumbent, consolidation and a real observe comparator for distress.
  The producer verifies capabilities, protection, transport, support purpose,
  procedure phases, changed effect, local refusal and expiry. No micro-orders.
  Public effect vocabulary lives in score.cjs. Proposals contain reported
  forecasts value, chance, ceded and uncertainty in [0,1], upper loss in men,
  seconds to effect. These are explicit fixture inputs. An operational forecast
  producer and verification against observed outcomes remain outstanding.
  brief selects one immutable profile or formation from profiles.cjs.

## Output and interpretation

Enabled returns {comparison,routes}. Match comparison.choice to plan key.
Rows expose veto reason or raw score, G/E/B/T/access/weakness/cover/reserve
terms in order, gain per reported man and per expected loss, separate seconds,
men, uncertainty, trigger and evidence. Gain is max(0,value × chance − ceded).
Access discounts reliability by 1/(1+distance/300). Unknown cover gets no
credit. Missing positive access bars movement. Margin compares the selected
score to the stronger comparator. Inspect routes alongside rows for source age
and scoped passage. No field issues an order. Results describe estimates only.
