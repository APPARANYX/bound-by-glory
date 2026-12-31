# The general holds a front line

**Status**: Active

Ivan saw towns behind the lines of Twin Valleys with large garrisons on 2026-12-30, and asked whether the general protects his rear too much. He does (numbers in [plan](plan.md)). Ivan's design: "we would have a front line to the battle and the rear would just be where reinforcements come from". The general has a map, so what he does not see must not stop him (his word of the same day, [spec 018](https://github.com/APPARANYX/bound-by-glory/pull/1410)). It extends the [sustained offensive](../004-g4-sustained-offensive/spec.md) under [BRAID #905](https://github.com/APPARANYX/bound-by-glory/pull/905).

### User Story 1 — Know where his front line is

**Requirements**: FR-001

**Owner (layer and capability)**: Braid Dev. Macro, the general's plan.

- **FR-001** With `frontLine`, the general works out from the map, and from whose he believes each objective is, which of his are on the front line. One is behind it when, on the way to it from every objective that is not his, another of his lies between that is as far from his own base. His base is behind it too: his fresh squads come in there. An objective where his men report an enemy is on it, wherever it lies. What he does not know stays unknown: he uses no position of an enemy that nobody reported. On a map where none of his can be behind another, with one row of objectives and no base to take, he has no rear and does as he does without the option.

### User Story 2 — One guard on the line, nobody behind it

**Requirements**: FR-002

**Owner (layer and capability)**: Braid Dev. Macro, the existing garrison of an objective.

- **FR-002** One squad holds each quiet objective on the line: the one that is there, or the nearest that is free, out of contact and not in the attack. No more than `HOLD_SHARE` of his line does that, as before. All squads at an objective where an enemy is reported stay. A squad that holds one behind the line is free. The line is worked out again at each of his decisions, so the guards move with it.

### User Story 3 — Everybody else attacks

**Requirements**: FR-003, FR-004

**Owner (layer and capability)**: Braid Dev. Macro, the main effort and the ledger of an axis.

- **FR-003** Every other squad that is fit and out of contact joins the attack under way, not only until it has `EFFORT_SHARE` of the men. That nobody has reported the way there does not keep a squad out: it goes unless an enemy he knows of is beside the way, short of the objective.
- **FR-004** What ends an attack grows with it. It used to be one and a half men lost in a minute for less than 15 m, or two squads in distress, whatever its size. Now it is that share of 20 men, never less than one and a half, and half of its squads, never fewer than two.

## Acceptance Evidence

- SC-001. Regression: `node braid/general-front-line-check.cjs` takes the general through each rule, one report at a time, with and without the option.
- SC-002. Equivalence: with the option omitted or off, a battle is the same as on the base, man for man. With it on, so is one on a map with one row of objectives.
- SC-003. Paired benchmark: battles against today's general, sides swapped, at the game's full length and with its own options, on development seeds. Report wins, objectives and men lost, whichever way it goes.
- SC-004. Physical validation: Kit's gate on the exact head. Rollback: omit the option, which is the default.

## Out of scope

When he attacks and where, what makes a shift legal, his reserve, purchases, air support, the soldiers' own judgment and every default. No held-out seeds.
