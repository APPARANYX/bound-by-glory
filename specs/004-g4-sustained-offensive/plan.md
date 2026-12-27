# Plan

The G4b general attacks once and then never again. Each rule added since #1209 is sound alone, but together they ask for proof that a general in a fight cannot have: every squad out of contact, a balance that changed against itself, a passage somebody walked in the last 30 s. And a win ended the offensive, because the scores were set when the squads outside a defence still went on by themselves, which singleAssault ended.

Change only what each decision may be made on, at its owner:

- `coordinate()` and the squad's own assembly status: contact stops counting against a step-off. A squad's own word that it is ready or halted decides.
- `chooseCourse()`, `departureProposals()` and `planBroken()`: going back to the axis he recovers at is judged by `reopened()`, and a recovery ends with a win.
- `goOn()`: one new decision after a win, committed through `commitPlan()` like every other. It adds no order channel, timer, history or squad mission.

No new constant: EFFORT_SHARE, HOLD_SHARE, AXIS_DWELL, RESUME_THREAT and RESUME_POWER are the accepted ones. New state is the time of the last step-off on each axis (the force ledger owns it and reads it), the balance noted when a recovery began, and the mark of a follow-up plan. Roll back with any of the three options off.

Tried and left out: sending a squad on while the rest recover (the frozen judge allows a support mission only beside an attack that is going well or from an objective he took), support missions beside a hold (its deferred zero-secondary row), leaving the reserve free to join any attack, pulling the line back from contact before a new attack, and accepting weaker proof for a new axis. The last three did not pay in paired battles.
