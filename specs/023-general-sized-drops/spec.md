# The general drops as many men as he needs

**Status**: Active

Ivan on 2026-12-31, after the numbers of [spec 022](../022-g5-outcome-validation/plan.md) had shown that walking to a weaker objective first does not pay: "Airborne drops don't need to be just a squad of 8, they can be multiples of it, like if he wanted to drop 32 guys from reinforcements on or near an objective outside of aa range he should do that". On the size: "He should judge how big of a drop he needs, if he needs 32 he should hold any other support until he can do that if it's a reasonable wait, almost like taking a risk, which he should be doing sometimes". On the price: "one drop of fuel but reserves are spent". This is slice G5j of [BRAID #905](https://github.com/APPARANYX/bound-by-glory/pull/905). It starts from [these numbers](../022-g5-outcome-validation/for-g5j.md). Its own are in [plan](plan.md).

It began behind `?sizedDrop=1`, off by default. Ivan switched it on for everybody on 2027-01-01, with [spec 025](../025-two-sides/spec.md). With `?sizedDrop=0` every drop is a squad of eight, as before.

### User Story 1 — One flight, 16 to 32 men

**Requirements**: FR-001, FR-002

**Owner (layer and capability)**: Braid Dev. World, the drop and its reservation.

- **FR-001** A request for a drop may name two, three or four squads. The flight costs what a drop costs today, whatever it brings. All its men are taken out of the side's reserve when it is asked for, and those who do not land go back there. Two squads jump from one plane, and a second plane brings the others. The flak rules, the time to the ground and the time until the next flight are those of any drop.
- **FR-002** The men come down on the objective, or on the nearest clear ground beside it. With no clear ground there the flight is refused before anything is paid. On the way down each man steers clear of what has moved in, as before. A squad whose ground is taken at the last moment goes back to the reserve, and the others land.

### User Story 2 — He picks the place and the size

**Requirements**: FR-003, FR-004

**Owner (layer and capability)**: Braid Dev. Macro, the general's plan.

- **FR-003** He wants a drop when he attacks an objective, or has to, and his men see fewer of the enemy at another one that is not his. Both have to be in sight now: a place that nobody reports on is unknown, not weak. A place in the range of flak he knows of is out. With more than one such place he takes the one that nobody holds, then the weakest.
- **FR-004** Two squads for a place that nobody holds, three for one of the enemy's, and four when a squad of his has the enemy there clearly in sight. That is what stood there on average (spec 022). It is his reckoning and never a report.

### User Story 3 — He saves up when the wait is reasonable

**Requirements**: FR-005, FR-006

**Owner (layer and capability)**: Braid Dev. Macro, the general's one support decision. World, the account.

- **FR-005** He knows his points, his reserve and what the objectives he believes his bring in. From that he reckons how long he has to wait for the flight he wants. Up to a minute he waits. If that is too long he takes the biggest flight he can have within a minute, and none below two squads. While his men at the front are a squad short, or a fresh squad is on its way to them, the reserve goes there, and he does not wait for more of it. When the minute is over he goes with what he has, if that is two squads or more.
- **FR-006** While he waits, no other support may take the points the flight costs. His fresh squads go to the front by road all the same. The wait ends as soon as the place is his, or when for 15 s it has no longer been the weaker one.

### User Story 4 — They take the place they were dropped for

**Requirements**: FR-007

**Owner (layer and capability)**: Braid Dev. Macro, the existing single order loop.

- **FR-007** The squads that landed attack that objective until it is his, or for four minutes. They are no part of another attack, and one in distress has its own mission first. Once the place is his one of them holds it and the others are squads like any other. He knows who jumped, for he sent them. Whether they are on their way he learns from their reports.

## Acceptance Evidence

- SC-001. Regression: `node braid/general-sized-drop-check.cjs` takes the world and the general through each rule, with and without the option.
- SC-002. Equivalence: with the option omitted or off, a battle is the same as on the base, man for man.
- SC-003. Paired benchmark: whole battles against the general as he is, sides swapped, at the game's own length and options, on development seeds that nobody has used. Report objectives, men lost and what became of each drop, whichever way it goes.
- SC-004. Physical validation: Kit's gate on the exact head. Rollback: omit the option, which is the default.

## Out of scope

The prices, the income, the cooldowns and the reserve. Flak. The refill of a weak holder by a drop of eight. The radio. The player's own part in a drop. Drops on places nobody has in sight. Every default, and held-out seeds.
