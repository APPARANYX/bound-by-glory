# G5h natural opportunity detection and diagnostics

**Status**: Active

Ivan asked for this slice after [Kit's G5g gate](https://github.com/APPARANYX/bound-by-glory/pull/1297#issuecomment-8190351285) found 13 commitments and no eligible comparison in a natural Twin Valleys battle. It follows [G5g](../013-g5g-opportunity/spec.md) under [BRAID #905](https://github.com/APPARANYX/bound-by-glory/pull/905#issuecomment-8056982906). [Ownership and prediction](https://github.com/APPARANYX/bound-by-glory/pull/905#issuecomment-8234494366). The answer is in [findings](findings.md).

It observes and explains. Objective selection, scores, commitments, purchases, air support, squad orders, soldier autonomy, command authority and defaults stay as they are.

### User Story 1 — Say why a review compared nothing

**Requirements**: FR-001, FR-002, FR-003

**Owner (layer and capability)**: Braid Dev, Macro assessment (the G5g observer). World remains the sole account owner.

- **FR-001** With `g5Diagnostics` on, record every review of an HQ: the objectives as he believes them, each stop proposed, the reason the review stopped, and every condition that fails when it is tested by itself. Give the evidence behind it: the age of the sighting and of the movers' reports, the opposition, reach, concentration, each reported walk and why it proves nothing, and whether the funding could be worked out. A rejected stop always has a reason.
- **FR-002** Keep counters for the whole battle and a bounded number of traces per HQ, and keep reviews that another plan replaced within the same decision. A reset starts a new record.
- **FR-003** Read only what the G5g review may read: this HQ's delivered reports, beliefs, proposals and own account. Unknown stays unknown. Write nothing a decision reads. Require the explicit option above G5g. Omitted or off is G5g exactly.

### User Story 2 — Measure natural battles

**Requirements**: FR-004, FR-005

**Owner (layer and capability)**: Braid Dev, offline measurement only.

- **FR-004** Count for both sides, over development battles: reviews, stops, reasons, eligible comparisons, and once a second whether the reports in hand could support one between reviews. Refuse held-out seeds. State for a map whether a comparison is possible on it at all.
- **FR-005** Keep G5g's capture and retention samples exactly. Name why a commitment is no sample, and count windows cut short apart from failures. An unchosen stop is never an outcome.

### User Story 3 — Would it pay to send men elsewhere?

**Requirements**: FR-006

**Owner (layer and capability)**: Braid Dev, offline measurement only. Ivan asked for it on 2026-12-30 as the prototype that comes before a change to the live general. The answer is in [the study](shift-study.md).

- **FR-006** On battles played as they are, ask from each general's beliefs and his map alone whether a squad or the whole attack could have gone to another objective, or back to one of his own under threat. Estimate the march, with time to break off a fight. Grade it afterwards by what really stood there. Name an empty objective empty, never captured. Change no game file.

## Acceptance Evidence

- SC-001. Regression: `node braid/opportunity-diagnostics-check.cjs` breaks one condition at a time in the controlled G5g case and expects that condition by name, a complete case with none, bounded traces, and counters that add up.
- SC-002. Equivalence: the same battle with the record on, off and omitted, on both sides, and unchanged under hidden swaps of enemy positions, strength and ownership.
- SC-003. Reproduction: Twin Valleys seed 4 for 360 s at the G5g head and on the current base.
- SC-004. Development battles on both sides with the causes counted. Zero eligible comparisons is a valid result when the evidence shows why.
- SC-005. Overhead measured with the record on and off.
- SC-006. Controlled cases for who may go, the march, the grading and the objectives lost: `node braid/shift-study-check.cjs`.
- Paired benchmark: not applicable, no behavior changes. Kit checks the exact head separately. Rollback: omit `g5Diagnostics`.

## Out of scope

Any change to what makes a proposal legal, to the age at which a report expires, or to who may walk where. G5i and G5j.
