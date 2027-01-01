# A place won from the air is a second side

**Status**: Active

Ivan on 2027-01-01, when told that going for the weaker objective first had not paid: "How does taking a weaker objective not pay off by avoiding the stronger one first? You take an objective and have a new spawn point behind the harder one to attack it from two sides?" It is the repair the [acceptance test of G5](https://github.com/APPARANYX/bound-by-glory/pull/1441) asked for. There the Americans lost landings they win without drops. The flight took A, and 17 s later he called his attack on B failed, before the men from A could join it. This is part of [BRAID #905](https://github.com/APPARANYX/bound-by-glory/pull/905), on top of [spec 023](../023-general-sized-drops/spec.md).

It began behind `?twoSides=1`, off by default. Ivan switched G5 on for everybody on 2027-01-01: the sized drops of spec 023 and this. `?sizedDrop=0` turns both off, `?twoSides=0` this one.

### User Story 1 — They go on from there at once

**Requirements**: FR-001, FR-002

**Owner (layer and capability)**: Braid Dev. Macro, the general's plan and its one order loop.

- **FR-001** When a place is his that a flight has won, one squad holds it, as before, and builds the forward post where his next men come in. The others join his main attack with the next orders, by any way that is open on his map, however many squads are in that attack already. They are fresh squads to it. Without this they stood at the place until they came near the attack by themselves, or until it had lost a squad.
- **FR-002** With no main attack, or when its objective is his, nothing changes.

### User Story 2 — He waits for both sides

**Requirements**: FR-003

**Owner (layer and capability)**: Braid Dev. Macro, his ledger.

- **FR-003** For 90 s from then on what the attack has cost does not count as its failure, neither by his own ledger nor by the word of one squad. An attack is over all the same when its squads are spent, when an objective of his is lost or when its squads are in distress. After the 90 s he judges it as ever, on what both sides have done.

## Acceptance Evidence

- SC-001. Regression: `node braid/two-sides-check.cjs` takes the general through each rule, with and without the option.
- SC-002. Equivalence: with the option off, a battle is the same as on the base, man for man.
- SC-003. Paired benchmark: whole battles on seeds nobody has used, against the marks in [plan](plan.md), which were written before the first of them.
- SC-004. Physical validation: the independent test on the exact head. Rollback: `?twoSides=0` or `?sizedDrop=0`.

## Out of scope

When he wants a flight, its size and its price. Where a post is built and how fast. How a squad moves once it has its order. Squads that come by road. Held-out seeds.
