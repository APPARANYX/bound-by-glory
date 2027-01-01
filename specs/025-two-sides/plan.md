# Plan

Three small changes in the force's own loop (`braid/tactics/force/tactics.js`), and no new order path, timer or movement writer.

- `landings` ends the errand of a flight. It now also notes which squads go on and to what, in the ledger that already keeps his fresh squads (`freshAt`), and the plan is committed around them as it is around men who came by road.
- `fillEffort` takes those squads into the main attack at once, by `openWay`, his rule for a squad sent across his own map.
- `ledgerUpdate` and `planBroken` do not call that attack failed while they are on their way (`joining`, `JOIN_S` 90 s).

## Marks, written 2027-01-01 before the first battle on these seeds

Seeds 195 up. Every battle three ways: without flights, with them (`sizedDrop`), and with them and `twoSides`. The lead is objective-seconds, his less the enemy's. Only one side has the flights.

1. Landing, the Americans: with both options no more than 100 behind what they reach without flights.
2. All maps together: `twoSides` no worse than `sizedDrop` alone, and on no map worse by more than 300.
3. After a flight has won its place the main objective falls within 180 s more often than with `sizedDrop` alone.
4. Off or omitted: the same battle as on the base, man for man.

If 1 or 2 fails it does not go in. The full test of G5 (#1441) is then run again with both options.
