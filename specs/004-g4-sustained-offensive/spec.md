# G4 sustained offensive

**Status**: Draft. Ivan asked for what is missing and its fixes in one pull request (#1238): Claude diagnoses and builds, Astra reviews and runs the gate. On 2026-12-28 he asked for a general who can bombard an objective as he approaches it (User Story 5) and for a try with a tank or two a side (User Story 7), chose battles of one general against the other as the test that decides (SC-003), and had the first seven behaviors merged, off by default. They passed that test against the accepted general: 53 of 96 battles with more objectives, 26 with fewer (seeds 99 to 106). Playing this general, Ivan saw a squad out of contact beside a free objective that did not take it (User Story 8), and had the general lead both sides by default the same day (#1273; `?general=off` brings back the one before). `freeObjective` joins the options that are on with #1261. In battles as long as the game's own the general went quiet in the second ten minutes (User Story 9): `renewedAttack` and `objectiveSight` mend that and are on as well. Experimental parent #1230 failed. Accepted reference #1209 stays fixed.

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
- **FR-004** A recovery ends when the objective it was for is his. With renewedAttack none begins at an objective of his own: when nothing can be attacked he holds.

### User Story 3 — Follow up a win (P1)

**Requirements**: FR-005, FR-006
**Owner (layer and capability)**: Claude, force intent

- **FR-005** With nextObjective, a general who has taken an objective he did not start with goes on at once, without forming up at a line first. He leaves 40% of his line squads as garrisons, one to each objective held before any gets a second, the most threatened first, a released reserve before anybody else. The rest are the one main effort, to the objective the existing score ranks highest for them, if they are at least 60% of the power he can move. No squad attacks off that axis. A culminated axis is never the choice. An objective nobody has eyes on is no reason to stay: he goes as he went to the first one, and his trace says it is unseen. An attack under way keeps its target and its squads until it is won, the ledger ends it, or a better attack is allowed: holding, which always scores more, does not end it.
- **FR-006** After a failed attack he goes on elsewhere only when the dwell is over, with squads out of contact, to a destination the ledger already allows.

### User Story 4 — Finish on the objective (P1)

**Requirements**: FR-009, FR-010
**Owner (layer and capability)**: Claude, squad execution and force intent

- **FR-009** With clearObjective, a squad that is to take an objective, has a man on it and is not told that it is taken does not settle down to hold it. The whole squad goes for the nearest enemy it knows of there, by the existing drill if he is in a house, and with none known looks over the parts and the houses nobody has looked at. Its men do not wait for the other team to fire first, and take cover when they are shot at, not because cover is near.
- **FR-010** A squad of an attack that stands on its objective has no more ground to gain there and the enemy round it is the one it came for, so neither ends the attack. What it costs does: 15% of the men on that axis lost in 30 s, the existing limit for one squad that is losing men. The ledger closes the axis on it as on any failed attack.

### User Story 5 — Artillery ahead of the squads (P1)

**Requirements**: FR-011, FR-012
**Owner (layer and capability)**: Claude, force intent and squad execution

- **FR-011** With approachBarrage, the general calls the existing four-round salvo ahead of an attack that is under way, once an attack. A squad of the main effort is within 100 m of the objective, a sighting no older than 15 s puts an enemy on it, every squad of his has reported in that time, and none of them is within 40 m of the point. Of the sightings he takes the one with the most others within 16 m, the reach of a round. A side has as many salvos as the map has objectives, one at a time, and the one after a failed attack stays. A race lost on the way (FR-008) waits 60 s for the salvo, and 60 s behind it.
- **FR-012** The squads of the main effort do not advance into it. After the last round they go in as in FR-009, from as far as a squad goes for a house (70 m), unless fire holds half of them down.

### User Story 6 — Be there first (P1)

**Requirements**: FR-013
**Owner (layer and capability)**: Claude, force intent

- **FR-013** With freeMarch, the main effort forms up at a line only for an objective where he believes an enemy (his to take from the enemy, or an enemy reported within 50 m of it in the last 30 s, the existing estimate). Where he believes nobody, the whole main effort goes straight to it, as it already does after a win (FR-005). Meeting the enemy on the way calls nobody back to a line, also when the plan is weighed again: the march is then the attack, and FR-009 to FR-012 and the ledger decide it. An attack after one that failed is on an enemy he knows of, so it forms up. Both generals start out knowing who holds each objective, as the scenario has always told the defender, so a defended position is never taken for an empty one. This replaces, with the option on, the rule of [G4 coordinated main assault](../004-g4-coordinated-assault/spec.md) FR-001 that every main effort has a departure area first.

### User Story 7 — Take his tanks along (P1)

**Requirements**: FR-014
**Owner (layer and capability)**: Claude, force intent (`armor.js` still owns the tanks)

- **FR-014** With tankEffort, the general sends his tanks where his main effort goes: to its line until it steps off, then to its objective, and they stay at the one he recovers at. Without any of these, or without a general, each chooses for itself as before, and also for a minute where it found no way. What a tank does on its own comes before his order, as it does now: hunting an enemy tank, a hedgerow, holding an angle, falling back from men. Without tanks the option changes nothing.

### User Story 8 — Take what nobody holds (P1)

**Requirements**: FR-015, FR-016
**Owner (layer and capability)**: Claude, force intent

- **FR-015** With freeObjective, an objective that nobody holds, and where he believes no enemy (the existing estimate), needs no attack, only somebody who is there first. One squad goes and holds it: the nearest that is out of contact and off its truck, on a report under 15 s old, with a way there that passes no enemy he knows of within 40 m. It is that objective's garrison from the moment it leaves, so it is no part of an attack, and the ledger does not judge it as one. A main effort keeps 60% of his line and a defence 40% (the existing shares). When the line can spare nobody, the reserve goes. With renewedAttack, when he attacks nowhere his only squad goes too, also from the objective it has just taken: what he holds stays his while nobody comes for it. He does it while he recovers from a failed attack as well. It is over when the objective is his, when the enemy has it or has stood on it for 15 s with none of his there, or when the squad is in distress. After one that failed he sends nobody until a squad of his sees the place without an enemy. While he attacks nowhere, an objective of the enemy with nobody reported there counts as free too, because the enemy may have gone on from it, but not in the 60 s (the existing dwell) after the enemy took it or was met there. An errand to one of those is over as soon as anybody reports an enemy there: taking it from him is an attack.
- **FR-016** With freeObjective, whoever is nearest holds what he has taken, so the squad that took an objective stays on it, and no second one with it. FR-005 gave the released reserve precedence, which sent it from the objective it had just taken to the most threatened one while somebody else came in for it. What has changed hands is settled before he decides what comes next: an errand that is over, and a squad whose objective is lost, count for the new plan.

### User Story 9 — Fight for the whole battle (P1)

**Requirements**: FR-017 to FR-021
**Owner (layer and capability)**: Claude, force ledger and course selection, reports of the objectives (world)

- **FR-017** With renewedAttack, only what an attack costs ends it, not how slowly it goes. The ledger still shuts an objective when the squads attacking it have gained under 15 m in 60 s and lost 1.5 men or more. It no longer does for under 5 m in contact with nobody lost: that called off half of his attacks in towns and left the squads standing where they were, in contact. A squad that gets nowhere already looks for a flank on its own. An attack is still chosen with at least 60% of his line in it. Once under way it no longer ends as soon as it has fewer, but only when as many men stand as go on. Those who stand are the squads of it that have stopped by themselves and those free outside it. A squad of it that is on a truck goes on. Squads on a truck, in contact or in distress are not free, and neither are those that have joined him since he went over to the attack. What stops one squad on its way no longer stops the others, and no more does one that has not reported. And it stays the same attack, with the same squads in it, when another objective is lost or taken meanwhile: that changes what he does after it, not what they are at.
- **FR-018** With objectiveSight, whose an objective is can be seen at any time, not only by the men within 12 m of its circle at the moment it falls. As long as a general believes otherwise, a man of his on his feet who comes that near, or who sees an enemy in it, says so, the one nearest to his squad. The news goes up like that of a capture, by voice and radio, and nobody says it again while that word may still be on its way (16 s, the longest one takes to a squad leader). What nobody sees nobody tells. It is what the men report and not what he decides, so it works for any general, and the player's map shows the same news.
- **FR-019** With renewedAttack, a fresh squad is reason enough to attack again where his attack failed, if he is no weaker than he was then and the 60 s he recovers at least are over. The ledger's own test stays beside it: after 160 s, the enemy met there weaker or a quarter more men. One squad's word that its own attack got nowhere stops the others for the same 60 s instead of 150, and that squad for 150 s as before. Without a fresh squad, a quarter more men or a weaker enemy the way stays shut.
- **FR-020** FR-005 sends on only a general who has taken something. With renewedAttack a defender who has lost an objective he started with goes back for it the same way, and so does a general who holds nothing at all, with every squad he can move. When no attack was allowed at the moment he last planned, only a new squad made him plan again. A defender who still has all he started with stays where he is.
- **FR-021** With renewedAttack, an attack that has fewer than 60% of his line in it takes on more, also when it gains no ground: the free squads as before, and those within 150 m of the objective, in contact or not, for they face the same enemy. The squads that form up first step off together. One that joins them later, or gets on a truck, goes straight in. The others neither wait for it nor form up again.

### User Story 10 — Keep the experiment reversible (P1)

**Requirements**: FR-007
**Owner (layer and capability)**: Claude, force opt-in

- **FR-007** Each option needs the whole stack before it: haltedCourse, contactAssault, resumedAssault, nextObjective, clearObjective, approachBarrage, freeMarch, tankEffort, freeObjective, renewedAttack. objectiveSight needs none of them. Omission or false restores the stack before it exactly. The same options reach both Lab paths. Reports-only beliefs, one arbiter, the existing order channel and the existing constants.

## Acceptance Evidence

SC-001. Each rule has a check that fails on the parent: step-off in contact, sightings on the way, small efforts, stragglers, own halts, a lost race; changed and unchanged balance, shut ways, a win while recovering; garrisons and concentration, culminated axes, a second win, a failed follow-up; an attack that stands on its objective, encirclement there, what it costs, the nearest enemy, the search, houses; one salvo an attack, old and distant sightings, own men near, a refusal, waiting squads, going in, the number of salvos; straight orders, a known enemy, contact on the way, the attack after a failed one, a defended position; where the tanks belong, an order changed and taken back, no general, no way, no tanks; who goes to a free objective and who stays, known enemies, the ways that ends, going again, while recovering, who holds what he took, his only squad; a fresh squad after a failed attack and after one that only stopped, one squad's own word, a defender who lost an objective, a general who holds nothing, an attack that gains no ground, loses men, has a squad on a truck or gets fresh squads behind it; a man beside a lost objective, one who sees an enemy in it, nobody near, one word at a time, a general who knows. Options off reproduce the parent and the shipping general exactly.
SC-002. Pair the four fixed 600 s Meeting 4 cells against accepted #1209 with unchanged ground, response, cost, long-episode and adverse-window rules, and the frozen judge's zero rows (a split main effort, unnamed secondary assaults, reinforcement of a culminated axis, exits from a recovery on time alone). Require independent review and required CI. No activation, held-out tests, judge changes, G5 or merge.
SC-003. Against the accepted general, and against the shipping general before he takes that one's place in the game, in the same battle, sides swapped (`scripts/probes/braid-generals-duel.js`), on seeds used for nothing before, without tanks and with two a side: he ends more battles with more objectives than with fewer, on the open maps and over all. Battles with the same general on both sides do not show who wins.
