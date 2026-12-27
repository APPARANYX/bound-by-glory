# G4 sustained offensive

**Status**: Draft. Ivan asked for what is missing and its fixes in one pull request (#1238): Claude diagnoses and builds, Astra reviews and runs the gate. The three behaviors wait for Ivan's decision. Experimental parent #1230 failed. Accepted reference #1209 stays fixed.

### User Story 1 — Attack into contact (P1)

**Requirements**: FR-001, FR-002, FR-008
**Owner (layer and capability)**: Claude, force intent and squad execution

- **FR-001** With contactAssault, meeting or seeing the enemy stops no attack. Before the step-off a squad that has met him, or is nearer the objective than the line, is ready where it stands and leaves from there. A squad is at the line when 60% of its living men are, the share that ends a bound, so one man who cannot get there does not keep the army waiting. A squad still stops for its losses, its nerve, isolation or friends withdrawing, and that still stops the assault. This replaces, with the option on, the rule of [G4 coordinated main assault](../004-g4-coordinated-assault/spec.md) FR-002 that contact cannot license a departure.
- **FR-002** An effort too small to leave a watch and still move 60% of the available reported power goes in whole. The ledger judges an attack from its step-off, so waiting at the line in sight of the enemy is no failed attack.
- **FR-008** With contactAssault, a lost race ends the attack. He stepped off for an objective where he believed no enemy (none reported within 50 m of it in the last 30 s, the existing estimate), and for 15 s (the existing limit of a fresh report) his reports put the enemy on it and none of his squads. An attack on an enemy he knew of at the step-off is judged by the ledger alone.

### User Story 2 — Go back when the balance has changed (P1)

**Requirements**: FR-003, FR-004
**Owner (layer and capability)**: Claude, force course selection

- **FR-003** With resumedAssault, one test decides an attack on the objective he is recovering at: the ledger's own for a culminated axis (the enemy met there weaker, or his own reported power up, since the stop). It also holds for an attack that stopped without culminating. A way reported shut still refuses. The squads in contact there may be the ones that go back in. Time alone never reopens it.
- **FR-004** A recovery ends when the objective it was for is his.

### User Story 3 — Follow up a win (P1)

**Requirements**: FR-005, FR-006
**Owner (layer and capability)**: Claude, force intent

- **FR-005** With nextObjective, a general who has taken an objective he did not start with goes on at once, without forming up at a line first. He leaves 40% of his line squads as garrisons, one to each objective held before any gets a second, the most threatened first, a released reserve before anybody else. The rest are the one main effort, to the objective the existing score ranks highest for them, if they are at least 60% of the power he can move. No squad attacks off that axis. A culminated axis is never the choice. An objective nobody has eyes on is no reason to stay: he goes as he went to the first one, and his trace says it is unseen. An attack under way keeps its target and its squads until it is won, the ledger ends it, or a better attack is allowed: holding, which always scores more, does not end it.
- **FR-006** After a failed attack he goes on elsewhere only when the dwell is over, with squads out of contact, to a destination the ledger already allows.

### User Story 4 — Keep the experiment reversible (P1)

**Requirements**: FR-007
**Owner (layer and capability)**: Claude, force opt-in

- **FR-007** Each option needs the whole stack before it: haltedCourse, contactAssault, resumedAssault, nextObjective. Omission or false restores the stack before it exactly. The same options reach both Lab paths. Reports-only beliefs, one arbiter, the existing order channel and the existing constants.

## Acceptance Evidence

SC-001. Each rule has a check that fails on the parent: step-off in contact, sightings on the way, small efforts, stragglers, own halts, a lost race; changed and unchanged balance, shut ways, a win while recovering; garrisons and concentration, culminated axes, a second win, a failed follow-up. Options off reproduce the parent and the shipping general exactly.
SC-002. Pair the four fixed 600 s Meeting 4 cells against accepted #1209 with unchanged ground, response, cost, long-episode and adverse-window rules, and the frozen judge's zero rows (a split main effort, unnamed secondary assaults, reinforcement of a culminated axis, exits from a recovery on time alone). Require independent review and required CI. No activation, held-out tests, judge changes, G5 or merge.
