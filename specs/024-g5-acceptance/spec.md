# G5k: G5 as a whole, in the game as it is played

**Status**: Active

The last slice of G5. Ivan on 2026-12-31: "get J done then test and get this puppy on the board". It decides nothing by itself: it says whether G5 may be switched on for everybody, and Ivan does that.

Steps a to i write reports and read nothing back into a battle, but for one veto of step b that keeps a decision already made. [Step j](../023-general-sized-drops/spec.md) is what changes a battle. Its own battles had no trucks and no anti-aircraft guns, and the game has both unless the player says otherwise. So G5 has not been tried yet in the game that people play.

### User Story 1 — Judge it as it is played

**Requirements**: FR-001, FR-002, FR-003

**Owner (layer and capability)**: Braid Dev. An offline tool, `braid/general-acceptance.cjs`. The force tactics keep every order.

- **FR-001** Whole battles of 20 minutes with the options of a normal game: two trucks a side, anti-aircraft guns, Support Points, fresh squads. Each battle is fought four times: without G5, with G5 on both sides, and with G5 on one side, each in turn.
- **FR-002** The battles and the pass marks stand in the [plan](plan.md) before the first battle is fought. The seeds have never been used. No mark is loosened and no rule is tuned afterwards. A mark with nothing to count is not passed.
- **FR-003** Nothing in the game loads the tool, and watching a battle does not change it. Seeds held out for validation are refused.

### User Story 2 — Say plainly what G5 is and what it is not

**Requirements**: FR-004

**Owner (layer and capability)**: Braid Dev. The plan and #905.

- **FR-004** Each line of the [contract of G5](https://github.com/APPARANYX/bound-by-glory/pull/905#issuecomment-8056982906) is answered with passed, failed or not built. Who gains on which map is shown, also where the marks are passed.

## Acceptance Evidence

- SC-001. Regression: `node braid/general-acceptance-check.cjs`. A watched battle is the battle as it was, only the side that has G5 sizes its drops, and every mark fails when it should.
- SC-002. The battles of the plan against every mark, whichever way it goes.
- SC-003. The records of steps a to i change no battle, on every map of the plan. Without fresh squads, G5 changes no battle either.
- SC-004. An independent run on the exact head, and a look at it in the browser.

## Out of scope

Any change to the general, any default, the radio of #1429 (not merged: the marks are run again with it once it is), and the seeds held out for validation.
