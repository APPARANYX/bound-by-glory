# The general has his next move ready

**Status**: Active

Ivan on 2026-12-31, about a general who never moves his attack to a better place: "if he can't act perhaps it influences his future momentum? Like he now knows objective c is prime to take but he needs to finish with objective b first, strength does not allow for a breakaway, win first then next move is ready decided". And on what he knows of the way there: the reports "would have to be estimates and not always complete, since en route situations change, but he can estimate distance and speed of units be it trucks or on foot and layout". The night before he had asked for squads that break off a firefight and commit, "rally away, then shift". It extends the [front line](../019-general-front-line/spec.md) and the [sustained offensive](../004-g4-sustained-offensive/spec.md) under [BRAID #905](https://github.com/APPARANYX/bound-by-glory/pull/905). The numbers are in [plan](plan.md).

"Win first" is what he does already: he leaves for the next objective in the second he wins one. He lost his time when an attack failed.

### User Story 1 — An estimate of the trip

**Requirements**: FR-001

**Owner (layer and capability)**: Braid Dev. World, a read-only answer from the map. Macro, the general's estimate.

- **FR-001** With `nextMove`, the general estimates how long each squad would take to an objective: from where it last said it is, by the ways of the map and the ground on them, at the pace squads on foot make good, or on a truck when it is near his base, where they wait, has far enough to go and he has one left. The estimate is made again at each decision. The map holds no man, no enemy and no report, and nothing he does not know goes into the estimate.

### User Story 2 — The next move, ready while he attacks

**Requirements**: FR-002, FR-003

**Owner (layer and capability)**: Braid Dev. Macro, the general's plan.

- **FR-002** He remembers what his men last saw at each objective, and when. An enemy seen there counts for five minutes. From that he reckons how many men are there, by what stood there on average in battles, also where nobody has looked. That is his reckoning and never a report: no other rule reads it.
- **FR-003** While he attacks, he has the next objective ready: one that is not his and where no attack failed lately, that two squads or more can reach within four minutes, with one and a half times the men he reckons there, and with no enemy he knows of beside the way. Of those he takes the best by the score of any plan, with the estimate for the way, and stays with it unless another is clearly better. He does not leave the attack for it. His trace says where, how many squads, how long, how many by truck and against how many.

### User Story 3 — On to it when the attack fails

**Requirements**: FR-004, FR-005

**Owner (layer and capability)**: Braid Dev. Macro, the main effort. Meso, the existing `disengage` action.

- **FR-004** When an attack has failed and he has a next move, he makes it at once. `HOLD_SHARE` of his line stays and holds the enemy, those in contact and the nearest to the objective first. The others go, all to the same objective, never one squad alone. A squad in distress keeps its own mission and counts among those that stay. He makes no second move within a minute. With no next move he recovers as before.
- **FR-005** They commit. A squad that goes breaks off its fight and does not stop for another on the way. It fights when it, or the enemy it meets, is within 100 m of the objective, and after four minutes whatever happens. From then on it is a squad of the attack like any other.

## Acceptance Evidence

- SC-001. Regression: `node braid/general-next-move-check.cjs` takes the general through each rule, one report at a time, with and without the option.
- SC-002. Equivalence: with the option omitted or off, a battle is the same as on the base, man for man, with and without the front line.
- SC-003. Paired benchmark: battles against the general with the front line alone, sides swapped, at the game's full length and with its own options, on development seeds. Report wins, objectives and men lost, whichever way it goes.
- SC-004. Physical validation: Kit's gate on the exact head. Rollback: omit the option, which is the default.

## Out of scope

What he does when he wins, what counts as a failed attack, what makes a shift during an attack legal, his reserve, purchases, air support, the soldiers' own judgment and every default. Maps where he has no front line. No held-out seeds.
