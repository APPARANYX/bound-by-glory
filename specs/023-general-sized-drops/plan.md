# Plan

## Design

- **The flight** (`braid/air-support.js`, `reserveDrop()` in `braid/world.js`). A request may carry `squads`. The reservation holds all the men, and the price is paid once. `field()` looks for clear ground from the middle of the place outwards, 60 m at the most, out of the flak's range, before anything is paid. Two squads of eight jump from a plane, and a second plane flies 22 m beside the first. `steer()` corrects each man on his way down, as before, and once more when he touches the ground. `landSticks()` brings each squad in through `arrive()`, the way every fresh squad enters. The receipt names the squads that landed.
- **Place and size** (`wantDrop()` in `braid/tactics/force/tactics.js`). From `opposition()`, `ownerOf()` and `mainObjective()`, which he already goes by. It writes a wish in his ledger: the place, how many men, and the report that shows it. It sends nobody.
- **His means** (`flightFor()` in `braid/air-general.js`). His points, his reserve, the cooldown and the next income are his own accounts. A flight is a pick of the one support decision that was there before. The world makes the same decision again from its own copy of his picture before it accepts the request (`matchesReport()`).
- **The wait** (`ledger.flight`, `awaited()` in the world's account). A floor under his points while it lasts, as `supportBudget` has for a tank. Every other purchase asks the account first, so none needs a rule of its own. After a flight, a refusal or a wait he saves for no other for three minutes.
- **After the landing** (`landings()`). The squads get an errand, as `sendToFree()` gives to a squad that goes to hold a free objective, only that this one is an attack. The one order loop sends the order. They do not make him weigh his plan again, for they are no part of it.

One thing he does not do: he never looks at who really stands there. The numbers behind the sizes come from battles that were counted afterwards.

## The sizes

From spec 022, 65 moments of 31 battles, the enemy within 50 m of the weaker place when a flight would land: nobody's yet, 2 in the middle case and 8 at most, so 16 men. The enemy's, 11 in the middle case and 19 in three cases of four, so 24. Where a squad of his has them clearly in sight (`opposition()` of 1 or more), 32.

`WAIT_S` is Ivan's "reasonable wait": two minutes, a tenth of a battle. Three objectives earn 18 men and 36 points in that time.
