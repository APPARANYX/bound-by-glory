# How the general decides, and where a decision framework could start

Ivan on 2026-12-31, about a survey of decision models for real-time strategy games: keep it in the G5 layer, "so if it's needed we have an idea of a starting point for decision maker framework". This page is that starting point. It decides nothing. A new framework is its own spec and needs his word.

The survey sorts the models into four families: spatial reasoning, heuristic planners, combat prediction, and probability or learning. Its own references were not checked here. What is said below about our general was read in the code at `f4df0a7f`.

## Where he stands

**A heuristic planner of the utility kind, inside a chain of command, on what his men report.**

- **Force**: `scorePlan()` in `braid/tactics/force/tactics.js` gives each plan a weighted sum: what the objective is worth, less the way, less the enemy believed there, less a recent failure, plus the ground being gained. A plan is one objective or two in a row. The one in hand has an edge of 0.15 (`PLAN_MARGIN`), so he does not waver.
- **Rules come before scores**: whether an attack on a place is legal, when one has failed, how long a decision stands. No score gets past them.
- **Squad and soldier**: `choose()` in `braid/braid.js` runs one table of actions for each, highest score wins, with an edge for the action in hand and a least time for each.
- **Beliefs**: only delivered reports, with an age and a confidence. Unknown is not zero.

| Family                | What he has of it                                                                                                                         | What he does not have                                                      |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Spatial reasoning     | How long a way is by the map (`rt.adapter.trip`), known enemies beside a way, exposure of single spots for squads                         | An influence map: who controls which ground, anywhere on the map           |
| Heuristic planners    | Utility scores with an edge for the choice in hand, two-step plans, a next move held ready ([spec 020](../020-general-next-move/spec.md)) | A task network that breaks a goal into steps and repairs it when one fails |
| Combat prediction     | Rules of thumb: men reckoned by what was seen, 1.5 times as many to attack, Support Points two minutes ahead                              | Any forecast of losses or of who wins                                      |
| Probability, learning | Confidence of a contact, fading with age                                                                                                  | Bayesian inference, cases from earlier battles, trained networks           |

The [teardown](../../docs/architecture/BRAID_TEARDOWN.md) chose this on purpose: utility scores with an edge, local fields for movement, and no plan tree, because repairing one adds machinery and ways to fail. Anything below has to beat that choice.

## Where to start, if it is needed

1. **Combat prediction first.** It is the gap G5 keeps meeting. The comparisons know how far a place is and how many stand there, and not whether it can be taken. An attrition model (Lanchester) with few terms is cheap, can be explained in a sentence, and fits as one more term of the score. The numbers to fit it are there: how often an attack took its objective, and how often one of his was lost, by his men against those he reckoned there (988 and 1,330 moments, in the plan of the parked [#1410](https://github.com/APPARANYX/bound-by-glory/pull/1410)), and the battles of [this spec](plan.md).
2. **An influence map second**, built from his reports alone. It would tell him where a line is thin and which way round is quiet, on maps with several rows of objectives. On a map with one row there is little to find.
3. **A task network only for what takes several squads several steps**, such as holding with one part while the other breaks away and goes round. Today that is a rule written by hand.
4. **Learning last, and offline.** The battles must stay the same for the same seed, and Ivan has to be able to read why he did something. Fitting a few numbers of the first two from recorded battles fits that. A trained network does not.

## Before anyone builds one

- One owner for each decision: a predictor or a map informs the score. It gives no orders and starts no second plan.
- Its own switch, off by default, and paired battles against today's general.
- Its forecasts are checked the way this spec checks the comparisons, before they steer anything.
