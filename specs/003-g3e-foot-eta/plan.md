# G3e implementation plan

Use the most recent valid crossing as a persistence forecast. Determine eligibility from the existing G3 assessment, the issued circles and the fresh delivered foot fix. Never fall back to older travel after a closure. Preserve the source observation clock across relays. On a shift, evaluate only after G3d has checked all movers. A prior crossing cannot validate its own forecast.

The estimate is conditional on departure from the stated origin. Radio delay and time spent waiting for orders are outside its duration. An older considered plan retains a timestamped decision record. It cannot refresh a current assessment.

Constitution review found one existing evidence owner and no new state store, arbiter, RNG, route search or command. No critical implementation dependencies remain. Gate on the exact draft SHA under 8094462611. Roll back with footEta omitted or false.
