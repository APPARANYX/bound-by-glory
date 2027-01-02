# G5i: were the comparisons right?

**Status**: Active

[The review on estimated marches](../021-g5-estimated-review/spec.md) compares going straight for the main objective with taking a weaker one first. Nobody has checked whether what it says is true. Ivan started this slice on 2026-12-31. It only measures: the general reads nothing of it, and whether a comparison may ever steer him is [G5j](https://github.com/APPARANYX/bound-by-glory/pull/905), a separate decision.

Only one of the two ways can happen in a battle, and the general nearly always took neither as the review means it. So the same battle is fought again, the same to the last man up to the moment of the review, and from there once each way. A way he did not choose is never counted as a failure of his.

### User Story 1 — Fight both ways

**Requirements**: FR-001, FR-002, FR-003

**Owner (layer and capability)**: Braid Dev. An offline tool. The force tactics keep every order.

- **FR-001** For a review with a comparison, two battles that are the same as the original up to that moment: in one the squads of the review go straight for the main objective, in the other they take the other objective first and then go on to the main one. The general still gives every order himself. His other squads, his missions, his reserve and his support stay his.
- **FR-002** Both ways are treated alike: the same squads, all of them, committed the same way, until the last objective of the way is taken, his own rules call the attack failed, or none of the squads is left.
- **FR-003** Nothing in the game loads the tool. A battle in which no way is imposed is the battle as it was. Seeds held out for validation are refused.

### User Story 2 — Judge what the review said

**Requirements**: FR-004, FR-005

**Owner (layer and capability)**: Braid Dev. The same tool.

- **FR-004** What the review said is set against what happened: how long the squads took, how many of the enemy stood at each place, whether each place was taken, and which way was worth more. The original battle stands beside them.
- **FR-005** What counts as right is written down in the [plan](plan.md) before the battles are fought. A rule for G5j that these battles suggest is written down too, and then tried on battles that nobody has looked at.

Beside the results: [what G5j has to start from](for-g5j.md) and [how the general decides, and where a decision framework could start](decision-models.md).

## Acceptance Evidence

- SC-001. Regression: `node braid/opportunity-trials-check.cjs`. Which reviews are fought out, that both battles are the same as the original up to the moment, that the squads of the review go the way that was asked, and the arithmetic of the judgment.
- SC-002. The battles of G5h, both sides, against each line of the table in the plan, whichever way it goes.
- SC-003. The same on fresh battles, for the review as it is and for the rule, if there is one.
- SC-004. A plain answer: may G5j start, and with what.

## Out of scope

Every decision of the general, the reviews themselves, G5j, the seeds held out for validation, and every default.
