# G3c implementation plan

Reuse the G3a foot fix and delivery clock. Require a fresh direct stationary track with a stable identity and coordinates at every sample. Treat the departure and arrival as part of the crossing. Charge a step's elapsed time as exposed if either sampled end lacks shelter. This is a discrete estimate against that reported point only. It does not certify the intervening geometry or a future crossing. Never export the target ID. Discard the accumulator on discontinuity or reset.

Constitution review passed for this design. One observation owner, bounded work, no new contact source, no new arbiter, explicit rollback, deterministic tests and Kit validation. Every requirement has an evidence task. Deployment and battlefield conclusions remain outside scope.
