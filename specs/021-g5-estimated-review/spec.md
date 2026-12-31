# G5: the opportunity review asked again on estimated marches

**Status**: Active

[G5h](../017-g5h-opportunity-diagnostics/findings.md) found why the review of G5g never compares anything: it wants three walks that his men have just made, each with its shelter measured, and it holds a question to the rules for giving an order. In 30 battles it made 1,246 reviews and no comparison, so G5i has nothing to check. Ivan on 2026-12-31, about what a general knows of the way to another objective: it "would have to be estimates and not always complete, since en route situations change, but he can estimate distance and speed of units be it trucks or on foot and layout". On the same day he chose to unblock G5i with those estimates.

This is still a record. Nothing in a battle reads it.

### User Story 1 — Ask the question on estimates

**Requirements**: FR-001, FR-002, FR-003

**Owner (layer and capability)**: Braid Dev. Macro, a second reading beside the review. World, the existing answer how long a way is by the map ([spec 020](../020-general-next-move/spec.md)).

- **FR-001** With `g5Estimates`, on top of `g5Diagnostics`, each review also compares the straight way to the main objective with each other objective taken first, on marches estimated from the map at the pace squads make good on foot. The same squads go either way: those of his straight way, or of the attack under way when he has none. The last of them to arrive counts.
- **FR-002** The rules for giving an order do not forbid the question: a squad in contact, a far objective, his veto. Squads in contact need a minute to break off and gather first, unless they already fight where they would go.
- **FR-003** What he does not know stays unknown. The main objective and the one before it must be in sight in a fresh report, and the squads' own reports fresh. No reading of shelter, losses or the odds of taking a place is made up. A comparison says it is an estimate by where it stands: in its own record, never among the reported ones.

### User Story 2 — Count again

**Requirements**: FR-004

**Owner (layer and capability)**: Braid Dev. The offline census.

- **FR-004** The census counts the estimated comparisons beside the reported ones, on the battles of G5h, and says why each of the others was none.

## Acceptance Evidence

- SC-001. Regression: `node braid/opportunity-estimates-check.cjs` breaks one condition at a time and reads the reason.
- SC-002. Equivalence: with the option on, off or omitted a battle is the same, man for man.
- SC-003. The 30 battles of G5h, both sides, with the number of comparisons and of battles that have one. Whether that is enough for G5i is said plainly, whichever way it goes.
- SC-004. Physical validation: Kit's gate on the exact head. Rollback: omit the option, which is the default.

## Out of scope

Every decision of the general, the rules of the G5g review and its counts, G5i itself, held-out seeds, and every default.
