# The general regroups and shifts his men

**Status**: Active

Ivan asked for this on 2026-12-30, after the [paper study](https://github.com/APPARANYX/bound-by-glory/pull/1405) of sending men elsewhere: the general has a map, so an objective he cannot see must not stop him. Squads breaking off a firefight to reinforce or take another objective "is exactly what we need", but they have to commit, perhaps in two phases: rally away, then shift. And "if its hopeless in current strength, regroup?" On 2026-12-31 he approved a change to the live general in three steps, each behind its own switch, on its own branch: regroup and reinforce (this slice), flights that see rough strength, scouts. It extends the [sustained offensive](../004-g4-sustained-offensive/spec.md) under [BRAID #905](https://github.com/APPARANYX/bound-by-glory/pull/905#issuecomment-8240377357). The numbers are in [plan](plan.md).

### User Story 1 — Know when an attack is hopeless

**Requirements**: FR-001, FR-002

**Owner (layer and capability)**: Braid Dev. Meso, the squad's report. Macro, the ledger of an axis.

- **FR-001** With `regroup` or `saveObjective`, a squad's sitrep says how many enemies its own men have seen in the last 10 s, by group. The same man seen by two of them counts once. Heard, told or older enemies do not count. HQ sees only what is delivered, and an old count keeps its age.
- **FR-002** For an objective his squads look at, the general reckons the enemy there from the most his men saw at one time in the last 30 s, and as many again unseen as the battles show. Where nobody of his looks he reckons nothing: unknown stays unknown.

### User Story 2 — Break off, gather, come back

**Requirements**: FR-003, FR-004, FR-005

**Owner (layer and capability)**: Braid Dev. Macro, the main effort. Meso, the existing `disengage` action.

- **FR-003** With `regroup`, an attack whose men there are fewer than two in five of the enemy he reckons there, for 10 s, is hopeless. The ledger shuts its axis like any attack that failed, and the existing arbiter decides what comes next.
- **FR-004** With `regroup`, the squads of an attack that is broken off, as hopeless or for its losses, against an enemy who outnumbers them, do not hold where they stand. They get away together to one place the known enemy cannot see on the map, 90 to 150 m back, and no other mission reaches them on the way. With even odds or better they hold as before.
- **FR-005** With `regroup`, he goes back to an objective where he was hopeless when he can send one and a half times the enemy he reckons there. After 160 s the ledger's ordinary rules decide again, so he cannot wait for ever. An attack that begins from a recovery takes enough squads for that, or all there are.

### User Story 3 — Save an objective of his

**Requirements**: FR-006, FR-007

**Owner (layer and capability)**: Braid Dev. Macro, the existing errand of a squad that holds an objective.

- **FR-006** With `saveObjective`, an objective of his where the enemy is seen and he has fewer than three quarters of the men he reckons against him gets the nearest squad that can be spared, within 200 m and with no known enemy across the way. A squad in the attack can be spared when that attack is short of men anyway, or still has as many as the enemy without it. Nobody goes where he would be hopeless with them as well.
- **FR-007** The squad leaves its fight and keeps going until it is there, whatever plan is made meanwhile. It is free again when the objective is lost, when it is spent, or when no enemy was seen there for a minute and a half.

## Acceptance Evidence

- SC-001. Regression: `node braid/general-regroup-check.cjs` takes the general through each rule, one report at a time, and breaks each condition once.
- SC-002. Equivalence: with both options omitted or off, a battle is the same as on the base, man for man, for both sides.
- SC-003. Paired benchmark: battles against today's general, sides swapped, at the game's full length and with its own options, on fresh development seeds, towns and defended maps too. Report wins, objectives, men lost and what the rule did, whichever way it goes.
- SC-004. Physical validation: Kit's gate on the exact head. Rollback: omit both options, which is the default.

## Out of scope

The walk rule, what makes a shift legal, purchases, air support, the soldiers' own judgment and every default. Flights and scouts are the next two slices. No held-out seeds.
